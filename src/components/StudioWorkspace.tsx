"use client";

import { useState, useRef, useEffect } from "react";
import { prepareScreenshotFile } from "@/lib/imageUtils";
import {
  AetheliaResponse,
  ChatMessage,
  SpecSession,
  StackPreset,
  TelemetryTraceItem,
} from "@/lib/types";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  }
}

interface HealthSummary {
  configured: boolean;
  textModels: string[];
  visionModels: string[];
}

interface PendingImage {
  dataUrl: string;
  name: string;
  sizeKb: number;
  width: number;
  height: number;
}

const SESSIONS_STORAGE_KEY = "aethelia_studio_sessions_v1";
const BYOK_STORAGE_KEY = "aethelia_openrouter_byok";
const MAX_INPUT_CHARS = 6000;

const INITIAL_GREETING: ChatMessage = {
  id: 0,
  role: "aethelia",
  text: "Tell me what you want to build or fix (UI, API, or database), paste a screenshot, or pick an example below.",
};

const STACK_OPTIONS: Array<{ value: StackPreset; label: string }> = [
  { value: "auto", label: "Auto" },
  { value: "nextjs-tailwind", label: "Next.js" },
  { value: "react-tailwind", label: "React" },
  { value: "node-api", label: "Node API" },
  { value: "python-api", label: "FastAPI" },
  { value: "sql-db", label: "SQL" },
];

const DEMO_SCENARIOS: Array<{
  index: string;
  id: string;
  category: string;
  title: string;
  preset: StackPreset;
  prompt: string;
}> = [
  {
    index: "01",
    id: "hinglish-bug",
    category: "Asks first",
    title: "Messy Hinglish navbar bug",
    preset: "auto",
    prompt: "nav uper niche hai, logo skewed hai aur menu items chipke hue hain",
  },
  {
    index: "02",
    id: "contradiction",
    category: "Catches clashes",
    title: "Navbar with conflicting rules",
    preset: "react-tailwind",
    prompt:
      "Create a React Tailwind navbar where the logo is centered horizontally and also on the left with menu on the right, subtle border, hover turns white to a lighter shade, break at < 600px",
  },
  {
    index: "03",
    id: "backend-webhook",
    category: "Backend & DB",
    title: "Payment webhook & idempotent API",
    preset: "node-api",
    prompt:
      "Build a Node.js TypeScript POST /api/webhooks/payment endpoint that verifies signatures, stops duplicate webhook processing, updates order status + user credits in Postgres safely, and returns proper status codes.",
  },
  {
    index: "04",
    id: "datatable",
    category: "Complex UI",
    title: "Dashboard table with search & sorting",
    preset: "nextjs-tailwind",
    prompt:
      "Build a Next.js App Router TypeScript (.tsx) dashboard data table with Tailwind CSS: sticky header, sortable columns (name, status, updatedAt), client-side search input, row selection checkboxes with conditional bulk delete bar, loading skeleton state, empty state, keyboard focus states, and mobile stacked card view below md.",
  },
];

let idCounter = 0;
function nextMessageId(): number {
  idCounter += 1;
  return Date.now() * 1000 + (idCounter % 1000);
}

function nextSessionMeta(): { id: string; updatedAt: number } {
  const now = Date.now();
  idCounter += 1;
  return { id: `session-${now}-${idCounter}`, updatedAt: now };
}

function createEmptySession(id = "session-initial"): SpecSession {
  return {
    id,
    title: "New chat",
    updatedAt: 0,
    stackPreset: "auto",
    tokens: 0,
    messages: [INITIAL_GREETING],
  };
}

function loadInitialSessions(): { sessions: SpecSession[]; activeId: string; byokKey: string } {
  if (typeof window === "undefined") {
    const initial = createEmptySession();
    return { sessions: [initial], activeId: initial.id, byokKey: "" };
  }

  let byokKey = "";
  try {
    byokKey = window.localStorage.getItem(BYOK_STORAGE_KEY) || "";
  } catch {
    byokKey = "";
  }

  try {
    const raw = window.localStorage.getItem(SESSIONS_STORAGE_KEY);
    if (!raw) {
      const initial = createEmptySession("session-1");
      return { sessions: [initial], activeId: initial.id, byokKey };
    }
    const parsed = JSON.parse(raw) as { sessions?: unknown; activeId?: unknown };
    if (!Array.isArray(parsed.sessions) || parsed.sessions.length === 0) {
      const initial = createEmptySession("session-1");
      return { sessions: [initial], activeId: initial.id, byokKey };
    }
    const validSessions = parsed.sessions.filter(
      (s): s is SpecSession =>
        Boolean(s) &&
        typeof s === "object" &&
        typeof (s as SpecSession).id === "string" &&
        Array.isArray((s as SpecSession).messages) &&
        (s as SpecSession).messages.length > 0
    );
    if (validSessions.length === 0) {
      const initial = createEmptySession("session-1");
      return { sessions: [initial], activeId: initial.id, byokKey };
    }
    const activeId =
      typeof parsed.activeId === "string" &&
      validSessions.some((s) => s.id === parsed.activeId)
        ? parsed.activeId
        : validSessions[0].id;
    return { sessions: validSessions, activeId, byokKey };
  } catch {
    const initial = createEmptySession("session-1");
    return { sessions: [initial], activeId: initial.id, byokKey };
  }
}

function deriveSessionTitle(text: string): string {
  const clean = text.trim().replace(/\s+/g, " ");
  if (clean.length <= 32) return clean;
  return clean.slice(0, 32) + "...";
}

