# Polymarket Research Agent

A read-only research assistant deployable on **Vercel**. It pulls live odds from
Polymarket's public Gamma API and uses **Claude** (with live web search) to produce
an independent fair-value estimate for each market, flagging where the price *looks*
mispriced — and explaining why.

> ⚠️ **This is a research tool, not a money machine and not betting advice.**
> Prediction markets are usually well-calibrated; the agent's "edge" is an opinion
> and is often wrong. The agent never places bets and never tells you how much to
> stake. You can lose money. Do your own thinking.

## What it does

- **`/api/markets`** — fetches the top active markets by volume from Polymarket.
- **`/api/analyze`** — given a market, Claude researches the question on the web,
  estimates the true probability of the primary outcome, compares it to the market
  price, and returns an `edge`, a `confidence` level, and written reasoning.
- A simple UI lists markets and lets you analyze each one on demand.

## Architecture

```
Browser ──► /api/markets  ──► Polymarket Gamma API (public, no auth)
        ──► /api/analyze  ──► Claude (claude-opus-4-8) + web_search tool
```

All Claude calls happen server-side, so your `ANTHROPIC_API_KEY` is never exposed
to the browser.

## Local development

```bash
npm install
cp .env.example .env.local      # add your ANTHROPIC_API_KEY
npm run dev                     # http://localhost:3000
```

Get an API key at <https://console.anthropic.com/>.

## Deploy to Vercel

1. Push this folder to a GitHub repo.
2. In Vercel: **New Project → Import** the repo (Vercel auto-detects Next.js).
3. Add an environment variable **`ANTHROPIC_API_KEY`** in Project Settings →
   Environment Variables.
4. Deploy.

Or from the CLI:

```bash
npm i -g vercel
vercel            # follow prompts
vercel env add ANTHROPIC_API_KEY
vercel --prod
```

The `/api/analyze` route sets `maxDuration = 300` because web research + reasoning
can take a while. On Vercel's Hobby plan the function timeout is lower than 300s; if
analyses time out, upgrade the plan or lower the model `effort` in `lib/analyze.ts`.

## Configuration

| Env var             | Default            | Purpose                              |
| ------------------- | ------------------ | ------------------------------------ |
| `ANTHROPIC_API_KEY` | — (required)       | Your Anthropic API key.              |
| `ANALYSIS_MODEL`    | `claude-opus-4-8`  | Override the analysis model.         |

## Honest limitations

- **No guaranteed profit.** If a reliable money-printing bot existed, nobody would
  sell it. The market price already reflects the public information the agent finds.
- **The agent can be confidently wrong.** Treat every "edge" as a hypothesis to
  investigate, not a signal to act on.
- **Want to test an idea safely first?** Paper-trade: record the agent's calls and
  the eventual resolutions, and see whether its "edges" actually beat the market
  before risking real money.
