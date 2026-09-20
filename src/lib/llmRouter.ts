import { ChatMessage } from "./types";

// A list of completely free models available on OpenRouter.
// If one fails or is rate-limited, the router will automatically try the next one.
const FREE_MODELS = [
  "google/gemini-2.0-flash-lite-preview-02-05:free", // Extremely fast
  "meta-llama/llama-3-8b-instruct:free",           // Reliable fallback
  "mistralai/mistral-7b-instruct:free"             // Second fallback
];

export async function callLLM(systemPrompt: string, history: ChatMessage[]) {
  // 1. Format the messages for OpenRouter
  // OpenRouter expects the roles to be strictly "system", "user", or "assistant".
  const formattedMessages = [
    { role: "system", content: systemPrompt },
    ...history.map(msg => ({
      role: msg.role === "aethelia" ? "assistant" : "user",
      content: msg.text
    }))
  ];

  // 2. The Router Fallback Loop
  for (const model of FREE_MODELS) {
    try {
      console.log(`[LLM Router] Attempting to use model: ${model}`);
      
      // Make the actual HTTP request to OpenRouter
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

      // If the API says "Too Many Requests" (429) or fails, throw an error to trigger the catch block
      if (!response.ok) {
        throw new Error(`OpenRouter error: ${response.status}`);
      }

      // Parse the JSON response from OpenRouter
      const data = await response.json();
      
      // Return the successful text and stop the loop!
      return data.choices[0].message.content;

    } catch (error) {
      console.error(`[LLM Router] Model ${model} failed. Trying next...`);
      // The loop will simply continue to the next model in the FREE_MODELS array.
    }
  }

  // 3. If ALL models in the array fail, we crash gracefully.
  throw new Error("All free models failed or are currently overloaded. Please try again later.");
}

