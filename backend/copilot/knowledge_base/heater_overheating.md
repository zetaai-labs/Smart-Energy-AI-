---
doc_id: SOP-HT-01
title: Heater H-301 Operation and Overheating Response
owner: Shivanshu
assets: H-301, P-101, P-102, C-201, M-401
fault_types: overheating
version: 1.0
---

# Heater H-301 Operation and Overheating Response

## Purpose and scope

H-301 is the Pipeline Heater. It keeps crude oil warm so it flows easily and does not form wax
in pipelines PL-1, PL-2 and PL-3. This document covers H-301 operation and the "Overheating"
alert, which can appear on H-301 or on any rotating machine (P-101, P-102, C-201, M-401).

## H-301 normal operating values

| Sensor | Normal | Warning | Critical |
|---|---|---|---|
| outlet temperature | 280–290 °C (about 285 °C) | 300 °C | 310 °C |
| power_kw | about 620 kW | 690 kW | 720 kW |

## How overheating looks in the data

- Temperature climbs steadily, about 1–2 °C per minute, instead of staying flat.
- On H-301 power often rises too (controller driving the heater harder).
- On pumps, overheating often comes with low flow (pump running against a closed valve) or poor
  lubrication.

## Overheating limits for other machines

| Asset | Normal temperature | Warning | Critical |
|---|---|---|---|
| P-101 | 62 °C | 75 °C | 85 °C |
| P-102 | 60 °C | 75 °C | 85 °C |
| C-201 | 95 °C | 110 °C | 120 °C |
| M-401 | 72 °C | 90 °C | 105 °C |

## Actions for H-301 overheating

1. Acknowledge the alert.
2. Check the temperature trend. If rising more than 1 °C per minute, act now — do not wait for
   the critical limit.
3. Reduce H-301 firing / heating duty by 10–20% and watch the trend for 5 minutes.
4. Check that oil flow through the heater is normal. Low flow through a heater causes fast
   overheating. If P-101 / P-102 flow has dropped, fix the flow first.
5. If temperature reaches the critical limit (310 °C), trip the heater and inform the shift
   supervisor. Keep oil flowing to carry heat away.
6. Ask the instrument team to check the temperature controller and sensor (SOP-DQ-01).

## Actions for pump, compressor or motor overheating

1. Check flow and discharge valve position — a closed discharge is the most common cause on pumps.
2. Check lubrication and cooling (cooling water or fan).
3. Check vibration — bearing wear also produces heat (SOP-MT-01).
4. At the critical limit, switch to standby equipment if available and stop the machine safely.

## Low temperature

If H-301 outlet falls below 270 °C or pipeline temperature falls below 40 °C, wax and blockage
risk rises. Increase heater duty and see SOP-PL-02.
