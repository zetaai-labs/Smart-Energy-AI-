---
doc_id: SOP-SF-01
title: Plant Safety Limits and Emergency Actions
owner: Kuheli
assets: all
fault_types: pipeline_leak, blockage, overheating, high_vibration, energy_spike
version: 1.0
---

# Plant Safety Limits and Emergency Actions

## Purpose and scope

This document lists the hard safety limits for every asset in the demo plant. Crossing a
critical limit always creates a Critical alert, whatever the AI anomaly score says. These
numbers must match `docs/data_dictionary.md`; if they differ, the data dictionary wins.

## Pumps P-101 and P-102

- Temperature critical: 85 °C.
- Discharge pressure critical: above 25 bar.
- Vibration critical: 7.1 mm/s.
- Power critical: 240 kW (P-101), 235 kW (P-102).

## Gas Compressor C-201

- Discharge temperature critical: 120 °C.
- Discharge pressure critical: above 48 bar.
- Vibration critical: 7.1 mm/s.
- Power critical: 1100 kW.

## Pipeline Heater H-301

- Outlet temperature critical high: 310 °C.
- Outlet temperature low warning: 270 °C (wax risk downstream).
- Power critical: 720 kW.

## Drive Motor M-401

- Winding temperature critical: 105 °C.
- Vibration critical: 7.1 mm/s.
- Power critical: 540 kW.

## Pipeline segments PL-1, PL-2, PL-3

| Segment | Inlet pressure critical high | Outlet pressure critical low | Temperature critical high |
|---|---|---|---|
| PL-1 | 62 bar | 48 bar | 65 °C |
| PL-2 | 59 bar | 45 bar | 65 °C |
| PL-3 | 55 bar | 41 bar | 65 °C |

- Flow imbalance (inlet − outlet) above 5% for 10 seconds with pressure drop: possible leak
  (SOP-PL-01). Above 8%: Critical.

## General emergency actions

1. Personal safety first. Never send anyone into a gas or oil release area without a gas
   detector and the right protective equipment.
2. Stop the source: isolate the affected equipment or pipeline segment with block valves.
3. Make the plant safe: reduce pumping, unload the compressor, trip the heater if needed.
4. Inform the shift supervisor, the HSE officer and, for Critical alerts, the plant manager.
5. Record every action and time in the alert resolution note (it goes into the audit log).

## Rules for the AI Copilot

- The Copilot gives advice. A trained operator makes the final decision on any shut-down.
- If live data and this document disagree, trust a confirmed field reading.
- If the Copilot is not sure, it must say "I don't know" and point to the shift supervisor.
