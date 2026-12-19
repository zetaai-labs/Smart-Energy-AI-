# PetroSense AI: database guide

What the database holds, how the backend talks to it, and short answers to the questions a client
developer is likely to ask. Checked against the code and the running database on 19 Dec 2026.

The rest of the system (frontend, API, AI, CORS, deployment) is in [SYSTEM_DESIGN.md](SYSTEM_DESIGN.md).

**Contents**

1. [The short version](#1-the-short-version)
2. [Which database runs where](#2-which-database-runs-where)
3. [How the backend connects](#3-how-the-backend-connects)
4. [The tables and how they are linked](#4-the-tables-and-how-they-are-linked)
5. [Every table, column by column](#5-every-table-column-by-column)
6. [Who writes and who reads](#6-who-writes-and-who-reads)
7. [Three examples, step by step](#7-three-examples-step-by-step)
8. [Indexes: why the queries are fast](#8-indexes-why-the-queries-are-fast)
9. [Size and clean-up](#9-size-and-clean-up)
10. [Keeping the data safe](#10-keeping-the-data-safe)
11. [Look inside it yourself](#11-look-inside-it-yourself)
12. [Questions a client developer may ask](#12-questions-a-client-developer-may-ask)

---

## 1. The short version

- The database is **PostgreSQL**. It has **7 tables**.
- Only the **backend** talks to it. The website never connects to the database directly.
- The backend uses **SQLAlchemy**, a Python library that turns Python objects into SQL.
- The `assets` table is the centre: every reading, anomaly, alert and prediction belongs to one asset.
- The plant data is **simulated** today. A real plant would fill the same tables.

```mermaid
flowchart LR
    W[Website<br/>React] -->|HTTP and WebSocket| B[Backend<br/>FastAPI]
    B -->|SQLAlchemy + psycopg 3| D[(PostgreSQL<br/>7 tables)]
    W -. never connects directly .-x D
```

## 2. Which database runs where

The same code runs on all three. Only one setting changes: `DATABASE_URL`.

| Where | Database | Used for |
|---|---|---|
| Docker on a laptop | PostgreSQL 16 in the `db` container, data in the `pgdata` volume | Local work and the demo backup |
| Cloud | Neon (managed PostgreSQL, Singapore region) | Production, through the Render backend |
| Automated tests | SQLite | Tests only |

Docker always uses its own database, so local work never touches the cloud data.

## 3. How the backend connects

Code: [`backend/app/db/`](../backend/app/db)

| File | Job |
|---|---|
| `session.py` | Opens the connection pool and gives each request a session |
| `models.py` | The 7 tables as Python classes |
| `init_db.py` | Creates missing tables, columns and indexes at startup |
| `seed.py`, `seed_readings.py`, `seed_users.py` | Adds the 8 assets, a first reading for each, and the first manager |

**What happens when the backend starts**

```mermaid
flowchart TD
    A[Backend starts] --> B[Read DATABASE_URL]
    B --> C[Create any missing table, column or index]
    C --> D[Add the 8 assets and one first reading each, if missing]
    D --> E[Add the first manager account, if it is configured and missing]
    E --> F[Start background jobs: sensors, clean-up, alerts, ML]
    F --> G[Ready: /health answers ok]
```

Starting again is safe. Each step adds only what is missing and never overwrites existing rows.

**What happens on every request**

1. The request borrows a connection from the **pool**, which is a set of connections kept open for reuse.
2. The route runs its queries.
3. If it changes data, it calls `commit()`. Everything in that commit is saved together, or not at all.
4. The connection goes back to the pool, even after an error.

| Pool setting | Value | Why |
|---|---|---|
| `pool_size` | 5 | Connections kept open |
| `max_overflow` | 10 | Extra connections when busy, so at most 15 |
| `pool_timeout` | 30 s | How long a request waits for a free connection |
| `pool_pre_ping` | on | Tests a connection before use, because Neon pauses when idle |
| `pool_recycle` | 300 s | Replaces connections older than 5 minutes |
| `connect_timeout` | 15 s | Gives up if the database cannot be reached |

## 4. The tables and how they are linked

| Table | One row is | Example |
|---|---|---|
| `assets` | One machine or pipeline | P-101, Crude Feed Pump A |
| `readings` | All sensor values of one asset at one moment | P-101 at 12:50:04, 62.1 °C |
| `anomalies` | One unusual event that was found | Leak on PL-3, score 95 |
| `alerts` | One problem for an operator to handle | High temperature, open |
| `predictions` | One health forecast for one machine | M-401, risk low |
| `users` | One person who can sign in | An operator or a manager |
| `audit_log` | One action by one person | Acknowledged alert 12 |

```mermaid
erDiagram
    assets ||--o{ readings : "has many"
    assets ||--o{ anomalies : "has many"
    assets ||--o{ alerts : "has many"
    assets ||--o{ predictions : "has many"
    users |o--o{ audit_log : "does many"

    assets {
        varchar id PK
        varchar name
        varchar asset_type
        json metadata_json
    }
    readings {
        int id PK
        varchar asset_id FK
        timestamptz ts
        float sensor_values "9 sensor columns"
        varchar fault_label
    }
    anomalies {
        int id PK
        varchar asset_id FK
        timestamptz ts
        varchar anomaly_type
        float score
        varchar severity
    }
    alerts {
        int id PK
        varchar asset_id FK
        varchar severity
        varchar status
        varchar alert_type
        bool email_sent
    }
    predictions {
        int id PK
        varchar asset_id FK
        timestamptz ts
        float failure_prob
        float rul_hours
        varchar risk_level
    }
    users {
        int id PK
        varchar email UK
        varchar hashed_password
        varchar role
    }
    audit_log {
        int id PK
        int user_id FK
        timestamptz ts
        varchar action
        varchar target
    }
```

**PK** is the unique ID of a row. **FK** points to a row in another table. **UK** means the value cannot repeat.

**What the links protect**

- A reading, alert, anomaly or prediction cannot exist for an asset that does not exist.
- If an asset is deleted, its rows in those four tables are deleted too (`ON DELETE CASCADE`).
- If a user is deleted, their audit rows **stay**. `user_id` becomes empty, and `user_email` still shows who it was (`ON DELETE SET NULL`).

**Links that are not foreign keys**

- `alerts.acknowledged_by` and `alerts.resolved_by` store the person's name as text. `audit_log` has the exact user.
- An alert and its anomaly are saved together, but no column joins them. They match by asset, time and type.

## 5. Every table, column by column

All times are stored with a time zone, in UTC. "Optional" means the column may be empty.

### 5.1 `assets`: the 8 things we watch

| Column | Type | Meaning |
|---|---|---|
| `id` | varchar(32), PK | Plant tag, e.g. `P-101`, `PL-3` |
| `name` | varchar(120) | e.g. Crude Feed Pump A |
| `asset_type` | varchar(50) | `pump`, `compressor`, `heat_exchanger`, `motor` or `pipeline` |
| `location` | varchar(120), optional | e.g. Unit 1 - Crude Feed |
| `status` | varchar(24) | **Not updated.** Stays `normal` (see below) |
| `health_score` | float | **Not updated.** Stays `100` (see below) |
| `metadata_json` | JSON, optional | `baseline` (normal value of each sensor) and `units` |
| `updated_at` | timestamptz | Last change of this row |

> **The website and the Copilot do not read status and health from this table.** They work them out from the
> newest reading, so they are always current. `GET /api/assets` does return these two starting values. The two columns only hold their starting values.

### 5.2 `readings`: sensor values

The biggest table. One row holds every sensor of one asset at one moment.

| Column | Type | Meaning |
|---|---|---|
| `id` | integer, PK | Row number |
| `asset_id` | varchar(32), FK | Which asset |
| `ts` | timestamptz | When it was measured |
| `temperature` | float, optional | °C |
| `pressure` | float, optional | bar |
| `flow_rate` | float, optional | m³/h |
| `vibration` | float, optional | mm/s |
| `power_kw` | float, optional | kW |
| `inlet_pressure`, `outlet_pressure` | float, optional | bar, at each end |
| `inlet_flow`, `outlet_flow` | float, optional | m³/h, at each end |
| `fault_label` | varchar(64), optional | `normal`, or the fault being simulated |
| `extra_metrics` | JSON, optional | Where the row came from (simulator, Demo Mode, import) |

Sensor columns are optional because assets differ: a pipeline has no power reading, and a motor has no flow.

### 5.3 `anomalies`: unusual events

| Column | Type | Meaning |
|---|---|---|
| `id` | integer, PK | Row number |
| `asset_id` | varchar(32), FK | Which asset |
| `ts` | timestamptz | Time of the reading that caused it |
| `anomaly_type` | varchar(64) | e.g. `leak`, `overheating`, `high_vibration`, `stuck_sensor` |
| `score` | float | 0 to 100; higher is worse |
| `severity` | varchar(20) | `low`, `medium`, `high`, `critical` |
| `details` | JSON, optional | The numbers behind the score |

### 5.4 `alerts`: problems to handle

| Column | Type | Meaning |
|---|---|---|
| `id` | integer, PK | Row number |
| `asset_id` | varchar(32), FK | Which asset |
| `created_at` | timestamptz | When it was raised |
| `severity` | varchar(20) | `medium`, `high`, `critical` (a `low` anomaly raises no alert) |
| `status` | varchar(20) | `open`, `ack`, `resolved` |
| `alert_type` | varchar(64) | Used to avoid duplicates |
| `title`, `message` | varchar(160), text | What the operator reads |
| `recommended_action` | text, optional | What to do, with the procedure number |
| `email_sent` | boolean | True after the mail server accepted the email |
| `acknowledged_by`, `acknowledged_at` | optional | Who took it, and when |
| `resolved_by`, `resolved_at` | optional | Who closed it, and when |
| `resolution_note` | text, optional | What was done |

### 5.5 `predictions`: will it fail soon?

| Column | Type | Meaning |
|---|---|---|
| `id` | integer, PK | Row number |
| `asset_id` | varchar(32), FK | One of the 5 machines (pipelines are not predicted) |
| `ts` | timestamptz | When it was predicted |
| `failure_prob` | float | 0 to 1: chance of failure in the next 24 hours |
| `rul_hours` | float, optional | Estimated hours of life left; 240 means "240 or more" |
| `risk_level` | varchar(20) | `low`, `medium`, `high`, `critical` |
| `top_reasons` | JSON, optional | Up to 3 reasons in plain words |
| `recommendation` | text, optional | Action, priority and due time, saved as JSON text |
| `model_version` | varchar(64), optional | Which model made it |

### 5.6 `users`: who can sign in

| Column | Type | Meaning |
|---|---|---|
| `id` | integer, PK | Row number |
| `email` | varchar(180), unique | Saved in lowercase, so one email has one account |
| `full_name` | varchar(120) | Shown on the website |
| `hashed_password` | varchar(255) | Argon2 hash. **The real password is never stored** |
| `role` | varchar(24) | `operator` or `manager` |
| `is_active` | boolean | `false` blocks the account |
| `created_at` | timestamptz | When the account was made |
| `terms_accepted_at` | timestamptz, optional | When the terms were accepted |

### 5.7 `audit_log`: who did what

| Column | Type | Meaning |
|---|---|---|
| `id` | integer, PK | Row number |
| `ts` | timestamptz | When |
| `user_id` | integer, FK, optional | Who |
| `user_email` | varchar(180) | Who, kept even if the user is deleted |
| `action` | varchar(64) | See the list below |
| `target` | varchar(64), optional | Alert number or asset ID |
| `details` | JSON, optional | e.g. the fault type or the note |

Actions: `auth.register`, `auth.login`, `alert.ack`, `alert.resolve`, `demo.inject`, `demo.reset`, `email.test`.

## 6. Who writes and who reads

**Writes**

| What happens | Tables changed |
|---|---|
| Someone signs up | `users`, `audit_log` |
| Someone logs in | `audit_log` |
| Sensor simulator, every 1 s (every 2 s in the Render settings) | `readings` (8 rows) |
| Alert engine, every 3 s, only when it finds a problem | `alerts`, `anomalies` |
| An alert email was sent | `alerts.email_sent` |
| ML job, every 60 s | `predictions` (5 rows; also deletes rows older than 2 days) |
| Operator acknowledges or resolves | `alerts`, `audit_log` |
| Demo Mode injects a fault | `readings`, `anomalies`, `alerts`, `audit_log` |
| Demo Mode resets an asset | `readings`, `alerts`, `audit_log` |
| Clean-up job, every 10 minutes | `readings` (deletes old simulator rows) |

**Reads**

| On the website | Comes from |
|---|---|
| Live values and charts | `readings` (newest per asset), through the WebSocket |
| Alerts Center | `alerts` |
| Anomaly Center | Newest `readings` checked live, plus `anomalies` from the last 24 hours |
| Pipeline Flow | `readings` of PL-1, PL-2, PL-3 |
| Predictive Maintenance | `readings`, run through the models when asked (kept for 15 seconds) |
| Energy forecast | Forecast model file, plus `readings` for the actual line |
| Analytics and the CSV report | `readings` and `alerts` |
| AI Copilot | `assets`, `readings`, `alerts`, `predictions` |

**Not in the database:** Copilot chats, login tokens, API keys, email passwords, ML model files, and the Copilot's
document index (ChromaDB, on disk).

## 7. Three examples, step by step

### 7.1 A person signs up and logs in

```mermaid
sequenceDiagram
    actor P as Person
    participant W as Website
    participant B as Backend
    participant D as Database
    P->>W: Fills in the sign-up form
    W->>B: POST /api/auth/register
    B->>D: Is this email already used?
    D-->>B: No
    B->>B: Turn the password into an Argon2 hash
    B->>D: Save users row and audit_log row together
    B-->>W: 201 Created
    P->>W: Logs in
    W->>B: POST /api/auth/login
    B->>D: Find the user by email
    B->>B: Check the password against the hash
    B->>D: Save audit_log row
    B-->>W: Token, name and role
```

If the email is already used, the answer is **409**. If the email or password is wrong, it is **401** with the same
message for both, so the login form does not reveal which emails exist. The sign-up form does (409).

### 7.2 A reading becomes an alert

```mermaid
sequenceDiagram
    participant S as Sensor simulator
    participant D as Database
    participant A as Alert engine
    participant M as Email sender
    S->>D: Save 8 readings
    A->>D: Get the 5 newest readings of each asset
    A->>A: Score them
    A->>D: Is there already an open alert of this type?
    D-->>A: No
    A->>D: Save alert and anomaly together
    A->>M: Send if high or critical
    M->>D: Set email_sent to true
```

### 7.3 An operator resolves an alert

1. The website sends `POST /api/alerts/12/resolve` with the note.
2. The backend checks the token, then finds alert 12.
3. It sets `status`, `resolved_by`, `resolved_at` and `resolution_note`, and adds an `audit_log` row.
4. Both are saved in **one commit**, so there is never a resolved alert without its audit record.

## 8. Indexes: why the queries are fast

An index works like the index of a book: the database jumps to the right rows without reading them all.

| Index | Columns | Helps with |
|---|---|---|
| `ix_readings_asset_id_ts` | `asset_id, ts` | The newest readings of an asset. The most important one |
| `ix_alerts_asset_type_created` | `asset_id, alert_type, created_at` | Checking for a duplicate alert |
| `ix_alerts_asset_id`, `ix_alerts_created_at` | one column each | Alerts of an asset; alerts by date |
| `ix_anomalies_asset_id`, `ix_anomalies_ts` | one column each | Anomalies of an asset; by date |
| `ix_predictions_asset_id`, `ix_predictions_ts` | one column each | Predictions of an asset; deleting old ones |
| `ix_users_email` (unique) | `email` | Logging in; blocking a second account |
| `ix_audit_log_ts` | `ts` | Newest actions |

Every table also has an index on its primary key. The newest readings of all 8 assets are fetched in **one** query
instead of 8, which matters when the database is in the cloud.

## 9. Size and clean-up

The simulator writes 8 rows per second, about **690,000 rows a day** (half that at the 2-second Render setting).
A job every 10 minutes keeps this small:

| Age of a simulator reading | What is kept |
|---|---|
| Up to 1 hour | Every reading |
| 1 hour to 14 days | About one per asset per minute |
| Older than 14 days | Nothing |

This levels off at about **190,000 rows, roughly 50 MB** (estimated from today's row size). Imported history and Demo
Mode readings are never deleted. Settings: `SIMULATOR_FULL_DETAIL_HOURS`, `SIMULATOR_KEEP_DAYS`.

`predictions` keeps 2 days. `alerts`, `anomalies`, `audit_log` and `users` are kept until someone removes them.

## 10. Keeping the data safe

| Risk | What we do |
|---|---|
| Stolen passwords | Only Argon2 hashes are stored |
| SQL injection | SQLAlchemy sends values separately from the SQL, so input is never run as a command |
| Half-saved data | Related changes are saved in one commit |
| Two sign-ups with one email at the same moment | The unique index rejects the second one |
| Leaked database address | `DATABASE_URL` lives in `.env` or Render settings, never in git |
| Someone reading the network traffic | The Neon address uses `sslmode=require`, so it is encrypted |
| Database open to the internet | The Docker database has no port open to the laptop; only the backend reaches it |

**Backups.** The project has no backup job of its own. Neon offers point-in-time restore; how far back it goes
depends on the plan, so check it before production. The Docker database is only for local use.

## 11. Look inside it yourself

With Docker running:

```bash
docker compose exec db psql -U petrosense -d petrosense
```

```sql
\dt
SELECT id, name, asset_type FROM assets;
SELECT asset_id, ts, temperature, pressure FROM readings ORDER BY id DESC LIMIT 8;
SELECT id, asset_id, severity, status, title FROM alerts ORDER BY id DESC LIMIT 10;
SELECT ts, user_email, action, target FROM audit_log ORDER BY id DESC LIMIT 10;
```

Type `\q` to leave. `SELECT` only reads, so it is safe. For Neon, open the Neon website, then **Tables**.

> Never show `hashed_password`, `DATABASE_URL` or real user emails on a shared screen.

## 12. Questions a client developer may ask

**Why PostgreSQL?**
The data is linked (assets, alerts, users), so a relational database fits. PostgreSQL also stores JSON, handles our
data volume, and runs everywhere from a laptop to the cloud.

**Why not a time-series database such as TimescaleDB or InfluxDB?**
With 8 assets, PostgreSQL with the right index is enough, and one database is simpler to run. For thousands of
sensors, TimescaleDB is the natural next step because it is a PostgreSQL extension, so most of the code would stay.

**Why one wide `readings` table and not one row per sensor?**
All sensors of an asset are read at the same moment, and almost every query needs them together. One row per moment
means fewer rows and simpler queries. The cost is that a new sensor type needs a new column. Small extras can go into
`extra_metrics`.

**How do you change the tables later?**
At startup the backend adds missing tables, columns and indexes by itself. It never renames or deletes anything. Changes
like that need a migration tool; **Alembic** is the planned one and is not set up yet.

**Can the website or a user run SQL?**
No. They can only call the API, and the API only does fixed things.

**What if the database goes down?**
`/health` returns 503 and API calls fail with an error. The background jobs log the problem and try again. The connection
test lets the backend reconnect by itself when the database is back. The website switches to a browser simulator,
and the top bar shows that it did.

**Will the row numbers run out?**
Row IDs go up to about 2.1 billion. At 8 rows a second that takes about 8 years. With many more sensors, the
`readings` ID should become a `bigint`.

**Is data from different companies kept apart?**
There is one plant per installation today. Serving several companies from one database would need a company column
and access rules on it. A separate database per client also works, with no code change.

**How would our real sensors get in?**
A small connector would read OPC-UA or MQTT and write rows to `readings`. Alerts, predictions and charts read from that
table, so they keep working. Each asset's normal values in `metadata_json`, the limits and the models must be set for
your equipment. The connector is not built yet.

**Can we delete a person's data?**
Yes, with a SQL command today; there is no button for it. Removing the `users` row keeps the audit history. The email also
remains in `audit_log.user_email`, and their name in old alerts, so clear those too if your privacy rules need it.

**Which data is personal?**
Name and email in `users`, email in `audit_log`, and names in `alerts`. Everything else is plant data.
