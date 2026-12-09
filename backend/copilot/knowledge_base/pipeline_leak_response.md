---
doc_id: SOP-PL-01
title: Pipeline Leak Response
owner: Pavani
assets: PL-1, PL-2, PL-3
fault_types: pipeline_leak
version: 1.0
---

# Pipeline Leak Response (PL-1, PL-2, PL-3)

## Purpose and scope

This procedure tells operators what to do when PetroSense AI raises a "Possible leak" alert on
pipeline segment PL-1, PL-2 or PL-3. The three segments run in series: PL-1 feeds PL-2, and
PL-2 feeds PL-3. A leak releases crude oil to the environment, creates a fire and safety risk,
and loses product, so a leak alert is always treated as urgent.

## How a leak is detected

The leak check compares flow in with flow out on each segment (a mass-balance check that follows
the approach of Computational Pipeline Monitoring, API RP 1130).

- Normal: outlet_flow is within about 1% of inlet_flow. Example: PL-3 inlet 700 m³/h, outlet
  698 m³/h.
- Leak rule: inlet_flow − outlet_flow is more than 5% of inlet_flow for at least 10 seconds,
  AND outlet_pressure is falling at the same time.
- A real leak usually makes outlet_flow drop 8–15% and pressure fall by 1–3 bar along the segment.
- If the flow imbalance appears but pressure is steady, suspect a faulty flow meter first and
  follow SOP-DQ-01 (Sensor Fault Handling).

## Severity

- High: imbalance 5–8% with pressure drop.
- Critical: imbalance above 8%, or any imbalance with outlet_pressure below the critical low
  limit in SOP-SF-01, or a leak confirmed by field report.

## Estimating the leak position

The pressure profile along the segment shows where the leak is. Pressure falls in a straight
line along a healthy pipe. At a leak point the slope changes: pressure upstream of the leak
stays close to normal and pressure downstream drops faster. PetroSense AI reports the likely
leak position as a percentage of segment length from the inlet (for example "PL-3, about 60%
along"). Send the field crew to that point first, and search 10% either side of it.

## Immediate actions (first 5 minutes)

1. Acknowledge the alert in the Alerts Center so the team knows someone owns it.
2. Confirm the alert: check inlet_flow, outlet_flow and outlet_pressure trends for the segment
   on the Pipeline Flow page. A true leak shows flow and pressure falling together.
3. If severity is Critical: isolate the segment. Close the inlet and outlet block valves of the
   affected segment (for PL-3: close the PL-2/PL-3 junction valve and the PL-3 outlet valve).
4. Reduce upstream pumping. Lower the speed of P-101 and P-102 so upstream segments are not
   over-pressured while the segment is closed.
5. Dispatch the field crew to the estimated leak position. Crew must carry a gas detector and
   follow the hot-work and spill rules.
6. Inform the shift supervisor and the HSE (health, safety, environment) officer.

## Follow-up actions

1. Field crew confirms the leak visually and contains any spill.
2. Depressurise and drain the segment before any repair.
3. Repair (clamp or section replacement) by the maintenance team.
4. Before restart: pressure test the segment, then open valves slowly and watch that
   outlet_flow returns to within 1% of inlet_flow.
5. Resolve the alert in the Alerts Center and write the cause in the resolution note.

## Do not

- Do not restart flow into an isolated segment before the field crew gives clearance.
- Do not ignore a repeated small imbalance (2–5%) over several hours. It can be a slow leak.
  Raise a work order to inspect the segment.
