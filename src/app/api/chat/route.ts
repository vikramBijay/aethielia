import { NextResponse } from "next/server";
import { callLLM, LLMConfigurationError } from "@/lib/llmRouter";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { AETHELIA_SYSTEM_PROMPT } from "@/lib/systemPrompt";
import { AetheliaResponse, ChatMessage, StackPreset } from "@/lib/types";

export const maxDuration = 60;

const MAX_MESSAGES_IN_PAYLOAD = 30;
const MAX_HISTORY_TO_LLM = 10;
const MAX_MESSAGE_LENGTH = 6_000;

const VALID_STACK_PRESETS: ReadonlySet<StackPreset> = new Set([
  "auto",
  "react-tailwind",
  "nextjs-tailwind",
]);

function isValidIncomingMessage(item: unknown): item is ChatMessage {
  if (!item || typeof item !== "object") return false;
  const candidate = item as Record<string, unknown>;
  const validRole = candidate.role === "user" || candidate.role === "aethelia";
  const validText =
    typeof candidate.text === "string" &&
    candidate.text.trim().length > 0 &&
    candidate.text.length <= MAX_MESSAGE_LENGTH;
  return validRole && validText;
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
        return {
          type: parsed.type,
          content: parsed.content.trim(),
        };
      }
    } catch {
      // Try next candidate
    }
  }

  return null;
}

function buildSystemPrompt(stackPreset: StackPreset, hasPriorTurn: boolean): string {
  let prompt = AETHELIA_SYSTEM_PROMPT;
  if (stackPreset === "nextjs-tailwind") {
    prompt += `\n\nACTIVE STACK CONTEXT (provided by user): Next.js (App Router, TypeScript .tsx) + Tailwind CSS. Do not ask about framework or styling system unless there is a conflict.`;
  } else if (stackPreset === "react-tailwind") {
    prompt += `\n\nACTIVE STACK CONTEXT (provided by user): React (TypeScript .tsx) + Tailwind CSS. Do not ask about framework or styling system unless there is a conflict.`;
  }
  if (hasPriorTurn) {
    prompt += `\n\nTURN-2 LOCK: You already asked a clarifying question earlier in this conversation. Unless the user's latest message is completely out of scope (non-frontend), you MUST NOT ask another question — output type: "final_prompt" now and state any remaining assumptions inline.`;
  }
  return prompt;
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
      { error: `Too many messages in session (max ${MAX_MESSAGES_IN_PAYLOAD}). Please start a new spec.` },
      { status: 400 }
    );
  }

  const validMessages: ChatMessage[] = [];
  for (const item of body.messages) {
    if (!isValidIncomingMessage(item)) {
      return NextResponse.json(
        { error: `Each message must have a valid role and non-empty text (<= ${MAX_MESSAGE_LENGTH} chars).` },
        { status: 400 }
      );
    }
    validMessages.push(item);
  }

  // Strip the initial decorative archive greeting (id === 0) and cap context window to save tokens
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

  const hasPriorTurn = trimmedHistory.some((msg) => msg.role === "aethelia");

  try {
    const llmResult = await callLLM(buildSystemPrompt(stackPreset, hasPriorTurn), trimmedHistory, {
      validateContent: (raw) => parseAetheliaResponse(raw) !== null,
    });
    const parsedData = parseAetheliaResponse(llmResult.content) ?? {
      type: "question" as const,
      content:
        "My translation circuits got malformed output from the upstream model. Can you rephrase or try again?",
    };

    return NextResponse.json({
      ...parsedData,
      usage: llmResult.usage,
      remainingRequests: llmResult.remainingRequests,
      modelUsed: llmResult.modelUsed,
    });
  } catch (error: unknown) {
    if (error instanceof LLMConfigurationError) {
      console.error("[API Config Error]", error.message);
      return NextResponse.json(
        { error: "AI service is not configured on the server." },
        { status: 503 }
      );
    }

    const message = error instanceof Error ? error.message : "Unknown upstream error";
    console.error("[API Error] Upstream LLM failure:", message);

    return NextResponse.json(
      {
        error: "All upstream AI models are temporarily busy or unavailable. Please try again in a moment.",
      },
      { status: 502 }
    );
  }
}
