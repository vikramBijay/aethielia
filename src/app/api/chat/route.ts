import { NextResponse } from "next/server";
import {
  analyzeScreenshot,
  callLLM,
  LLMConfigurationError,
  LLMQuotaError,
} from "@/lib/llmRouter";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { auditGeneratedSpec } from "@/lib/specAudit";
import { AETHELIA_SYSTEM_PROMPT } from "@/lib/systemPrompt";
import {
  AetheliaResponse,
  ChatMessage,
  SpecDomain,
  StackPreset,
  TelemetryTraceItem,
} from "@/lib/types";

export const maxDuration = 60;

const MAX_MESSAGES_IN_PAYLOAD = 30;
const MAX_HISTORY_TO_LLM = 10;
const MAX_MESSAGE_LENGTH = 6_000;
const MAX_IMAGE_DATA_URL_LENGTH = 650_000;
const IMAGE_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i;

const VALID_STACK_PRESETS: ReadonlySet<StackPreset> = new Set([
  "auto",
  "react-tailwind",
  "nextjs-tailwind",
  "node-api",
  "python-api",
  "sql-db",
]);

function isValidIncomingMessage(item: unknown): item is ChatMessage {
  if (!item || typeof item !== "object") return false;
  const candidate = item as Record<string, unknown>;
  const validRole = candidate.role === "user" || candidate.role === "aethelia";
  const validText =
    typeof candidate.text === "string" &&
    candidate.text.trim().length > 0 &&
    candidate.text.length <= MAX_MESSAGE_LENGTH;
  const validVisualAudit =
    candidate.visualAudit === undefined ||
    (typeof candidate.visualAudit === "string" && candidate.visualAudit.length <= 3_000);
  return validRole && validText && validVisualAudit;
}

function parseAetheliaResponse(rawContent: string): AetheliaResponse | null {
  let cleaned = rawContent.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  const fencedMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fencedMatch) {
    cleaned = fencedMatch[1].trim();
  }

  const candidates: string[] = [cleaned];
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(cleaned.slice(firstBrace, lastBrace + 1));
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as Record<string, unknown>;
      if (
        (parsed.type === "question" || parsed.type === "final_prompt") &&
        typeof parsed.content === "string" &&
        parsed.content.trim().length > 0
      ) {
        const domain: SpecDomain | undefined =
          parsed.domain === "frontend" ||
          parsed.domain === "backend" ||
          parsed.domain === "fullstack"
            ? parsed.domain
            : undefined;
        return {
          type: parsed.type,
          domain,
          content: parsed.content.trim(),
        };
      }
    } catch {
      // Try next candidate
    }
  }

  return null;
}

function buildSystemPrompt(
  stackPreset: StackPreset,
  hasPriorTurn: boolean,
  hasVisualContext: boolean
): string {
  let prompt = AETHELIA_SYSTEM_PROMPT;
  if (stackPreset === "nextjs-tailwind") {
    prompt += `\n\nACTIVE STACK CONTEXT (provided by user): Next.js (App Router, TypeScript .tsx) + Tailwind CSS. Do not ask about framework or styling system unless there is a conflict.`;
  } else if (stackPreset === "react-tailwind") {
    prompt += `\n\nACTIVE STACK CONTEXT (provided by user): React (TypeScript .tsx) + Tailwind CSS. Do not ask about framework or styling system unless there is a conflict.`;
  } else if (stackPreset === "node-api") {
    prompt += `\n\nACTIVE STACK CONTEXT (provided by user): Node.js + TypeScript backend API (Express / Next.js Route Handlers). Do not ask which backend language/runtime unless there is a conflict.`;
  } else if (stackPreset === "python-api") {
    prompt += `\n\nACTIVE STACK CONTEXT (provided by user): Python + FastAPI + Pydantic backend API. Do not ask which backend language/framework unless there is a conflict.`;
  } else if (stackPreset === "sql-db") {
    prompt += `\n\nACTIVE STACK CONTEXT (provided by user): PostgreSQL / SQL database schema, constraints, indexes, and queries. Focus on exact DDL, types, foreign keys, and transaction safety.`;
  }
  if (hasVisualContext) {
    prompt += `\n\nVISUAL CONTEXT AVAILABLE: The user message includes [ATTACHED SCREENSHOT VISUAL AUDIT] from our Vision Inspector. Use those observed layout, diagram, or error facts directly instead of guessing. Only ask clarifying questions if stack/behavior choices are still genuinely missing.`;
  }
  if (hasPriorTurn) {
    prompt += `\n\nTURN-2 LOCK: You already asked a clarifying question earlier in this conversation. Unless the user's latest message is completely out of scope (non-software), you MUST NOT ask another question — output type: "final_prompt" now and state any remaining assumptions inline.`;
  }
  return prompt;
}

