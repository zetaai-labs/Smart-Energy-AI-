# What PetroSense AI stores

Production uses Neon PostgreSQL. Docker uses its own local PostgreSQL. Tables are created on startup.

| Table | What is stored | When a row is written | Kept for |
|---|---|---|---|
| `users` | Email (lowercase), full name, Argon2 password hash, role, active flag, created time | Sign-up, or first manager on startup | Until removed |
| `assets` | The 8 plant assets with their normal values and units | First startup | Permanent |
| `readings` | Sensor values per asset and time | First startup, history import, Demo Mode, sensor loop (if on) | Permanent |
| `anomalies` | Type, score (0-100), severity and sensor values | A Demo Mode fault is detected | Permanent |
| `alerts` | Severity, status, message, action, who acknowledged and resolved it, note | Demo Mode fault | Permanent |
| `predictions` | Failure risk, remaining life, reasons, recommendation | Every ML scheduler run | 2 days |
| `audit_log` | Who did what and when | Sign-up, sign-in, alert acknowledge / resolve, demo inject / reset | Permanent |

## Never stored

- Plain passwords (only the Argon2 hash) or sign-in tokens.
- API keys, SMTP passwords or any other secret.
- Copilot chat messages.
- Faults simulated only in the browser (stuck sensor, energy spike, guest demos).

## Database size

The sensor loop (`SIMULATOR_ENABLED=true`) writes 8 rows per second, about 690,000 per day. Keep it off
against Neon, or turn it on only for the demo.
