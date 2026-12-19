# What PetroSense AI stores

Production uses Neon PostgreSQL. Docker uses its own local PostgreSQL. Tables are created on startup.

| Table | What is stored | When a row is written | Kept for |
|---|---|---|---|
| `users` | Email (lowercase), full name, Argon2 password hash, role, active flag, created time, time the terms were accepted | Sign-up, or first manager on startup | Until removed |
| `assets` | The 8 plant assets with their normal values and units | First startup | Permanent |
| `readings` | Sensor values per asset and time | First startup, history import, Demo Mode, sensor loop (if on) | Permanent; sensor-loop rows: see below |
| `anomalies` | Type, score (0-100), severity and sensor values | The alert engine raises or escalates an alert | Permanent |
| `alerts` | Severity, status, message, action, who acknowledged and resolved it, note, email sent or not | The alert engine finds a problem | Permanent |
| `predictions` | Failure risk, remaining life, reasons, recommendation | Every ML scheduler run | 2 days |
| `audit_log` | Who did what and when | Sign-up, sign-in, alert acknowledge / resolve, demo inject / reset, test email | Permanent |

## Never stored

- Plain passwords (only the Argon2 hash) or sign-in tokens.
- API keys, SMTP passwords or any other secret.
- Copilot chat messages.
- Anything shown in Simulator mode: it exists only in the browser.

## Database size

The sensor loop (`SIMULATOR_ENABLED=true`) writes 8 rows every second, about 690,000 a day. To keep the
database small, a cleanup runs every 10 minutes and touches only rows the loop wrote:

| Age of the reading | What is kept | Setting |
|---|---|---|
| Up to 1 hour | Every reading | `SIMULATOR_FULL_DETAIL_HOURS` |
| 1 hour to 14 days | One per asset per minute | `SIMULATOR_KEEP_DAYS` |
| Older | Nothing | |

This levels off at about 190,000 rows. Imported history and Demo Mode readings are never deleted. The loop keeps a
Neon database awake all day, so on a free Neon plan turn it on only when you need live data.

Diagram of the tables and their relations: [BEGINNER_GUIDE.md](BEGINNER_GUIDE.md), section 9.
