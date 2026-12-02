import { NextResponse } from "next/server";
import { callLLM } from "@/lib/llmRouter";
import { AETHELIA_SYSTEM_PROMPT } from "@/lib/systemPrompt";
import { ChatMessage, AetheliaResponse } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    
    // Ensure we actually got an array of messages from the frontend
    if (!body.messages || !Array.isArray(body.messages)) {
      return NextResponse.json({ error: "Missing or invalid messages array" }, { status: 400 });
    }

    const history: ChatMessage[] = body.messages;

    // 1. Call the LLM Router with our highly-optimized System Prompt
    const llmResult = await callLLM(AETHELIA_SYSTEM_PROMPT, history);

    // 2. Clean the output (Extract JSON block using a robust regex)
    let cleanedResponse = llmResult.content.trim();
    const jsonMatch = cleanedResponse.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    if (jsonMatch) {
      cleanedResponse = jsonMatch[1].trim();
    }

    // 3. Safely parse the JSON
    let parsedData: AetheliaResponse;
    try {
      parsedData = JSON.parse(cleanedResponse);
    } catch {
      console.error("[API Error] Failed to parse LLM output as JSON:", llmResult.content);
      
      // Fallback if the LLM completely ignored the JSON instruction
      parsedData = {
        type: "question",
        content: "Ugh, my translation circuits glitched. The LLM returned bad JSON. Can you rephrase?"
      };
    }

    // 4. Send the structured data back to the Chat UI
    return NextResponse.json({
      ...parsedData,
      usage: llmResult.usage,
      remainingRequests: llmResult.remainingRequests
    });

  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("[API Error] Internal server error:", error);
    
    // Fallback if the OpenRouter API fails entirely
    return NextResponse.json(
      { 
        type: "question", 
        content: `I'm completely offline right now. Try again later. (Error: ${message})` 
      }, 
      { status: 500 }
    );
  }
}

