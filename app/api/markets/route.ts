import { NextResponse } from "next/server";
import { fetchMarkets } from "@/lib/polymarket";

export const runtime = "nodejs";
export const revalidate = 60;

export async function GET() {
  try {
    const markets = await fetchMarkets(24);
    return NextResponse.json({ markets });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
