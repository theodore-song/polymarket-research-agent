"use client";

import { useEffect, useState } from "react";

interface Outcome {
  label: string;
  price: number;
}
interface Market {
  id: string;
  question: string;
  outcomes: Outcome[];
  volume: number;
  liquidity: number;
  endDate?: string;
  url: string;
}
interface Analysis {
  fairProbability: number | null;
  marketProbability: number;
  edge: number | null;
  confidence: string | null;
  recommendation: string | null;
  reasoning: string;
}

function pct(n: number) {
  return `${(n * 100).toFixed(1)}%`;
}

function EdgeStat({ edge }: { edge: number | null }) {
  if (edge === null) return <span className="value edge-flat">n/a</span>;
  const cls = Math.abs(edge) < 0.03 ? "edge-flat" : edge > 0 ? "edge-pos" : "edge-neg";
  const sign = edge > 0 ? "+" : "";
  return (
    <span className={`value ${cls}`}>
      {sign}
      {(edge * 100).toFixed(1)} pts
    </span>
  );
}

export default function Home() {
  const [markets, setMarkets] = useState<Market[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [analyses, setAnalyses] = useState<Record<string, Analysis>>({});
  const [analyzing, setAnalyzing] = useState<Record<string, boolean>>({});

  async function loadMarkets() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/markets");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to load markets");
      setMarkets(data.markets);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load markets");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadMarkets();
  }, []);

  async function analyze(id: string) {
    setAnalyzing((s) => ({ ...s, [id]: true }));
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Analysis failed");
      setAnalyses((s) => ({ ...s, [id]: data.analysis }));
    } catch (e) {
      setAnalyses((s) => ({
        ...s,
        [id]: {
          fairProbability: null,
          marketProbability: 0,
          edge: null,
          confidence: null,
          recommendation: null,
          reasoning: `Error: ${e instanceof Error ? e.message : "failed"}`,
        },
      }));
    } finally {
      setAnalyzing((s) => ({ ...s, [id]: false }));
    }
  }

  return (
    <div className="container">
      <header>
        <h1>Polymarket Research Agent</h1>
        <p>Live odds + an independent, web-researched fair-value estimate from Claude.</p>
      </header>

      <div className="disclaimer">
        <strong>Research tool, not betting advice.</strong> This estimates whether a
        market <em>looks</em> mispriced and explains why. Markets are usually
        well-calibrated; a flagged "edge" is the agent&apos;s opinion, often wrong. It
        never places bets and never tells you how much to stake. You alone decide what
        to do with the analysis, and you can lose money.
      </div>

      <div className="toolbar">
        <button className="secondary" onClick={loadMarkets} disabled={loading}>
          {loading ? "Loading…" : "Refresh markets"}
        </button>
      </div>

      {error && <p className="error">{error}</p>}

      {markets.map((m) => {
        const a = analyses[m.id];
        const busy = analyzing[m.id];
        return (
          <div className="market" key={m.id}>
            <h3>{m.question}</h3>
            <div className="outcomes">
              {m.outcomes.slice(0, 6).map((o, i) => (
                <span className="pill" key={i}>
                  {o.label}: {pct(o.price)}
                </span>
              ))}
            </div>
            <div className="meta">
              <span>Volume ${Math.round(m.volume).toLocaleString()}</span>
              <span>Liquidity ${Math.round(m.liquidity).toLocaleString()}</span>
              {m.endDate && <span>Ends {new Date(m.endDate).toLocaleDateString()}</span>}
              <a href={m.url} target="_blank" rel="noreferrer">
                View on Polymarket ↗
              </a>
            </div>

            {!a && (
              <button onClick={() => analyze(m.id)} disabled={busy}>
                {busy ? "Researching…" : "Analyze"}
              </button>
            )}
            {busy && !a && (
              <p className="spinner">
                Searching the web and estimating fair value… (can take 30–60s)
              </p>
            )}

            {a && (
              <div className="analysis">
                <div className="stats">
                  <div className="stat">
                    <span className="label">Market ({m.outcomes[0]?.label})</span>
                    <span className="value">{pct(a.marketProbability)}</span>
                  </div>
                  <div className="stat">
                    <span className="label">Agent fair value</span>
                    <span className="value">
                      {a.fairProbability !== null ? pct(a.fairProbability) : "n/a"}
                    </span>
                  </div>
                  <div className="stat">
                    <span className="label">Edge</span>
                    <EdgeStat edge={a.edge} />
                  </div>
                  <div className="stat">
                    <span className="label">Confidence</span>
                    <span className="value">{a.confidence ?? "n/a"}</span>
                  </div>
                  <div className="stat">
                    <span className="label">Read</span>
                    <span className="value">{a.recommendation ?? "n/a"}</span>
                  </div>
                </div>
                <div className="reasoning">{a.reasoning}</div>
                <button
                  className="secondary"
                  style={{ marginTop: 12 }}
                  onClick={() => analyze(m.id)}
                  disabled={busy}
                >
                  {busy ? "Re-running…" : "Re-analyze"}
                </button>
              </div>
            )}
          </div>
        );
      })}

      {!loading && markets.length === 0 && !error && (
        <p className="spinner">No markets returned. Try refreshing.</p>
      )}
    </div>
  );
}