function extractByokKey(req: Request): string | undefined {
  const raw = req.headers.get("x-openrouter-key")?.trim();
  if (!raw) return undefined;
  if (raw.length > 256 || /\s/.test(raw)) return undefined;
  return raw;
}

async function runPipeline(params: {
  trimmedHistory: ChatMessage[];
  stackPreset: StackPreset;
  imageDataUrl?: string;
  apiKeyOverride?: string;
  onTrace?: (item: TelemetryTraceItem) => void;
  onVisualAudit?: (audit: string) => void;
}): Promise<AetheliaResponse> {
  const startedAt = Date.now();
  const trace: TelemetryTraceItem[] = [];
  const emitTrace = (item: TelemetryTraceItem) => {
    const idx = trace.findIndex((t) => t.id === item.id);
    if (idx >= 0) {
      trace[idx] = item;
    } else {
      trace.push(item);
    }
    params.onTrace?.(item);
  };

  let totalUsage = 0;
  let capturedVisualAudit: string | undefined;
  const workingHistory = params.trimmedHistory.map((m) => ({ ...m }));

  // Step A: Vision Observer pass (only when a new screenshot is attached)
  if (params.imageDataUrl) {
    const latestUserIndex = [...workingHistory]
      .reverse()
      .findIndex((m) => m.role === "user");
    const targetIdx =
      latestUserIndex === -1 ? -1 : workingHistory.length - 1 - latestUserIndex;
    const userNote = targetIdx >= 0 ? workingHistory[targetIdx].text : "";

    try {
      const visionResult = await analyzeScreenshot(params.imageDataUrl, userNote, {
        apiKeyOverride: params.apiKeyOverride,
        onTrace: emitTrace,
      });
      totalUsage += visionResult.usage;
      capturedVisualAudit = visionResult.auditText;
      params.onVisualAudit?.(visionResult.auditText);
      if (targetIdx >= 0) {
        workingHistory[targetIdx].visualAudit = visionResult.auditText;
      }
    } catch (error: unknown) {
      if (error instanceof LLMConfigurationError || error instanceof LLMQuotaError) {
        throw error;
      }
      const msg = error instanceof Error ? error.message : "Vision unavailable";
      emitTrace({
        id: `vision-fallback-${Date.now()}`,
        stage: "vision",
        status: "warn",
        message: `Screenshot inspection skipped (${msg}); continuing with text analysis.`,
      });
    }
  }

  // Step B: Spec Architect Reasoner pass
  const hasPriorTurn = workingHistory.some((msg) => msg.role === "aethelia");
  const hasVisualContext = workingHistory.some((msg) => Boolean(msg.visualAudit));
  const systemPrompt = buildSystemPrompt(params.stackPreset, hasPriorTurn, hasVisualContext);

  const llmResult = await callLLM(systemPrompt, workingHistory, {
    apiKeyOverride: params.apiKeyOverride,
    validateContent: (raw) => parseAetheliaResponse(raw) !== null,
    onTrace: emitTrace,
  });

  totalUsage += llmResult.usage;

  const parsedData = parseAetheliaResponse(llmResult.content) ?? {
    type: "question" as const,
    content:
      "My translation circuits got malformed output from the upstream model. Can you rephrase or try again?",
  };

  const specAudit =
    parsedData.type === "final_prompt"
      ? auditGeneratedSpec(parsedData.content, {
          stackPreset: params.stackPreset,
          domain: parsedData.domain,
        })
      : undefined;

  return {
    ...parsedData,
    usage: totalUsage,
    remainingRequests: llmResult.remainingRequests,
    modelUsed: llmResult.modelUsed,
    elapsedMs: Date.now() - startedAt,
    visualAudit: capturedVisualAudit,
    trace,
    specAudit,
  };
}

