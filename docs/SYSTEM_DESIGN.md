# PetroSense AI: system design

How the whole system works, for anyone on the team who must explain it to a client's developers. Each topic starts
simple and then gives the exact details. Checked against the code on 19 Dec 2026.

In a hurry? Read sections 1, 2 and 15.

**Contents**

1. [The system in one minute](#1-the-system-in-one-minute)
2. [High-level design (HLD)](#2-high-level-design-hld)
3. [Technology, and why we chose it](#3-technology-and-why-we-chose-it)
4. [How the full stack works together](#4-how-the-full-stack-works-together)
5. [CORS, explained](#5-cors-explained)
6. [Sign-in and permissions](#6-sign-in-and-permissions)
7. [Low-level design: backend](#7-low-level-design-backend)
8. [Low-level design: frontend](#8-low-level-design-frontend)
9. [Live data](#9-live-data)
10. [Anomalies and alerts](#10-anomalies-and-alerts)
11. [Machine learning](#11-machine-learning)
12. [AI Copilot](#12-ai-copilot)
13. [Deployment](#13-deployment)
14. [Security, failures and scaling](#14-security-failures-and-scaling)
15. [Questions a client developer may ask](#15-questions-a-client-developer-may-ask)
16. [What is real and what is not yet](#16-what-is-real-and-what-is-not-yet)

More detail: [DATABASE_GUIDE.md](DATABASE_GUIDE.md) (tables), [api.md](api.md) (every endpoint),
[models.md](models.md) (ML results), [deployment.md](deployment.md) (how to deploy).

---

## 1. The system in one minute

PetroSense AI watches an oil and gas plant. It shows live sensor values, finds problems, warns people, predicts
which machine may fail, and answers questions in plain language.

It has four parts:

| Part | Like a restaurant | What it does |
|---|---|---|
| **Frontend** (React) | The dining room | The website people see and click |
| **Backend** (FastAPI) | The kitchen | Checks, calculates and decides |
| **Database** (PostgreSQL) | The store room | Remembers everything |
| **AI** (ML models and Gemini) | The specialist | Predicts failures and explains problems |

The website never goes into the store room itself. It always asks the kitchen.

The demo plant has 8 assets: two pumps (P-101, P-102), a compressor (C-201), a heat exchanger (H-301), a motor
(M-401) and three pipelines (PL-1, PL-2, PL-3). **Their sensor data is simulated.**

## 2. High-level design (HLD)

```mermaid
flowchart TB
    subgraph Browser
        UI[React website]
    end
    subgraph Server[Backend: one FastAPI process]
        API[REST API]
        WS[WebSocket /ws/live]
        JOBS[Background jobs<br/>sensors, alerts, ML, clean-up]
        ML[ML models]
        COP[AI Copilot]
    end
    DB[(PostgreSQL)]
    DISK[(Disk<br/>models, document index)]
    GEM[Google Gemini]
    MAIL[Gmail SMTP]

    UI -->|HTTPS: JSON| API
    WS -->|live readings| UI
    API --> DB
    WS --> DB
    JOBS --> DB
    JOBS --> ML
    API --> ML
    API --> COP
    COP --> DB
    COP --> DISK
    ML --> DISK
    COP -->|question + context| GEM
    JOBS -->|high and critical alerts| MAIL
```

**What each part is responsible for**

| Part | Responsible for | Not responsible for |
|---|---|---|
| Frontend | Screens, charts, sound, popups | Security decisions, storing data |
| Backend | Rules, sign-in, alerts, AI, all data access | Drawing screens |
| Database | Keeping data correct and linked | Business rules |
| Gemini | Writing Copilot answers | Alerts or predictions: these work without it |

**Three design choices to know**

1. **One backend program, not many small services** (a "modular monolith"). With one plant and a small team it is
   easier to build, test and run. The folders are separate, so a part can be split out later.
2. **Detection does not depend on the internet AI.** Alerts come from rules, limits and our own models. If Gemini
   is down, alerts still work.
3. **Rules and ML work together.** ML finds unusual patterns; hard safety limits catch the dangerous ones. ML can never
   switch a safety limit off.

## 3. Technology, and why we chose it

| Layer | Technology | Why |
|---|---|---|
| Website | React 19, Vite | Reusable components; fast builds |
| Style | Tailwind CSS 4 | One consistent look |
| Server data | TanStack Query | Fetches, caches and refreshes API data |
| Shared state | Zustand | Small store for live readings, session and alerts |
| Charts | ECharts | Handles charts that move every second |
| API | FastAPI (Python 3.11) | Fast, checks input by itself, creates its own docs at `/docs` |
| Database access | SQLAlchemy 2, psycopg 3 | Safe queries; works with PostgreSQL and SQLite |
| Database | PostgreSQL (Neon in the cloud) | Reliable, linked data, JSON support |
| Sign-in | JWT tokens, Argon2 | No session storage needed; strong password hashing |
| ML | scikit-learn, XGBoost, Prophet, SHAP | Well-known tools; SHAP explains the result |
| Copilot | Gemini, LangChain, ChromaDB, bge-small | Answers from our own documents, with sources |
| Jobs | asyncio tasks, APScheduler | No extra server needed |
| Packaging | Docker, nginx | Runs the same everywhere |
| Hosting | Render, Vercel, Neon | Managed services, little to maintain |
| Checks | GitHub Actions | Runs backend tests and the frontend build on each pull request |

## 4. How the full stack works together

The website and backend talk in three ways:

| Way | Used for | Why this one |
|---|---|---|
| **REST** (HTTP + JSON) | Login, alerts, KPIs, reports, actions | Simple: one question, one answer |
| **WebSocket** `/ws/live` | Live sensor values every 2 s | The server pushes; the browser does not keep asking |
| **SSE** (Server-Sent Events) | Copilot answers | The text appears word by word |

### One click, from start to end

An operator clicks **Acknowledge** on an alert:

```mermaid
sequenceDiagram
    actor O as Operator
    participant R as React
    participant F as FastAPI
    participant D as PostgreSQL
    O->>R: Clicks Acknowledge
    R->>R: Shows it as acknowledged at once
    R->>F: POST /api/alerts/12/ack with the token
    F->>F: CORS check, then token check
    F->>D: Load the user: exists and active?
    F->>D: Load alert 12
    F->>D: Save alert change and audit record together
    F-->>R: 200 OK
    R->>F: GET /api/alerts to show the true state
```

The screen changes before the server answers, so it feels instant. If the server refuses, an error appears and the list is
loaded again with the true state.

### Where the website finds the backend

| Setup | Website | Backend | How they connect |
|---|---|---|---|
| Docker | `localhost:8080` | `localhost:8000` | nginx forwards `/api`, `/health` and `/ws` |
| Development | `localhost:5173` | `localhost:8000` | Vite forwards the same paths |
| Cloud | Vercel address | Render address | Direct, using `VITE_API_URL` and `VITE_WS_URL` |

`VITE_...` settings are built into the website when it is built. Changing one needs a new build. They are visible to
everyone, so they must never hold a secret.

## 5. CORS, explained

**The problem.** A browser calls two addresses the same **origin** only if the scheme (`https`), host and port all match.
By default, a page from one origin cannot read answers from another. This protects users from other websites.

**The solution.** CORS lets a server say: "I allow this website." The browser checks that permission.

**When we need it**

| Setup | CORS needed? | Why |
|---|---|---|
| Docker and development | No | The browser sees one origin; nginx or Vite forwards the calls |
| Cloud (Vercel + Render) | **Yes** | Two different hosts |

**What happens in the cloud**

```mermaid
sequenceDiagram
    participant B as Browser (website on Vercel)
    participant S as Backend (Render)
    B->>S: OPTIONS /api/alerts, Origin: the Vercel address
    Note over B,S: "Preflight": asks for permission first
    S-->>B: 200, Access-Control-Allow-Origin: the Vercel address
    B->>S: GET /api/alerts with the token
    S-->>B: Data, with the same Allow-Origin header
    Note over B: Origin matches, so the page may read it
```

The preflight happens because our requests carry an `Authorization` header and use JSON. The browser may remember the
permission for 10 minutes.

**Our settings** ([`backend/app/main.py`](../backend/app/main.py))

| Setting | Value | Meaning |
|---|---|---|
| `allow_origins` | The list in `CORS_ORIGINS` | Only our own websites. We do not use `*` |
| `allow_methods` | all | GET, POST and so on |
| `allow_headers` | all | Includes `Authorization` |
| `allow_credentials` | true | Allowed, although we use no cookies |

```
CORS_ORIGINS=https://your-website.vercel.app
```

Write the scheme and host exactly, with **no slash at the end**. Separate several with commas. Restart the backend after a
change.

**Tested on 19 Dec 2026** on the running backend:

| Website asking | Answer |
|---|---|
| `http://localhost:8080` (on the list) | 200, with `access-control-allow-origin: http://localhost:8080` |
| `https://evil.example` (not on the list) | 400 `Disallowed CORS origin` |

**Three things people often get wrong**

- **CORS is not a login.** Only browsers follow it. A tool like `curl` or Postman ignores it. The token protects the data.
- **CORS does not cover WebSockets.** That is why `/ws/live` checks the token itself.
- **"CORS error" can hide another problem.** If the backend is down, the browser may still show a CORS message. Check
  `/health` first.

## 6. Sign-in and permissions

```mermaid
sequenceDiagram
    participant W as Website
    participant B as Backend
    participant D as Database
    W->>B: Email and password
    B->>D: Find the user
    B->>B: Compare with the Argon2 hash
    B-->>W: JWT token, valid 8 hours
    W->>W: Keep it in localStorage
    W->>B: Every request: Authorization: Bearer (token)
    B->>B: Check the signature and expiry
    B->>D: Is the user still there and active?
    B-->>W: Data, or 401
```

**What is a JWT?** A short signed text with the user's ID, role and expiry time. The backend signs it with `JWT_SECRET`
(HS256). Anyone holding it can read it, but nobody can change it without breaking the signature. It contains no password or email.

**Why check the database as well?** So that blocking a user (`is_active = false`) works on their next request, not 8
hours later.

| Who | Can do |
|---|---|
| Not signed in | Health check, sign up, log in |
| **Operator** | All pages, acknowledge and resolve alerts, Copilot, Demo Mode |
| **Manager** | All of that, plus send a test email, and (through the API) retrain models and read the audit log |

- Sign-up always creates an **operator**. The first manager comes from `MANAGER_EMAIL` and `MANAGER_PASSWORD`.
- `ALLOW_SIGNUP=false` closes sign-up.
- The website hides pages from people who are not signed in, but the **backend** does the real protection.
- On a 401 the website removes the token and opens the login page.

## 7. Low-level design: backend

### 7.1 Layers

```mermaid
flowchart TB
    R[Routes: app/api<br/>read the request, return JSON] --> S[Services: app/services<br/>rules and decisions]
    R --> M[ML and Copilot: ml, copilot]
    S --> M
    R --> DB
    S --> DB[Database: app/db<br/>tables and sessions]
    M --> DB
    C[Core: app/core, app/config<br/>security and settings] --> R
```

| Folder or file | Job |
|---|---|
| `app/main.py` | Starts everything: CORS, routes, background jobs |
| `app/config.py` | Reads settings; refuses unsafe ones |
| `app/core/security.py` | Passwords, tokens, role checks |
| `app/api/` | One file per area |
| `app/services/sensor_simulator.py` | Creates the demo sensor values |
| `app/services/anomaly_engine.py` | Scores each reading |
| `app/services/pipeline_detector.py` | Checks for leaks and blockages |
| `app/services/alert_engine.py` | Decides when to raise an alert |
| `app/services/mailer.py` | Sends alert emails |
| `app/services/plant.py` | Shared limits, health and energy calculations |
| `ml/` | Training, predictions, forecast, scheduler |
| `copilot/` | Document search, Gemini, safety checks |

### 7.2 What runs in the background

| Job | How often | What it does |
|---|---|---|
| Sensor simulator | 1 s (2 s in the Render settings) | Writes one reading per asset |
| Alert engine | 3 s | Checks the newest readings |
| Predictions | 60 s | Predicts the 5 machines |
| Clean-up | 10 min | Deletes old simulator readings |
| Forecast refresh | 1 hour | Updates the energy forecast |
| Email sender | When needed | Sends one email at a time, with one retry |

They run in separate threads, so a slow job does not stop the API. If one run fails, it is logged and the next run
still happens.

### 7.3 The API

34 REST endpoints and 1 WebSocket. Try them at `/docs` on the backend.

| Area | Endpoints |
|---|---|
| Health | `GET /health` |
| Sign-in | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` |
| Assets and readings | `GET /api/assets`, `/api/readings/latest`, `/api/readings/history` |
| Live | `WS /ws/live` |
| Alerts | `GET /api/alerts`, `POST /api/alerts/{id}/ack`, `POST /api/alerts/{id}/resolve`, `GET /api/alerts/email`, `POST /api/alerts/email/test` (manager) |
| Anomalies | `GET /api/anomalies`, `/api/anomalies/heatmap` |
| Pipeline | `GET /api/pipeline/status` |
| Maintenance and energy | `GET /api/maintenance/predictions`, `/api/forecast/energy` |
| Models | `GET /api/ml/metrics`, `/api/ml/status`, `/api/ml/retrain`, `POST /api/ml/retrain` (manager) |
| Analytics | `GET /api/analytics/kpis`, `/trends`, `/history-compare`, `/energy-insights`, `GET /api/reports/export` |
| Copilot | `GET /api/copilot/status`, `/suggestions`, `POST /api/copilot/chat`, `/explain-alert`, `/explain-alert/{id}` |
| Demo Mode | `POST /api/demo/inject-fault`, `/api/demo/reset` |
| Audit | `GET /api/audit` (manager) |

**Answer codes**

| Code | Meaning |
|---|---|
| 200, 201, 202 | OK; created; started in the background |
| 400, 422 | The request is wrong |
| 401 | Not signed in, or the token is no longer valid |
| 403 | Signed in, but not allowed |
| 404 | Not found |
| 409 | Conflict: email already used, or a retrain is already running |
| 502, 503 | Mail server refused; or the database, a model or the Copilot is not ready |

## 8. Low-level design: frontend

```mermaid
flowchart TB
    APP[App.jsx<br/>page addresses] --> AUTH[Login and Sign Up]
    APP --> GUARD[RequireSignIn<br/>no token: go to login]
    GUARD --> LIVE[LiveEngine<br/>keeps live data flowing]
    GUARD --> LAY[AppLayout<br/>sidebar, top bar, alerts, Copilot]
    LAY --> PAGES[9 pages]
    LIVE --> STORE[(Zustand store)]
    STORE --> PAGES
    Q[TanStack Query] --> PAGES
    Q --> API[lib/api.js<br/>adds the token]
```

| Folder | Holds |
|---|---|
| `src/pages/` | One file per page |
| `src/features/` | Alerts, Copilot, login and Digital Twin |
| `src/layout/` | Parts seen on every page |
| `src/data/` | Live data, API queries and the browser simulator |
| `src/store/` | Shared live state |
| `src/lib/` | API client, session, sounds, reports |

**Where each kind of data lives**

| Data | Kept in | Refreshed |
|---|---|---|
| Live readings (last 600 updates) | Zustand | Pushed every 2 s |
| Alerts | Zustand | Asked every 3 s |
| KPIs, predictions, pipeline, forecast | TanStack Query | From 3 s to 15 min, by page |
| Token, name, role | `localStorage` | At login |

**Faster first load:** each page is a separate file, loaded only when it is opened.

**Backup mode:** the website checks `/health` every 10 seconds. If the backend is gone, it switches to a simulator
inside the browser, and the top bar shows **Simulator**. Those values are never saved.

## 9. Live data

```mermaid
sequenceDiagram
    participant S as Sensor simulator
    participant D as Database
    participant W as WebSocket
    participant B as Browser
    B->>W: Connect
    B->>W: First message: the token
    W->>W: Check the token
    loop every 2 seconds
        S->>D: New readings (every 1 s)
        W->>D: Newest reading of each asset
        W-->>B: 8 readings as JSON
        B->>B: Update the store and move the charts
    end
```

- **Why is the token the first message?** A browser cannot add an `Authorization` header to a WebSocket. Putting the token
  in the address would leave it in server logs.
- A missing or wrong token closes the connection with code **4401**. The connection also closes when the token expires.
- If the connection drops, the browser tries again after 3 seconds.

## 10. Anomalies and alerts

### 10.1 How a reading is scored

Five checks run on each asset. The **highest** score wins.

| Check | Finds | Score |
|---|---|---|
| Isolation Forest (ML) | Unusual combinations of values | 0 to 100 |
| Baseline rules | Distance from normal; missing flow in a pipe | 0 to 99 |
| Hard safety limits | A value at or above the limit in our safety document | 95 |
| Pipeline detector | A blockage: pressure up and flow down | 75 to 95 |
| Stuck sensor | 5 identical readings in a row | 85 |

| Score | Severity | Alert? | Email? |
|---|---|---|---|
| 60 to 69 | Low | No, Anomaly Center only | No |
| 70 to 79 | Medium | Yes | No |
| 80 to 89 | High | Yes | Yes |
| 90 and above | Critical | Yes, with popup and sound | Yes |

**To avoid false alarms,** a problem must last for 3 readings in a row. A critical score (90 or more) counts at once.

**How a leak is found:** what goes into a pipe should come out. The system compares inlet and outlet flow. At 5% missing it is
medium, and at 8% it is critical. The leak position on the screen is a rough estimate from the pressure drop, **not** a
surveyed location.

### 10.2 The life of an alert

```mermaid
stateDiagram-v2
    [*] --> open: problem found
    open --> ack: operator acknowledges
    ack --> open: problem gets worse
    open --> resolved: operator resolves
    ack --> resolved: operator resolves
    resolved --> [*]
```

**One problem, one alert:**

- An asset has at most one unresolved alert per type.
- The same problem again adds nothing. If it gets worse, the same alert is raised to the higher severity, opened again and
  emailed again.
- After it is resolved, the same problem stays quiet for 5 minutes.
- The system never closes an alert by itself, except when someone presses Demo Mode reset. A person must resolve it.

**How fast?** The engine checks every 3 seconds and the website asks every 3 seconds. A critical problem normally appears
within about 6 seconds. A smaller one takes a little longer because it must last 3 readings. Demo Mode raises its alert at
once.

## 11. Machine learning

| Model | Question it answers | Method | Test result |
|---|---|---|---|
| Failure risk | Will it fail in the next 24 hours? | XGBoost | F1 0.87, precision 0.88, recall 0.85 |
| Remaining life (RUL) | How many hours are left? | Random Forest | Wrong by 39 h on average (35 h near failure) |
| Energy forecast | How much power next week? | Prophet | 1.44% average error |
| Anomaly | Is this reading unusual? | Isolation Forest, one per asset type | Caught 10 of 10 test fault events |

> **Say this clearly to clients:** these results come from **simulated** data. They show that the method works. They are
> not proof of accuracy in a real plant. The models must be trained again on the client's own data.

**How one prediction is made**

```mermaid
flowchart LR
    A[Newest readings] --> B[24 features<br/>distance from normal,<br/>change over 1, 6, 24 h]
    B --> C[XGBoost: failure chance]
    B --> D[Random Forest: hours left]
    C --> E[Safety limits<br/>can only raise the risk]
    D --> E
    E --> F[SHAP: top 3 reasons]
    F --> G[Recommendation<br/>and due time]
```

- **Explainable:** SHAP shows which sensors pushed the risk up, so the operator sees *why*.
- **Retraining:** a manager can retrain through the API (`POST /api/ml/retrain`); there is no button for it yet. It takes about 45 seconds in the background, and the new model
  is used without a restart.
- **Pipelines** are not in the failure model. The flow checks cover them.

## 12. AI Copilot

The Copilot uses **RAG** (retrieval-augmented generation): first find the right pages in our documents, then let the AI
write an answer from them.

```mermaid
flowchart TD
    Q[Question] --> G1{Trying to trick<br/>the AI?}
    G1 -->|Yes| X[Polite refusal]
    G1 -->|No| R[Search 11 plant documents<br/>ChromaDB]
    R --> K{Found something, or<br/>is it about the plant?}
    K -->|No| I[I don't know]
    K -->|Yes| L[Gemini]
    L <-->|reads only| T[Tools: readings, alerts,<br/>predictions, forecast]
    L --> G2[Check sources and claims]
    G2 --> A[Answer with sources,<br/>word by word]
    L -.->|Gemini is down| F[Saved answer, or live alerts<br/>and the matching document]
```

- **Knowledge:** 11 operating procedures written for this demo, cut into pieces of about 500 tokens. The 4 best pieces are
  used.
- **Live numbers** come from tools that read our database. The AI is told never to guess them.
- **It can only read.** It cannot change data, close an alert or control a machine.
- **Sources** are shown as `[1]`, `[2]` so a person can check them.
- **What leaves our server?** Document search runs on our own server. But the question, recent chat messages, matching document
  text and live plant data **are sent to Google Gemini**. Alert data can include the name of the person who acknowledged
  it. Passwords, emails and tokens are not sent.

## 13. Deployment

```mermaid
flowchart LR
    DEV[Developer] -->|pull request| GH[GitHub]
    GH -->|tests and build| CI[GitHub Actions]
    GH -->|main branch| V[Vercel<br/>website]
    GH -->|main branch| R[Render<br/>backend in Docker]
    U[User] -->|HTTPS| V
    U -->|HTTPS and WSS| R
    R --> N[(Neon PostgreSQL)]
    R --> K[(1 GB disk<br/>models and index)]
```

The cloud settings are ready in [`render.yaml`](../render.yaml). The full system has been run with Docker. **No live
cloud address was confirmed as of 19 Dec 2026**, so check before you share a link.

**Docker (one command):** `docker compose up --build`, then open http://localhost:8080

| Container | Job | Port on the laptop |
|---|---|---|
| `frontend` | nginx: serves the website and forwards API calls | 8080 |
| `backend` | FastAPI, ML and Copilot | 8000 |
| `db` | PostgreSQL 16 | none, reachable only by the backend |

They start in order: database, then backend, then website. Each waits until the one before it is healthy.

**Main settings** (full list in [`backend/.env.example`](../backend/.env.example))

| Setting | For |
|---|---|
| `DATABASE_URL` | Which database |
| `JWT_SECRET` | Signing tokens |
| `CORS_ORIGINS` | Which websites may call the API |
| `MANAGER_EMAIL`, `MANAGER_PASSWORD` | First manager |
| `GEMINI_API_KEY` | Copilot |
| `SMTP_USER`, `SMTP_PASSWORD`, `ALERT_EMAIL_TO` | Alert emails |
| `SIMULATOR_ENABLED` | Demo sensor data on or off |

> **Memory:** the backend uses about 500 MB. The Render plan in `render.yaml` (`starter`) has 512 MB, which is too tight.
> Use `standard` (2 GB) for the demo and production.

## 14. Security, failures and scaling

### 14.1 Security

| Topic | What we have |
|---|---|
| Passwords | Argon2 hashes only |
| API access | A token on every route except health, sign-up and login |
| Roles | Operator and manager, checked on the server |
| Network | HTTPS and WSS in the cloud |
| Websites allowed | Only those in `CORS_ORIGINS` |
| SQL injection | Values are sent separately from the SQL |
| Script injection (XSS) | React shows text as text, not as code |
| Forged requests (CSRF) | The token is in a header, not a cookie, so browsers never send it by themselves |
| Secrets | In environment settings, never in git |
| Weak settings | Production refuses to start with a weak `JWT_SECRET` or with the demo account on |
| Container | Runs as a normal user, not as root |
| History | The audit log records who did what |

**Not built yet. Be honest if asked:**

- The sign-up form says when an email already has an account, so it can be used to check emails.
- Limits on login attempts, password reset, email confirmation, two-step login and company single sign-on (SSO).
- The token is in `localStorage`, so a script injection bug could expose it. A secure cookie would be the stronger choice.
- Signing out removes the token from the browser, but the token itself stays valid until it expires (8 hours at most).
- No outside security test has been done.

### 14.2 When something fails

| What fails | What happens |
|---|---|
| Backend | The website switches to its own simulator and says so |
| WebSocket | Reconnects after 3 seconds |
| Database | `/health` gives 503; the backend reconnects by itself later |
| Gemini | Other Gemini models are tried, then a saved answer or the matching document |
| Email server | One retry, then a log entry. The alert is still on the website |
| ML models missing | That part gives 503; everything else works |
| Server restart | Data is safe in the database. An active demo fault ends |

### 14.3 Growing bigger

Today it is built for **one plant and one server process**. The simulator, its active faults, the background jobs and some caches
live in that process, so a second copy would create double readings and double jobs.

| Step | Change |
|---|---|
| 1 | Use a bigger server. No code change |
| 2 | Move the jobs to a separate worker, and share state in Redis. Then run many API copies |
| 3 | Read the live data once and send it to everyone. Today each open dashboard reads the database every 2 s |
| 4 | Use TimescaleDB for readings, and a message queue (MQTT or Kafka) for thousands of sensors |

We have not run a test with many users at once, so **do not promise a number**.

## 15. Questions a client developer may ask

Short answers you can say out loud.

### General

**What is your architecture in one sentence?**
A React website talks to one FastAPI backend over REST and WebSocket; the backend stores data in PostgreSQL, runs our ML
models, and uses Gemini only for the Copilot.

**Why not microservices?**
One plant and a small team do not need them. One program is easier to test and run. The folders are already separate, so
we can split out the ML or the alerts later.

**Is the data real?**
No. It is simulated, including the six demo faults. The processing, alerts, database and AI are real code working on that data.

**How would you connect our plant?**
With a connector that reads OPC-UA or MQTT and saves to the `readings` table. Then we set your assets, normal values and limits,
and train the models on your history. This is the next phase and is not built yet.

**Can it control our equipment?**
No. It only reads and advises. It does not replace your safety system, and a trained person makes the decision.

**Can it run inside our own network?**
Yes. It all runs in Docker. Alert emails need a mail server, and the Copilot's full answers need internet access to Gemini.
Without it, the Copilot shows the matching procedure instead.

### Frontend and API

**Why WebSocket and not asking every second?**
One open connection is lighter than many requests, and the values arrive without being asked for.

**Then why are alerts asked for every 3 seconds?**
It is simple and still works if the WebSocket is down. Pushing alerts over the WebSocket would be a good improvement.

**How do you handle CORS?**
A fixed list of allowed websites in `CORS_ORIGINS`, never `*`. In Docker we avoid CORS completely, because nginx makes it all
one address.

**Where is the API documentation?**
Interactive docs at `/docs`, created from the code, and the written contract in [api.md](api.md).

**Can our own software use the API?**
Yes. Log in to get a token, then send it with each request. There are no separate API keys yet.

### Data and security

**Where are passwords stored?**
Nowhere. We store an Argon2 hash, which cannot be turned back into the password.

**What happens if a token is stolen?**
It works until it expires, at most 8 hours. Blocking the user stops it at once. Changing `JWT_SECRET` signs everyone out.

**Where is our data kept?**
In your PostgreSQL database. The planned cloud setup is Neon and Render in Singapore. Copilot questions also go to Google.

**Does Google train on our data?**
That depends on Google's terms for the plan used; free and paid plans differ. Check the current terms, and use a paid plan
for real plant data. The Copilot can also run without a Gemini key.

**Are you certified for API 1130 or ISA-18.2?**
No. We follow the approach of these standards: mass balance for leaks, and fewer, clearer alarms. We do not claim certification.

### Alerts and AI

**How do you avoid too many alarms?**
A problem must last 3 readings, there is one alert per problem, low severity raises no alert, and there are 5 quiet
minutes after a problem is resolved.

**How accurate is the prediction?**
F1 is 0.87 on simulated test data. We cannot promise accuracy for your plant until we train on your data.

**Why not use Gemini to find the problems?**
Detection must be fast, repeatable and work without internet. Rules and our own models do that. Gemini explains; it does not
decide.

**Can the Copilot make things up?**
Any AI can. We lower the risk: it reads live numbers with tools, answers from our documents, shows sources, and says "I don't
know". Important steps should still be checked against the source.

### Running it

**How do you test?**
Automated backend tests and a website build run on every pull request to `develop` and `main`. We also test all six demo
faults by hand.

**How do you release and undo a release?**
Work goes to `develop`, then to `main`, and Render deploys from `main`. Render can go back to an earlier version with one click.

**Do you have monitoring?**
A `/health` check, server logs, job status at `/api/ml/status` and the audit log. There is no external monitoring tool yet.

**What is your uptime?**
We have not run in production long enough to say. The Uptime figure on the dashboard is about the plant's machines, not our
website.

**If you don't know the answer:** "I don't want to guess. I will check the code and send you the answer today."

## 16. What is real and what is not yet

| Working now | Simulated | Not built yet |
|---|---|---|
| Sign-up, login, roles, audit log | Sensor readings | Connection to real sensors (OPC-UA, MQTT) |
| Live dashboard, 9 pages | The six faults | Control of equipment |
| Anomaly detection and alerts | Training data for the failure, RUL and forecast models | Several companies in one system |
| Alert emails (need SMTP settings) | | Password reset, login limits, SSO, two-step login |
| Predictions, forecast, retraining | | Database migrations with Alembic |
| Copilot with sources | | Running several copies of the backend |
| Docker setup | | Outside security test and load test |

### Words in this document

| Word | Simple meaning |
|---|---|
| **API** | The list of things the backend can be asked to do |
| **HLD / LLD** | The big picture / the small details |
| **JWT** | A signed pass that shows who you are |
| **Origin** | Scheme + host + port of a website |
| **ORM** | A tool that turns Python objects into database rows |
| **RAG** | Find the right document first, then let the AI answer |
| **RUL** | Remaining useful life: hours until a machine may fail |
| **SOP** | Standard operating procedure: the official steps |
| **F1** | A score from 0 to 1 that balances missed problems and false alarms |
