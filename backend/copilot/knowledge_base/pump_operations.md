---
doc_id: SOP-PU-01
title: Pump Operations P-101 and P-102
owner: Biswabandita
assets: P-101, P-102
fault_types: overheating, high_vibration, energy_spike
version: 1.0
---

# Pump Operations: P-101 Crude Transfer Pump and P-102 Booster Pump

## Purpose and scope

P-101 (Crude Transfer Pump) and P-102 (Booster Pump) push crude oil into the pipeline segments
PL-1, PL-2 and PL-3. P-102 can act as standby for P-101. This procedure covers normal
operation, start-up, shut-down and what to check when a pump alert appears.

## Normal operating values

| Sensor | P-101 normal | P-102 normal | Warning | Critical |
|---|---|---|---|---|
| temperature | 62 °C | 60 °C | 75 °C | 85 °C |
| pressure (discharge) | 18 bar | 17.5 bar | above 22 or below 14 bar | above 25 bar |
| flow_rate | 320 m³/h | 310 m³/h | below 260 m³/h | below 200 m³/h |
| vibration | 2.1 mm/s | 2.0 mm/s | 4.5 mm/s | 7.1 mm/s |
| power_kw | 185 kW | 180 kW | 220 kW | 240 kW |

## Start-up

1. Check suction valve is fully open and discharge valve is partly open.
2. Check lubrication level and that the casing is full of liquid (never run a pump dry).
3. Start the motor. Open the discharge valve slowly until flow reaches the normal value.
4. Confirm vibration below 2.8 mm/s and temperature stable within 15 minutes.

## Shut-down

1. Close the discharge valve slowly.
2. Stop the motor.
3. Close the suction valve if the pump will be isolated for maintenance.

## Switching from P-101 to standby P-102

1. Start P-102 following the start-up steps.
2. When P-102 flow is stable, reduce and stop P-101.
3. Check that pipeline flow on PL-1 stays near 800 m³/h during the switch.

## Pump troubleshooting

- High temperature: check cooling and lubrication, check for a closed discharge (pump running
  against a closed valve heats up fast). See SOP-HT-01 for general overheating steps.
- High vibration: see SOP-MT-01 (bearing wear). Also check for cavitation (noise like gravel,
  falling discharge pressure, low suction pressure).
- Low flow with normal power: possible blockage downstream (SOP-PL-02) or worn impeller.
- High power with normal flow: friction or electrical issue (SOP-EN-01).
- Cavitation: low suction pressure causes vapour bubbles that damage the impeller. Increase
  suction pressure or reduce speed.
