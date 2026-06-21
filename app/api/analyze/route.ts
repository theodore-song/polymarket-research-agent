import { NextResponse } from "next/server";
import { fetchMarket } from "@/lib/polymarket";
import { analyzeMarket } from "@/lib/analyze";

export const runtime = "nodejs";
// Web search + reasoning can take a while; give the function room.
export const maxDuration = 300;

export async function POST(req: Request) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json(
      { error: "ANTHROPIC_API_KEY is not set on the server." },
      { status: 500 },
    );
  }

  let body: { id?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.id) {
    return NextResponse.json({ error: "Missing market id" }, { status: 400 });
  }

  try {
    const market = await fetchMarket(body.id);
    if (!market) {
      return NextResponse.json({ error: "Market not found" }, { status: 404 });
    }
    const analysis = await analyzeMarket(market);
    return NextResponse.json({ market, analysis });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
