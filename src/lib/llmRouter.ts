import { ChatMessage, TelemetryTraceItem } from "./types";

export const FREE_TEXT_MODELS = [
  "baidu/ernie-5.5-flash-preview:free",
  "nvidia/nemotron-3.5-super-vl:free",
  "google/gemma-4-31b-it:free",
  "google/gemma-4-26b-a4b-it:free",
  "nvidia/nemotron-3.5-lightning:free",
  "nvidia/nemotron-3-ultra-550b-a55b:free",
  "openrouter/free",
] as const;

export const FREE_VISION_MODELS = [
  "nvidia/nemotron-3.5-super-vl:free",
  "google/gemma-4-31b-it:free",
  "google/gemma-4-26b-a4b-it:free",
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
  "openrouter/free",
] as const;

const PER_MODEL_TIMEOUT_MS = 35_000;
const VISION_TIMEOUT_MS = 22_000;
const TOTAL_ROUTER_BUDGET_MS = 58_000;

export class LLMConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LLMConfigurationError";
  }
}

export class LLMQuotaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LLMQuotaError";
  }
}

export interface LLMCallResult {
  content: string;
  usage: number;
  remainingRequests: string;
  modelUsed: string;
  elapsedMs: number;
}

export interface CallLLMOptions {
  apiKeyOverride?: string;
  validateContent?: (rawContent: string) => boolean;
  onTrace?: (item: TelemetryTraceItem) => void;
}

export interface VisionAuditResult {
  auditText: string;
  usage: number;
  remainingRequests: string;
  modelUsed: string;
  elapsedMs: number;
}

function getSiteReferer(): string {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (siteUrl) return siteUrl;
  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl) return `https://${vercelUrl}`;
  return "http://localhost:3000";
}

function resolveApiKey(apiKeyOverride?: string): string {
  const custom = apiKeyOverride?.trim();
  if (custom) return custom;
  const serverKey = process.env.OPENROUTER_API_KEY?.trim();
  if (serverKey) return serverKey;
  throw new LLMConfigurationError("No OpenRouter API key configured.");
}

function isDailyFreeLimitError(status: number, errText: string): boolean {
  if (status !== 429) return false;
  return /free-models-per-day|free_daily_limit/i.test(errText);
}

const VISION_OBSERVER_PROMPT = `You are a strict Visual Software Inspector. Inspect the user's uploaded image (which may be a UI screenshot, architecture diagram, ERD, or API error screen) and output a concise, factual visual summary (under 140 words) covering:
1. Main elements visible (UI regions, tables/boxes, arrows, endpoints, or error logs) and their exact layout/connections.
2. Specific defects or structure visible (misalignment, overlap, clipping, skew, broken links, missing fields, or data relationships).
3. Visible labels, colors, types, or tech stack clues.
Do NOT invent fixes or code. Only report objective visual facts you directly see in the image.`;

export async function analyzeScreenshot(
  imageDataUrl: string,
  userNote: string,
  options: Pick<CallLLMOptions, "apiKeyOverride" | "onTrace"> = {}
): Promise<VisionAuditResult> {
  const apiKey = resolveApiKey(options.apiKeyOverride);
  const startedAt = Date.now();
  let lastError = "No vision models attempted";

  for (const model of FREE_VISION_MODELS) {
    const attemptStart = Date.now();
    const traceId = `vision-${model}-${attemptStart}`;
    options.onTrace?.({
      id: traceId,
      stage: "vision",
      status: "running",
      model,
      message: `Inspecting screenshot with ${model}...`,
    });

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), VISION_TIMEOUT_MS);

    try {
      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": getSiteReferer(),
          "X-Title": "Aethelia Studio",
        },
        body: JSON.stringify({
          model,
          temperature: 0.1,
          max_tokens: 350,
          messages: [
            { role: "system", content: VISION_OBSERVER_PROMPT },
            {
              role: "user",
              content: [
                {
                  type: "text",
                  text: userNote.trim()
                    ? `User note: "${userNote.trim()}". Describe the exact UI layout and visual issues visible in this screenshot.`
                    : "Describe the exact UI layout and visual issues visible in this screenshot.",
                },
                { type: "image_url", image_url: { url: imageDataUrl } },
              ],
            },
          ],
        }),
      });

      const durationMs = Date.now() - attemptStart;

      if (!response.ok) {
        const errText = await response.text();
        if (response.status === 401 || response.status === 403) {
          throw new LLMConfigurationError(`OpenRouter authentication failed (${response.status}).`);
        }
        if (isDailyFreeLimitError(response.status, errText)) {
          throw new LLMQuotaError(
            "OpenRouter daily free-tier quota (50 req/day) exhausted for this key."
          );
        }
        throw new Error(`HTTP ${response.status}`);
      }

      const data = (await response.json()) as {
        model?: string;
        choices?: Array<{ message?: { content?: unknown } }>;
        usage?: { total_tokens?: number };
      };

      const rawContent = data?.choices?.[0]?.message?.content;
      if (typeof rawContent !== "string" || rawContent.trim().length === 0) {
        throw new Error("Empty vision response");
      }

      const usedModel = typeof data?.model === "string" && data.model ? data.model : model;
      const usage = typeof data?.usage?.total_tokens === "number" ? data.usage.total_tokens : 0;
      const remainingRequests =
        response.headers.get("x-ratelimit-remaining-requests") || "Unlimited";

      options.onTrace?.({
        id: traceId,
        stage: "vision",
        status: "success",
        model: usedModel,
        durationMs,
        message: `Visual audit complete via ${usedModel} (${Math.round(durationMs / 100) / 10}s)`,
      });

      return {
        auditText: rawContent.replace(/<think>[\s\S]*?<\/think>/gi, "").trim(),
        usage,
        remainingRequests,
        modelUsed: usedModel,
        elapsedMs: Date.now() - startedAt,
      };
    } catch (error: unknown) {
      const durationMs = Date.now() - attemptStart;
      if (error instanceof LLMConfigurationError || error instanceof LLMQuotaError) {
        options.onTrace?.({
          id: traceId,
          stage: "vision",
          status: "error",
          model,
          durationMs,
          message: error.message,
        });
        throw error;
      }
      const message =
        error instanceof Error
          ? error.name === "AbortError"
            ? `Timed out (${Math.round(VISION_TIMEOUT_MS / 1000)}s)`
            : error.message
          : String(error);
      options.onTrace?.({
        id: traceId,
        stage: "vision",
        status: "warn",
        model,
        durationMs,
        message: `${model} unavailable (${message}) — failing over...`,
      });
      lastError = message;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  throw new Error(`All vision models unavailable: ${lastError}`);
}

