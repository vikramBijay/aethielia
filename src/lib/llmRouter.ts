import { ChatMessage } from "./types";

// Free models on OpenRouter ordered from balanced auto-routing to verified backups.
const FREE_MODELS = [
  "openrouter/free",
  "nvidia/nemotron-3.5-lightning:free",
  "nvidia/nemotron-3-ultra-550b-a55b:free",
  "google/gemma-4-31b-it:free",
  "google/gemma-4-26b-a4b-it:free",
  "baidu/ernie-5.5-flash-preview:free",
  "recursive/flint-v1.0:free",
] as const;

const PER_MODEL_TIMEOUT_MS = 20_000;
const TOTAL_ROUTER_BUDGET_MS = 55_000;

export class LLMConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LLMConfigurationError";
  }
}

export interface LLMCallResult {
  content: string;
  usage: number;
  remainingRequests: string;
  modelUsed: string;
}

function getSiteReferer(): string {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (siteUrl) return siteUrl;
  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl) return `https://${vercelUrl}`;
  return "http://localhost:3000";
}

export async function callLLM(systemPrompt: string, history: ChatMessage[]): Promise<LLMCallResult> {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    throw new LLMConfigurationError("OPENROUTER_API_KEY is not configured on the server.");
  }

  const formattedMessages = [
    { role: "system" as const, content: systemPrompt },
    ...history.map((msg) => ({
      role: msg.role === "aethelia" ? ("assistant" as const) : ("user" as const),
      content: msg.text,
    })),
  ];

  const startedAt = Date.now();
  let lastError = "No models attempted";

  for (const model of FREE_MODELS) {
    const elapsed = Date.now() - startedAt;
    const remainingBudget = TOTAL_ROUTER_BUDGET_MS - elapsed;
    if (remainingBudget <= 1_500) {
      lastError = "Total model fallback budget exceeded";
      break;
    }

    const controller = new AbortController();
    const timeoutMs = Math.min(PER_MODEL_TIMEOUT_MS, remainingBudget);
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      console.info(`[LLM Router] Attempting model: ${model}`);

      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": getSiteReferer(),
          "X-Title": "Aethelia",
        },
        body: JSON.stringify({
          model,
          messages: formattedMessages,
          temperature: 0.2,
        }),
      });

      if (!response.ok) {
        const errText = await response.text();
        if (response.status === 401 || response.status === 403) {
          throw new LLMConfigurationError(
            `OpenRouter authentication failed (status ${response.status}).`
          );
        }
        throw new Error(`Status ${response.status} - ${errText.slice(0, 300)}`);
      }

      const data = (await response.json()) as {
        model?: string;
        choices?: Array<{ message?: { content?: unknown } }>;
        usage?: { total_tokens?: number };
      };

      const rawContent = data?.choices?.[0]?.message?.content;
      if (typeof rawContent !== "string" || rawContent.trim().length === 0) {
        throw new Error(`Model ${model} returned an empty response.`);
      }

      const remainingRequests =
        response.headers.get("x-ratelimit-remaining-requests") || "Unlimited";
      const usage = typeof data?.usage?.total_tokens === "number" ? data.usage.total_tokens : 0;

      return {
        content: rawContent,
        usage,
        remainingRequests,
        modelUsed: typeof data?.model === "string" && data.model ? data.model : model,
      };
    } catch (error: unknown) {
      if (error instanceof LLMConfigurationError) {
        throw error;
      }
      const message =
        error instanceof Error
          ? error.name === "AbortError"
            ? `Timed out after ${timeoutMs}ms`
            : error.message
          : String(error);
      console.error(`[LLM Router] Model ${model} failed:`, message);
      lastError = message;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  throw new Error(`All free models failed. Last error: ${lastError}`);
}
