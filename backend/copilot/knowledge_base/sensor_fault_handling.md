---
doc_id: SOP-DQ-01
title: Stuck or Faulty Sensor Handling
owner: Ravali
assets: all
fault_types: stuck_sensor, sensor_inconsistency
version: 1.0
---

# Stuck or Faulty Sensor Handling

## Purpose and scope

A wrong sensor reading can hide a real fault or create a false alarm. This procedure covers the
"Sensor inconsistency" alert for any sensor on any asset (P-101, P-102, C-201, H-301, M-401,
PL-1, PL-2, PL-3).

## How PetroSense AI detects a sensor problem

- Stuck sensor: the reading has not changed at all (standard deviation = 0) for 60 seconds.
  Real sensors always show small noise, so a perfectly flat value is suspicious.
- Out of physical range: the value is impossible, for example negative flow, pressure below 0
  bar, or temperature above 500 °C.
- Missing data: no reading received from the sensor for more than 10 seconds.
- Sudden spike: a single reading jumps far from the previous ones and returns at once, with no
  change on related sensors.

## How to tell a sensor fault from a real process fault

Check related sensors on the same asset. A real problem changes more than one reading:

- A real leak changes both flow and pressure. Only one flow meter changing = likely meter fault.
- Real overheating rises over minutes and power or flow usually change too.
- Real bearing wear raises vibration and temperature together, slowly.

If only one sensor is odd and all related sensors look normal, treat it as a sensor fault.

## Actions

1. Acknowledge the alert. Do not take process action based only on the suspect sensor.
2. Mark the sensor as "suspect" in the shift log. Use the related sensors to watch the asset.
3. Ask the instrument technician to check wiring, power and the transmitter.
4. If the sensor is a safety-critical one (pressure on pipelines, temperature on H-301 or C-201),
   inform the shift supervisor. Use a local gauge reading every 30 minutes until it is fixed.
5. After repair, confirm the reading shows normal small noise and matches a local gauge.
6. Resolve the alert with the root cause (for example "loose cable", "transmitter replaced").

## Data quality rules for reports

- Readings from a sensor marked as faulty are excluded from KPI and energy calculations.
- Gaps in data longer than 5 minutes are shown as gaps on charts, not filled in.
- Daily reports list any sensors that were faulty during the day.
