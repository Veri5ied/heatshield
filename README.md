# HeatShield AI (TanStack Start)

HeatShield AI is a full-stack hackathon prototype for extreme-heat emergency planning.

It predicts neighborhood-level heat risk, estimates potential ER pressure, simulates intervention impact, and generates a city response playbook.

This version uses live public data:

- Open-Meteo for current weather and AQI
- OpenStreetMap (Overpass API) for neighborhood and civic infrastructure signals
- Gemini API for generated response plans

## Why heatshield?

- Cross-theme fit: AI/ML + Data + Healthcare + Sustainability.
- Clear social impact with measurable outputs.
- Strong live demo flow in under 3 minutes.
- Built as a real full-stack TanStack Start app, not a static mock.

## Features

- Scenario simulation using server-side scoring logic and live city signals.
- Search and run any city worldwide via Open-Meteo geocoding (not limited to seeded cities).
- Interactive neighborhood risk map with ranked hotspots.
- Intervention impact model (cooling centers, outreach, mobile clinics).
- AI playbook generation with Gemini + deterministic local fallback.
- API route at `/api/health` for service status checks.

## Stack

- TanStack Start (React + file-based routing)
- Server Functions (`createServerFn`) for backend logic
- API Routes for external health checks
- Tailwind CSS v4 + custom theme tokens

## Run locally

```bash
pnpm install
pnpm dev
```

App runs on [http://localhost:3000](http://localhost:3000).

## Optional AI setup

Set Gemini credentials if you want LLM-generated playbooks:

```bash
export GEMINI_API_KEY=your_key_here
export GEMINI_MODELS=gemini-2.5-flash-lite,gemini-2.5-flash,gemini-flash-latest
```

If `GEMINI_API_KEY` is missing (or all configured models fail), the app automatically returns a deterministic local response template.

## Build

```bash
pnpm build
```

## Deployment (Node server)

This app builds a Nitro Node server at `.output/server/index.mjs`.

Use these commands on your host:

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm start
```

### Required environment variables

- `GEMINI_API_KEY` (required for AI playbook generation)
- `GEMINI_MODELS` (optional, comma-separated failover list)

You can copy values from `.env.example`.

### Quick deploy recipe (Railway/Render/Fly)

1. Connect the repo.
2. Set build command to `pnpm build`.
3. Set start command to `pnpm start`.
4. Add env vars from `.env.example`.
5. Deploy.

## Project structure

- `src/routes/index.tsx`
  Main dashboard UI + server functions for scenario runs and playbook generation.
- `src/routes/api.health.ts`
  API route for status checks.
- `src/lib/heat/data.ts`
  City metadata plus offline fallback neighborhoods (used only if live APIs fail).
- `src/lib/heat/scoring.ts`
  Risk scoring, intervention simulation, summary metrics.
- `src/lib/heat/live-data.ts`
  Live Open-Meteo and OpenStreetMap ingestion + caching + fallback.
- `src/lib/heat/planner.ts`
  Gemini plan generation + fallback template logic.
- `src/lib/heat/types.ts`
  Shared domain types.

## Demo flow (for judges)

1. Select a city and increase temperature/humidity/grid stress.
   You can also search and add any city directly in the controls panel.
2. Click `Run Heat Simulation` to update map and risk rankings.
3. Show projected ER load and prevented cases.
4. Click `Generate AI Playbook` to produce a 72-hour response plan.
5. Mention fallback reliability: no API key still gives a complete plan.
