import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const configured = Boolean(process.env.OPENROUTER_API_KEY?.trim());

  return NextResponse.json(
    {
      ok: true,
      service: "aethelia",
      configured,
      timestamp: new Date().toISOString(),
    },
    { status: 200 }
  );
}
