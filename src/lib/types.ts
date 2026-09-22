// Defines a single message in the chat UI
export interface ChatMessage {
  id: number;
  role: "user" | "aethelia";
  text: string;
  messageType?: "question" | "final_prompt";
}

// Defines the strict JSON structure the AI will return to our backend
export interface AetheliaResponse {
  type: "question" | "final_prompt";
  content: string;
  usage?: number;
  remainingRequests?: string;
}

