 <div align="center">

# 🛢️ PetroSense AI

### AI-Powered Smart Monitoring & Automation for Oil, Gas and Industrial Energy

**Monitor machines live · Detect faults early · Predict failures · Improve energy efficiency**

![React](https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![Tailwind](https://img.shields.io/badge/Tailwind-CSS-38BDF8?style=for-the-badge&logo=tailwindcss&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-Python-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon-336791?style=for-the-badge&logo=postgresql&logoColor=white)
![Scikit-learn](https://img.shields.io/badge/Scikit--learn-ML-F7931E?style=for-the-badge&logo=scikitlearn&logoColor=white)
![LangChain](https://img.shields.io/badge/LangChain-RAG-1C3C3C?style=for-the-badge)
![Docker](https://img.shields.io/badge/Docker-Ready-2496ED?style=for-the-badge&logo=docker&logoColor=white)

![Status](https://img.shields.io/badge/status-in%20development-orange?style=flat-square)
![Timeline](https://img.shields.io/badge/timeline-8%20Dec%20%E2%80%93%2022%20Dec%202026-22D3EE?style=flat-square)
![Team](https://img.shields.io/badge/team-6%20members-7C3AED?style=flat-square)

[Quick Start](#-quick-start) •
[Architecture](#-how-it-works) •
[Features](#-features) •
[Tech Stack](#-tech-stack) •
[Team](#-team--ownership) •
[Contributing](#-how-to-contribute) •
[Timeline](#-15-day-timeline)

</div>

---

## 📖 About PetroSense AI

Industrial plants use pumps, compressors, heaters and pipelines that operate continuously. Unexpected equipment failures, pipeline leaks, delayed fault detection and energy inefficiency can lead to downtime, financial losses and safety risks.

**PetroSense AI** is an AI-powered industrial monitoring and automation platform designed to help operators monitor equipment, detect abnormal behaviour and make informed maintenance decisions.

| Capability | Description |
|---|---|
| 📡 Live Monitoring | Monitor temperature, pressure, flow, vibration and power readings |
| 🚨 Anomaly Detection | Identify abnormal readings and assign severity levels |
| 🔧 Predictive Maintenance | Estimate equipment failure probability and remaining useful life |
| 🛢️ Pipeline Monitoring | Detect possible leaks and blockages using flow and pressure differences |
| ⚡ Energy Forecasting | Forecast energy consumption and identify potential energy waste |
| 🤖 AI Copilot | Ask questions in natural language and receive answers supported by operational data and SOP sources |

> **Demo scenario:** Inject a pipeline leak on PL-3. The planned demo flow shows the fault, updates the plant dashboard, raises an alert and allows the operator to ask the AI Copilot for an explanation and recommended action.

**Project status:** Development is in progress. Features described below represent the planned system and will be marked complete as they are implemented and tested.

---

## 🧠 How It Works

```mermaid
flowchart LR
    A["Sensor Simulator<br/>8 Assets"] --> B["FastAPI Backend"]
    B --> C[("PostgreSQL")]
    B --> D["AI / ML Engine"]
    D --> B
    B --> E["WebSocket Live Stream"]
    E --> F["React Dashboard"]
    F <--> G["AI Copilot"]
    G --> H["RAG Pipeline<br/>LangChain + ChromaDB"]
    H --> I["SOP Knowledge Base"]
    B --> J["Email Alerts"]
```

### System workflow

1. **Collect:** The simulator generates sensor readings for the eight demo assets.
2. **Store:** The backend validates and stores readings in PostgreSQL.
3. **Analyse:** AI/ML modules evaluate readings and identify abnormal patterns.
4. **Alert:** Detected issues generate alerts with severity and recommended actions.
5. **Stream:** WebSocket events update the dashboard without requiring a page refresh.
6. **Predict:** Predictive maintenance and energy forecasting modules generate their outputs.
7. **Assist:** The AI Copilot combines relevant SOP information with live operational data to answer questions.

---

## ✨ Features

### 🖥️ Dashboard Modules

| Module | Planned functionality | Owner |
|---|---|---|
| Command Center | Plant health, KPI tiles, equipment status and live alerts | Shivanshu |
| 3D Digital Twin | Interactive plant model with equipment status indicators | Shivanshu |
| Live Sensors | Real-time sensor charts and gauges | Shivanshu |
| Anomaly Center | Anomaly scores, severity and fault history | Pavani |
| Pipeline Flow | Pipeline status, leak and blockage visualisation | Pavani |
| Predictive Maintenance | Failure probability, RUL and maintenance recommendations | Nehal |
| Energy & Forecast | Energy consumption forecast and waste insights | Nehal / Kuheli |
| Analytics & Reports | KPIs, trends, comparisons and report exports | Ravali / Kuheli |
| Alerts Center | Alert filtering, acknowledgement and resolution | Kuheli |
| AI Copilot | Conversational assistance with source references | Kuheli |

### 🧠 AI / ML Modules

| Module | Planned approach | Output |
|---|---|---|
| Anomaly Detection | Isolation Forest + safety rules | Anomaly score and severity |
| Pipeline Flow Assurance | Flow balance and pressure rules | Leak / blockage detection |
| Predictive Maintenance | XGBoost + Random Forest + SHAP | Failure probability, RUL and explanations |
| Energy Forecasting | Prophet | Seven-day energy forecast |
| AI Copilot | LangChain + ChromaDB + LLM | Answers with supporting sources |

### 🏭 Demo Plant — 8 Assets

| Asset ID | Equipment | Sensors |
|---|---|---|
| P-101 | Crude Transfer Pump | Temperature, pressure, flow, vibration, power |
| P-102 | Booster Pump | Temperature, pressure, flow, vibration, power |
| C-201 | Gas Compressor | Temperature, pressure, vibration, power |
| H-301 | Pipeline Heater | Temperature, power |
| M-401 | Drive Motor | Temperature, vibration, power |
| PL-1 | Pipeline Segment 1 | Inlet/outlet pressure, inlet/outlet flow, temperature |
| PL-2 | Pipeline Segment 2 | Inlet/outlet pressure, inlet/outlet flow, temperature |
| PL-3 | Pipeline Segment 3 | Inlet/outlet pressure, inlet/outlet flow, temperature |

**Planned demo faults:** Pipeline leak, blockage, overheating, bearing wear, faulty/stuck sensor and energy spike.

---

## 🛠️ Tech Stack

| Layer | Technologies |
|---|---|
| Frontend | React 18, Vite, Tailwind CSS, shadcn/ui |
| UI & Visualisation | Framer Motion, ECharts, React Three Fiber |
| Frontend State | Zustand, TanStack Query |
| Backend | Python 3.11, FastAPI, SQLAlchemy |
| Database | PostgreSQL (Neon) |
| Real-time Communication | WebSocket |
| Machine Learning | Pandas, NumPy, Scikit-learn, XGBoost, Prophet, SHAP |
| Generative AI | LangChain, ChromaDB, sentence-transformers, LLM API |
| Authentication | JWT |
| Scheduling | APScheduler |
| DevOps | Docker, GitHub Actions |
| Deployment | Render (backend), Vercel (frontend) |

---

## 📁 Project Structure

The following is the proposed repository structure. Directories and files will be added as their respective owners implement the modules.

```text
Smart-Energy-AI-/
│
├── frontend/
│   ├── src/
│   │   ├── pages/
│   │   ├── components/
│   │   ├── hooks/
│   │   ├── store/
│   │   ├── api/
│   │   └── mocks/
│   ├── public/
│   ├── .env.example
│   └── package.json
│
├── backend/
│   ├── app/
│   │   ├── api/
│   │   ├── db/
│   │   ├── services/
│   │   └── main.py
│   │
│   ├── simulator/
│   ├── ml/
│   │   ├── anomaly/
│   │   ├── pipeline/
│   │   ├── maintenance/
│   │   └── forecasting/
│   │
│   ├── analytics/
│   ├── copilot/
│   ├── tests/
│   ├── .env.example
│   └── requirements.txt
│
├── data/
│   ├── raw/
│   └── processed/
│
├── models/
│
├── notebooks/
│
├── docs/
│   ├── api.md
│   ├── data_dictionary.md
│   ├── anomaly_design.md
│   ├── ml_outputs.md
│   └── demo_script.md
│
├── .github/
│   ├── workflows/
│   └── PULL_REQUEST_TEMPLATE.md
│
├── .gitignore
├── README.md
├── CONTRIBUTING.md
├── Dockerfile
└── docker-compose.yml
```

---

## 🚀 Quick Start

### Prerequisites

Install the following before starting:

- Python 3.11
- Node.js 20+
- npm
- Git
- VS Code or Cursor
- Docker Desktop (for containerised execution)

### 1. Clone the repository

```bash
git clone https://github.com/zetaai-labs/Smart-Energy-AI-.git

cd Smart-Energy-AI-
```

### 2. Backend setup (FastAPI)

Open a terminal at the repository root, then run:

```bash
cd backend
```

Create the virtual environment (skip this step if `backend/.venv` already exists):

```bash
python -m venv .venv
```

**Activate the virtual environment**

Git Bash:

```bash
source .venv/Scripts/activate
```

Windows PowerShell:

```powershell
.\.venv\Scripts\Activate.ps1
```

Install the backend dependencies:

```bash
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
```

If `backend/.env.example` exists, create your local environment file and add the required values:

Git Bash:

```bash
cp .env.example .env
```

Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Do not commit `.env` or place real API keys and passwords in source control.

**Start the FastAPI backend** from inside the `backend/` directory, with the virtual environment activated:

```bash
DATABASE_URL="sqlite:///./local_dev.db" uvicorn app.main:app --reload
```

The backend will run locally at:

- API base: `http://127.0.0.1:8000`
- Swagger API documentation: `http://127.0.0.1:8000/docs`
- ReDoc API documentation: `http://127.0.0.1:8000/redoc`
- Health check (if the `/health` route is enabled): `http://127.0.0.1:8000/health`

Keep this terminal open while using the backend. To stop the server, press `Ctrl+C`.

### 3. Frontend setup

Open another terminal:

```bash
cd frontend

npm install
```

Create the local environment file:

```powershell
Copy-Item .env.example .env
```

Start the Vite development server:

```bash
npm run dev
```

The planned local dashboard URL is:

`http://localhost:5173`

### 4. Docker setup (whole stack, one command)

With Docker Desktop running, from the repository root:

```bash
docker compose up --build
```

- Dashboard: `http://localhost:8080`
- Backend Swagger: `http://localhost:8000/docs`

Compose starts its own PostgreSQL container, so it works without Neon access and never touches the shared database. Secrets such as `GEMINI_API_KEY` are read from `backend/.env` if it exists. The first build takes 5–10 minutes. Details: [docs/deployment.md](docs/deployment.md).

---

## 🔑 Environment Variables

Use `.env.example` to document required variables. Actual credentials must be kept in local `.env` files or the team's approved secrets manager.

### Backend — `backend/.env`

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Neon PostgreSQL connection |
| `LLM_API_KEY` | LLM provider API key |
| `SMTP_USER` | Sender email account |
| `SMTP_PASSWORD` | SMTP app password |
| `ALERT_EMAIL_TO` | Alert recipient |
| `JWT_SECRET` | Authentication secret |
| `FRONTEND_URL` | Frontend origin for CORS |

### Frontend — `frontend/.env`

| Variable | Purpose |
|---|---|
| `VITE_API_URL` | Backend REST API base URL |
| `VITE_WS_URL` | Backend WebSocket URL |
| `VITE_USE_MOCKS` | Enables or disables mock data |

**Security rules:**

- Never commit `.env` files or API keys.
- Commit `.env.example` with placeholder values only.
- Never put private credentials in README files, source code or GitHub issues.
- Rotate any credential accidentally exposed in a public repository.

---

## 🔌 API Overview

The REST API base prefix is `/api`.

All timestamps use ISO 8601 UTC format. Interactive API documentation will be available at `/docs`.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/login` | User login |
| GET | `/api/assets` | List monitored assets |
| GET | `/api/readings/latest` | Latest readings |
| GET | `/api/readings/history` | Historical readings |
| WS | `/ws/live` | Real-time readings, anomalies, alerts and predictions |
| POST | `/api/demo/inject-fault` | Inject a simulated fault |
| POST | `/api/demo/reset` | Reset the demo fault |
| GET | `/api/alerts` | Retrieve alerts |
| POST | `/api/alerts/{id}/ack` | Acknowledge an alert |
| GET | `/api/anomalies` | Retrieve anomaly results |
| GET | `/api/pipeline/status` | Pipeline status |
| GET | `/api/maintenance/predictions` | Predictive maintenance results |
| GET | `/api/forecast/energy` | Energy forecast |
| GET | `/api/analytics/kpis` | Analytics KPIs |
| GET | `/api/analytics/trends` | Historical trends |
| GET | `/api/analytics/history-compare` | Compare periods |
| GET | `/api/analytics/energy-insights` | Energy insights |
| GET | `/api/reports/export` | Export CSV/PDF reports |
| POST | `/api/copilot/chat` | AI Copilot conversation |
| POST | `/api/copilot/explain-alert/{id}` | Explain an alert |

The API contract will be documented and agreed upon in `docs/api.md` during Day 1.

---

## 👥 Team & Ownership

Each member owns their assigned module and coordinates changes with the relevant team members.

| Member | Responsibility | Primary area |
|---|---|---|
| Shivanshu | Frontend platform, UI, 3D Digital Twin and Demo Mode | `frontend/` |
| Kuheli | AI Copilot, integration and deployment | `backend/copilot/`, integration and Docker |
| Biswabandita | Simulator, FastAPI core, database integration and alert engine | `backend/app/`, `backend/simulator/` |
| Ravali | Analytics, KPIs, reports and data quality | `backend/analytics/`, `notebooks/` |
| Pavani | Anomaly Detection and Pipeline Flow Assurance | `backend/ml/anomaly/`, `backend/ml/pipeline/` |
| Nehal | Predictive Maintenance and Energy Forecasting | `backend/ml/maintenance/`, `backend/ml/forecasting/` |

Module ownership does not prevent collaboration. Coordinate shared API, frontend and integration changes with the affected owner.

---

## 🤝 How to Contribute

All team members work in the same GitHub repository using separate feature branches.

### Branch structure

```text
main
  └── develop
        ├── feat/kuheli-copilot
        ├── feat/shivanshu-frontend
        ├── feat/biswabandita-backend
        ├── feat/ravali-analytics
        ├── feat/pavani-anomaly
        └── feat/nehal-ml
```

### Contribution workflow

**1. Switch to develop and update it**

```bash
git checkout develop
git pull origin develop
```

**2. Create your feature branch**

```bash
git checkout -b feat/your-name-your-feature
```

**3. Make your changes and commit**

```bash
git add .
git commit -m "feat(copilot): add retrieval pipeline"
```

**4. Push your branch**

```bash
git push -u origin feat/your-name-your-feature
```

**5. Open a Pull Request**

- Base branch: `develop`
- Compare branch: your feature branch
- Request one approval from your pair partner.
- Ensure CI checks pass.
- Merge only after review and approval.

### Git rules

- Never push feature work directly to `main`.
- Never push directly to `develop` for ordinary feature development.
- Keep Pull Requests small (approximately under 400 lines).
- Update `docs/api.md` whenever an agreed API contract changes.
- Include basic tests, screenshots or a short demo in your PR.
- Keep README documentation updated for your module.
- Only Kuheli and Shivanshu merge `develop` into `main` for planned releases.

### Daily team rhythm

| Time | Activity |
|---|---|
| 10:00 AM | Daily stand-up |
| 8:00 PM | Push changes and open PR |
| 9:00 PM | Review and merge approved PRs |

GitHub Projects columns:

`To do → Doing → Review → Done`

See [CONTRIBUTING.md](CONTRIBUTING.md) for detailed contribution instructions.

---

## 📅 15-Day Timeline

| Date | Day | Milestone |
|---|---:|---|
| 8 Dec | 1 | Repository setup, kickoff and API contract |
| 9 Dec | 2 | Knowledge base, simulator and ML foundations |
| 10 Dec | 3 | Feature foundations and initial models |
| 11 Dec | 4 | Backend and model development |
| 12 Dec | 5 | Fault injection and initial integrations |
| 13 Dec | 6 | Testing and review |
| 14 Dec | 7 | Feature development |
| 15 Dec | 8 | Integration and mid-project demo |
| 16 Dec | 9 | Real API integration |
| 17 Dec | 10 | Dashboard and module completion |
| 18 Dec | 11 | Feature freeze |
| 19 Dec | 12 | Staging deployment |
| 20 Dec | 13 | Bug fixing and testing |
| 21 Dec | 14 | Documentation and demo rehearsal |
| 22 Dec | 15 | Production release and final demo |

### Important checkpoints

- **15 Dec, 6 PM:** Mid-project demo
- **18 Dec, 8 PM:** Feature freeze
- **21 Dec, 5 PM:** Final rehearsal
- **22 Dec:** Client demonstration

---

## ☁️ Deployment

| Component | Platform | Owner |
|---|---|---|
| Frontend | Vercel | Shivanshu |
| Backend | Render + Docker | Kuheli |
| Database | Neon PostgreSQL | Biswabandita |

- **Backend:** `backend/Dockerfile` + `render.yaml` (Render Blueprint: Docker, Singapore region, `/health` check, persistent disk at `/var/data` for the ChromaDB index, ML models and saved Copilot demo answers). Secrets are entered in Render, never committed.
- **Frontend:** Vercel with `VITE_API_URL` and `VITE_WS_URL` pointing at the Render backend.
- **Step-by-step guide:** [docs/deployment.md](docs/deployment.md) · **Release day:** [docs/release_checklist.md](docs/release_checklist.md)

### Project documents

| Document | What it covers |
|---|---|
| [docs/architecture.md](docs/architecture.md) | How the parts fit together, the Copilot pipeline, security |
| [docs/api.md](docs/api.md) | API contract |
| [docs/anomaly_design.md](docs/anomaly_design.md) | Anomaly and pipeline detection |
| [docs/deployment.md](docs/deployment.md) | Docker Compose, Render, Vercel, troubleshooting |
| [docs/demo_script.md](docs/demo_script.md) | 12-minute client demo, talking points, backup plan |
| [docs/release_checklist.md](docs/release_checklist.md) | 22 Dec production release and the v1.0 tag |

---

## ✅ Definition of Done

A task is considered complete when:

- [ ] Changes are merged into `develop`.
- [ ] The feature works with real data after integration.
- [ ] Basic tests pass.
- [ ] PR includes a test result, screenshot or short video.
- [ ] Relevant README documentation is updated.
- [ ] No unresolved console errors remain.
- [ ] No hardcoded secrets or credentials are present.

---

## 📌 Project Status

PetroSense AI is under active development by Team Zeta AI Labs.

This README describes the planned architecture, responsibilities and development workflow. Implementation status will be updated as modules are built, integrated and tested.

<div align="center">

**Built with ❤️ by Team Zeta AI Labs**

December 2026

</div>