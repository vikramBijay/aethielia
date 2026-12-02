import { ChatMessage } from "./types";

// A list of completely free models available on OpenRouter.
// If one fails or is rate-limited, the router will automatically try the next one.
const FREE_MODELS = [
  "openrouter/free",                      // Auto-balancer
  "nvidia/nemotron-3.5-lightning:free",   // Fast, less crowded
  "cohere/north-mini-code:free",          // Great for coding tasks
  "google/gemma-4-31b-it:free",           // High quality, but often busy
  "qwen/qwen3.8-27b:free",                // Solid backup
  "nex-agi/nex-n2.5-mini:free"            // Unknown but confirmed free right now
];

export async function callLLM(systemPrompt: string, history: ChatMessage[]) {
  const formattedMessages = [
    { role: "system", content: systemPrompt },
    ...history.map(msg => ({
      role: msg.role === "aethelia" ? "assistant" : "user",
      content: msg.text
    }))
  ];

  let lastError = "";

  for (const model of FREE_MODELS) {
    try {
      console.log(`[LLM Router] Attempting to use model: ${model}`);
      
      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${process.env.OPENROUTER_API_KEY}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "http://localhost:3000",
          "X-Title": "Aethelia V1",
        },
        body: JSON.stringify({
          model: model,
          messages: formattedMessages,
        }),
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`Status ${response.status} - ${errText}`);
      }

      const data = await response.json();
      
      const remainingRequests = response.headers.get("x-ratelimit-remaining-requests") || "Unlimited";
      const usage = data.usage?.total_tokens || 0;
      
      return {
        content: data.choices[0].message.content,
        usage,
        remainingRequests
      };

    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[LLM Router] Model ${model} failed:`, message);
      lastError = message;
    }
  }

  throw new Error(`All free models failed. Last error: ${lastError}`);
}

