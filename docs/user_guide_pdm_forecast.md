# User guide: Predictive Maintenance and Energy & Forecast pages

For plant operators and maintenance managers using the PetroSense AI dashboard.

## Predictive Maintenance page

Open **Predictive Maintenance** in the left menu. It answers three questions for each of
the five machines (pumps P-101 and P-102, compressor C-201, heat exchanger H-301 and motor M-401):
will it fail in the next 24 hours, how long it can run (remaining useful life, RUL), and
why the system thinks so.

| Part of the page | What it shows | What to do |
|---|---|---|
| Machine cards (top row) | Failure risk %, risk level and RUL for each machine, worst first | Click a card to see its details below |
| RUL ring | Hours of remaining useful life ("> 240 h" means healthy) | Short RUL means plan work soon |
| Failure probability gauge | Chance of failure in the next 24 h | 30 % medium · 60 % high · 85 % critical |
| Recommendation box | Action, priority (P1–P4) and the procedure (SOP) to follow | P1 within 2 h · P2 within 24 h · P3 within 72 h · P4 routine |
| **Why?** | The 3 readings that push the risk up (red) or down (green) | A red **safety limit** tag means a reading is past its SOP-SF-01 limit |
| **Ask Copilot** | Opens the AI Copilot with the question already filled in | Use it for step-by-step guidance from the SOPs |
| Maintenance schedule | Suggested 4-hour work windows over the next 7 days, at the lowest expected plant load | Book the work in that window |
| Model card | Model versions and accuracy (F1, precision/recall, AUC, RUL error, forecast MAPE, AI4I check) | For managers and reviewers |

### Risk levels

| Level | Failure risk | Meaning |
|---|---|---|
| Low | under 30 % | Normal. Routine maintenance only. |
| Medium | 30–60 %, or RUL under 72 h | Watch it; plan an inspection within 3 days. |
| High | 60–85 %, or RUL under 24 h | Plan work within 24 h. |
| Critical | 85 % and above, or a reading past a critical limit | Act now (within 2 h) and follow the SOP shown. |

### Model and safety limits

The risk comes from a machine-learning model trained on simulated run-to-failure data.
On top of the model, hard **safety limits** from SOP-SF-01 always apply. Example: a pump
vibrating above 7.1 mm/s is shown as critical even if the model has not seen the trend yet.
In that case the reason says "… is above the critical limit … (SOP-SF-01)". A reading
past the warning band (60 % of the way from normal to the critical limit) gives at
least high risk.

### Try it (Demo Mode)

1. Open **Demo Mode** (button at the bottom left, or Ctrl K → "Open Demo Mode panel").
2. Choose **Bearing wear** on P-101 and click to inject it.
3. Within about 15 s, P-101 moves to the top: about 90 %, critical, RUL 12 h, with the
   reason "vibration … above the critical limit of 7.1 mm/s" and the action
   "Replace pump bearing within 2 h" (SOP-MT-01).
4. Click **Ask Copilot** for the bearing replacement steps.
5. Click **Reset** in Demo Mode when you are done.

**Overheating** on H-301 works the same way (temperature past 310 °C).

> With the data source set to **Simulator**, faults are simulated in your browser only and
> the page shows "+ simulated fault". In **Backend** mode the server makes the prediction.

## Energy & Forecast page

| Part of the page | What it shows |
|---|---|
| 24 h / 3 days / 7 days switch | Forecast horizon |
| Average load, Peak expected, Energy, Forecast cost | Totals for the chosen horizon; cost at the plant tariff (₹8.5/kWh by default) |
| Model error (MAPE) | Average forecast error on the last 7 days of history. Lower is better; the target is under 10 % |
| Plant load chart | Solid line: measured load (last 48 h) · dashed line: forecast · light band: 90 % range · shaded red: peak warning window · dotted red line: peak limit |
| Energy waste detected | Machines drawing high power while flow did not increase (try **Energy spike** on M-401 in Demo Mode) |
| Top energy consumers | Which machines use the most power right now |

### Using the forecast

- **Peak warnings:** move flexible loads (tank transfers, non-urgent pumping) out of the
  shaded red hours (SOP-EN-01).
- **Maintenance windows:** the Predictive Maintenance schedule already picks the lowest
  forecast load before each deadline.
- **Data source:** until the database has 14 days of readings, the forecast model is
  trained on simulated plant history, and the API says so (`data_source`). Do not quote
  its MAPE as a real-plant figure until then.

## For managers: retraining the models

Managers can retrain both models without a restart. It takes about 45 seconds.

```bash
curl -X POST <backend>/api/ml/retrain -H "Authorization: Bearer <manager token>" \
     -H "Content-Type: application/json" -d '{"target": "all"}'
curl <backend>/api/ml/retrain        # status: running -> done, with the new versions
```

Operators get "403 Needs role: manager". See [ml_outputs.md](ml_outputs.md) for the full API.

## If something looks wrong

| You see | Likely cause | Fix |
|---|---|---|
| "Sample data" badge instead of "Live API" | Backend not reachable, or the ML packages are not installed | `pip install -r requirements-ml.txt`, restart the backend |
| No model card | Same as above (the card only shows with the live API) | Same |
| "No predictions yet" | No readings in the database | Start the simulator or wait for live readings |
| Risk did not change after a fault | 15 s server cache | Wait 15 s |
| Prediction marked stale | Newest reading is older than 10 minutes | Check the data feed |
