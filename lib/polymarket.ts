// Thin client for Polymarket's public Gamma API (read-only, no auth required).
// Docs: https://docs.polymarket.com/  (Gamma markets endpoint)

const GAMMA_BASE = "https://gamma-api.polymarket.com";

export interface MarketOutcome {
  label: string;
  /** Implied probability in [0,1] as priced by the market. */
  price: number;
}

export interface Market {
  id: string;
  slug: string;
  question: string;
  description?: string;
  outcomes: MarketOutcome[];
  volume: number;
  liquidity: number;
  endDate?: string;
  url: string;
}

/** Gamma returns several numeric-ish fields as JSON-encoded strings. Parse defensively. */
function parseJsonArray(value: unknown): string[] {
  if (Array.isArray(value)) return value as string[];
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function toNumber(value: unknown): number {
  const n = typeof value === "string" ? parseFloat(value) : (value as number);
  return Number.isFinite(n) ? n : 0;
}

function normalizeMarket(raw: any): Market | null {
  const labels = parseJsonArray(raw.outcomes);
  const prices = parseJsonArray(raw.outcomePrices).map(toNumber);
  if (labels.length === 0 || labels.length !== prices.length) return null;

  const outcomes: MarketOutcome[] = labels.map((label, i) => ({
    label,
    price: prices[i],
  }));

  const slug = raw.slug ?? "";
  return {
    id: String(raw.id ?? raw.conditionId ?? slug),
    slug,
    question: raw.question ?? raw.title ?? "Untitled market",
    description: raw.description ?? undefined,
    outcomes,
    volume: toNumber(raw.volumeNum ?? raw.volume),
    liquidity: toNumber(raw.liquidityNum ?? raw.liquidity),
    endDate: raw.endDate ?? undefined,
    url: slug ? `https://polymarket.com/event/${slug}` : "https://polymarket.com",
  };
}

/** Fetch active, liquid markets ordered by volume. */
export async function fetchMarkets(limit = 24): Promise<Market[]> {
  const params = new URLSearchParams({
    closed: "false",
    active: "true",
    archived: "false",
    order: "volumeNum",
    ascending: "false",
    limit: String(limit),
  });

  const res = await fetch(`${GAMMA_BASE}/markets?${params}`, {
    headers: { Accept: "application/json" },
    // Cache for a minute on Vercel's edge to avoid hammering Gamma.
    next: { revalidate: 60 },
  });

  if (!res.ok) {
    throw new Error(`Polymarket Gamma API error: ${res.status} ${res.statusText}`);
  }

  const data = (await res.json()) as any[];
  return data
    .map(normalizeMarket)
    .filter((m): m is Market => m !== null && m.outcomes.length > 0);
}

/** Fetch a single market by id or slug (used by the analysis route). */
export async function fetchMarket(idOrSlug: string): Promise<Market | null> {
  // Gamma supports lookup by slug; fall back to scanning the top markets by id.
  const bySlug = await fetch(
    `${GAMMA_BASE}/markets?slug=${encodeURIComponent(idOrSlug)}`,
    { headers: { Accept: "application/json" }, next: { revalidate: 60 } },
  );
  if (bySlug.ok) {
    const arr = (await bySlug.json()) as any[];
    if (Array.isArray(arr) && arr.length > 0) {
      const m = normalizeMarket(arr[0]);
      if (m) return m;
    }
  }

  const all = await fetchMarkets(100);
  return all.find((m) => m.id === idOrSlug || m.slug === idOrSlug) ?? null;
}
