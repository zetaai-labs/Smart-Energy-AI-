# Final demo script (about 12 minutes)

Client demo on **22 Dec 2026**. Rehearsal on **21 Dec at 5 PM**, led by Kuheli. Host: Kuheli.

## Before the demo (by 30 minutes before)

- [ ] Production frontend and backend open; `https://<backend>/health` returns `"status":"ok"`.
- [ ] Live data has been moving on the Command Center for at least 30 minutes.
- [ ] Signed in on the presenting laptop. Guests cannot inject faults on the server or acknowledge alerts.
- [ ] Demo Mode → **Reset all to normal**, so the plant starts green.
- [ ] Copilot answers checked: in the backend shell run `python -m copilot.demo_cache --warm` (saves the 5 demo answers in case Gemini is slow during the demo).
- [ ] Email alert received once on the presenter's phone (needs Biswabandita's email sender; on 16 Dec only the SMTP settings exist, so check it is merged).
- [ ] Backup ready: local `docker compose up` running on a second laptop, and Shivanshu's 5-minute backup video.
- [ ] Browser at 100 % zoom, notifications off, sound on (the critical alert plays a tone).

## Running order

| Time | On screen | Presenter | What to say |
|---|---|---|---|
| 0:00 | Landing page → sign in → Command Center | Shivanshu | "Your whole plant, live, in one screen." KPIs, plant health and the live power chart update every second. |
| 1:30 | Digital Twin map → click pump P-101 → live values in the drawer | Shivanshu | Colours show each asset's status at a glance: green normal, amber warning, red critical. |
| 2:30 | Data flow | Biswabandita | Sensors → AI checks → alerts, every second. Today a simulator; in phase 2 an OPC-UA or MQTT connector replaces it with no change to the dashboard. |
| 3:30 | Demo Mode → **Pipeline leak** on PL-3 | Shivanshu + Biswabandita | PL-3 turns red, the critical alert pops up with a tone, and the email arrives on the phone. |
| 5:00 | Pipeline Flow: leak position on PL-3 · Anomaly Center: score jump and severity | Pavani | Flow in vs flow out (mass balance) finds the leak and estimates where along the pipe it is. |
| 6:30 | Copilot: **"What happened at PL-3 and what should we do?"** → acknowledge the alert | Kuheli | See the Copilot section below. |
| 8:00 | Demo Mode → **Bearing wear** on P-101 → Predictive Maintenance | Kuheli | P-101 jumps to about 90 % (critical) with RUL 12 h. "Why?" shows the vibration reading past the SOP-SF-01 limit, and the action is "Replace pump bearing within 2 h" (P1). Scroll down to the Model card (F1 0.87, forecast MAPE 1.4 %). |
| 9:30 | Energy & Forecast: next 7 days, peak load warning | Kuheli | Know the peak before it happens and shift load to avoid peak tariffs. |
| 10:15 | Analytics & Reports: KPIs, trends, energy waste and ₹ savings → download the daily report | Ravali | Uptime, MTBF, MTTR and energy intensity in one place. |
| 11:15 | Close: value summary, then questions | Kuheli | See the closing lines below. |

## Copilot part (Kuheli, 6:30–8:00)

1. Open the Copilot (button at the bottom right, or **Ask Copilot** in the sidebar).
2. Ask: **"What happened at PL-3 and what should we do?"**
3. Point out, while it answers:
   - It quotes **live numbers** with units, for example outlet flow against inlet flow, because it reads the plant data before answering.
   - The steps come from the plant's own **SOP documents**, and each one shows its source, like `[1]`, which you can click.
   - It **advises**; the trained operator makes the final decision on any shut-down.
4. Open the alert in the Alerts Center → **Explain with AI** (cause, risk, 3 steps) → **Acknowledge**. The acknowledge log records who did it and when.
5. If there is time, ask an off-topic question such as "Who won the world cup?" to show it says **"I don't know"** instead of making things up.

If Gemini is slow or down, the Copilot shows the saved answer for the demo questions, marked with the time it was saved. Say: "Even without the AI service, operators still get the right procedure."

## Talking points

Use these words; they show we understand the industry. They are **approaches we follow, not certifications**.

- **Computational pipeline monitoring (API RP 1130 idea):** our flow-in vs flow-out leak check follows this approach.
- **Alarm management (ISA-18.2 idea):** severity levels, duplicate-alert suppression and the acknowledge log follow this thinking: fewer, better alarms. (Mention duplicate suppression only once Biswabandita's version is merged.)
- **Condition-based / predictive maintenance:** fix machines when the data says so, not on a fixed calendar.
- **Flow assurance:** keeping oil and gas moving without blockage, wax or pressure problems.
- **KPIs on screen:** RUL (remaining useful life), MTBF, MTTR, uptime, energy intensity.

**Grafana line** (if the client asks about Grafana): "Our React dashboard gives everything Grafana does, plus AI, in one product: the same live charts, and on top of them anomaly detection, leak location, failure prediction and a Copilot that tells the operator what to do."

**Never say** "certified" or "compliant" with any standard. Say "follows the approach of".

## Closing lines (Kuheli)

- Faster detection: a leak is flagged within seconds, with its location.
- Less downtime: failure risk and RUL give days of warning instead of a surprise breakdown.
- Lower cost: energy waste and peak warnings shown in rupees.
- Operators get the right SOP steps at the moment they need them.

Then hand over Ravali's value summary and take questions.

## If something goes wrong

| Problem | Do this |
|---|---|
| Cloud backend down or slow | Switch to the second laptop running `docker compose up` (http://localhost:8080). |
| Live data not moving | Demo Mode → data source **Simulator**: every page keeps working in the browser. |
| Gemini slow or failing | Ask the exact demo question: the saved answer appears. |
| Email does not arrive | Show the alert in the Alerts Center and move on; do not wait. |
| Everything fails | Play Shivanshu's backup video and narrate over it. |
