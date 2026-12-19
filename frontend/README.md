# PetroSense AI – Frontend

React 19 + Vite 8 + Tailwind v4. A soft, light dashboard UI for the PetroSense AI plan (no 3D, no animation).

## Run

```bash
cd frontend
npm install
npm run dev          # http://localhost:5173  (backend expected on http://127.0.0.1:8000)
npm run lint
npm run build
```

Copy `.env.example` to `.env.local` if you need to change anything:

| Variable | Meaning |
|---|---|
| `VITE_API_URL` | Backend origin in production (empty in dev: Vite proxies `/api`, `/health`, `/ws`) |
| `VITE_WS_URL` | WebSocket origin in production (defaults to `VITE_API_URL`) |
| `VITE_USE_MOCKS` | `true` = never call the backend; use `src/mocks` and the browser simulator |
| `VITE_BACKEND_PROXY` | Dev only: proxy target (default `http://127.0.0.1:8000`) |

## Pages

| Route | Page | What is on it |
|---|---|---|
| `/login` | Log in | Email and password (`POST /api/auth/login`). Every other page redirects here until you are signed in |
| `/signup` | Sign up | Name, email, password, terms (`POST /api/auth/register`), then back to `/login` |
| `/command-center` | Command Center | Pastel KPI cards, live plant-power chart, asset grid with sparklines; right column: health ring, plant status donut, quick Copilot questions, upcoming maintenance, live alerts |
| `/twin` | Digital Twin | 2D SVG plant map, each asset in its live status colour, click → asset drawer |
| `/sensors` | Live Sensors | 60 s / 5 min / 10 min streaming ECharts, warning/critical bands, gauges, asset + metric selector, all-assets table |
| `/anomalies` | Anomaly Center | Score timeline, asset × hour heatmap, filterable table, "Explain with AI" |
| `/pipeline` | Pipeline Flow | Pipe diagram per segment with the leak position marked, pressure profile, inlet/outlet flow balance |
| `/maintenance` | Predictive Maintenance | RUL countdown ring, failure-probability gauge, SHAP-style "Why?" bars, 7-day schedule |
| `/energy` | Energy & Forecast | Forecast + confidence band + actuals, peak windows, waste cards, savings counter, top consumers |
| `/analytics` | Analytics & Reports | 14-day trends, week-over-week compare, correlation heatmap, auto-insights, CSV / PDF export |
| `/alerts` | Alerts Center | Timeline, filters, acknowledge / resolve, AI explanation (`?alert=<id>` opens one) |

Everywhere: AI Copilot panel, **Demo Mode** panel (bottom left), **Ctrl+K** command menu,
**TV / Wall mode** (top-bar TV icon: full screen, rotates pages every 20 s, Esc exits),
critical-alert popup + alarm sound on any page, skeletons, empty and error states, responsive layout.
Every page is a lazy chunk; ECharts loads only with the pages that use it.

## Data sources

`src/data/LiveEngine.jsx` picks the source and feeds the shared store (`src/store/live.js`):

- **Backend** (default when `/health` answers): `GET /api/assets` + `WS /ws/live` (the access token is the first message).
- **Simulator**: browser simulation of the 8 seeded assets. Used when the backend is offline,
  when `VITE_USE_MOCKS=true`, or when "Simulator" is picked in Demo Mode.

Endpoints from `docs/api.md` that the backend does not have yet are tried first and, if they
fail, replaced by **contract-shaped sample data** computed from the live readings
(`src/data/derive.js`). Cards using it show a **Sample data** badge; with a real endpoint they show **Live API**.

All contract endpoints now exist in the backend (`docs/api.md`, "Implementation status").
The sample fallback is used only when the backend is offline, in mock mode, or when a
model is not trained yet (maintenance / forecast answer 503).

Faults simulated in the browser are overlaid on the API data for the faulted assets, and the
Copilot receives what the screen shows as `live_context`, so its answers match the dashboard.
If the backend's newest reading is more than 2 minutes old (no live sensor loop on the server),
a banner says so and offers the simulator.

**Copilot:** it stays on the real backend (Gemini + SOP knowledge base) whenever the backend
is reachable, also in Simulator mode. Gemini "high demand" (503) / quota errors fall back
to `GEMINI_FALLBACK_MODELS` (default `gemini-2.5-flash-lite,gemini-2.5-flash`).

## Styling

Soft dashboard theme (health-dashboard style): light cool-grey page, floating white sidebar with a
filled indigo active pill, a header with greeting, search (Ctrl K), notifications dropdown and a
profile menu, large rounded white cards, and pastel stat cards with coloured icon bubbles.
No 3D and no animation (ECharts animation is off). The log in and sign up pages have a full-screen
plant video behind a dark card (`src/features/auth/`, video in `src/assets/auth/`).

- Tokens and classes are in `src/index.css`: `glass` (card), `tint-indigo|mint|peach|sky|rose|amber|violet`,
  `bubble`, `btn` (`btn-primary`, `btn-secondary`, `btn-accent`, `btn-danger`, `btn-success`, `btn-sm`,
  `btn-lg`), `btn-icon`, `field`, `chip`.
- `StatCard` in `src/components/ui.jsx` is the pastel KPI card used on every page.
- Default chart colours are `PALETTE` in `src/lib/chartTheme.js`.

If the UI ever shows plain unstyled text, restart `npm run dev` (a server started before
`npm install` cannot load the stylesheet).

## Demo Mode faults

| Fault | Default asset | Backend mode | Simulator mode |
|---|---|---|---|
| Overheating | H-301 | `POST /api/demo/inject-fault` `high_temperature` | simulated |
| Bearing wear | P-101 | `high_vibration` | simulated |
| Blockage | PL-1 | `high_pressure` | simulated |
| Pipeline leak | PL-3 | `pipeline_leak` | simulated |
| Stuck sensor | C-201 | `stuck_sensor` | simulated |
| Energy spike | M-401 | `energy_spike` | simulated |

In Simulator mode the faults also raise alerts in the browser (marked `local`), so the
detection → alert → critical popup → Copilot flow works for all six. "Reset all" clears them and
calls `POST /api/demo/reset` for every asset in backend mode.
