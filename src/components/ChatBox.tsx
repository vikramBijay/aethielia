"use client";
import { useState, useRef, useEffect } from "react";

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

// Add TypeScript support for Web Speech API
declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  }
}

import { ChatMessage } from "@/lib/types";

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

export default function ChatBox({ onClose }: { onClose: () => void }) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: 0, role: "aethelia", text: "You've entered the archive. What do you seek?" },
  ]);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [apiStats, setApiStats] = useState({ tokens: 0, remaining: "..." });
  
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null); // Upgraded to TextArea
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Auto-resize textarea when input changes (or is cleared)
  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.style.height = "auto";
      // Cap the max height to ~100px so it eventually scrolls if they type a novel
      inputRef.current.style.height = Math.min(inputRef.current.scrollHeight, 100) + "px";
    }
  }, [input]);

  const send = async () => {
    const trimmed = input.trim();
    if (!trimmed || isTyping) return;
    
    // Stop listening if we send a message
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
    }

    const newUserMessage: ChatMessage = { id: Date.now(), role: "user", text: trimmed };
    // Create the updated message array to send to the backend
    const newMessages = [...messages, newUserMessage];
    
    setMessages(newMessages);
    setInput("");
    setIsTyping(true);
    
    try {
      // Step 10: Call the real backend API route
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: newMessages })
      });

      if (!response.ok) {
        throw new Error("API Route Failed");
      }

      // Step 10 & 12: Get the JSON response + Token metadata
      const data = await response.json(); 
      
      // Update our token tracking bar
      if (data.usage !== undefined) {
        setApiStats(prev => ({
          tokens: prev.tokens + data.usage,
          remaining: data.remainingRequests !== "Unknown" ? data.remainingRequests : prev.remaining
        }));
      }

      setMessages((prev) => [
        ...prev,
        { 
          id: Date.now() + 1, 
          role: "aethelia", 
          text: data.content,
          messageType: data.type // "question" or "final_prompt"
        },
      ]);
    } catch (error) {
      console.error("Chat error:", error);
      setMessages((prev) => [
        ...prev,
        { id: Date.now() + 1, role: "aethelia", text: "I lost my connection to the archive. (API Error)" }
      ]);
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
      alert("Voice typing is not supported in your browser. Try Chrome or Edge.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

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

  const handleCopy = (id: number, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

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
        className="relative flex flex-col z-10"
        style={{
          width: "min(600px, 92vw)",
          height: "min(600px, 86vh)",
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
          className="flex items-center justify-between px-6 py-4 flex-shrink-0"
          style={{ 
            borderBottom: "1px solid rgba(255,255,255,0.15)",
            background: "rgba(255,255,255,0.03)"
          }}
        >
          <div className="flex items-center gap-3">
            <span style={{
              fontFamily: "var(--font-cormorant), serif",
              fontSize: "24px",
              fontWeight: 600,
              letterSpacing: "0.1em",
              color: "#ffffff",
              textShadow: "0 0 15px rgba(255,255,255,0.5)",
            }}>
              AETHELIA
            </span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/rose.png"
              alt="Rose"
              style={{ width: "24px", height: "24px", objectFit: "contain", filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.5))" }}
            />
          </div>
          
          {/* STEP 12: Token Tracker Bar */}
          <div style={{
            display: "flex",
            gap: "16px",
            background: "rgba(0,0,0,0.4)",
            padding: "4px 12px",
            borderRadius: "6px",
            border: "1px solid rgba(255,255,255,0.1)",
            fontSize: "11px",
            fontFamily: "var(--font-space-mono), monospace",
            color: "rgba(255,255,255,0.5)",
            marginLeft: "auto",
            marginRight: "16px",
            boxShadow: "inset 0 1px 3px rgba(0,0,0,0.5)"
          }}>
            <span title="Total tokens used this session">
              <span style={{color: "#ffee00"}}>⚡</span> {apiStats.tokens}
            </span>
            <span title="Free requests remaining for this IP">
              <span style={{color: "#a3f7bf"}}>🚦</span> {apiStats.remaining}
            </span>
          </div>

          <button
            onClick={onClose}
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
              boxShadow: "0 4px 12px rgba(0,0,0,0.2)"
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "rgba(255,255,255,0.2)";
              e.currentTarget.style.transform = "scale(1.05)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "rgba(255,255,255,0.1)";
              e.currentTarget.style.transform = "scale(1)";
            }}
          >
            ✕
          </button>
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
                  borderRadius: msg.role === "user" ? "20px 20px 4px 20px" : "20px 20px 20px 4px",
                  background: msg.role === "user" 
                    ? "linear-gradient(135deg, rgba(255,255,255,0.2), rgba(255,255,255,0.05))" 
                    : msg.messageType === "final_prompt"
                      ? "rgba(10, 10, 25, 0.85)"
                      : "linear-gradient(135deg, rgba(160,120,255,0.25), rgba(120,80,255,0.1))",
                  border: msg.role === "user" 
                    ? "1px solid rgba(255,255,255,0.3)" 
                    : msg.messageType === "final_prompt"
                      ? "1px solid rgba(100, 255, 150, 0.4)"
                      : "1px solid rgba(180,140,255,0.4)",
                  borderTop: msg.messageType === "final_prompt" 
                    ? "1px solid rgba(100, 255, 150, 0.6)" 
                    : "1px solid rgba(255,255,255,0.4)",
                  color: msg.messageType === "final_prompt" ? "#a3f7bf" : "#ffffff",
                  fontSize: msg.messageType === "final_prompt" ? "13px" : "15px",
                  lineHeight: "1.6",
                  wordBreak: "break-word",
                  overflowWrap: "anywhere",
                  fontFamily: msg.role === "aethelia" 
                    ? msg.messageType === "final_prompt" 
                      ? "var(--font-space-mono), monospace" 
                      : "var(--font-cormorant), serif"
                    : "inherit",
                  fontStyle: msg.role === "aethelia" && msg.messageType !== "final_prompt" ? "italic" : "normal",
                  boxShadow: msg.role === "aethelia" 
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
                  <div style={{ 
                    marginBottom: "12px", 
                    color: "#ffffff", 
                    fontSize: "10px", 
                    letterSpacing: "0.1em",
                    textTransform: "uppercase",
                    fontFamily: "sans-serif",
                    opacity: 0.7 
                  }}>
                    Generated Tech Spec
                  </div>
                )}
                {msg.text}
              </div>
              
              {/* Copy Button */}
              <button
                onClick={() => handleCopy(msg.id, msg.text)}
                style={{
                  marginTop: "6px",
                  background: "transparent",
                  border: "none",
                  color: copiedId === msg.id ? "#a3f7bf" : "rgba(255,255,255,0.4)",
                  fontSize: "12px",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "4px",
                  padding: "0 4px",
                  fontFamily: "var(--font-space-mono), monospace",
                  transition: "color 0.2s",
                }}
                onMouseEnter={(e) => {
                  if (copiedId !== msg.id) e.currentTarget.style.color = "rgba(255,255,255,0.8)";
                }}
                onMouseLeave={(e) => {
                  if (copiedId !== msg.id) e.currentTarget.style.color = "rgba(255,255,255,0.4)";
                }}
              >
                {copiedId === msg.id ? (
                  <><span>✓</span> Copied</>
                ) : (
                  <>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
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
              <div style={{
                padding: "12px 18px",
                borderRadius: "20px 20px 20px 4px",
                background: "linear-gradient(135deg, rgba(160,120,255,0.25), rgba(120,80,255,0.1))",
                border: "1px solid rgba(180,140,255,0.4)",
                borderTop: "1px solid rgba(255,255,255,0.3)",
                display: "flex",
                gap: "5px",
                alignItems: "center",
                boxShadow: "0 4px 20px rgba(160,120,255,0.2)",
                backdropFilter: "blur(10px)",
              }}>
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    style={{
                      width: "7px",
                      height: "7px",
                      borderRadius: "50%",
                      background: "rgba(230,200,255,0.9)",
                      display: "inline-block",
                      animation: `bounce 1.2s ease-in-out ${i * 0.2}s infinite`,
                    }}
                  />
                ))}
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input Bar */}
        <div
          className="px-5 py-4 flex-shrink-0"
          style={{ 
            borderTop: "1px solid rgba(255,255,255,0.15)",
            background: "rgba(0,0,0,0.1)"
          }}
        >
          <div style={{
            display: "flex",
            gap: "8px",
            background: "rgba(255,255,255,0.08)",
            border: "1px solid rgba(255,255,255,0.2)",
            borderTop: "1px solid rgba(255,255,255,0.3)",
            borderRadius: "12px",
            padding: "8px 12px",
            alignItems: "flex-end", // Align items to bottom so buttons stay at the bottom when textarea grows
            boxShadow: "inset 0 2px 5px rgba(0,0,0,0.1)",
          }}>
            <textarea
              ref={inputRef}
              value={input}
              rows={1}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                // If they press Enter without Shift, send it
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
                padding: "2px 0", // Fix visual alignment with buttons
                lineHeight: "1.4",
              }}
            />

            {/* Microphone Button */}
            <button
              onClick={toggleListen}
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
                marginBottom: "2px", // align with single line textarea text
              }}
              title="Voice Typing"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path>
                <path d="M19 10v2a7 7 0 0 1-14 0v-2"></path>
                <line x1="12" y1="19" x2="12" y2="23"></line>
                <line x1="8" y1="23" x2="16" y2="23"></line>
              </svg>
            </button>

            <button
              onClick={send}
              style={{
                background: "rgba(255,255,255,0.15)",
                border: "1px solid rgba(255,255,255,0.3)",
                borderRadius: "8px",
                color: "#ffffff",
                padding: "8px 16px",
                fontSize: "12px",
                letterSpacing: "0.15em",
                fontWeight: 600,
                cursor: "pointer",
                fontFamily: "var(--font-space-mono), monospace",
                whiteSpace: "nowrap",
                flexShrink: 0,
                transition: "all 0.2s",
                boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = "rgba(255,255,255,0.25)";
                e.currentTarget.style.transform = "translateY(-1px)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = "rgba(255,255,255,0.15)";
                e.currentTarget.style.transform = "translateY(0)";
              }}
            >
              SEND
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
