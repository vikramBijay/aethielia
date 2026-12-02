"use client";
import { useState, useRef, useEffect } from "react";
import { AetheliaResponse, ChatMessage, StackPreset } from "@/lib/types";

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

interface FloatingRose {
  id: number;
  x: number;
  y: number;
  size: number;
  rotation: number;
  duration: number;
  delay: number;
  opacity: number;
  blur: number;
}

interface ApiStats {
  tokens: number;
  remaining: string;
  lastModel: string;
}

interface StoredSession {
  messages: ChatMessage[];
  stats: ApiStats;
  stackPreset: StackPreset;
}

const STORAGE_KEY = "aethelia_session_v1";
const MAX_INPUT_CHARS = 6000;

const INITIAL_GREETING: ChatMessage = {
  id: 0,
  role: "aethelia",
  text: "You've entered the archive. Describe your UI component or layout issue.",
};

const DEFAULT_STATS: ApiStats = {
  tokens: 0,
  remaining: "...",
  lastModel: "",
};

const STACK_OPTIONS: Array<{ value: StackPreset; label: string }> = [
  { value: "auto", label: "Auto" },
  { value: "nextjs-tailwind", label: "Next.js + TW" },
  { value: "react-tailwind", label: "React + TW" },
];

const FLOATING_ROSES: FloatingRose[] = Array.from({ length: 14 }).map((_, i) => {
  const seed = (n: number) => {
    const x = Math.sin((i + 1) * n * 12.9898) * 43758.5453;
    return x - Math.floor(x);
  };
  return {
    id: i,
    x: Number((seed(1) * 90 + 5).toFixed(2)),
    y: Number((seed(2) * 90 + 5).toFixed(2)),
    size: Number((seed(3) * 50 + 25).toFixed(2)),
    rotation: Number((seed(4) * 360).toFixed(2)),
    duration: Number((seed(5) * 6 + 6).toFixed(2)),
    delay: Number((seed(6) * -10).toFixed(2)),
    opacity: Number((seed(7) * 0.5 + 0.3).toFixed(2)),
    blur: seed(8) > 0.6 ? Number((seed(9) * 3 + 1).toFixed(2)) : 0,
  };
});

function loadStoredSession(): StoredSession {
  const fallback: StoredSession = {
    messages: [INITIAL_GREETING],
    stats: DEFAULT_STATS,
    stackPreset: "auto",
  };
  if (typeof window === "undefined") return fallback;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;

    const validMessages =
      Array.isArray(parsed.messages) && parsed.messages.length > 0
        ? parsed.messages.filter(
            (m): m is ChatMessage =>
              Boolean(m) &&
              typeof m.id === "number" &&
              (m.role === "user" || m.role === "aethelia") &&
              typeof m.text === "string"
          )
        : [INITIAL_GREETING];

    const validPreset: StackPreset =
      parsed.stackPreset === "nextjs-tailwind" ||
      parsed.stackPreset === "react-tailwind" ||
      parsed.stackPreset === "auto"
        ? parsed.stackPreset
        : "auto";

    const validStats: ApiStats = {
      tokens: typeof parsed.stats?.tokens === "number" ? parsed.stats.tokens : 0,
      remaining:
        typeof parsed.stats?.remaining === "string" ? parsed.stats.remaining : "...",
      lastModel:
        typeof parsed.stats?.lastModel === "string" ? parsed.stats.lastModel : "",
    };

    return {
      messages: validMessages.length > 0 ? validMessages : [INITIAL_GREETING],
      stats: validStats,
      stackPreset: validPreset,
    };
  } catch {
    return fallback;
  }
}

