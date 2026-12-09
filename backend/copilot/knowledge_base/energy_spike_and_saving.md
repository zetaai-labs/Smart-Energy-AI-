---
doc_id: SOP-EN-01
title: Energy Spike Response and Energy Saving
owner: Ravali
assets: all
fault_types: energy_spike
version: 1.0
---

# Energy Spike Response and Energy Saving

## Purpose and scope

This document explains how to respond to an "Energy spike" alert and how to find and reduce
energy waste across the plant. Energy is measured as power_kw on each machine.

## Normal power draw

| Asset | Normal power | Warning | Critical |
|---|---|---|---|
| P-101 Crude Transfer Pump | about 185 kW | 220 kW | 240 kW |
| P-102 Booster Pump | about 180 kW | 215 kW | 235 kW |
| C-201 Gas Compressor | about 950 kW | 1050 kW | 1100 kW |
| H-301 Pipeline Heater | about 620 kW | 690 kW | 720 kW |
| M-401 Drive Motor | about 450 kW | 510 kW | 540 kW |

C-201 and H-301 are the two largest energy users in the plant.

## What an energy spike is

An energy spike is power on one machine rising more than 15% above its normal value in a few
minutes without a matching rise in useful output (flow or pressure).

Common causes:

- Mechanical friction: bearing wear or misalignment (check vibration, SOP-MT-01).
- A pump working against a closed or blocked line (check pipeline pressure, SOP-PL-02).
- Heater controller fault driving H-301 to full duty (SOP-HT-01).
- Electrical problem: voltage imbalance on the motor supply.
- A faulty power sensor (SOP-DQ-01) — if flow and temperature are unchanged, suspect the meter.

## Actions for an energy spike alert

1. Acknowledge the alert. Open the Energy & Forecast page and compare actual power with the
   forecast band.
2. Check if output changed: did flow or pressure rise at the same time? If yes, the higher power
   may be real demand, not waste.
3. If output did not change, check vibration and temperature of the machine.
4. If power is above the critical limit, reduce load or switch to standby equipment and inform
   the electrical team.

## Finding energy waste

- Power high while flow is low: a pump running with almost no flow is wasting energy. Example:
  P-101 drawing 185 kW while flow is under 150 m³/h.
- Energy intensity (kWh per m³ moved) rising week over week means the plant is getting less
  efficient.
- Equipment running during hours when it is not needed.

## Ways to save energy

1. Run only one booster pump when flow demand is low.
2. Keep H-301 outlet temperature at the bottom of its normal band instead of the top.
3. Fix bearing wear and misalignment early — they can add 2–5% to power draw.
4. Shift flexible loads away from peak-load hours shown on the 7-day forecast.
5. Clean heater and compressor surfaces on schedule; fouling increases energy use.

Savings are shown in ₹ on the Analytics page, using the plant electricity tariff.