export async function callLLM(
  systemPrompt: string,
  history: ChatMessage[],
  options: CallLLMOptions = {}
): Promise<LLMCallResult> {
  const apiKey = resolveApiKey(options.apiKeyOverride);

  const formattedMessages = [
    { role: "system" as const, content: systemPrompt },
    ...history.map((msg) => {
      const content =
        msg.role === "user" && msg.visualAudit
          ? `${msg.text}\n\n[ATTACHED SCREENSHOT VISUAL AUDIT]:\n${msg.visualAudit}`
          : msg.text;
      return {
        role: msg.role === "aethelia" ? ("assistant" as const) : ("user" as const),
        content,
      };
    }),
  ];

  const startedAt = Date.now();
  let lastError = "No models attempted";

  for (const model of FREE_TEXT_MODELS) {
    const elapsed = Date.now() - startedAt;
    const remainingBudget = TOTAL_ROUTER_BUDGET_MS - elapsed;
    if (remainingBudget <= 1_500) {
      lastError = "Total model fallback budget exceeded";
      break;
    }

    const attemptStart = Date.now();
    const traceId = `router-${model}-${attemptStart}`;
    options.onTrace?.({
      id: traceId,
      stage: "router",
      status: "running",
      model,
      message: `Checking ${model}...`,
    });

    const controller = new AbortController();
    const timeoutMs = Math.min(PER_MODEL_TIMEOUT_MS, remainingBudget);
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": getSiteReferer(),
          "X-Title": "Aethelia Studio",
        },
        body: JSON.stringify({
          model,
          messages: formattedMessages,
          temperature: 0.2,
          max_tokens: 1800,
        }),
      });

      const durationMs = Date.now() - attemptStart;

      if (!response.ok) {
        const errText = await response.text();
        if (response.status === 401 || response.status === 403) {
          throw new LLMConfigurationError(
            `OpenRouter authentication failed (status ${response.status}). Check your API key.`
          );
        }
        if (isDailyFreeLimitError(response.status, errText)) {
          throw new LLMQuotaError(
            "OpenRouter daily free-tier quota (50 req/day) exhausted for this key."
          );
        }
        throw new Error(`HTTP ${response.status}`);
      }

      const data = (await response.json()) as {
        model?: string;
        choices?: Array<{ message?: { content?: unknown } }>;
        usage?: { total_tokens?: number };
      };

      const rawContent = data?.choices?.[0]?.message?.content;
      if (typeof rawContent !== "string" || rawContent.trim().length === 0) {
        throw new Error("Empty response");
      }

      if (options.validateContent && !options.validateContent(rawContent)) {
        throw new Error("Invalid JSON output format");
      }

      const usedModel = typeof data?.model === "string" && data.model ? data.model : model;
      const remainingRequests =
        response.headers.get("x-ratelimit-remaining-requests") || "Unlimited";
      const usage = typeof data?.usage?.total_tokens === "number" ? data.usage.total_tokens : 0;

      options.onTrace?.({
        id: traceId,
        stage: "router",
        status: "success",
        model: usedModel,
        durationMs,
        message: `Spec generated via ${usedModel} (${Math.round(durationMs / 100) / 10}s)`,
      });

      return {
        content: rawContent,
        usage,
        remainingRequests,
        modelUsed: usedModel,
        elapsedMs: Date.now() - startedAt,
      };
    } catch (error: unknown) {
      const durationMs = Date.now() - attemptStart;
      if (error instanceof LLMConfigurationError || error instanceof LLMQuotaError) {
        options.onTrace?.({
          id: traceId,
          stage: "router",
          status: "error",
          model,
          durationMs,
          message: error.message,
        });
        throw error;
      }
      const message =
        error instanceof Error
          ? error.name === "AbortError"
            ? `Timed out (${Math.round(timeoutMs / 1000)}s)`
            : error.message
          : String(error);
      console.error(`[LLM Router] Model ${model} failed:`, message);
      options.onTrace?.({
        id: traceId,
        stage: "router",
        status: "warn",
        model,
        durationMs,
        message: `${model} failed (${message}) — switching...`,
      });
      lastError = message;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  throw new Error(`All free models failed. Last error: ${lastError}`);
}