export default function ChatBox({ onClose }: { onClose: () => void }) {
  const [initialSession] = useState<StoredSession>(() => loadStoredSession());
  const [messages, setMessages] = useState<ChatMessage[]>(initialSession.messages);
  const [apiStats, setApiStats] = useState<ApiStats>(initialSession.stats);
  const [stackPreset, setStackPreset] = useState<StackPreset>(initialSession.stackPreset);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    try {
      const payload: StoredSession = { messages, stats: apiStats, stackPreset };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota or private mode errors
    }
  }, [messages, apiStats, stackPreset]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      recognitionRef.current?.stop();
    };
  }, [onClose]);

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.style.height = "auto";
      inputRef.current.style.height = Math.min(inputRef.current.scrollHeight, 100) + "px";
    }
  }, [input]);

  const resetChat = () => {
    if (isTyping) return;
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
    }
    setMessages([INITIAL_GREETING]);
    setApiStats((prev) => ({ ...DEFAULT_STATS, remaining: prev.remaining }));
    setErrorMsg(null);
    setInput("");
    inputRef.current?.focus();
  };

  const send = async () => {
    const trimmed = input.trim();
    if (!trimmed || isTyping) return;

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
    }

    setErrorMsg(null);
    const newUserMessage: ChatMessage = { id: Date.now(), role: "user", text: trimmed };
    const newMessages = [...messages, newUserMessage];

    setMessages(newMessages);
    setInput("");
    setIsTyping(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: newMessages, stackPreset }),
      });

      const payload = (await response.json()) as Partial<AetheliaResponse> & { error?: string };

      if (!response.ok) {
        throw new Error(payload.error || `Request failed (${response.status})`);
      }

      if (typeof payload.content !== "string") {
        throw new Error("Invalid response format from server.");
      }

      setApiStats((prev) => ({
        tokens: prev.tokens + (typeof payload.usage === "number" ? payload.usage : 0),
        remaining:
          payload.remainingRequests && payload.remainingRequests !== "Unknown"
            ? payload.remainingRequests
            : prev.remaining,
        lastModel: typeof payload.modelUsed === "string" ? payload.modelUsed : prev.lastModel,
      }));

      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          role: "aethelia",
          text: payload.content as string,
          messageType: payload.type,
          modelUsed: payload.modelUsed,
        },
      ]);
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : "I lost my connection to the archive. Please try again.";
      console.error("Chat error:", message);
      setErrorMsg(message);
    } finally {
      setIsTyping(false);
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
      setErrorMsg("Voice typing is not supported in this browser. Try Chrome or Edge.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-US";

    recognition.onstart = () => setIsListening(true);

    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      let currentTranscript = "";
      for (let i = 0; i < event.results.length; i++) {
        currentTranscript += event.results[i][0].transcript;
      }
      setInput(currentTranscript);
    };

    recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
      console.error("Speech recognition error", event.error);
      setIsListening(false);
    };

    recognition.onend = () => setIsListening(false);

    recognition.start();
  };

  const handleCopy = async (id: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setErrorMsg("Clipboard copy blocked by browser permissions.");
    }
  };

  const canSend = input.trim().length > 0 && !isTyping;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden"
      style={{ background: "rgba(5, 5, 50, 0.6)", backdropFilter: "blur(8px)" }}
    >
      {/* Floating Background Roses */}
      {FLOATING_ROSES.map((rose) => (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          key={rose.id}
          src="/rose.png"
          alt=""
          style={{
            position: "absolute",
            left: `${rose.x}%`,
            top: `${rose.y}%`,
            width: `${rose.size}px`,
            height: "auto",
            opacity: rose.opacity,
            transform: `rotate(${rose.rotation}deg)`,
            filter: `blur(${rose.blur}px) drop-shadow(0 4px 12px rgba(0,0,0,0.4))`,
            animation: `floatRose ${rose.duration}s ease-in-out ${rose.delay}s infinite alternate`,
            pointerEvents: "none",
            zIndex: 0,
          }}
        />
      ))}

      {/* Main Glass ChatBox */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Aethelia Prompt Architect"
        className="relative flex flex-col z-10"
        style={{
          width: "min(640px, 94vw)",
          height: "min(640px, 88vh)",
          background: "linear-gradient(135deg, rgba(255,255,255,0.1), rgba(255,255,255,0.03))",
          border: "1px solid rgba(255,255,255,0.2)",
          borderTop: "1px solid rgba(255,255,255,0.4)",
          borderLeft: "1px solid rgba(255,255,255,0.3)",
          borderRadius: "16px",
          backdropFilter: "blur(24px)",
          boxShadow: "0 30px 80px rgba(0,0,20,0.8), inset 0 1px 0 rgba(255,255,255,0.2)",
          overflow: "hidden",
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-5 py-3.5 flex-shrink-0 gap-2"
          style={{
            borderBottom: "1px solid rgba(255,255,255,0.15)",
            background: "rgba(255,255,255,0.03)",
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              style={{
                fontFamily: "var(--font-cormorant), serif",
                fontSize: "22px",
                fontWeight: 600,
                letterSpacing: "0.1em",
                color: "#ffffff",
                textShadow: "0 0 15px rgba(255,255,255,0.5)",
              }}
            >
              AETHELIA
            </span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/rose.png"
              alt="Rose"
              style={{
                width: "22px",
                height: "22px",
                objectFit: "contain",
                filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.5))",
              }}
            />
          </div>

          {/* Token Tracker Bar */}
          <div
            style={{
              display: "flex",
              gap: "12px",
              background: "rgba(0,0,0,0.4)",
              padding: "4px 10px",
              borderRadius: "6px",
              border: "1px solid rgba(255,255,255,0.1)",
              fontSize: "11px",
              fontFamily: "var(--font-space-mono), monospace",
              color: "rgba(255,255,255,0.65)",
              marginLeft: "auto",
              boxShadow: "inset 0 1px 3px rgba(0,0,0,0.5)",
            }}
          >
            <span title="Total tokens used this session">
              <span style={{ color: "#ffee00" }}>⚡</span> {apiStats.tokens}
            </span>
            <span title="Upstream free requests remaining">
              <span style={{ color: "#a3f7bf" }}>🚦</span> {apiStats.remaining}
            </span>
          </div>

          <button
            type="button"
            onClick={resetChat}
            disabled={isTyping}
            aria-label="Start a new spec"
            title="Start New Spec (Clear context & save tokens)"
            style={{
              background: "rgba(255,255,255,0.08)",
              border: "1px solid rgba(255,255,255,0.2)",
              color: "rgba(255,255,255,0.85)",
              borderRadius: "8px",
              padding: "0 10px",
              height: "32px",
              cursor: isTyping ? "not-allowed" : "pointer",
              fontSize: "10px",
              letterSpacing: "0.08em",
              fontFamily: "var(--font-space-mono), monospace",
              opacity: isTyping ? 0.4 : 1,
              transition: "all 0.2s",
            }}
          >
            NEW
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close chat"
            style={{
              background: "rgba(255,255,255,0.1)",
              border: "1px solid rgba(255,255,255,0.2)",
              color: "#ffffff",
              borderRadius: "8px",
              width: "32px",
              height: "32px",
              cursor: "pointer",
              fontSize: "16px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              transition: "all 0.2s",
              boxShadow: "0 4px 12px rgba(0,0,0,0.2)",
            }}
          >
            ✕
          </button>
        </div>

        {/* Stack Preset Bar */}
        <div
          className="flex items-center justify-between px-5 py-2 flex-shrink-0 gap-2 flex-wrap"
          style={{
            borderBottom: "1px solid rgba(255,255,255,0.08)",
            background: "rgba(0,0,0,0.18)",
            fontFamily: "var(--font-space-mono), monospace",
            fontSize: "10px",
          }}
        >
          <div className="flex items-center gap-1.5 flex-wrap">
            <span style={{ color: "rgba(255,255,255,0.45)", letterSpacing: "0.08em" }}>
              STACK:
            </span>
            {STACK_OPTIONS.map((option) => {
              const active = stackPreset === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setStackPreset(option.value)}
                  style={{
                    padding: "3px 8px",
                    borderRadius: "5px",
                    cursor: "pointer",
                    border: active
                      ? "1px solid rgba(163, 247, 191, 0.6)"
                      : "1px solid rgba(255,255,255,0.12)",
                    background: active ? "rgba(163, 247, 191, 0.14)" : "transparent",
                    color: active ? "#a3f7bf" : "rgba(255,255,255,0.6)",
                    transition: "all 0.15s",
                  }}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
          {apiStats.lastModel && (
            <span
              title={`Last model used: ${apiStats.lastModel}`}
              style={{
                color: "rgba(255,255,255,0.4)",
                maxWidth: "200px",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {apiStats.lastModel}
            </span>
          )}
        </div>

        {/* Messages */}
        <div
          className="flex-1 overflow-y-auto px-5 py-5"
          style={{ scrollbarWidth: "none", overflowX: "hidden" }}
        >
          {messages.map((msg) => (
            <div
              key={msg.id}
              className="group"
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: msg.role === "user" ? "flex-end" : "flex-start",
                marginBottom: "16px",
                position: "relative",
              }}
            >
              <div
                style={{
                  maxWidth: msg.messageType === "final_prompt" ? "95%" : "85%",
                  padding: msg.messageType === "final_prompt" ? "16px 20px" : "12px 18px",
                  borderRadius:
                    msg.role === "user" ? "20px 20px 4px 20px" : "20px 20px 20px 4px",
                  background:
                    msg.role === "user"
                      ? "linear-gradient(135deg, rgba(255,255,255,0.2), rgba(255,255,255,0.05))"
                      : msg.messageType === "final_prompt"
                        ? "rgba(10, 10, 25, 0.85)"
                        : "linear-gradient(135deg, rgba(160,120,255,0.25), rgba(120,80,255,0.1))",
                  border:
                    msg.role === "user"
                      ? "1px solid rgba(255,255,255,0.3)"
                      : msg.messageType === "final_prompt"
                        ? "1px solid rgba(100, 255, 150, 0.4)"
                        : "1px solid rgba(180,140,255,0.4)",
                  borderTop:
                    msg.messageType === "final_prompt"
                      ? "1px solid rgba(100, 255, 150, 0.6)"
                      : "1px solid rgba(255,255,255,0.4)",
                  color: msg.messageType === "final_prompt" ? "#a3f7bf" : "#ffffff",
                  fontSize: msg.messageType === "final_prompt" ? "13px" : "15px",
                  lineHeight: "1.6",
                  wordBreak: "break-word",
                  overflowWrap: "anywhere",
                  fontFamily:
                    msg.role === "aethelia"
                      ? msg.messageType === "final_prompt"
                        ? "var(--font-space-mono), monospace"
                        : "var(--font-cormorant), serif"
                      : "inherit",
                  fontStyle:
                    msg.role === "aethelia" && msg.messageType !== "final_prompt"
                      ? "italic"
                      : "normal",
                  boxShadow:
                    msg.role === "aethelia"
                      ? msg.messageType === "final_prompt"
                        ? "0 4px 20px rgba(100,255,150,0.15)"
                        : "0 4px 20px rgba(160,120,255,0.2)"
                      : "0 4px 20px rgba(0,0,0,0.15)",
                  backdropFilter: "blur(10px)",
                  position: "relative",
                  whiteSpace: "pre-wrap",
                }}
              >
                {msg.messageType === "final_prompt" && (
                  <div
                    style={{
                      marginBottom: "12px",
                      color: "#ffffff",
                      fontSize: "10px",
                      letterSpacing: "0.1em",
                      textTransform: "uppercase",
                      fontFamily: "var(--font-space-mono), monospace",
                      opacity: 0.75,
                    }}
                  >
                    Generated Tech Spec
                  </div>
                )}
                {msg.text}
              </div>

              {/* Copy Button */}
              <button
                type="button"
                aria-label="Copy message"
                onClick={() => handleCopy(msg.id, msg.text)}
                style={{
                  marginTop: "6px",
                  background: "transparent",
                  border: "none",
                  color: copiedId === msg.id ? "#a3f7bf" : "rgba(255,255,255,0.45)",
                  fontSize: "12px",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "4px",
                  padding: "0 4px",
                  fontFamily: "var(--font-space-mono), monospace",
                  transition: "color 0.2s",
                }}
              >
                {copiedId === msg.id ? (
                  <>
                    <span>✓</span> Copied
                  </>
                ) : (
                  <>
                    <svg
                      width="12"
                      height="12"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                    </svg>
                    Copy
                  </>
                )}
              </button>
            </div>
          ))}

          {isTyping && (
            <div style={{ display: "flex", justifyContent: "flex-start", marginBottom: "16px" }}>
              <div
                style={{
                  padding: "10px 16px",
                  borderRadius: "20px 20px 20px 4px",
                  background:
                    "linear-gradient(135deg, rgba(160,120,255,0.25), rgba(120,80,255,0.1))",
                  border: "1px solid rgba(180,140,255,0.4)",
                  borderTop: "1px solid rgba(255,255,255,0.3)",
                  display: "flex",
                  gap: "8px",
                  alignItems: "center",
                  boxShadow: "0 4px 20px rgba(160,120,255,0.2)",
                  backdropFilter: "blur(10px)",
                }}
              >
                <div style={{ display: "flex", gap: "5px", alignItems: "center" }}>
                  {[0, 1, 2].map((i) => (
                    <span
                      key={i}
                      style={{
                        width: "6px",
                        height: "6px",
                        borderRadius: "50%",
                        background: "rgba(230,200,255,0.9)",
                        display: "inline-block",
                        animation: `bounce 1.2s ease-in-out ${i * 0.2}s infinite`,
                      }}
                    />
                  ))}
                </div>
                <span
                  style={{
                    fontFamily: "var(--font-space-mono), monospace",
                    fontSize: "10px",
                    color: "rgba(255,255,255,0.7)",
                  }}
                >
                  routing models...
                </span>
              </div>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              style={{
                marginBottom: "12px",
                padding: "10px 14px",
                borderRadius: "10px",
                background: "rgba(255, 77, 77, 0.14)",
                border: "1px solid rgba(255, 110, 110, 0.45)",
                color: "#ffd6d6",
                fontSize: "12px",
                fontFamily: "var(--font-space-mono), monospace",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
              }}
            >
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#ffd6d6",
                  cursor: "pointer",
                  fontSize: "12px",
                }}
              >
                ✕
              </button>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input Bar */}
        <div
          className="px-5 py-3.5 flex-shrink-0"
          style={{
            borderTop: "1px solid rgba(255,255,255,0.15)",
            background: "rgba(0,0,0,0.1)",
          }}
        >
          <div
            style={{
              display: "flex",
              gap: "8px",
              background: "rgba(255,255,255,0.08)",
              border: "1px solid rgba(255,255,255,0.2)",
              borderTop: "1px solid rgba(255,255,255,0.3)",
              borderRadius: "12px",
              padding: "8px 12px",
              alignItems: "flex-end",
              boxShadow: "inset 0 2px 5px rgba(0,0,0,0.1)",
            }}
          >
            <textarea
              ref={inputRef}
              value={input}
              rows={1}
              maxLength={MAX_INPUT_CHARS}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
              placeholder={isListening ? "Listening..." : "speak to the archive..."}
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
                padding: "2px 0",
                lineHeight: "1.4",
              }}
            />

            {/* Microphone Button */}
            <button
              type="button"
              onClick={toggleListen}
              aria-label={isListening ? "Stop voice typing" : "Start voice typing"}
              style={{
                background: "transparent",
                border: "none",
                color: isListening ? "#ff4d4d" : "rgba(255,255,255,0.6)",
                padding: "4px",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                transition: "all 0.2s",
                transform: isListening ? "scale(1.1)" : "scale(1)",
                animation: isListening ? "pulse 1.5s infinite" : "none",
                marginBottom: "2px",
              }}
              title="Voice Typing"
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
              onClick={send}
              disabled={!canSend}
              style={{
                background: canSend ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.06)",
                border: "1px solid rgba(255,255,255,0.3)",
                borderRadius: "8px",
                color: canSend ? "#ffffff" : "rgba(255,255,255,0.4)",
                padding: "8px 16px",
                fontSize: "12px",
                letterSpacing: "0.15em",
                fontWeight: 600,
                cursor: canSend ? "pointer" : "not-allowed",
                fontFamily: "var(--font-space-mono), monospace",
                whiteSpace: "nowrap",
                flexShrink: 0,
                transition: "all 0.2s",
                boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
              }}
            >
              {isTyping ? "..." : "SEND"}
            </button>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes bounce {
          0%, 60%, 100% { transform: translateY(0); opacity: 0.4; }
          30% { transform: translateY(-7px); opacity: 1; }
        }
        @keyframes floatRose {
          0% { transform: translateY(0px) rotate(0deg); }
          50% { transform: translateY(-30px) rotate(15deg); }
          100% { transform: translateY(0px) rotate(0deg); }
        }
        @keyframes pulse {
          0% { filter: drop-shadow(0 0 2px rgba(255, 77, 77, 0.4)); }
          50% { filter: drop-shadow(0 0 10px rgba(255, 77, 77, 0.8)); }
          100% { filter: drop-shadow(0 0 2px rgba(255, 77, 77, 0.4)); }
        }
      `}</style>
    </div>
  );
}
