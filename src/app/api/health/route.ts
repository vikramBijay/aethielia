import { NextResponse } from "next/server";
import { FREE_TEXT_MODELS, FREE_VISION_MODELS } from "@/lib/llmRouter";

export const dynamic = "force-dynamic";

export async function GET() {
  const configured = Boolean(process.env.OPENROUTER_API_KEY?.trim());

  return NextResponse.json(
    {
      ok: true,
      service: "aethelia",
      configured,
      textModels: FREE_TEXT_MODELS,
      visionModels: FREE_VISION_MODELS,
      timestamp: new Date().toISOString(),
    },
    { status: 200 }
  );
}
