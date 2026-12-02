export type StackPreset = "auto" | "react-tailwind" | "nextjs-tailwind";

export interface TelemetryTraceItem {
  id: string;
  stage: "vision" | "router" | "parser" | "system";
  status: "running" | "success" | "warn" | "error";
  message: string;
  model?: string;
  durationMs?: number;
}

export interface SpecAuditResult {
  passedCount: number;
  totalCount: number;
  checks: Array<{
    id: string;
    label: string;
    passed: boolean;
    detail: string;
  }>;
}

// Defines a single message in the Studio UI
export interface ChatMessage {
  id: number;
  role: "user" | "aethelia";
  text: string;
  messageType?: "question" | "final_prompt";
  modelUsed?: string;
  usage?: number;
  elapsedMs?: number;
  imagePreviewUrl?: string; // Client-only lightweight preview thumbnail
  visualAudit?: string; // Cached Vision Observer output so follow-ups don't re-send images
  trace?: TelemetryTraceItem[];
  specAudit?: SpecAuditResult;
}

export interface SpecSession {
  id: string;
  title: string;
  updatedAt: number;
  stackPreset: StackPreset;
  tokens: number;
  messages: ChatMessage[];
}

export interface AetheliaResponse {
  type: "question" | "final_prompt";
  content: string;
  usage?: number;
  remainingRequests?: string;
  modelUsed?: string;
  elapsedMs?: number;
  visualAudit?: string;
  trace?: TelemetryTraceItem[];
  specAudit?: SpecAuditResult;
}
