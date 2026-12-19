# PetroSense AI: beginner guide

For anyone opening this website for the first time. You do not need to know coding or oil and gas.

**Contents:** [What it is](#1-what-is-this-website) · [Words to know](#2-words-to-know) · [Sign up and log in](#3-sign-up-and-log-in) · [The screen](#4-the-parts-you-see-on-every-page) · [Every page](#5-every-page-and-its-buttons) · [Demo Mode](#6-demo-mode-make-a-problem-on-purpose) · [10-minute tour](#7-try-it-yourself-in-10-minutes) · [How it works](#8-how-it-works-behind-the-screen) · [Database](#9-the-database) · [Emails](#10-alert-emails) · [Start it](#11-start-the-project-on-your-computer) · [Problems](#12-when-something-looks-wrong)

## 1. What is this website?

An oil and gas plant has big machines and long pipes. If one breaks or leaks, it is dangerous and expensive.

PetroSense AI is like a **health monitor for the plant**. It:

1. reads the sensors of 8 machines and pipes every second,
2. notices when something is not normal,
3. warns people on the screen and by email,
4. predicts which machine may fail next and how much energy the plant will use,
5. answers questions in plain English through an AI helper called the **Copilot**.

> The sensor values are **simulated** (made by a program). There is no real plant behind this demo. The program gives advice; a trained person always decides.

### The 8 things it watches

| Name | What it is | In simple words |
|---|---|---|
| P-101, P-102 | Crude feed pumps | Push the oil forward |
| C-201 | Gas compression unit | Squeezes gas so it can travel |
| H-301 | Process heat exchanger | Heats the oil |
| M-401 | Main drive motor | Gives turning power |
| PL-1, PL-2, PL-3 | Pipelines | Carry the oil away |

## 2. Words to know

| Word | Meaning |
|---|---|
| **Asset** | One machine or pipe |
| **Sensor reading** | One measured value, such as temperature 62 °C |
| **Normal value** | What a healthy machine usually shows |
| **Anomaly** | Something unusual in the readings |
| **Anomaly score** | 0 = normal, 1 = very unusual. From 0.60 it is flagged |
| **Alert** | A warning that a person should act on |
| **Severity** | How serious: low, medium, high, critical |
| **Acknowledge** | "I have seen this and I am working on it" |
| **Resolve** | "The problem is fixed" |
| **Failure risk** | Chance that a machine fails in the next 24 hours |
| **RUL** | Remaining useful life: about how many hours a machine can still run |
| **Forecast** | A prediction of future energy use |
| **SOP** | Standard operating procedure: the written steps for a problem |
| **Operator / Manager** | The two kinds of user (see below) |

### Colours

🟢 green = fine · 🔵 blue = low · 🟡 amber = warning · 🟠 orange = high · 🔴 red = critical

## 3. Sign up and log in

You must have an account. **Nobody can see the dashboard without logging in.**

### First time: create an account

1. Open the website. You arrive at the **Log In** page.
2. Click **Create an account**.
3. Fill in the form:

| Field or button | What to do |
|---|---|
| **Full Name** | This name is shown in the dashboard and beside the alerts you handle |
| **Email Address** | You log in with it. One account per email |
| **Create Password** | At least 8 characters |
| **Confirm Password** | Type the same password again |
| **Eye button** | Shows or hides the password |
| **I agree to the Terms & Conditions** | Must be ticked. Click the blue words to read them |
| **Sign Up** | Saves your account in the database and takes you to the Log In page |
| **Log In** (bottom link) | Go there if you already have an account |

### Every time: log in

Type the same email and password, then click **Log In**. The website compares them with the database.

| You see | Meaning |
|---|---|
| The dashboard with your name at the top right | You are logged in |
| "Incorrect email or password" | There is no account with this email, or the password is wrong |
| "An account with this email already exists" | You signed up before: use **Log In** |
| "The server is not reachable" | The backend is not running ([section 12](#12-when-something-looks-wrong)) |

You stay logged in for 8 hours, also after refreshing the page.

### Log out

Click your **name** at the top right → **Sign out**.

### Operator and manager

| | Operator | Manager |
|---|---|---|
| How you get it | Everybody who signs up | Created from the server settings |
| See all pages, ask the Copilot | Yes | Yes |
| Acknowledge and resolve alerts, use Demo Mode | Yes | Yes |
| Send a test email | No | Yes |
| Read the activity log and retrain the AI models (through `/docs`) | No | Yes |

## 4. The parts you see on every page

```
┌───────────┬──────────────────────────────────────────────────────────┐
│ PetroSense│ Good morning, Asha  [Search Ctrl K] ●Live 🔊 📺 🔔 (AR)Asha│  top bar
│           ├──────────────────────────────────────────────────────────┤
│ Menu      │                                                          │
│ 9 pages   │                  the page you opened                     │
│           │                                                          │
│ Need help?│                                                          │
│[AskCopilot]  [Demo Mode]                               [Ask Copilot] │
└───────────┴──────────────────────────────────────────────────────────┘
```

### Top bar, from left to right

| Button | What it does |
|---|---|
| **Greeting** | Your first name, today's date, and the plant health (0 to 100; higher is better) |
| **Search** (or `Ctrl + K`) | Opens a quick menu: go to a page, open an asset, start or reset a demo fault, or ask the Copilot |
| **Data label** | `Live · backend` = data comes from the server. `Simulator` = your browser is making the data |
| **Speaker** | Turns the alarm sound on or off |
| **TV** | Full-screen wall mode: changes the page every 20 seconds. Press `Esc` to leave |
| **Bell** | Newest alerts. The red number counts alerts nobody has acknowledged. Click one to open it |
| **Your name** | Shows your name and role, and **Sign out** |

### Always there

| Button | Where | What it does |
|---|---|---|
| **Menu** | Left side | Opens one of the 9 pages. A red number beside Alerts Center = open alerts |
| **Demo Mode** | Bottom left | Creates a fault on purpose ([section 6](#6-demo-mode-make-a-problem-on-purpose)) |
| **Ask Copilot** | Bottom right, and in the menu | Opens the AI helper |
| **Red critical alert box** | Pops up on any page | **View alert** opens it, **Dismiss** hides the box (the alert stays open) |
| **Yellow "Backend readings stopped" bar** | Below the top bar | The server has no new readings. **Use simulator** shows moving data from your browser, **Dismiss** hides the bar |

### The asset panel

Click any machine or pipe and a panel slides in with its live values, small charts, health and recommended action.

- **Live sensors** → its detailed charts
- **Ask Copilot** → asks the AI about this machine
- **X** → closes the panel

### The AI Copilot

1. Click **Ask Copilot**.
2. Click a suggested question, or type your own, for example *"What happened at PL-3 and what should we do?"*
3. Press **Send** (or `Enter`).

| Button | What it does |
|---|---|
| **Stop** | Stops the answer while it is being written |
| **New chat** | Starts again with an empty chat |
| **Focus: P-101 / clear** | The question is about this asset; **clear** removes that |
| **[1], [2]** in an answer | Show which plant document the step comes from |

It reads live data before answering and says "I don't know" if the answer is not in the plant documents. Chats are not saved.

## 5. Every page and its buttons

A small label on many cards tells you where the numbers come from: **LIVE API** = the server, **SAMPLE DATA** = calculated in your browser.

### 5.1 Command Center: the whole plant on one page

**Look at:** active alerts, power now, energy cost per day, uptime, the live power chart, the **plant health** ring, how many machines are normal, warning or critical, upcoming maintenance and live alerts.

| Click | Result |
|---|---|
| An asset card | Opens its panel |
| **See all** | Predictive Maintenance page |
| **All alerts**, or one alert | Alerts Center |
| A Copilot question | Asks it straight away |

### 5.2 Digital Twin: a map of the plant

A drawing of the plant. Each machine has its live status colour. Click a machine on the map, or its card below, to open its panel.

### 5.3 Live Sensors: moving charts

| Control | What it does |
|---|---|
| **Asset list** | Choose the machine |
| **60 s / 5 min / 10 min** | How much time the charts show |
| **Temperature, Pressure, Flow…** buttons | Show or hide that chart |
| **A row in "All assets now"** | Switches to that machine |

The amber area is the warning zone and the red area is the critical zone.

### 5.4 Anomaly Center: what looks unusual

- **Anomaly score timeline:** one line per asset. Higher = more unusual.
- **Asset × hour heatmap:** one square per hour for the last 24 hours. Click a square to show only that asset in the table.
- **Detected anomalies:** type, severity, score, what to do and the SOP number.

| Control | What it does |
|---|---|
| **All severities / All assets / All types** | Filter the table |
| **The asset name** | Opens its panel |
| **Explain with AI** | The Copilot explains the reason and the next steps |

### 5.5 Pipeline Flow: is oil going missing?

The idea is simple: **what goes in must come out.** If 700 goes in and only 617 comes out, the pipe is probably leaking.

Each pipe shows flow in, flow out, pressure and its state: *flowing normally, warning, leak* or *blockage*. For a leak, a mark shows about where it is.

| Click | Result |
|---|---|
| A pipe card | The charts below show that pipe |
| **What do I do? Ask Copilot** (only for a leak) | Emergency steps from the plant documents |

### 5.6 Predictive Maintenance: what will break next?

Click a machine to see its **failure probability** (next 24 hours), its **RUL** countdown and **Why?**: the bars show which sensor raises the risk. Below are a suggested 7-day schedule and the **Model card**, which says how accurate the AI model is. **Ask the Copilot** gives a maintenance plan.

### 5.7 Energy & Forecast: energy now and next week

| Control | What it does |
|---|---|
| **24 h / 3 days / 7 days** | How far the forecast looks ahead |
| **Ask Copilot** on a waste card | Why this machine uses too much power |

A solid line is measured, a dashed line is predicted, and red areas are expected peaks. **Money you can save** shows the cost of wasted energy per day.

### 5.8 Analytics & Reports: the past

| Control | What it does |
|---|---|
| **CSV** | Downloads a table you can open in Excel |
| **PDF report** | Opens a one-page report; choose "Save as PDF" in the print window |
| **A from / A to / B from / B to**, then **Compare** | Compares two periods |
| **Default** | Back to the automatic comparison |

Also here: 14-day trends, automatic insights, and **Sensor correlation** (which sensors go up and down together).

### 5.9 Alerts Center: the to-do list

| Control | What it does |
|---|---|
| **Critical / High / Medium / Low** tiles and buttons | Show only that severity |
| **Active / Open / Acknowledged / Resolved / All** | Show alerts in that state |
| **All assets** and **Search alerts…** | Find an alert |
| **Email alerts on / off** | Says if the server can send emails. Hold the mouse on it to see what is missing |
| **Send test email** (manager only) | Sends one test email |
| **Sound on / off** | Alarm sound for critical alerts |
| **An alert** | Opens its details |

In the alert details:

| Button | What it does |
|---|---|
| **Explain with AI** | Cause, risk and steps. **Regenerate** asks again |
| **Ask Copilot about …** | Opens a chat about this machine |
| **Acknowledge** | Saves your name and the time |
| **Resolution note + Resolve** | Write what you did and close the alert. Saved with your name |

The life of an alert: `Open → Acknowledged → Resolved`

## 6. Demo Mode: make a problem on purpose

Real problems are rare, so this panel creates one for you. It is safe: nothing real is touched.

1. Click **Demo Mode** (bottom left).
2. Choose the asset and click **Inject**.
3. Watch the red popup, the alert and the pages change.
4. Click **Reset all to normal** when you are done. This also closes the open alerts.

| Fault | Usual asset | What changes | Best page to watch |
|---|---|---|---|
| **Pipeline leak** | PL-3 | Less oil comes out than goes in | Pipeline Flow |
| **Blockage** | PL-1 | Pressure up, flow down | Pipeline Flow |
| **Overheating** | H-301 | Temperature jumps | Live Sensors |
| **Bearing wear** | P-101 | Strong vibration | Predictive Maintenance |
| **Stuck sensor** | C-201 | The values freeze | Anomaly Center |
| **Energy spike** | M-401 | 25% more power | Energy & Forecast |

**Data source** in this panel: **Auto** (best choice: server if available, otherwise simulator), **Backend** (always the server) or **Simulator** (always your browser; nothing is saved in the database and no email is sent).

## 7. Try it yourself in 10 minutes

1. Sign up, then log in. Your name is at the top right.
2. On **Command Center**, check that everything is green.
3. **Demo Mode** → **Pipeline leak** → **Inject**. A red box appears within about 3 seconds.
4. Click **View alert**, then **Explain with AI**.
5. Click **Acknowledge**. Your name is now on the alert.
6. Open **Pipeline Flow** and find the leak mark on PL-3.
7. Ask the Copilot: *"What happened at PL-3 and what should we do?"*
8. **Demo Mode** → **Bearing wear** → **Inject**, then open **Predictive Maintenance**: P-101 is now high risk.
9. **Demo Mode** → **Reset all to normal**.
10. Click your name → **Sign out**.

## 8. How it works behind the screen

The project has three parts:

| Part | In simple words | Made with |
|---|---|---|
| **Frontend** | What you see and click | React |
| **Backend** | The brain: checks, calculates, answers | Python (FastAPI) |
| **Database** | The memory: keeps everything | PostgreSQL (Neon in the cloud) |

```mermaid
flowchart TD
    S["Sensor simulator<br/>8 assets, every second"] --> R[("readings table")]
    D["Demo Mode button"] --> R
    R --> E["Anomaly engine<br/>checks every 3 seconds"]
    E -->|normal| OK["Nothing happens"]
    E -->|problem| A[("anomalies + alerts tables")]
    A --> W["Red popup and sound"]
    A -->|high or critical| M["Email"]
    R --> P["AI models every minute<br/>failure risk, RUL, forecast"]
    P --> PT[("predictions table")]
    R --> L["Live charts"]
    A --> C["AI Copilot"]
    PT --> C
    DOC["Plant documents (SOPs)"] --> C
```

### What happens when you sign up and log in

```mermaid
sequenceDiagram
    actor You
    participant Web as Website
    participant API as Backend
    participant DB as Database
    You->>Web: Fill in the form, click Sign Up
    Web->>API: name, email, password
    API->>DB: Is this email already there?
    API->>DB: Save the user (password scrambled)
    API-->>Web: Account created
    Web-->>You: Log In page
    You->>Web: Email and password, click Log In
    Web->>API: Check this person
    API->>DB: Find the email, compare the password
    alt Correct
        API-->>Web: A digital pass, valid for 8 hours
        Web-->>You: Dashboard with your name
    else No account or wrong password
        API-->>Web: Error
        Web-->>You: Incorrect email or password
    end
```

The password is never stored as you typed it. It is scrambled with Argon2, so nobody can read it in the database.

### What happens when a pipe leaks

| Step | Who | What |
|---|---|---|
| 1 | Simulator or Demo Mode | Saves a reading: 701 in, 617 out |
| 2 | Anomaly engine | 12% is missing → "leak", score 0.99, critical |
| 3 | Alert engine | Is there already an open alert for this problem? If yes, no second one. If no, it saves the alert |
| 4 | Email sender | Sends an email, because it is critical |
| 5 | Website | Shows the popup, plays the sound, colours PL-3 red |
| 6 | You | Acknowledge, fix, resolve |
| 7 | Audit log | Remembers who did what and when |

### How it decides that something is wrong

Five checks run on the readings, and the highest score wins:

1. **Distance from normal:** is the value far from its usual value?
2. **Safety limits:** is it above the limit in the safety document?
3. **AI model (Isolation Forest):** is the *combination* of values strange?
4. **Pipeline balance:** does as much come out as goes in?
5. **Stuck sensor:** are five readings in a row exactly the same?

One odd value is ignored. The problem must last 3 readings in a row, unless it is critical. The limits are in [data_dictionary.md](data_dictionary.md).

## 9. The database

The database is a set of tables, like sheets in Excel. There are seven. They are created automatically when the backend starts.

```mermaid
erDiagram
    ASSETS ||--o{ READINGS : "has"
    ASSETS ||--o{ ANOMALIES : "has"
    ASSETS ||--o{ ALERTS : "has"
    ASSETS ||--o{ PREDICTIONS : "has"
    USERS ||--o{ AUDIT_LOG : "does"

    USERS {
        int id PK
        string email UK
        string full_name
        string hashed_password
        string role
        bool is_active
        datetime created_at
        datetime terms_accepted_at
    }
    AUDIT_LOG {
        int id PK
        datetime ts
        int user_id FK
        string user_email
        string action
        string target
        json details
    }
    ASSETS {
        string id PK
        string name
        string asset_type
        string location
        string status
        float health_score
        json metadata_json
        datetime updated_at
    }
    READINGS {
        int id PK
        string asset_id FK
        datetime ts
        float temperature
        float pressure
        float flow_rate
        float vibration
        float power_kw
        float inlet_pressure
        float outlet_pressure
        float inlet_flow
        float outlet_flow
        string fault_label
        json extra_metrics
    }
    ANOMALIES {
        int id PK
        string asset_id FK
        datetime ts
        string anomaly_type
        float score
        string severity
        json details
    }
    ALERTS {
        int id PK
        string asset_id FK
        datetime created_at
        string severity
        string status
        string alert_type
        string title
        string message
        string recommended_action
        bool email_sent
        string acknowledged_by
        datetime acknowledged_at
        string resolved_by
        datetime resolved_at
        string resolution_note
    }
    PREDICTIONS {
        int id PK
        string asset_id FK
        datetime ts
        float failure_prob
        float rul_hours
        string risk_level
        json top_reasons
        string recommendation
        string model_version
    }
```

**How to read it:** `PK` is the unique number or name of a row. `FK` points to a row in another table: a reading with `asset_id = P-101` belongs to the asset P-101. `UK` means no two rows can have the same value.

### Which button writes to which table

| You do this | Saved in |
|---|---|
| Sign Up | `users`, `audit_log` |
| Log In | `audit_log` |
| Demo Mode → Inject | `readings`, `anomalies`, `alerts`, `audit_log` |
| Demo Mode → Reset | `readings`, `alerts` (closed), `audit_log` |
| Acknowledge or Resolve | `alerts` (your name and the time), `audit_log` |
| Nothing (runs by itself) | `readings` every second, `alerts` and `anomalies` when a problem is found, `predictions` every minute |
| Ask the Copilot, open pages, download a report | Nothing is saved |

### Look inside the database

- **Neon (cloud):** open console.neon.tech → your project → **Tables**.
- **Docker:** run `docker compose exec db psql -U petrosense -d petrosense`, then for example:

```sql
SELECT id, email, full_name, role, created_at FROM users;
SELECT created_at, asset_id, severity, status, acknowledged_by FROM alerts ORDER BY id DESC LIMIT 10;
SELECT ts, user_email, action, target FROM audit_log ORDER BY id DESC LIMIT 20;
```

How long each table is kept: [database.md](database.md).

## 10. Alert emails

High and critical alerts are emailed. Set these in `backend/.env`, then restart the backend:

| Setting | Value |
|---|---|
| `SMTP_USER` | The Gmail address that sends the emails |
| `SMTP_PASSWORD` | A 16-character Gmail **App Password** (Google Account → Security → 2-Step Verification → App passwords). Not the normal password |
| `ALERT_EMAIL_TO` | Who receives the emails, separated by commas |

Test it: in the `backend` folder run `python -m app.services.mailer`, or log in as manager and click **Send test email** in the Alerts Center.

You get one email per problem, not one every second. If the problem gets worse, you get one more.

## 11. Start the project on your computer

The easiest way needs only [Docker Desktop](https://www.docker.com/products/docker-desktop/):

```bash
docker compose up --build
```

Wait for the first build (5 to 10 minutes), then open **http://localhost:8080** and sign up.

After somebody changes the code, run the same command again. Without `--build` you keep seeing the old version.

For a manager account on your own computer, log in with `demo@petrosense.ai` / `Demo@12345`. This account exists only in the local Docker database.

Optional, fills the charts with a week of history:

```bash
docker compose exec backend python scripts/import_history.py --recent
```

Other ways to start it: [README](../README.md). Putting it on the internet: [deployment.md](deployment.md).

## 12. When something looks wrong

| You see | Do this |
|---|---|
| "The server is not reachable" when logging in | Start the backend and wait a minute. Check http://localhost:8000/health |
| "Incorrect email or password", but you are sure | You may have signed up on another database (Docker and Neon are separate). Sign up again there |
| You forgot your password | There is no reset button. Sign up with another email |
| You are suddenly on the Log In page | Your 8 hours ended. Log in again |
| An old page without the new sign-up form | Run `docker compose up --build`, then press `Ctrl + F5` |
| "Simulator · backend offline" at the top | The server is down; the pages show browser data until it is back |
| Yellow bar "Backend readings stopped" | Set `SIMULATOR_ENABLED=true` on the server, or click **Use simulator** |
| "Email alerts off" | Fill in the three settings in [section 10](#10-alert-emails) |
| Copilot says the AI model is unavailable | `GEMINI_API_KEY` is missing or the free limit is used up. It still shows the SOP steps |
| No sound for alerts | Check the speaker button, then click anywhere on the page once (browsers block sound before the first click) |
