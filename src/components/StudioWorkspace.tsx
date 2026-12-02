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
  text: "You've entered Aethelia Studio. Paste a UI screenshot, describe a messy layout bug, or pick a live demo below.",
};

const STACK_OPTIONS: Array<{ value: StackPreset; label: string }> = [
  { value: "auto", label: "Auto" },
  { value: "nextjs-tailwind", label: "Next.js + TW" },
  { value: "react-tailwind", label: "React + TW" },
];

const DEMO_SCENARIOS: Array<{
  id: string;
  badge: string;
  title: string;
  preset: StackPreset;
  prompt: string;
}> = [
  {
    id: "hinglish-bug",
    badge: "Gatekeeper Test",
    title: "Messy Hinglish Nav Bug",
    preset: "auto",
    prompt: "nav uper niche hai, logo skewed hai aur menu items chipke hue hain",
  },
  {
    id: "contradiction",
    badge: "Spec Audit",
    title: "Contradictory Navbar Prompt",
    preset: "react-tailwind",
    prompt:
      "Create a React Tailwind navbar where the logo is centered horizontally and also on the left with menu on the right, subtle border, hover turns white to a lighter shade, break at < 600px",
  },
  {
    id: "datatable",
    badge: "Complex Spec",
    title: "Enterprise Dashboard Table",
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
    title: "New Spec",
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
  if (clean.length <= 34) return clean;
  return clean.slice(0, 34) + "...";
}

function formatMarkdownExport(msg: ChatMessage): string {
  const lines: string[] = ["# Aethelia Dev-Ready Specification", ""];
  if (msg.modelUsed) lines.push(`- **Model:** \`${msg.modelUsed}\``);
  if (msg.elapsedMs) lines.push(`- **Latency:** ${(msg.elapsedMs / 1000).toFixed(1)}s`);
  if (msg.usage) lines.push(`- **Tokens:** ${msg.usage}`);
  if (msg.specAudit) {
    lines.push(
      `- **Audit Score:** ${msg.specAudit.passedCount}/${msg.specAudit.totalCount} checks passed`
    );
  }
  lines.push("", "## Prompt", "", msg.text, "");
  return lines.join("\n");
}

export default function StudioWorkspace({ onClose }: { onClose: () => void }) {
  const [bootState] = useState(() => loadInitialSessions());
  const [sessions, setSessions] = useState<SpecSession[]>(bootState.sessions);
  const [activeSessionId, setActiveSessionId] = useState<string>(bootState.activeId);
  const [byokKey, setByokKey] = useState<string>(bootState.byokKey);
  const [byokDraft, setByokDraft] = useState<string>(bootState.byokKey);
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [showSidebarMobile, setShowSidebarMobile] = useState(false);

  const [input, setInput] = useState("");
  const [pendingImage, setPendingImage] = useState<PendingImage | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [liveTrace, setLiveTrace] = useState<TelemetryTraceItem[]>([]);
  const [liveVisualAudit, setLiveVisualAudit] = useState<string | null>(null);
  const [remainingRequests, setRemainingRequests] = useState<string>("...");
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

  const activeSession =
    sessions.find((s) => s.id === activeSessionId) ?? sessions[0];

  useEffect(() => {
    try {
      window.localStorage.setItem(
        SESSIONS_STORAGE_KEY,
        JSON.stringify({ sessions, activeId: activeSessionId })
      );
    } catch {
      // Ignore storage quota errors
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
      if (e.key === "Escape") {
        if (showKeyModal) {
          setShowKeyModal(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      recognitionRef.current?.stop();
    };
  }, [onClose, showKeyModal]);

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.style.height = "auto";
      inputRef.current.style.height = Math.min(inputRef.current.scrollHeight, 120) + "px";
    }
  }, [input]);

  const updateActiveSession = (updater: (session: SpecSession) => SpecSession) => {
    setSessions((prev) =>
      prev.map((s) => (s.id === activeSession.id ? updater(s) : s))
    );
  };

  const createNewSession = () => {
    if (isStreaming) return;
    const meta = nextSessionMeta();
    const newSession: SpecSession = {
      id: meta.id,
      title: "New Spec",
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
        name: file.name || "pasted-screenshot.jpg",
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
      rawText || "Inspect this UI screenshot, identify layout/CSS defects, and write the fix spec.";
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

    // Strip client-only base64 thumbnail before sending history array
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
      if (!reader) {
        throw new Error("Stream reader unavailable.");
      }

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
        const jsonStr = dataLines.join("\n");
        try {
          const parsed = JSON.parse(jsonStr);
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
      if (buffer.trim()) {
        processBlock(buffer);
      }

      if (streamError) {
        const err = streamError as { message: string; needsByok?: boolean };
        setErrorBanner({ message: err.message, needsByok: err.needsByok });
        return;
      }

      if (!finalResult) {
        throw new Error("Stream ended without a final response.");
      }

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
        messages: s.messages.map((m) =>
          m.id === userMsg.id && resData.visualAudit
            ? { ...m, visualAudit: resData.visualAudit }
            : m
        ).concat(assistantMsg),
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
      setErrorBanner({ message: "Voice typing is not supported in this browser. Try Chrome or Edge." });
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
    setShowKeyModal(false);
    setErrorBanner(null);
  };

  const showStarters = activeSession.messages.length === 1 && !isStreaming;
  const canSend = (input.trim().length > 0 || Boolean(pendingImage)) && !isStreaming;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 overflow-hidden"
      style={{ background: "rgba(4, 5, 36, 0.72)", backdropFilter: "blur(12px)" }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Aethelia Spec Architect Studio"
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
        className="relative flex w-full overflow-hidden"
        style={{
          maxWidth: "1160px",
          height: "min(820px, 94vh)",
          background: "linear-gradient(145deg, rgba(16, 18, 56, 0.88), rgba(7, 8, 28, 0.94))",
          border: isDragging
            ? "1px solid rgba(163, 247, 191, 0.8)"
            : "1px solid rgba(255,255,255,0.18)",
          borderRadius: "18px",
          boxShadow: "0 35px 90px rgba(0,0,15,0.85), inset 0 1px 0 rgba(255,255,255,0.18)",
        }}
      >
        {/* Left Sessions Sidebar (Desktop) */}
        <aside
          className={`${showSidebarMobile ? "flex fixed inset-y-4 left-4 z-30 w-64 rounded-xl" : "hidden md:flex w-64"} flex-col flex-shrink-0`}
          style={{
            background: "rgba(6, 7, 26, 0.92)",
            borderRight: "1px solid rgba(255,255,255,0.1)",
            fontFamily: "var(--font-space-mono), monospace",
          }}
        >
          <div
            className="flex items-center justify-between px-4 py-3.5"
            style={{ borderBottom: "1px solid rgba(255,255,255,0.08)" }}
          >
            <span className="text-[11px] tracking-widest uppercase text-white/70">
              Spec Archive
            </span>
            <button
              type="button"
              onClick={createNewSession}
              disabled={isStreaming}
              className="px-2.5 py-1 rounded text-[10px] tracking-wider uppercase transition-colors"
              style={{
                background: "rgba(163, 247, 191, 0.14)",
                border: "1px solid rgba(163, 247, 191, 0.4)",
                color: "#a3f7bf",
                cursor: isStreaming ? "not-allowed" : "pointer",
              }}
            >
              + New
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {sessions.map((s) => {
              const active = s.id === activeSession.id;
              return (
                <div
                  key={s.id}
                  className="group flex items-center justify-between gap-2 px-3 py-2 rounded-lg cursor-pointer transition-colors"
                  onClick={() => {
                    if (isStreaming) return;
                    setActiveSessionId(s.id);
                    setShowSidebarMobile(false);
                    setErrorBanner(null);
                  }}
                  style={{
                    background: active ? "rgba(180, 140, 255, 0.16)" : "transparent",
                    border: active
                      ? "1px solid rgba(180, 140, 255, 0.35)"
                      : "1px solid transparent",
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] text-white/90 truncate">{s.title}</div>
                    <div className="text-[9px] text-white/40 mt-0.5">
                      {s.messages.length - 1} msgs · ⚡ {s.tokens}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete ${s.title}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteSession(s.id);
                    }}
                    className="opacity-50 hover:opacity-100 text-[10px] text-white/60 px-1"
                  >
                    ✕
                  </button>
                </div>
              );
            })}
          </div>

          {/* Pipeline Status Footer */}
          <div
            className="p-3 text-[10px] space-y-1.5"
            style={{
              borderTop: "1px solid rgba(255,255,255,0.08)",
              background: "rgba(0,0,0,0.25)",
              color: "rgba(255,255,255,0.55)",
            }}
          >
            <div className="flex items-center justify-between">
              <span>ENGINE STATUS</span>
              <span style={{ color: byokKey || health?.configured ? "#a3f7bf" : "#ffd6d6" }}>
                {byokKey ? "BYOK ACTIVE" : health?.configured ? "READY" : "NO KEY"}
              </span>
            </div>
            <div className="text-[9px] text-white/40 leading-relaxed">
              Vision: {health?.visionModels?.length ?? 5} models
              <br />
              Architect: {health?.textModels?.length ?? 7} models
            </div>
          </div>
        </aside>

        {/* Main Studio Column */}
        <div className="flex flex-col flex-1 min-w-0 relative">
          {/* Top Header */}
          <header
            className="flex items-center justify-between px-4 sm:px-6 py-3 flex-shrink-0 gap-2"
            style={{
              borderBottom: "1px solid rgba(255,255,255,0.12)",
              background: "rgba(255,255,255,0.03)",
            }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                aria-label="Toggle spec sessions sidebar"
                onClick={() => setShowSidebarMobile((v) => !v)}
                className="md:hidden px-2 py-1 rounded text-xs text-white/80"
                style={{
                  background: "rgba(255,255,255,0.08)",
                  border: "1px solid rgba(255,255,255,0.18)",
                }}
              >
                ☰
              </button>
              <span
                style={{
                  fontFamily: "var(--font-cormorant), serif",
                  fontSize: "22px",
                  fontWeight: 600,
                  letterSpacing: "0.12em",
                  color: "#ffffff",
                  textShadow: "0 0 15px rgba(255,255,255,0.45)",
                }}
              >
                AETHELIA STUDIO
              </span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/rose.png"
                alt="Rose"
                style={{ width: "20px", height: "20px", objectFit: "contain" }}
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap justify-end">
              {/* Token + Rate Bar */}
              <div
                className="hidden sm:flex items-center gap-3 px-2.5 py-1 rounded-md text-[11px]"
                style={{
                  background: "rgba(0,0,0,0.4)",
                  border: "1px solid rgba(255,255,255,0.1)",
                  fontFamily: "var(--font-space-mono), monospace",
                  color: "rgba(255,255,255,0.7)",
                }}
              >
                <span title="Tokens used in this spec thread">
                  <span style={{ color: "#ffee00" }}>⚡</span> {activeSession.tokens}
                </span>
                <span title="Upstream OpenRouter requests remaining">
                  <span style={{ color: "#a3f7bf" }}>🚦</span> {remainingRequests}
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  setByokDraft(byokKey);
                  setShowKeyModal((v) => !v);
                }}
                aria-label="Configure OpenRouter API Key"
                title="Bring Your Own Free OpenRouter Key"
                className="px-2.5 py-1.5 rounded-lg text-[10px] tracking-wider uppercase"
                style={{
                  fontFamily: "var(--font-space-mono), monospace",
                  background: byokKey ? "rgba(163, 247, 191, 0.14)" : "rgba(255,255,255,0.08)",
                  border: byokKey
                    ? "1px solid rgba(163, 247, 191, 0.5)"
                    : "1px solid rgba(255,255,255,0.2)",
                  color: byokKey ? "#a3f7bf" : "#ffffff",
                  cursor: "pointer",
                }}
              >
                🔑 {byokKey ? "Key Set" : "API Key"}
              </button>

              <button
                type="button"
                onClick={createNewSession}
                disabled={isStreaming}
                className="md:hidden px-2.5 py-1.5 rounded-lg text-[10px] tracking-wider uppercase"
                style={{
                  fontFamily: "var(--font-space-mono), monospace",
                  background: "rgba(255,255,255,0.08)",
                  border: "1px solid rgba(255,255,255,0.2)",
                  color: "#ffffff",
                }}
              >
                New
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close studio"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-sm text-white"
                style={{
                  background: "rgba(255,255,255,0.1)",
                  border: "1px solid rgba(255,255,255,0.2)",
                  cursor: "pointer",
                }}
              >
                ✕
              </button>
            </div>
          </header>

          {/* Subheader: Stack Presets */}
          <div
            className="flex items-center justify-between px-4 sm:px-6 py-2 flex-shrink-0 gap-2 flex-wrap"
            style={{
              borderBottom: "1px solid rgba(255,255,255,0.08)",
              background: "rgba(0,0,0,0.2)",
              fontFamily: "var(--font-space-mono), monospace",
              fontSize: "10px",
            }}
          >
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-white/45 tracking-wider mr-1">TARGET STACK:</span>
              {STACK_OPTIONS.map((opt) => {
                const active = activeSession.stackPreset === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() =>
                      updateActiveSession((s) => ({ ...s, stackPreset: opt.value }))
                    }
                    className="px-2 py-1 rounded transition-colors cursor-pointer"
                    style={{
                      border: active
                        ? "1px solid rgba(163, 247, 191, 0.6)"
                        : "1px solid rgba(255,255,255,0.12)",
                      background: active ? "rgba(163, 247, 191, 0.14)" : "transparent",
                      color: active ? "#a3f7bf" : "rgba(255,255,255,0.6)",
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <span className="text-white/40 hidden sm:inline">
              Paste screenshot (Ctrl+V) · Drag & drop · Voice input
            </span>
          </div>

          {/* BYOK Modal Drawer */}
          {showKeyModal && (
            <div
              className="px-5 py-4 flex-shrink-0"
              style={{
                background: "rgba(12, 14, 42, 0.98)",
                borderBottom: "1px solid rgba(163, 247, 191, 0.3)",
                fontFamily: "var(--font-space-mono), monospace",
              }}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs text-white font-semibold">
                  OpenRouter API Key (Optional BYOK — Stored Only In Browser)
                </span>
                <button
                  type="button"
                  onClick={() => setShowKeyModal(false)}
                  className="text-xs text-white/60 hover:text-white cursor-pointer"
                >
                  ✕
                </button>
              </div>
              <p className="text-[11px] text-white/60 mb-3 leading-relaxed">
                Free shared demos share a 50 req/day OpenRouter limit. Paste your own free key
                from{" "}
                <a
                  href="https://openrouter.ai/keys"
                  target="_blank"
                  rel="noreferrer"
                  className="underline text-[#a3f7bf]"
                >
                  openrouter.ai/keys
                </a>{" "}
                for unlimited personal testing.
              </p>
              <div className="flex gap-2 flex-wrap">
                <input
                  type="password"
                  value={byokDraft}
                  onChange={(e) => setByokDraft(e.target.value)}
                  placeholder="sk-or-v1-..."
                  className="flex-1 min-w-[200px] px-3 py-1.5 rounded text-xs text-white outline-none"
                  style={{
                    background: "rgba(0,0,0,0.45)",
                    border: "1px solid rgba(255,255,255,0.2)",
                  }}
                />
                <button
                  type="button"
                  onClick={saveByokKey}
                  className="px-3 py-1.5 rounded text-xs font-semibold cursor-pointer"
                  style={{
                    background: "rgba(163, 247, 191, 0.2)",
                    border: "1px solid rgba(163, 247, 191, 0.6)",
                    color: "#a3f7bf",
                  }}
                >
                  Save Key
                </button>
                {byokKey && (
                  <button
                    type="button"
                    onClick={() => {
                      setByokDraft("");
                      setByokKey("");
                      setShowKeyModal(false);
                    }}
                    className="px-3 py-1.5 rounded text-xs cursor-pointer"
                    style={{
                      background: "rgba(255, 77, 77, 0.16)",
                      border: "1px solid rgba(255, 110, 110, 0.4)",
                      color: "#ffd6d6",
                    }}
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Messages & Demos Stream */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5">
            {activeSession.messages.map((msg) => (
              <div
                key={msg.id}
                className="flex flex-col"
                style={{ alignItems: msg.role === "user" ? "flex-end" : "flex-start" }}
              >
                {/* Collapsible Telemetry Trace Pill */}
                {msg.role === "aethelia" && msg.trace && msg.trace.length > 0 && (
                  <div className="mb-1.5 max-w-[95%]">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedTraces((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))
                      }
                      className="text-[10px] px-2.5 py-1 rounded-full flex items-center gap-2 cursor-pointer transition-colors"
                      style={{
                        fontFamily: "var(--font-space-mono), monospace",
                        background: "rgba(255,255,255,0.06)",
                        border: "1px solid rgba(255,255,255,0.12)",
                        color: "rgba(255,255,255,0.65)",
                      }}
                    >
                      <span style={{ color: "#a3f7bf" }}>●</span>
                      <span>
                        {msg.modelUsed || "routed"} ·{" "}
                        {msg.elapsedMs ? `${(msg.elapsedMs / 1000).toFixed(1)}s` : "done"} ·{" "}
                        {msg.usage || 0} tok
                      </span>
                      <span className="text-white/40">
                        {expandedTraces[msg.id] ? "▲" : "▼"}
                      </span>
                    </button>

                    {expandedTraces[msg.id] && (
                      <div
                        className="mt-1.5 p-2.5 rounded-lg text-[10px] space-y-1"
                        style={{
                          fontFamily: "var(--font-space-mono), monospace",
                          background: "rgba(0,0,0,0.45)",
                          border: "1px solid rgba(255,255,255,0.1)",
                        }}
                      >
                        {msg.trace.map((item) => (
                          <div key={item.id} className="flex items-start gap-2">
                            <span
                              style={{
                                color:
                                  item.status === "success"
                                    ? "#a3f7bf"
                                    : item.status === "warn"
                                      ? "#ffee00"
                                      : "#ff8080",
                              }}
                            >
                              {item.status === "success"
                                ? "✓"
                                : item.status === "warn"
                                  ? "!"
                                  : "✕"}
                            </span>
                            <span className="text-white/75">{item.message}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Cached Visual Audit Card */}
                {msg.role === "aethelia" && msg.visualAudit && (
                  <div className="mb-2 w-full max-w-[95%]">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedVisuals((prev) => ({
                          ...prev,
                          [msg.id]: !prev[msg.id],
                        }))
                      }
                      className="text-[10px] px-2.5 py-1 rounded-md cursor-pointer"
                      style={{
                        fontFamily: "var(--font-space-mono), monospace",
                        background: "rgba(120, 180, 255, 0.12)",
                        border: "1px solid rgba(120, 180, 255, 0.3)",
                        color: "#b7d8ff",
                      }}
                    >
                      👁️ Vision Observer Layout Audit{" "}
                      {expandedVisuals[msg.id] ? "▲" : "▼"}
                    </button>
                    {expandedVisuals[msg.id] && (
                      <div
                        className="mt-1.5 p-3 rounded-lg text-xs text-white/80 whitespace-pre-wrap"
                        style={{
                          fontFamily: "var(--font-space-mono), monospace",
                          background: "rgba(10, 20, 45, 0.75)",
                          border: "1px solid rgba(120, 180, 255, 0.25)",
                          lineHeight: 1.5,
                        }}
                      >
                        {msg.visualAudit}
                      </div>
                    )}
                  </div>
                )}

                {/* User Attached Thumbnail */}
                {msg.role === "user" && msg.imagePreviewUrl && (
                  <div className="mb-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={msg.imagePreviewUrl}
                      alt="Uploaded UI screenshot"
                      className="rounded-lg max-h-44 object-contain"
                      style={{ border: "1px solid rgba(255,255,255,0.25)" }}
                    />
                  </div>
                )}

                {/* Main Bubble or Structured Spec Card */}
                {msg.role === "aethelia" && msg.messageType === "final_prompt" ? (
                  <div
                    className="w-full max-w-[96%] rounded-xl overflow-hidden"
                    style={{
                      background: "rgba(8, 10, 26, 0.9)",
                      border: "1px solid rgba(100, 255, 150, 0.45)",
                      boxShadow: "0 8px 32px rgba(100, 255, 150, 0.12)",
                    }}
                  >
                    <div
                      className="flex items-center justify-between px-4 py-2.5 flex-wrap gap-2"
                      style={{
                        borderBottom: "1px solid rgba(100, 255, 150, 0.2)",
                        background: "rgba(100, 255, 150, 0.06)",
                        fontFamily: "var(--font-space-mono), monospace",
                      }}
                    >
                      <span className="text-[10px] tracking-widest uppercase text-[#a3f7bf] font-bold">
                        Dev-Ready Tech Spec
                      </span>
                      {msg.specAudit && (
                        <span className="text-[10px] text-white/75">
                          Audit: {msg.specAudit.passedCount}/{msg.specAudit.totalCount} passed
                        </span>
                      )}
                    </div>

                    {msg.specAudit && (
                      <div
                        className="flex flex-wrap gap-1.5 px-4 py-2.5"
                        style={{
                          borderBottom: "1px solid rgba(255,255,255,0.06)",
                          fontFamily: "var(--font-space-mono), monospace",
                        }}
                      >
                        {msg.specAudit.checks.map((check) => (
                          <span
                            key={check.id}
                            title={check.detail}
                            className="text-[10px] px-2 py-0.5 rounded"
                            style={{
                              background: check.passed
                                ? "rgba(163, 247, 191, 0.12)"
                                : "rgba(255, 210, 100, 0.14)",
                              border: check.passed
                                ? "1px solid rgba(163, 247, 191, 0.35)"
                                : "1px solid rgba(255, 210, 100, 0.4)",
                              color: check.passed ? "#a3f7bf" : "#ffe08a",
                            }}
                          >
                            {check.passed ? "✓" : "!"} {check.label}
                          </span>
                        ))}
                      </div>
                    )}

                    <div
                      className="px-4 py-4 text-[13px] text-[#c7fbe0] whitespace-pre-wrap break-words"
                      style={{
                        fontFamily: "var(--font-space-mono), monospace",
                        lineHeight: 1.65,
                      }}
                    >
                      {msg.text}
                    </div>

                    <div
                      className="flex items-center gap-2 px-4 py-2.5 flex-wrap"
                      style={{
                        borderTop: "1px solid rgba(255,255,255,0.08)",
                        background: "rgba(0,0,0,0.25)",
                        fontFamily: "var(--font-space-mono), monospace",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => copyText(`raw-${msg.id}`, msg.text)}
                        className="px-2.5 py-1 rounded text-[11px] cursor-pointer"
                        style={{
                          background: "rgba(163, 247, 191, 0.14)",
                          border: "1px solid rgba(163, 247, 191, 0.4)",
                          color: "#a3f7bf",
                        }}
                      >
                        {copiedKey === `raw-${msg.id}` ? "✓ Copied Prompt" : "Copy Prompt"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          copyText(`md-${msg.id}`, formatMarkdownExport(msg))
                        }
                        className="px-2.5 py-1 rounded text-[11px] text-white/80 cursor-pointer"
                        style={{
                          background: "rgba(255,255,255,0.07)",
                          border: "1px solid rgba(255,255,255,0.16)",
                        }}
                      >
                        {copiedKey === `md-${msg.id}` ? "✓ Copied .md" : "Copy Markdown"}
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadSpecMarkdown(msg)}
                        className="px-2.5 py-1 rounded text-[11px] text-white/80 cursor-pointer"
                        style={{
                          background: "rgba(255,255,255,0.07)",
                          border: "1px solid rgba(255,255,255,0.16)",
                        }}
                      >
                        Download .md
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div
                      style={{
                        maxWidth: "85%",
                        padding: "12px 18px",
                        borderRadius:
                          msg.role === "user"
                            ? "18px 18px 4px 18px"
                            : "18px 18px 18px 4px",
                        background:
                          msg.role === "user"
                            ? "linear-gradient(135deg, rgba(255,255,255,0.18), rgba(255,255,255,0.05))"
                            : "linear-gradient(135deg, rgba(160,120,255,0.22), rgba(110,75,245,0.1))",
                        border:
                          msg.role === "user"
                            ? "1px solid rgba(255,255,255,0.28)"
                            : "1px solid rgba(180,140,255,0.4)",
                        color: "#ffffff",
                        fontSize: msg.role === "aethelia" ? "16px" : "15px",
                        lineHeight: 1.6,
                        fontFamily:
                          msg.role === "aethelia"
                            ? "var(--font-cormorant), serif"
                            : "inherit",
                        fontStyle: msg.role === "aethelia" ? "italic" : "normal",
                        whiteSpace: "pre-wrap",
                        overflowWrap: "anywhere",
                      }}
                    >
                      {msg.text}
                    </div>
                    {msg.id !== 0 && (
                      <button
                        type="button"
                        onClick={() => copyText(`msg-${msg.id}`, msg.text)}
                        className="mt-1 text-[11px] text-white/45 hover:text-white/80 cursor-pointer px-1"
                        style={{ fontFamily: "var(--font-space-mono), monospace" }}
                      >
                        {copiedKey === `msg-${msg.id}` ? "✓ Copied" : "Copy"}
                      </button>
                    )}
                  </>
                )}
              </div>
            ))}

            {/* 1-Click Demo Starters for First-Time Visitors */}
            {showStarters && (
              <div className="pt-2">
                <div
                  className="text-[10px] tracking-widest uppercase text-white/45 mb-2.5"
                  style={{ fontFamily: "var(--font-space-mono), monospace" }}
                >
                  Try a 1-click test case (or attach a screenshot below)
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  {DEMO_SCENARIOS.map((demo) => (
                    <button
                      key={demo.id}
                      type="button"
                      onClick={() => sendMessage(demo.prompt, demo.preset)}
                      className="text-left p-3.5 rounded-xl transition-all cursor-pointer hover:translate-y-[-1px]"
                      style={{
                        background: "rgba(255,255,255,0.05)",
                        border: "1px solid rgba(255,255,255,0.14)",
                      }}
                    >
                      <div
                        className="text-[9px] uppercase tracking-wider text-[#d9a8ff] mb-1"
                        style={{ fontFamily: "var(--font-space-mono), monospace" }}
                      >
                        {demo.badge}
                      </div>
                      <div className="text-sm font-semibold text-white mb-1">
                        {demo.title}
                      </div>
                      <div className="text-xs text-white/55 line-clamp-2">
                        {demo.prompt}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Live Pipeline Telemetry Terminal */}
            {isStreaming && (
              <div
                className="p-3.5 rounded-xl max-w-[92%] space-y-2"
                style={{
                  background: "rgba(8, 10, 28, 0.85)",
                  border: "1px solid rgba(180, 140, 255, 0.35)",
                  fontFamily: "var(--font-space-mono), monospace",
                  fontSize: "11px",
                }}
              >
                <div className="text-[10px] uppercase tracking-widest text-[#d9a8ff]">
                  Live Architect Pipeline
                </div>
                {liveTrace.length === 0 && (
                  <div className="text-white/70">Initializing pipeline...</div>
                )}
                {liveTrace.map((t) => (
                  <div key={t.id} className="flex items-start gap-2">
                    <span
                      style={{
                        color:
                          t.status === "running"
                            ? "#ffee00"
                            : t.status === "success"
                              ? "#a3f7bf"
                              : t.status === "warn"
                                ? "#ffd080"
                                : "#ff8080",
                      }}
                    >
                      {t.status === "running"
                        ? "◌"
                        : t.status === "success"
                          ? "✓"
                          : t.status === "warn"
                            ? "!"
                            : "✕"}
                    </span>
                    <span className="text-white/80">{t.message}</span>
                  </div>
                ))}
                {liveVisualAudit && (
                  <div className="mt-2 pt-2 border-t border-white/10 text-[11px] text-[#b7d8ff]">
                    👁️ Visual Audit captured — synthesizing spec...
                  </div>
                )}
              </div>
            )}

            {/* Actionable Error / Quota Banner */}
            {errorBanner && (
              <div
                role="alert"
                className="p-3 rounded-xl flex items-center justify-between gap-3 flex-wrap"
                style={{
                  background: "rgba(255, 77, 77, 0.14)",
                  border: "1px solid rgba(255, 110, 110, 0.45)",
                  color: "#ffd6d6",
                  fontFamily: "var(--font-space-mono), monospace",
                  fontSize: "12px",
                }}
              >
                <span className="flex-1 min-w-[200px]">{errorBanner.message}</span>
                <div className="flex items-center gap-2">
                  {errorBanner.needsByok && (
                    <button
                      type="button"
                      onClick={() => {
                        setByokDraft(byokKey);
                        setShowKeyModal(true);
                      }}
                      className="px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer"
                      style={{
                        background: "rgba(163, 247, 191, 0.18)",
                        border: "1px solid rgba(163, 247, 191, 0.5)",
                        color: "#a3f7bf",
                      }}
                    >
                      Add Free OpenRouter Key →
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setErrorBanner(null)}
                    className="text-xs px-1 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {/* Composer */}
          <div
            className="px-4 sm:px-6 py-3.5 flex-shrink-0"
            style={{
              borderTop: "1px solid rgba(255,255,255,0.12)",
              background: "rgba(0,0,0,0.18)",
            }}
          >
            {pendingImage && (
              <div
                className="mb-2.5 inline-flex items-center gap-2.5 px-3 py-1.5 rounded-lg"
                style={{
                  background: "rgba(120, 180, 255, 0.12)",
                  border: "1px solid rgba(120, 180, 255, 0.35)",
                  fontFamily: "var(--font-space-mono), monospace",
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={pendingImage.dataUrl}
                  alt="Pending screenshot preview"
                  className="w-9 h-9 rounded object-cover"
                />
                <div className="text-[10px] text-white/85">
                  <div className="max-w-[180px] truncate">{pendingImage.name}</div>
                  <div className="text-white/50">
                    {pendingImage.width}×{pendingImage.height} · {pendingImage.sizeKb} KB
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Remove screenshot"
                  onClick={() => setPendingImage(null)}
                  className="text-xs text-white/70 hover:text-white cursor-pointer pl-1"
                >
                  ✕
                </button>
              </div>
            )}

            <div
              className="flex items-end gap-2 px-3 py-2 rounded-xl"
              style={{
                background: "rgba(255,255,255,0.07)",
                border: "1px solid rgba(255,255,255,0.2)",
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
                title="Attach UI screenshot (PNG/JPG/WebP)"
                onClick={() => fileInputRef.current?.click()}
                disabled={isStreaming}
                className="p-1.5 rounded text-white/70 hover:text-white cursor-pointer flex-shrink-0"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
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
                    : "Describe a component, paste a UI screenshot (Ctrl+V), or report a layout bug..."
                }
                style={{
                  flex: 1,
                  background: "transparent",
                  border: "none",
                  outline: "none",
                  color: "#ffffff",
                  fontSize: "15px",
                  fontFamily: "var(--font-cormorant), serif",
                  fontStyle: "italic",
                  minWidth: 0,
                  resize: "none",
                  overflowY: "auto",
                  scrollbarWidth: "none",
                  padding: "3px 0",
                  lineHeight: "1.4",
                }}
              />

              <button
                type="button"
                onClick={toggleListen}
                aria-label={isListening ? "Stop voice typing" : "Start voice typing"}
                title="Voice Typing"
                className="p-1.5 cursor-pointer flex-shrink-0"
                style={{ color: isListening ? "#ff4d4d" : "rgba(255,255,255,0.65)" }}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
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
                className="px-4 py-2 rounded-lg text-xs font-semibold tracking-widest flex-shrink-0"
                style={{
                  fontFamily: "var(--font-space-mono), monospace",
                  background: canSend ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.06)",
                  border: "1px solid rgba(255,255,255,0.3)",
                  color: canSend ? "#ffffff" : "rgba(255,255,255,0.4)",
                  cursor: canSend ? "pointer" : "not-allowed",
                }}
              >
                {isStreaming ? "..." : "SEND"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