export async function POST(req: Request) {
  const clientIp = getClientIp(req);
  const rateLimit = checkRateLimit(clientIp);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        error: `Rate limit exceeded. Try again in ${rateLimit.retryAfterSeconds}s.`,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(rateLimit.retryAfterSeconds),
        },
      }
    );
  }

  let body: Record<string, unknown>;
  try {
    const rawBody = await req.json();
    if (!rawBody || typeof rawBody !== "object") {
      return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
    }
    body = rawBody as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Malformed JSON request body." }, { status: 400 });
  }

  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return NextResponse.json({ error: "Missing or empty messages array." }, { status: 400 });
  }

  if (body.messages.length > MAX_MESSAGES_IN_PAYLOAD) {
    return NextResponse.json(
      {
        error: `Too many messages in session (max ${MAX_MESSAGES_IN_PAYLOAD}). Please start a new spec.`,
      },
      { status: 400 }
    );
  }

  const validMessages: ChatMessage[] = [];
  for (const item of body.messages) {
    if (!isValidIncomingMessage(item)) {
      return NextResponse.json(
        {
          error: `Each message must have a valid role and non-empty text (<= ${MAX_MESSAGE_LENGTH} chars).`,
        },
        { status: 400 }
      );
    }
    validMessages.push(item);
  }

  let imageDataUrl: string | undefined;
  if (body.imageDataUrl !== undefined) {
    if (
      typeof body.imageDataUrl !== "string" ||
      body.imageDataUrl.length > MAX_IMAGE_DATA_URL_LENGTH ||
      !IMAGE_DATA_URL_RE.test(body.imageDataUrl)
    ) {
      return NextResponse.json(
        { error: "Invalid or oversized screenshot image payload (max ~450KB PNG/JPG/WebP)." },
        { status: 400 }
      );
    }
    imageDataUrl = body.imageDataUrl;
  }

  const trimmedHistory = validMessages
    .filter((msg) => !(msg.id === 0 && msg.role === "aethelia"))
    .slice(-MAX_HISTORY_TO_LLM);

  if (!trimmedHistory.some((msg) => msg.role === "user")) {
    return NextResponse.json({ error: "At least one user message is required." }, { status: 400 });
  }

  const stackPreset: StackPreset =
    typeof body.stackPreset === "string" && VALID_STACK_PRESETS.has(body.stackPreset as StackPreset)
      ? (body.stackPreset as StackPreset)
      : "auto";

  const apiKeyOverride = extractByokKey(req);
  const wantStream = body.stream === true;

  if (!wantStream) {
    try {
      const result = await runPipeline({
        trimmedHistory,
        stackPreset,
        imageDataUrl,
        apiKeyOverride,
      });
      return NextResponse.json(result);
    } catch (error: unknown) {
      if (error instanceof LLMConfigurationError) {
        return NextResponse.json(
          { error: error.message, needsByok: true },
          { status: 503 }
        );
      }
      if (error instanceof LLMQuotaError) {
        return NextResponse.json(
          {
            error:
              "Daily free demo limit reached (50 req/day on shared OpenRouter key). Add your own free OpenRouter API key in Key Settings to continue.",
            needsByok: true,
          },
          { status: 429 }
        );
      }
      const message = error instanceof Error ? error.message : "Unknown upstream error";
      console.error("[API Error] Upstream LLM failure:", message);
      return NextResponse.json(
        {
          error:
            "All upstream AI models are temporarily busy or unavailable. Please try again in a moment.",
        },
        { status: 502 }
      );
    }
  }

  // Real-time SSE stream for the Studio UI
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const sendEvent = (event: string, data: unknown) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
        );
      };

      try {
        const result = await runPipeline({
          trimmedHistory,
          stackPreset,
          imageDataUrl,
          apiKeyOverride,
          onTrace: (item) => sendEvent("trace", item),
          onVisualAudit: (audit) => sendEvent("visual_audit", { audit }),
        });
        sendEvent("result", result);
      } catch (error: unknown) {
        if (error instanceof LLMConfigurationError) {
          sendEvent("error", {
            code: "CONFIG_ERROR",
            needsByok: true,
            message: error.message,
          });
        } else if (error instanceof LLMQuotaError) {
          sendEvent("error", {
            code: "QUOTA_EXHAUSTED",
            needsByok: true,
            message:
              "Daily free limit reached (50 req/day on this OpenRouter key). Click 'API key' at the top right to paste another free OpenRouter key and keep going.",
          });
        } else {
          const message = error instanceof Error ? error.message : "Unknown upstream error";
          console.error("[API Stream Error]", message);
          sendEvent("error", {
            code: "UPSTREAM_BUSY",
            needsByok: false,
            message:
              "All upstream AI models are temporarily busy or unavailable. Please try again in a moment.",
          });
        }
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
