# Data dictionary

What every asset, sensor, unit and limit means. The numbers below are the ones the code uses
(`backend/app/db/seed.py`, `app/services/plant.py`, `ml/maintenance/limits.py`). They belong to the
simulated demo plant; a real plant needs limits from its own equipment documents.

## Assets

| ID | Name | Type | Location |
|---|---|---|---|
| P-101 | Crude Feed Pump A | pump | Unit 1 - Crude Feed |
| P-102 | Crude Feed Pump B | pump | Unit 1 - Crude Feed |
| C-201 | Gas Compression Unit | compressor | Unit 2 - Gas Compression |
| H-301 | Process Heat Exchanger | heat exchanger | Unit 3 - Heat Exchange |
| M-401 | Main Drive Motor | motor | Unit 4 - Drive Systems |
| PL-1 | Export Pipeline North | pipeline | Pipeline Corridor - North |
| PL-2 | Export Pipeline East | pipeline | Pipeline Corridor - East |
| PL-3 | Transfer Pipeline South | pipeline | Pipeline Corridor - South |

## Sensor fields

| Field | Meaning | Unit | Assets |
|---|---|---|---|
| `temperature` | Temperature of the machine or pipe | °C | all |
| `pressure` | Operating pressure | bar | all except M-401 |
| `flow_rate` | Volume moved per hour | m³/h | all except M-401 |
| `vibration` | Vibration speed | mm/s | all |
| `power_kw` | Electrical power | kW | machines, not pipelines |
| `inlet_flow`, `outlet_flow` | Flow at the start and end of the pipe | m³/h | pipelines |
| `inlet_pressure`, `outlet_pressure` | Pressure at the start and end | bar | pipelines, H-301 |
| `ts` | Time of the reading | ISO 8601, UTC | all |
| `fault_label` | `normal`, or the fault that was simulated | text | all |

## Limits

Warning and critical show low / high. The SOP limit is the hard limit of SOP-SF-01: reaching it is
always critical.

| Asset | Sensor | Unit | Normal | Warning | Critical | SOP limit |
|---|---|---|---|---|---|---|
| P-101 | temperature | °C | 62 | – / 69.44 | – / 77.5 | 85 |
| P-101 | pressure | bar | 18 | 15.3 / 20.7 | 12.6 / 23.4 | 25 |
| P-101 | flow_rate | m³/h | 320 | 272 / 368 | 224 / 416 | – |
| P-101 | vibration | mm/s | 2.1 | – / 4.5 | – / 7.1 | 7.1 |
| P-101 | power_kw | kW | 185 | 166.5 / 203.5 | 148 / 222 | 240 |
| P-102 | temperature | °C | 60 | – / 67.2 | – / 75 | 85 |
| P-102 | pressure | bar | 17.5 | 14.88 / 20.12 | 12.25 / 22.75 | 25 |
| P-102 | flow_rate | m³/h | 310 | 263.5 / 356.5 | 217 / 403 | – |
| P-102 | vibration | mm/s | 2 | – / 4.5 | – / 7.1 | 7.1 |
| P-102 | power_kw | kW | 180 | 162 / 198 | 144 / 216 | 235 |
| C-201 | temperature | °C | 95 | – / 106.4 | – / 118.75 | 120 |
| C-201 | pressure | bar | 42 | 35.7 / 48.3 | 29.4 / 54.6 | 48 |
| C-201 | flow_rate | m³/h | 1500 | 1275 / 1725 | 1050 / 1950 | – |
| C-201 | vibration | mm/s | 3.2 | – / 5.12 | – / 7.68 | 7.1 |
| C-201 | power_kw | kW | 950 | 855 / 1045 | 760 / 1140 | 1100 |
| H-301 | temperature | °C | 285 | – / 319.2 | – / 356.25 | 310 |
| H-301 | pressure | bar | 12 | 10.2 / 13.8 | 8.4 / 15.6 | – |
| H-301 | flow_rate | m³/h | 410 | 348.5 / 471.5 | 287 / 533 | – |
| H-301 | vibration | mm/s | 1.2 | – / 4.5 | – / 7.1 | – |
| H-301 | power_kw | kW | 620 | 558 / 682 | 496 / 744 | 720 |
| M-401 | temperature | °C | 72 | – / 80.64 | – / 90 | 105 |
| M-401 | vibration | mm/s | 2.6 | – / 4.5 | – / 7.1 | 7.1 |
| M-401 | power_kw | kW | 450 | 405 / 495 | 360 / 540 | 540 |
| PL-1 | temperature | °C | 48 | – / 53.76 | – / 60 | – |
| PL-1 | pressure | bar | 55 | 46.75 / 63.25 | 38.5 / 71.5 | – |
| PL-1 | flow_rate | m³/h | 800 | 680 / 920 | 560 / 1040 | – |
| PL-1 | vibration | mm/s | 0.6 | – / 4.5 | – / 7.1 | – |
| PL-2 | temperature | °C | 46 | – / 51.52 | – / 57.5 | – |
| PL-2 | pressure | bar | 52 | 44.2 / 59.8 | 36.4 / 67.6 | – |
| PL-2 | flow_rate | m³/h | 760 | 646 / 874 | 532 / 988 | – |
| PL-2 | vibration | mm/s | 0.6 | – / 4.5 | – / 7.1 | – |
| PL-3 | temperature | °C | 44 | – / 49.28 | – / 55 | – |
| PL-3 | pressure | bar | 48 | 40.8 / 55.2 | 33.6 / 62.4 | – |
| PL-3 | flow_rate | m³/h | 700 | 595 / 805 | 490 / 910 | – |
| PL-3 | vibration | mm/s | 0.5 | – / 4.5 | – / 7.1 | – |

Pipelines also compare flow in and flow out: more than 2% missing is a warning, more than 6% is a leak.

## Faults

| Demo Mode | API `fault_type` | Anomaly type | Alert type | What the data does |
|---|---|---|---|---|
| Pipeline leak | `pipeline_leak` | `leak` | `pipeline_leak` | Outlet flow 12% below inlet, outlet pressure falls |
| Blockage | `high_pressure` | `blockage` | `high_pressure` | Pressure 15% up, flow 12% down |
| Overheating | `high_temperature` | `overheating` | `high_temperature` | Temperature 50 °C higher |
| Bearing wear | `high_vibration` | `high_vibration` | `high_vibration` | Vibration 8 mm/s higher |
| Stuck sensor | `stuck_sensor` | `stuck_sensor` | `stuck_sensor` | All values stay the same |
| Energy spike | `energy_spike` | `energy_spike` | `energy_spike` | Power 25% above normal |

## Severity

| Anomaly score | Severity | Alert? | Email? |
|---|---|---|---|
| 0.60 to 0.69 | low | No, only in the Anomaly Center | No |
| 0.70 to 0.79 | medium | Yes | No |
| 0.80 to 0.89 | high | Yes | Yes |
| 0.90 and more | critical | Yes, with popup and sound | Yes |
