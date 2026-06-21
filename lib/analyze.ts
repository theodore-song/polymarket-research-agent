import Anthropic from "@anthropic-ai/sdk";
import type { Market } from "./polymarket";

const MODEL = process.env.ANALYSIS_MODEL ?? "claude-opus-4-8";

export interface Analysis {
  /** The agent's own fair-value estimate for the primary outcome, 0..1. */
  fairProbability: number | null;
  /** What the market currently prices the primary outcome at, 0..1. */
  marketProbability: number;
  /** fairProbability - marketProbability (positive = agent thinks it's underpriced). */
  edge: number | null;
  confidence: "low" | "medium" | "high" | null;
  /** "lean_yes" | "lean_no" | "fair" | "uncertain" */
  recommendation: string | null;
  /** Markdown reasoning shown to the user. */
  reasoning: string;
}

const SYSTEM = `You are a careful, calibrated prediction-market research analyst.

Your job: given a Polymarket market and its current prices, research the question
using web search and produce an INDEPENDENT estimate of the true probability, then
compare it to what the market is pricing.

Hard rules:
- You are an analyst, not a bettor. Never tell the user to place a specific wager
  or stake an amount. Surface analysis; the human decides.
- The market price is the crowd's forecast and is usually well-calibrated. Only
  claim an "edge" when you have a concrete, defensible reason (new information,
  a structural mispricing, a base-rate the crowd is ignoring). Default to "no edge".
- Be honest about uncertainty. If you can't find good information, say so and set
  confidence to "low".
- Account for the fact that markets already reflect public information you find.

Search the web for current, relevant information before answering.

End your response with a fenced \`\`\`json block (and nothing after it) of the form:
{
  "fair_probability": <number 0..1 or null>,
  "confidence": "low" | "medium" | "high",
  "recommendation": "lean_yes" | "lean_no" | "fair" | "uncertain",
  "summary": "<one sentence>"
}`;

function buildPrompt(market: Market): string {
  const priced = market.outcomes
    .map((o) => `  - ${o.label}: ${(o.price * 100).toFixed(1)}%`)
    .join("\n");

  return `Market: ${market.question}

Current market prices (implied probabilities):
${priced}

${market.description ? `Market description:\n${market.description}\n` : ""}
${market.endDate ? `Resolves around: ${market.endDate}\n` : ""}
Volume: $${Math.round(market.volume).toLocaleString()} | Liquidity: $${Math.round(
    market.liquidity,
  ).toLocaleString()}

Research this question and estimate the true probability of the FIRST listed outcome
("${market.outcomes[0].label}"). Then compare your estimate to the market price and
explain whether there appears to be any genuine mispricing — or, as is usually the
case, whether the market looks fairly priced.`;
}

function extractJson(text: string): Partial<{
  fair_probability: number | null;
  confidence: string;
  recommendation: string;
  summary: string;
}> {
  const match = text.match(/```json\s*([\s\S]*?)\s*```/i);
  if (!match) return {};
  try {
    return JSON.parse(match[1]);
  } catch {
    return {};
  }
}

export async function analyzeMarket(market: Market): Promise<Analysis> {
  const client = new Anthropic(); // reads ANTHROPIC_API_KEY from env

  const messages: Anthropic.MessageParam[] = [
    { role: "user", content: buildPrompt(market) },
  ];

  let response = await client.messages.create({
    model: MODEL,
    max_tokens: 16000,
    thinking: { type: "adaptive" },
    output_config: { effort: "high" },
    system: SYSTEM,
    tools: [{ type: "web_search_20260209", name: "web_search" }],
    messages,
  });

  // Server-side tool loop may pause after several iterations; resume until done.
  let continuations = 0;
  while (response.stop_reason === "pause_turn" && continuations < 5) {
    messages.push({ role: "assistant", content: response.content });
    response = await client.messages.create({
      model: MODEL,
      max_tokens: 16000,
      thinking: { type: "adaptive" },
      output_config: { effort: "high" },
      system: SYSTEM,
      tools: [{ type: "web_search_20260209", name: "web_search" }],
      messages,
    });
    continuations++;
  }

  const text = response.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();

  const parsed = extractJson(text);
  const reasoning = text.replace(/```json[\s\S]*?```/i, "").trim();

  const marketProbability = market.outcomes[0].price;
  const fairProbability =
    typeof parsed.fair_probability === "number" ? parsed.fair_probability : null;
  const edge =
    fairProbability !== null ? fairProbability - marketProbability : null;

  const confidence =
    parsed.confidence === "low" ||
    parsed.confidence === "medium" ||
    parsed.confidence === "high"
      ? parsed.confidence
      : null;

  return {
    fairProbability,
    marketProbability,
    edge,
    confidence,
    recommendation: parsed.recommendation ?? null,
    reasoning: reasoning || text,
  };
}