function formatMarkdownExport(msg: ChatMessage): string {
  const lines: string[] = ["# Aethelia Technical Specification", ""];
  if (msg.modelUsed) lines.push(`- **Model:** ${msg.modelUsed}`);
  if (msg.elapsedMs) lines.push(`- **Latency:** ${(msg.elapsedMs / 1000).toFixed(1)}s`);
  if (msg.usage) lines.push(`- **Tokens:** ${msg.usage}`);
  if (msg.specAudit) {
    lines.push(
      `- **Audit:** ${msg.specAudit.passedCount}/${msg.specAudit.totalCount} checks passed`
    );
  }
  lines.push("", "## Specification", "", msg.text, "");
  return lines.join("\n");
}

function renderInlineTokens(line: string, keyPrefix: string) {
  const parts = line.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={`${keyPrefix}-${idx}`}
          style={{
            backgroundColor: "var(--paper-alt)",
            color: "var(--cobalt)",
            padding: "1px 5px",
            borderRadius: "2px",
            fontSize: "0.9em",
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
          }}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={`${keyPrefix}-${idx}`} style={{ fontWeight: 600, color: "var(--ink)" }}>
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={`${keyPrefix}-${idx}`}>{part}</span>;
  });
}

function FormattedSpecBody({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);

  return (
    <div className="px-5 py-4 text-[13.5px] leading-relaxed space-y-2.5">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={`sp-${i}`} className="h-1" />;
        }

        const numberedMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
        if (numberedMatch) {
          return (
            <div key={`num-${i}`} className="flex items-baseline gap-3">
              <span
                className="text-xs font-medium tabular-nums flex-shrink-0 w-5"
                style={{ color: "var(--cobalt)" }}
              >
                {numberedMatch[1]}
              </span>
              <div className="flex-1 min-w-0 break-words">
                {renderInlineTokens(numberedMatch[2], `n-${i}`)}
              </div>
            </div>
          );
        }

        const bulletMatch = trimmed.match(/^[-*]\s+(.*)$/);
        if (bulletMatch) {
          return (
            <div key={`bul-${i}`} className="flex items-baseline gap-3 pl-1">
              <span className="text-xs flex-shrink-0" style={{ color: "var(--cobalt)" }}>
                —
              </span>
              <div className="flex-1 min-w-0 break-words">
                {renderInlineTokens(bulletMatch[1], `b-${i}`)}
              </div>
            </div>
          );
        }

        return (
          <p key={`p-${i}`} className="break-words" style={{ color: "var(--ink)" }}>
            {renderInlineTokens(trimmed, `p-${i}`)}
          </p>
        );
      })}
    </div>
  );
}

