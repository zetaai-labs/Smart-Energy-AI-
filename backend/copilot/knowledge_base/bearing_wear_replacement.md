---
doc_id: SOP-MT-01
title: High Vibration and Bearing Replacement
owner: Kuheli
assets: P-101, P-102, C-201, M-401
fault_types: high_vibration, bearing_wear
version: 1.0
---

# High Vibration and Bearing Replacement (P-101, P-102, C-201, M-401)

## Purpose and scope

Bearing wear is the most common cause of rising vibration on rotating machines. This procedure
covers how to read a high-vibration alert and how to plan bearing replacement for the pumps
P-101 and P-102, the gas compressor C-201 and the drive motor M-401.

## Vibration limits (velocity, mm/s RMS)

These limits follow the approach of ISO 10816 vibration severity zones.

| Asset | Normal | Warning | Critical |
|---|---|---|---|
| P-101 Crude Transfer Pump | about 2.1 (below 2.8) | 4.5 | 7.1 |
| P-102 Booster Pump | about 2.0 (below 2.8) | 4.5 | 7.1 |
| C-201 Gas Compressor | about 3.2 (below 4.0) | 5.5 | 7.1 |
| M-401 Drive Motor | about 2.6 (below 3.2) | 4.5 | 7.1 |

## How bearing wear looks in the data

- Vibration rises slowly over hours or days, not in one jump.
- Bearing temperature (the asset temperature reading) rises a few °C at the same time.
- Power can rise 2–5% because of extra friction.
- A sudden jump in vibration with no temperature change is more likely a loose mounting or a
  faulty sensor — check SOP-DQ-01.

## Actions by severity

- Warning (vibration above the warning limit): create a maintenance work order. Check lubrication
  (grease or oil level) first; poor lubrication is a frequent cause. Watch the trend every shift.
- High (vibration rising more than 20% in 6 hours, or predictive maintenance failure probability
  above 60%): schedule bearing replacement in the next maintenance window, within 24 hours.
- Critical (vibration above 7.1 mm/s or bearing temperature above the critical limit): stop the
  machine in a controlled way. For P-101, start standby pump P-102 first so crude flow continues.

## Bearing replacement steps

1. Get a permit to work. Isolate the machine electrically (lock-out / tag-out) and close suction
   and discharge valves for pumps.
2. Drain and depressurise the pump casing (pumps and compressor).
3. Remove the coupling guard and the coupling.
4. Remove the bearing housing and pull the old bearing with a puller. Do not hammer.
5. Inspect the shaft for scoring. Measure shaft fit.
6. Heat the new bearing with an induction heater (about 110 °C) and fit it on the shaft.
7. Re-grease with the correct grease and quantity from the machine manual.
8. Re-assemble and laser-align the coupling (misalignment is a common cause of repeat failures).
9. Run for 30 minutes and confirm vibration is back below the normal value in the table above.
10. Close the work order and record the cause in the alert resolution note.

## Typical time and parts

- Pump bearing change: about 4–6 hours with two technicians.
- Compressor C-201 bearing change: about 8–12 hours; plan with the gas operations team.
- Keep one spare bearing set for each pump and the motor in the store.