export default function StudioWorkspace({ onClose }: { onClose: () => void }) {
  const [bootState] = useState(() => loadInitialSessions());
  const [sessions, setSessions] = useState<SpecSession[]>(bootState.sessions);
  const [activeSessionId, setActiveSessionId] = useState<string>(bootState.activeId);
  const [byokKey, setByokKey] = useState<string>(bootState.byokKey);
  const [byokDraft, setByokDraft] = useState<string>(bootState.byokKey);
  const [showKeyPanel, setShowKeyPanel] = useState(false);
  const [showSidebarMobile, setShowSidebarMobile] = useState(false);

  const [input, setInput] = useState("");
  const [pendingImage, setPendingImage] = useState<PendingImage | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [liveTrace, setLiveTrace] = useState<TelemetryTraceItem[]>([]);
  const [liveVisualAudit, setLiveVisualAudit] = useState<string | null>(null);
  const [remainingRequests, setRemainingRequests] = useState<string>("—");
  const [health, setHealth] = useState<HealthSummary | null>(null);

  const [isListening, setIsListening] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<{ message: string; needsByok?: boolean } | null>(
    null
  );
  const [expandedTraces, setExpandedTraces] = useState<Record<number, boolean>>({});
  const [expandedVisuals, setExpandedVisuals] = useState<Record<number, boolean>>({});

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const activeSession = sessions.find((s) => s.id === activeSessionId) ?? sessions[0];

  useEffect(() => {
    try {
      window.localStorage.setItem(
        SESSIONS_STORAGE_KEY,
        JSON.stringify({ sessions, activeId: activeSessionId })
      );
    } catch {
      // Ignore storage errors
    }
  }, [sessions, activeSessionId]);

  useEffect(() => {
    try {
      if (byokKey.trim()) {
        window.localStorage.setItem(BYOK_STORAGE_KEY, byokKey.trim());
      } else {
        window.localStorage.removeItem(BYOK_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, [byokKey]);

  useEffect(() => {
    let active = true;
    fetch("/api/health")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: HealthSummary | null) => {
        if (active && data) setHealth(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeSession.messages, isStreaming, liveTrace]);

  useEffect(() => {
    inputRef.current?.focus();
  }, [activeSessionId]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && showKeyPanel) {
        setShowKeyPanel(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      recognitionRef.current?.stop();
    };
  }, [showKeyPanel]);

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.style.height = "auto";
      inputRef.current.style.height = Math.min(inputRef.current.scrollHeight, 120) + "px";
    }
  }, [input]);

  const updateActiveSession = (updater: (session: SpecSession) => SpecSession) => {
    setSessions((prev) => prev.map((s) => (s.id === activeSession.id ? updater(s) : s)));
  };

  const createNewSession = () => {
    if (isStreaming) return;
    const meta = nextSessionMeta();
    const newSession: SpecSession = {
      id: meta.id,
      title: "New chat",
      updatedAt: meta.updatedAt,
      stackPreset: activeSession.stackPreset,
      tokens: 0,
      messages: [INITIAL_GREETING],
    };
    setSessions((prev) => [newSession, ...prev].slice(0, 20));
    setActiveSessionId(newSession.id);
    setErrorBanner(null);
    setPendingImage(null);
    setInput("");
    setShowSidebarMobile(false);
  };

  const deleteSession = (id: string) => {
    if (isStreaming) return;
    setSessions((prev) => {
      const remaining = prev.filter((s) => s.id !== id);
      if (remaining.length === 0) {
        const fresh = createEmptySession(nextSessionMeta().id);
        setActiveSessionId(fresh.id);
        return [fresh];
      }
      if (id === activeSessionId) {
        setActiveSessionId(remaining[0].id);
      }
      return remaining;
    });
  };

  const attachScreenshot = async (file: File) => {
    try {
      setErrorBanner(null);
      const prepared = await prepareScreenshotFile(file);
      setPendingImage({
        dataUrl: prepared.dataUrl,
        name: file.name || "screenshot.jpg",
        sizeKb: prepared.sizeKb,
        width: prepared.width,
        height: prepared.height,
      });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : "Could not attach image.";
      setErrorBanner({ message: msg });
    }
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith("image/")) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          await attachScreenshot(file);
          return;
        }
      }
    }
  };

  const sendMessage = async (overridePrompt?: string, overridePreset?: StackPreset) => {
    const rawText = (overridePrompt ?? input).trim();
    if ((!rawText && !pendingImage) || isStreaming) return;

    const textToSend =
      rawText || "Inspect this UI screenshot, identify layout defects, and write the fix specification.";
    const chosenPreset = overridePreset ?? activeSession.stackPreset;
    const attachedImage = pendingImage;

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
    }

    setErrorBanner(null);
    setLiveTrace([]);
    setLiveVisualAudit(null);

    const msgId = nextMessageId();
    const userMsg: ChatMessage = {
      id: msgId,
      role: "user",
      text: textToSend,
      imagePreviewUrl: attachedImage?.dataUrl,
    };

    const nextMessages = [...activeSession.messages, userMsg];
    const isFirstUserMsg = !activeSession.messages.some((m) => m.role === "user");
    const sentMeta = nextSessionMeta();

    updateActiveSession((s) => ({
      ...s,
      title: isFirstUserMsg ? deriveSessionTitle(textToSend) : s.title,
      updatedAt: sentMeta.updatedAt,
      stackPreset: chosenPreset,
      messages: nextMessages,
    }));

    if (!overridePrompt) setInput("");
    setPendingImage(null);
    setIsStreaming(true);

    const sanitizedMessages = nextMessages.map((m) => ({
      id: m.id,
      role: m.role,
      text: m.text,
      messageType: m.messageType,
      visualAudit: m.visualAudit,
    }));

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (byokKey.trim()) {
        headers["x-openrouter-key"] = byokKey.trim();
      }

      const response = await fetch("/api/chat", {
        method: "POST",
        headers,
        body: JSON.stringify({
          messages: sanitizedMessages,
          stackPreset: chosenPreset,
          imageDataUrl: attachedImage?.dataUrl,
          stream: true,
        }),
      });

      const contentType = response.headers.get("content-type") || "";

      if (!response.ok || !contentType.includes("text/event-stream")) {
        const errPayload = (await response.json().catch(() => ({}))) as {
          error?: string;
          needsByok?: boolean;
        };
        setErrorBanner({
          message: errPayload.error || `Request failed (${response.status}).`,
          needsByok: errPayload.needsByok,
        });
        return;
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error("Stream reader unavailable.");

      const decoder = new TextDecoder();
      let buffer = "";
      let finalResult: AetheliaResponse | null = null;
      let streamError: { message: string; needsByok?: boolean } | null = null;

      const processBlock = (block: string) => {
        const lines = block.split("\n");
        let eventName = "message";
        const dataLines: string[] = [];
        for (const line of lines) {
          if (line.startsWith("event:")) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith("data:")) {
            dataLines.push(line.slice(5).trim());
          }
        }
        if (dataLines.length === 0) return;
        try {
          const parsed = JSON.parse(dataLines.join("\n"));
          if (eventName === "trace") {
            const item = parsed as TelemetryTraceItem;
            setLiveTrace((prev) => {
              const idx = prev.findIndex((t) => t.id === item.id);
              if (idx >= 0) {
                const copy = [...prev];
                copy[idx] = item;
                return copy;
              }
              return [...prev, item];
            });
          } else if (eventName === "visual_audit") {
            setLiveVisualAudit((parsed as { audit: string }).audit);
          } else if (eventName === "result") {
            finalResult = parsed as AetheliaResponse;
          } else if (eventName === "error") {
            streamError = parsed as { message: string; needsByok?: boolean };
          }
        } catch {
          // Ignore malformed chunk
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (value) {
          buffer += decoder.decode(value, { stream: true });
          const parts = buffer.split("\n\n");
          buffer = parts.pop() || "";
          for (const part of parts) {
            if (part.trim()) processBlock(part);
          }
        }
        if (done) break;
      }
      if (buffer.trim()) processBlock(buffer);

      if (streamError) {
        const err = streamError as { message: string; needsByok?: boolean };
        setErrorBanner({ message: err.message, needsByok: err.needsByok });
        return;
      }

      if (!finalResult) throw new Error("Stream ended without a final response.");

      const resData = finalResult as AetheliaResponse;
      if (resData.remainingRequests && resData.remainingRequests !== "Unknown") {
        setRemainingRequests(resData.remainingRequests);
      }

      const assistantMsg: ChatMessage = {
        id: nextMessageId(),
        role: "aethelia",
        text: resData.content,
        messageType: resData.type,
        modelUsed: resData.modelUsed,
        usage: resData.usage,
        elapsedMs: resData.elapsedMs,
        visualAudit: resData.visualAudit,
        trace: resData.trace,
        specAudit: resData.specAudit,
      };

      const doneMeta = nextSessionMeta();
      updateActiveSession((s) => ({
        ...s,
        updatedAt: doneMeta.updatedAt,
        tokens: s.tokens + (resData.usage || 0),
        messages: s.messages
          .map((m) =>
            m.id === msgId && resData.visualAudit ? { ...m, visualAudit: resData.visualAudit } : m
          )
          .concat(assistantMsg),
      }));
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : "Network error while contacting Aethelia.";
      setErrorBanner({ message: msg });
    } finally {
      setIsStreaming(false);
    }
  };

  const toggleListen = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setErrorBanner({ message: "Voice typing is not supported in this browser." });
      return;
    }

    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-US";
    recognition.onstart = () => setIsListening(true);
    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      let transcript = "";
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      setInput(transcript);
    };
    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);
    recognition.start();
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setErrorBanner({ message: "Clipboard copy blocked by browser permissions." });
    }
  };

  const downloadSpecMarkdown = (msg: ChatMessage) => {
    const md = formatMarkdownExport(msg);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `aethelia-spec-${msg.id}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const saveByokKey = () => {
    setByokKey(byokDraft.trim());
    setShowKeyPanel(false);
    setErrorBanner(null);
  };

  const showStarters = activeSession.messages.length === 1 && !isStreaming;
  const canSend = (input.trim().length > 0 || Boolean(pendingImage)) && !isStreaming;

  return (
    <div
      className="seq-plate h-screen w-full flex overflow-hidden"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={async (e) => {
        e.preventDefault();
        setIsDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (file) await attachScreenshot(file);
      }}
      style={{
        backgroundColor: "var(--paper)",
        color: "var(--ink)",
        outline: isDragging ? "2px solid var(--cobalt)" : "none",
        outlineOffset: "-2px",
      }}
    >
      <div className="flex w-full h-full overflow-hidden">
        {/* Left Index Rail */}
        <aside
          className={`${showSidebarMobile ? "flex fixed inset-y-0 left-0 z-30 w-64 shadow-xl" : "hidden md:flex w-64"} flex-col flex-shrink-0`}
          style={{
            backgroundColor: "var(--paper-alt)",
            borderRight: "1px solid var(--rule)",
          }}
        >
          <div
            className="flex items-center justify-between px-5 py-4"
            style={{ borderBottom: "1px solid var(--rule)" }}
          >
            <span className="text-xs font-medium uppercase tracking-wider" style={{ color: "var(--ink-muted)" }}>
              Chats
            </span>
            <button
              type="button"
              onClick={createNewSession}
              disabled={isStreaming}
              className="text-xs font-medium underline underline-offset-4 cursor-pointer transition-opacity hover:opacity-70"
              style={{ color: "var(--cobalt)" }}
            >
              + New chat
            </button>
          </div>

          <div className="flex-1 overflow-y-auto py-2">
            {sessions.map((s) => {
              const active = s.id === activeSession.id;
              return (
                <div
                  key={s.id}
                  className="group flex items-center justify-between gap-2 px-5 py-2.5 cursor-pointer transition-colors"
                  onClick={() => {
                    if (isStreaming) return;
                    setActiveSessionId(s.id);
                    setShowSidebarMobile(false);
                    setErrorBanner(null);
                  }}
                  style={{
                    borderLeft: active ? "2px solid var(--cobalt)" : "2px solid transparent",
                    backgroundColor: active ? "rgba(18, 20, 29, 0.04)" : "transparent",
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium truncate" style={{ color: "var(--ink)" }}>
                      {s.title}
                    </div>
                    <div className="text-[11px] tabular-nums mt-0.5" style={{ color: "var(--ink-muted)" }}>
                      {s.messages.length - 1} turns · {s.tokens} tok
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete ${s.title}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteSession(s.id);
                    }}
                    className="opacity-40 hover:opacity-100 text-sm px-1 cursor-pointer"
                    style={{ color: "var(--ink)" }}
                  >
                    ×
                  </button>
                </div>
              );
            })}
          </div>

          <div
            className="px-5 py-4 text-[11px] space-y-1"
            style={{
              borderTop: "1px solid var(--rule)",
              color: "var(--ink-muted)",
            }}
          >
            <div className="flex items-center justify-between">
              <span>Router</span>
              <span
                className="font-medium"
                style={{ color: byokKey || health?.configured ? "var(--cobalt)" : "var(--rose)" }}
              >
                {byokKey ? "BYOK active" : health?.configured ? "Ready" : "Missing key"}
              </span>
            </div>
            <div className="tabular-nums">
              {health?.visionModels?.length ?? 5} vision · {health?.textModels?.length ?? 7} text models
            </div>
          </div>
        </aside>

        {/* Main Studio Canvas */}
        <div className="flex flex-col flex-1 min-w-0 relative overflow-hidden">
          {/* Quiet Botanical Watermark (visible during active chats) */}
          {!showStarters && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src="/rose.png"
              alt=""
              aria-hidden="true"
              className="pointer-events-none select-none absolute bottom-20 right-8 hidden lg:block"
              style={{
                height: "240px",
                width: "auto",
                objectFit: "contain",
                opacity: 0.06,
              }}
            />
          )}
          {/* Header */}
          <header
            className="flex items-center justify-between px-5 sm:px-8 py-3.5 flex-shrink-0 gap-3"
            style={{ borderBottom: "1px solid var(--rule)" }}
          >
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                aria-label="Toggle chats list"
                onClick={() => setShowSidebarMobile((v) => !v)}
                className="md:hidden px-2 py-1 text-xs cursor-pointer"
                style={{ border: "1px solid var(--rule)", borderRadius: "2px" }}
              >
                Chats
              </button>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/rose.png"
                alt=""
                aria-hidden="true"
                style={{ height: "22px", width: "auto", objectFit: "contain" }}
              />
              <span className="font-editorial text-2xl font-normal tracking-wide">
                Aethelia
              </span>
              <span className="text-xs hidden sm:inline" style={{ color: "var(--ink-muted)" }}>
                / Workspace
              </span>
            </div>

            <div className="flex items-center gap-4 text-xs">
              <span
                className="hidden sm:inline tabular-nums"
                style={{ color: "var(--ink-muted)" }}
                title="Tokens used in this thread"
              >
                {activeSession.tokens} tok
              </span>
              <span
                className="hidden sm:inline tabular-nums"
                style={{ color: "var(--ink-muted)" }}
                title="Upstream free requests remaining"
              >
                Quota: {remainingRequests}
              </span>

              <button
                type="button"
                onClick={() => {
                  setByokDraft(byokKey);
                  setShowKeyPanel((v) => !v);
                }}
                className="underline underline-offset-4 cursor-pointer transition-opacity hover:opacity-70"
                style={{ color: byokKey ? "var(--cobalt)" : "var(--ink)" }}
              >
                {byokKey ? "API key set" : "API key"}
              </button>

              <button
                type="button"
                onClick={createNewSession}
                disabled={isStreaming}
                className="md:hidden underline underline-offset-4 cursor-pointer"
                style={{ color: "var(--cobalt)" }}
              >
                New
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="Back to cover page"
                className="text-xs underline underline-offset-4 cursor-pointer transition-opacity hover:opacity-70"
                style={{ color: "var(--ink-muted)" }}
              >
                ← Back
              </button>
            </div>
          </header>

          {/* Stack Bar */}
          <div
            className="flex items-center justify-between px-5 sm:px-8 py-2.5 flex-shrink-0 gap-3 flex-wrap text-xs"
            style={{
              borderBottom: "1px solid var(--rule)",
              backgroundColor: "rgba(18, 20, 29, 0.02)",
            }}
          >
            <div className="flex items-center gap-4">
              <span style={{ color: "var(--ink-muted)" }}>Stack</span>
              {STACK_OPTIONS.map((opt) => {
                const active = activeSession.stackPreset === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() =>
                      updateActiveSession((s) => ({ ...s, stackPreset: opt.value }))
                    }
                    className="pb-0.5 cursor-pointer transition-colors"
                    style={{
                      color: active ? "var(--ink)" : "var(--ink-muted)",
                      fontWeight: active ? 600 : 400,
                      borderBottom: active ? "1.5px solid var(--cobalt)" : "1.5px solid transparent",
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <span className="hidden sm:inline text-[11px]" style={{ color: "var(--ink-muted)" }}>
              Paste screenshot (Ctrl+V) or attach PNG/JPG
            </span>
          </div>

          {/* BYOK Key Drawer */}
          {showKeyPanel && (
            <div
              className="px-5 sm:px-8 py-4 flex-shrink-0"
              style={{
                backgroundColor: "var(--paper-alt)",
                borderBottom: "1px solid var(--rule)",
              }}
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold">
                  Personal OpenRouter Key (Stored Only in Browser)
                </span>
                <button
                  type="button"
                  onClick={() => setShowKeyPanel(false)}
                  className="text-sm cursor-pointer"
                >
                  ×
                </button>
              </div>
              <p className="text-xs mb-3" style={{ color: "var(--ink-muted)" }}>
                Shared free demos share OpenRouter&apos;s 50 req/day limit. Paste your own key from{" "}
                <a
                  href="https://openrouter.ai/keys"
                  target="_blank"
                  rel="noreferrer"
                  className="underline"
                  style={{ color: "var(--cobalt)" }}
                >
                  openrouter.ai/keys
                </a>{" "}
                if the demo quota is exhausted.
              </p>
              <div className="flex gap-2 flex-wrap">
                <input
                  type="password"
                  value={byokDraft}
                  onChange={(e) => setByokDraft(e.target.value)}
                  placeholder="sk-or-v1-..."
                  className="flex-1 min-w-[220px] px-3 py-1.5 text-xs outline-none"
                  style={{
                    backgroundColor: "#ffffff",
                    border: "1px solid var(--rule)",
                    borderRadius: "2px",
                  }}
                />
                <button
                  type="button"
                  onClick={saveByokKey}
                  className="px-4 py-1.5 text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: "var(--ink)",
                    color: "#ffffff",
                    borderRadius: "2px",
                  }}
                >
                  Save
                </button>
                {byokKey && (
                  <button
                    type="button"
                    onClick={() => {
                      setByokDraft("");
                      setByokKey("");
                      setShowKeyPanel(false);
                    }}
                    className="px-3 py-1.5 text-xs cursor-pointer"
                    style={{
                      border: "1px solid var(--rule)",
                      color: "var(--rose)",
                      borderRadius: "2px",
                    }}
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Conversation Stream */}
          <div className="flex-1 overflow-y-auto px-5 sm:px-10 py-6 flex flex-col">
            {showStarters ? (
              <div className="my-auto max-w-5xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 items-center gap-10 py-4">
                {/* Left Column: Editorial Prompt & Examples */}
                <div className="lg:col-span-7 space-y-6">
                  <div>
                    <p
                      className="text-[11px] uppercase tracking-widest mb-2"
                      style={{ color: "var(--cobalt)" }}
                    >
                      New Prompt
                    </p>
                    <h2
                      className="font-editorial italic font-normal leading-snug"
                      style={{
                        fontSize: "clamp(28px, 3vw, 38px)",
                        color: "var(--ink)",
                      }}
                    >
                      Tell me what you want to build or fix.
                    </h2>
                    <p className="text-sm mt-2 max-w-lg" style={{ color: "var(--ink-muted)" }}>
                      Paste a UI or diagram screenshot, explain a frontend or backend task in plain
                      words, or pick an example below.
                    </p>
                  </div>

                  <div>
                    <p
                      className="text-[11px] uppercase tracking-wider mb-2"
                      style={{ color: "var(--ink-muted)" }}
                    >
                      Try an example
                    </p>
                    <div style={{ borderTop: "1px solid var(--rule)" }}>
                      {DEMO_SCENARIOS.map((demo) => (
                        <button
                          key={demo.id}
                          type="button"
                          onClick={() => sendMessage(demo.prompt, demo.preset)}
                          className="w-full text-left py-3.5 px-1 flex items-baseline justify-between gap-4 group cursor-pointer transition-colors hover:bg-black/[0.02]"
                          style={{ borderBottom: "1px solid var(--rule)" }}
                        >
                          <div className="flex items-baseline gap-4 min-w-0">
                            <span
                              className="text-xs tabular-nums flex-shrink-0"
                              style={{ color: "var(--cobalt)" }}
                            >
                              {demo.index}
                            </span>
                            <div className="min-w-0">
                              <div className="text-sm font-medium" style={{ color: "var(--ink)" }}>
                                {demo.title}
                              </div>
                              <div
                                className="text-xs truncate mt-0.5"
                                style={{ color: "var(--ink-muted)" }}
                              >
                                {demo.category} — {demo.prompt}
                              </div>
                            </div>
                          </div>
                          <span
                            className="text-xs flex-shrink-0 transition-transform group-hover:translate-x-1"
                            style={{ color: "var(--cobalt)" }}
                          >
                            →
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Right Column: Botanical Rose Study */}
                <div className="lg:col-span-5 hidden lg:flex flex-col items-center justify-center select-none">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/rose.png"
                    alt="Aethelia rose botanical illustration"
                    className="transition-opacity duration-700"
                    style={{
                      maxHeight: "340px",
                      width: "auto",
                      objectFit: "contain",
                      opacity: 0.92,
                    }}
                  />
                  <span
                    className="mt-3 text-[11px] tracking-wide"
                    style={{ color: "var(--ink-muted)" }}
                  >
                    Paste a screenshot or describe a UI / API task
                  </span>
                </div>
              </div>
            ) : (
            <div className="max-w-4xl mx-auto w-full space-y-6">
              {activeSession.messages.map((msg) => (
              <div
                key={msg.id}
                className="flex flex-col"
                style={{ alignItems: msg.role === "user" ? "flex-end" : "flex-start" }}
              >
                {/* Telemetry Line */}
                {msg.role === "aethelia" && msg.trace && msg.trace.length > 0 && (
                  <div className="mb-1.5 max-w-[95%]">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedTraces((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))
                      }
                      className="text-[11px] tabular-nums cursor-pointer hover:underline"
                      style={{ color: "var(--ink-muted)" }}
                    >
                      {msg.modelUsed || "routed"} ·{" "}
                      {msg.elapsedMs ? `${(msg.elapsedMs / 1000).toFixed(1)}s` : "done"} ·{" "}
                      {msg.usage || 0} tok · {expandedTraces[msg.id] ? "Hide trace" : "Trace"}
                    </button>

                    {expandedTraces[msg.id] && (
                      <div
                        className="mt-1.5 pl-3 py-1 space-y-1 text-[11px]"
                        style={{
                          borderLeft: "1px solid var(--rule)",
                          color: "var(--ink-muted)",
                        }}
                      >
                        {msg.trace.map((item) => (
                          <div key={item.id}>
                            <span
                              className="font-medium mr-2"
                              style={{
                                color:
                                  item.status === "success"
                                    ? "var(--cobalt)"
                                    : item.status === "warn"
                                      ? "var(--ink)"
                                      : "var(--rose)",
                              }}
                            >
                              [{item.status.toUpperCase()}]
                            </span>
                            <span>{item.message}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Visual Audit Note */}
                {msg.role === "aethelia" && msg.visualAudit && (
                  <div className="mb-2.5 w-full max-w-2xl">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedVisuals((prev) => ({
                          ...prev,
                          [msg.id]: !prev[msg.id],
                        }))
                      }
                      className="text-[11px] font-medium underline underline-offset-4 cursor-pointer"
                      style={{ color: "var(--cobalt)" }}
                    >
                      {expandedVisuals[msg.id] ? "Hide visual audit" : "View visual inspection"}
                    </button>
                    {expandedVisuals[msg.id] && (
                      <div
                        className="mt-2 pl-4 py-1 text-xs whitespace-pre-wrap leading-relaxed"
                        style={{
                          borderLeft: "2px solid var(--cobalt)",
                          color: "var(--ink-muted)",
                        }}
                      >
                        {msg.visualAudit}
                      </div>
                    )}
                  </div>
                )}

                {/* Uploaded Screenshot */}
                {msg.role === "user" && msg.imagePreviewUrl && (
                  <div className="mb-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={msg.imagePreviewUrl}
                      alt="Uploaded UI screenshot"
                      className="max-h-48 object-contain"
                      style={{ border: "1px solid var(--rule)", borderRadius: "2px" }}
                    />
                  </div>
                )}

                {/* Final Specification Blueprint Sheet OR Editorial Dialogue */}
                {msg.role === "aethelia" && msg.messageType === "final_prompt" ? (
                  <article
                    className="w-full max-w-3xl"
                    style={{
                      backgroundColor: "#ffffff",
                      border: "1px solid var(--rule)",
                      borderLeft: "3px solid var(--cobalt)",
                      borderRadius: "2px",
                    }}
                  >
                    <div
                      className="px-5 py-3 flex items-center justify-between flex-wrap gap-2"
                      style={{ borderBottom: "1px solid var(--rule)" }}
                    >
                      <span className="text-xs font-semibold uppercase tracking-wider">
                        Ready Prompt
                        {msg.specAudit?.domain ? ` · ${msg.specAudit.domain}` : ""}
                      </span>
                      {msg.specAudit && (
                        <span
                          className="text-xs tabular-nums font-medium"
                          style={{
                            color:
                              msg.specAudit.passedCount === msg.specAudit.totalCount
                                ? "var(--cobalt)"
                                : "var(--rose)",
                          }}
                        >
                          {msg.specAudit.passedCount}/{msg.specAudit.totalCount} checks passed
                        </span>
                      )}
                    </div>

                    {msg.specAudit && (
                      <div
                        className="px-5 py-2 text-[11px] flex flex-wrap gap-x-4 gap-y-1"
                        style={{
                          borderBottom: "1px solid var(--rule)",
                          color: "var(--ink-muted)",
                        }}
                      >
                        {msg.specAudit.checks.map((check) => (
                          <span key={check.id} title={check.detail}>
                            <span
                              style={{
                                color: check.passed ? "var(--cobalt)" : "var(--rose)",
                              }}
                            >
                              {check.passed ? "✓" : "!"}
                            </span>{" "}
                            {check.label}
                          </span>
                        ))}
                      </div>
                    )}

                    <FormattedSpecBody text={msg.text} />

                    <div
                      className="px-5 py-2.5 flex items-center gap-5 text-xs"
                      style={{
                        borderTop: "1px solid var(--rule)",
                        backgroundColor: "rgba(18, 20, 29, 0.02)",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => copyText(`raw-${msg.id}`, msg.text)}
                        className="font-medium cursor-pointer hover:underline"
                        style={{ color: "var(--cobalt)" }}
                      >
                        {copiedKey === `raw-${msg.id}` ? "Copied prompt" : "Copy prompt"}
                      </button>
                      <button
                        type="button"
                        onClick={() => copyText(`md-${msg.id}`, formatMarkdownExport(msg))}
                        className="cursor-pointer hover:underline"
                        style={{ color: "var(--ink-muted)" }}
                      >
                        {copiedKey === `md-${msg.id}` ? "Copied markdown" : "Copy markdown"}
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadSpecMarkdown(msg)}
                        className="cursor-pointer hover:underline"
                        style={{ color: "var(--ink-muted)" }}
                      >
                        Export .md
                      </button>
                    </div>
                  </article>
                ) : msg.role === "user" ? (
                  <div
                    className="px-4 py-2.5 text-sm leading-relaxed max-w-[80%]"
                    style={{
                      backgroundColor: "var(--paper-alt)",
                      border: "1px solid var(--rule)",
                      borderRadius: "2px",
                      whiteSpace: "pre-wrap",
                      overflowWrap: "anywhere",
                    }}
                  >
                    {msg.text}
                  </div>
                ) : (
                  <div className="max-w-2xl">
                    <div
                      className="font-editorial italic text-xl leading-relaxed whitespace-pre-wrap"
                      style={{
                        color: "var(--ink)",
                        overflowWrap: "anywhere",
                      }}
                    >
                      {msg.text}
                    </div>
                    {msg.id !== 0 && (
                      <button
                        type="button"
                        onClick={() => copyText(`msg-${msg.id}`, msg.text)}
                        className="mt-1.5 text-[11px] cursor-pointer hover:underline"
                        style={{ color: "var(--ink-muted)" }}
                      >
                        {copiedKey === `msg-${msg.id}` ? "Copied" : "Copy"}
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}

            {/* Live Pipeline Status */}
            {isStreaming && (
              <div
                className="pl-4 py-1 max-w-xl space-y-1 text-xs"
                style={{ borderLeft: "2px solid var(--cobalt)" }}
              >
                <div className="font-medium" style={{ color: "var(--ink)" }}>
                  Working on your request
                </div>
                {liveTrace.length === 0 && (
                  <div style={{ color: "var(--ink-muted)" }}>Initializing request...</div>
                )}
                {liveTrace.map((t) => (
                  <div key={t.id} style={{ color: "var(--ink-muted)" }}>
                    <span
                      className="mr-2 font-medium"
                      style={{
                        color:
                          t.status === "success"
                            ? "var(--cobalt)"
                            : t.status === "error"
                              ? "var(--rose)"
                              : "var(--ink)",
                      }}
                    >
                      {t.status === "running"
                        ? "..."
                        : t.status === "success"
                          ? "OK"
                          : t.status === "warn"
                            ? "RETRY"
                            : "ERR"}
                    </span>
                    <span>{t.message}</span>
                  </div>
                ))}
                {liveVisualAudit && (
                  <div style={{ color: "var(--cobalt)" }}>
                    Visual audit captured — synthesizing spec...
                  </div>
                )}
              </div>
            )}

              <div ref={bottomRef} />
            </div>
            )}
          </div>

          {/* Composer */}
          <div
            className="px-5 sm:px-10 py-4 flex-shrink-0"
            style={{ borderTop: "1px solid var(--rule)" }}
          >
            <div className="max-w-4xl mx-auto w-full">
              {errorBanner && (
                <div
                  role="alert"
                  className="mb-3 px-4 py-2.5 flex items-center justify-between gap-3 flex-wrap text-xs"
                  style={{
                    backgroundColor: "rgba(181, 35, 48, 0.06)",
                    border: "1px solid rgba(181, 35, 48, 0.35)",
                    borderRadius: "2px",
                    color: "var(--rose)",
                  }}
                >
                  <span className="flex-1 min-w-[200px]">{errorBanner.message}</span>
                  <div className="flex items-center gap-3">
                    {errorBanner.needsByok && (
                      <button
                        type="button"
                        onClick={() => {
                          setByokDraft(byokKey);
                          setShowKeyPanel(true);
                        }}
                        className="underline font-medium cursor-pointer"
                        style={{ color: "var(--cobalt)" }}
                      >
                        Add OpenRouter key →
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setErrorBanner(null)}
                      className="text-sm cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                </div>
              )}

              {pendingImage && (
              <div
                className="mb-2.5 inline-flex items-center gap-3 px-3 py-1.5"
                style={{
                  backgroundColor: "#ffffff",
                  border: "1px solid var(--rule)",
                  borderRadius: "2px",
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={pendingImage.dataUrl}
                  alt="Screenshot preview"
                  className="w-8 h-8 object-cover"
                />
                <div className="text-[11px]">
                  <div className="max-w-[180px] truncate font-medium">{pendingImage.name}</div>
                  <div className="tabular-nums" style={{ color: "var(--ink-muted)" }}>
                    {pendingImage.width}×{pendingImage.height} · {pendingImage.sizeKb} KB
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Remove screenshot"
                  onClick={() => setPendingImage(null)}
                  className="text-sm cursor-pointer pl-1"
                >
                  ×
                </button>
              </div>
            )}

            <div
              className="flex items-end gap-2 px-3 py-2"
              style={{
                backgroundColor: "#ffffff",
                border: "1px solid rgba(18, 20, 29, 0.22)",
                borderRadius: "2px",
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) await attachScreenshot(file);
                }}
              />

              <button
                type="button"
                aria-label="Attach UI screenshot"
                title="Attach screenshot (PNG/JPG/WebP)"
                onClick={() => fileInputRef.current?.click()}
                disabled={isStreaming}
                className="p-1.5 cursor-pointer flex-shrink-0 transition-opacity hover:opacity-60"
                style={{ color: "var(--ink-muted)" }}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
                  <circle cx="8.5" cy="8.5" r="1.5"></circle>
                  <polyline points="21 15 16 10 5 21"></polyline>
                </svg>
              </button>

              <textarea
                ref={inputRef}
                value={input}
                rows={1}
                maxLength={MAX_INPUT_CHARS}
                onPaste={handlePaste}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
                placeholder={
                  isListening
                    ? "Listening..."
                    : "Describe a UI component, backend API, DB schema, or paste a screenshot (Ctrl+V)..."
                }
                style={{
                  flex: 1,
                  background: "transparent",
                  border: "none",
                  outline: "none",
                  color: "var(--ink)",
                  fontSize: "14px",
                  minWidth: 0,
                  resize: "none",
                  overflowY: "auto",
                  scrollbarWidth: "none",
                  padding: "4px 0",
                  lineHeight: "1.45",
                }}
              />

              <button
                type="button"
                onClick={toggleListen}
                aria-label={isListening ? "Stop voice typing" : "Start voice typing"}
                title="Voice typing"
                className="p-1.5 cursor-pointer flex-shrink-0"
                style={{ color: isListening ? "var(--rose)" : "var(--ink-muted)" }}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path>
                  <path d="M19 10v2a7 7 0 0 1-14 0v-2"></path>
                  <line x1="12" y1="19" x2="12" y2="23"></line>
                  <line x1="8" y1="23" x2="16" y2="23"></line>
                </svg>
              </button>

              <button
                type="button"
                onClick={() => sendMessage()}
                disabled={!canSend}
                className="px-4 py-1.5 text-xs font-medium flex-shrink-0 transition-colors"
                style={{
                  backgroundColor: canSend ? "var(--ink)" : "rgba(18, 20, 29, 0.12)",
                  color: canSend ? "#ffffff" : "var(--ink-muted)",
                  borderRadius: "2px",
                  cursor: canSend ? "pointer" : "not-allowed",
                }}
              >
                {isStreaming ? "Wait" : "Send"}
              </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
