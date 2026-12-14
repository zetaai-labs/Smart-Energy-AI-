# PetroSense AI — Data Dictionary

**Document owner:** Ravali  
**Project:** PetroSense AI  
**Purpose:** Standard reference for asset identifiers, sensor names, units, descriptions, and operating limits.

> **Important:** The project plan specifies the assets, sensor names, recommended units, and expected fault behaviours. It does not provide approved numerical normal, warning, or critical limits for the sensors. Those values are intentionally marked **TBD** and must be confirmed from the simulator/backend configuration or approved equipment specifications. Do not treat example readings as operating limits.

---

## 1. Scope and conventions

PetroSense AI monitors industrial equipment and pipeline segments using simulated sensor readings. The demo plant contains **8 assets**. Each asset sends readings every **1 second**.

Recommended project units from the team plan:

| Measurement | Standard unit |
|---|---|
| Temperature | °C |
| Pressure | bar |
| Flow | m³/h |
| Power | kW |
| Vibration | TBD — confirm the simulator's measurement unit |

All timestamps should use **ISO 8601 in UTC**, as specified in the API plan.

## 2. Asset master dictionary

| Asset ID | Asset name | Asset type | Sensors |
|---|---|---|---|
| P-101 | Crude Transfer Pump | Pump | temperature, pressure, flow_rate, vibration, power_kw |
| P-102 | Booster Pump | Pump | temperature, pressure, flow_rate, vibration, power_kw |
| C-201 | Gas Compressor | Compressor | temperature, pressure, vibration, power_kw |
| H-301 | Pipeline Heater | Heater | temperature, power_kw |
| M-401 | Drive Motor | Motor | temperature, vibration, power_kw |
| PL-1 | Pipeline Segment 1 | Pipeline | inlet_pressure, outlet_pressure, inlet_flow, outlet_flow, temperature |
| PL-2 | Pipeline Segment 2 | Pipeline | inlet_pressure, outlet_pressure, inlet_flow, outlet_flow, temperature |
| PL-3 | Pipeline Segment 3 | Pipeline | inlet_pressure, outlet_pressure, inlet_flow, outlet_flow, temperature |

## 3. Sensor / field dictionary

| Field name | Description | Unit | Applicable assets |
|---|---|---|---|
| temperature | Temperature measured at the equipment or pipeline segment | °C | P-101, P-102, C-201, H-301, M-401, PL-1, PL-2, PL-3 |
| pressure | Operating pressure measured at the equipment | bar | P-101, P-102, C-201 |
| flow_rate | Fluid flow rate measured at the pump | m³/h | P-101, P-102 |
| vibration | Mechanical vibration measurement used to monitor equipment condition | TBD | P-101, P-102, C-201, M-401 |
| power_kw | Equipment power consumption | kW | P-101, P-102, C-201, H-301, M-401 |
| inlet_pressure | Pressure measured at the pipeline segment inlet | bar | PL-1, PL-2, PL-3 |
| outlet_pressure | Pressure measured at the pipeline segment outlet | bar | PL-1, PL-2, PL-3 |
| inlet_flow | Flow entering a pipeline segment | m³/h | PL-1, PL-2, PL-3 |
| outlet_flow | Flow leaving a pipeline segment | m³/h | PL-1, PL-2, PL-3 |

### 3.1 Asset-wise sensor mapping

This table lists every asset-sensor combination in the demo plant.

| Asset ID | Sensor field | Unit |
|---|---|---|
| P-101 | temperature | °C |
| P-101 | pressure | bar |
| P-101 | flow_rate | m³/h |
| P-101 | vibration | TBD |
| P-101 | power_kw | kW |
| P-102 | temperature | °C |
| P-102 | pressure | bar |
| P-102 | flow_rate | m³/h |
| P-102 | vibration | TBD |
| P-102 | power_kw | kW |
| C-201 | temperature | °C |
| C-201 | pressure | bar |
| C-201 | vibration | TBD |
| C-201 | power_kw | kW |
| H-301 | temperature | °C |
| H-301 | power_kw | kW |
| M-401 | temperature | °C |
| M-401 | vibration | TBD |
| M-401 | power_kw | kW |
| PL-1 | inlet_pressure | bar |
| PL-1 | outlet_pressure | bar |
| PL-1 | inlet_flow | m³/h |
| PL-1 | outlet_flow | m³/h |
| PL-1 | temperature | °C |
| PL-2 | inlet_pressure | bar |
| PL-2 | outlet_pressure | bar |
| PL-2 | inlet_flow | m³/h |
| PL-2 | outlet_flow | m³/h |
| PL-2 | temperature | °C |
| PL-3 | inlet_pressure | bar |
| PL-3 | outlet_pressure | bar |
| PL-3 | inlet_flow | m³/h |
| PL-3 | outlet_flow | m³/h |
| PL-3 | temperature | °C |

## 4. Operating limits and alert thresholds

Record limits for each sensor in the table below. The numerical values must be supplied or approved by the simulator/backend owner or the relevant equipment specification.

- **Normal minimum / maximum:** expected operating band.
- **Warning minimum / maximum:** values at which a warning should be raised.
- **Critical minimum / maximum:** values at which a critical alert should be raised.
- **Threshold source:** where the approved values came from (for example, simulator configuration or equipment specification).

| Asset ID | Sensor | Unit | Normal min | Normal max | Warning min | Warning max | Critical min | Critical max | Threshold source |
|---|---|---|---|---|---|---|---|---|---|
| P-101 | temperature | °C | TBD | TBD | TBD | TBD | TBD | TBD | Pending |
| P-101 | pressure | bar | TBD | TBD | TBD | TBD | TBD | TBD | Pending |
| P-101 | flow_rate | m³/h | TBD | TBD | TBD | TBD | TBD | TBD | Pending |
| P-101 | vibration | TBD | TBD | TBD | TBD | TBD | TBD | TBD | Pending |
| P-101 | power_kw | kW | TBD | TBD | TBD | TBD | TBD | TBD | Pending |
| P-102 | temperature | °C | TBD | TBD | TBD | TBD | TBD | TBD | Pending |
| P-102 | pressure | bar | TBD | TBD | TBD | TBD | TBD | TBD | Pending |
| P-102 | flow_rate | m³/h | TBD | TBD | TBD | TBD | TBD | TBD | Pending |
| P-102 | vibration | TBD | TBD | TBD | TBD | TBD | TBD | TBD | Pending |
| P-102 | power_kw | kW | TBD | TBD | TBD | TBD | TBD | TBD | Pending |
| C-201 | temperature | °C | TBD | TBD | TBD | TBD | TBD | TBD | Pending |
| C-201 | pressure | bar | TBD | TBD | TBD | TBD | TBD | TBD | Pending |
| C-201 | vibration | TBD | TBD | TBD | TBD | TBD | TBD | TBD | Pending |
| C-201 | power_kw | kW | TBD | TBD | TBD | TBD | TBD | TBD | Pending |
| H-301 | temperature | °C | TBD | TBD | TBD | TBD | TBD | TBD | Pending |
| H-301 | power_kw | kW | TBD | TBD | TBD | TBD | TBD | TBD | Pending |
| M-401 | temperature | °C | TBD | TBD | TBD | TBD | TBD | TBD | Pending |
| M-401 | vibration | TBD | TBD | TBD | TBD | TBD | TBD | TBD | Pending |
| M-401 | power_kw | kW | TBD | TBD | TBD | TBD | TBD | TBD | Pending |
| PL-1 | inlet_pressure | bar | TBD | TBD | TBD | TBD | TBD | TBD | Pending |
| PL-1 | outlet_pressure | bar | TBD | TBD | TBD | TBD | TBD | TBD | Pending |
| PL-1 | inlet_flow | m³/h | TBD | TBD | TBD | TBD | TBD | TBD | Pending |
| PL-1 | outlet_flow | m³/h | TBD | TBD | TBD | TBD | TBD | TBD | Pending |
| PL-1 | temperature | °C | TBD | TBD | TBD | TBD | TBD | TBD | Pending |
| PL-2 | inlet_pressure | bar | TBD | TBD | TBD | TBD | TBD | TBD | Pending |
| PL-2 | outlet_pressure | bar | TBD | TBD | TBD | TBD | TBD | TBD | Pending |
| PL-2 | inlet_flow | m³/h | TBD | TBD | TBD | TBD | TBD | TBD | Pending |
| PL-2 | outlet_flow | m³/h | TBD | TBD | TBD | TBD | TBD | TBD | Pending |
| PL-2 | temperature | °C | TBD | TBD | TBD | TBD | TBD | TBD | Pending |
| PL-3 | inlet_pressure | bar | TBD | TBD | TBD | TBD | TBD | TBD | Pending |
| PL-3 | outlet_pressure | bar | TBD | TBD | TBD | TBD | TBD | TBD | Pending |
| PL-3 | inlet_flow | m³/h | TBD | TBD | TBD | TBD | TBD | TBD | Pending |
| PL-3 | outlet_flow | m³/h | TBD | TBD | TBD | TBD | TBD | TBD | Pending |
| PL-3 | temperature | °C | TBD | TBD | TBD | TBD | TBD | TBD | Pending |

## 5. Fault dictionary

The team plan describes six faults for the demo. The behaviours below are taken from that plan and are intended as reference descriptions, not standalone safety thresholds.

| Fault type | Expected data behaviour in the simulator | Relevant sensor fields |
|---|---|---|
| Pipeline leak | Outlet flow drops (the plan describes an approximate 8–15% reduction) and pressure falls. Pipeline logic also checks for an inlet/outlet flow difference greater than 5% for 10 seconds together with a pressure drop. | inlet_flow, outlet_flow, inlet_pressure, outlet_pressure |
| Pipeline blockage | Upstream pressure rises while flow decreases. | pressure, inlet_pressure, outlet_pressure, inlet_flow, outlet_flow |
| Overheating | Temperature rises approximately 1–2 °C per minute. | temperature |
| High vibration / bearing wear | Vibration increases gradually. | vibration |
| Stuck / faulty sensor | The sensor repeats the same value; the plan also describes a stuck-sensor check where standard deviation is zero for 60 seconds. | Any affected sensor |
| Energy spike | Power consumption increases abnormally. | power_kw |

## 6. Common reading and label fields

The following fields are referenced by the project plan and API example. Confirm the exact stored CSV/database schema with the backend owner before treating every field as mandatory.

| Field name | Meaning | Expected format / type |
|---|---|---|
| asset_id | Identifier of the asset producing the reading | String, e.g. `P-101` |
| ts | Time at which the reading was recorded | ISO 8601 UTC timestamp |
| fault_type | Fault label associated with a labelled history record | String / null; exact allowed values to be confirmed |
| sensor fields | One or more measurements applicable to the asset | Numeric |

The history dataset is planned for **30 days at 1-minute intervals** across the 8 assets, with a `fault_type` label and approximately 40 labelled fault events. Live readings are planned every second.

## 7. Data quality checks

| Check | What to validate | Suggested outcome |
|---|---|---|
| Missing readings | Identify missing values in sensor fields | Flag and report missing values |
| Duplicate readings | Check repeated records for the same asset and timestamp | Flag unintended duplicates |
| Asset ID validation | Confirm every asset ID exists in the asset master | Reject or flag unknown IDs |
| Sensor-to-asset validation | Confirm each asset only has its assigned sensor fields | Flag unexpected fields |
| Numeric validation | Confirm sensor readings are numeric | Flag invalid values |
| Physical / operating range | Compare readings with approved physical and operating limits | Flag out-of-range values |
| Stuck sensor | Identify an unchanged value over the agreed detection window | Flag possible sensor fault |
| Timestamp validation | Check UTC format, parseability and ordering | Flag invalid or out-of-order timestamps |
| Fault-label validation | Check labels against the agreed fault vocabulary | Flag unknown labels |

## 8. Ownership and pending confirmations

| Item | Confirmation needed from |
|---|---|
| Numerical normal, warning and critical limits | Simulator/backend owner or approved equipment specifications |
| Vibration unit and scale | Simulator/backend owner |
| Exact CSV and database field schema | Backend owner |
| Allowed `fault_type` values and null handling | Backend/data owner |
| Whether bbl/day is needed as a secondary display unit | Team/client decision |

## 9. Source and change control

This dictionary is based on the PetroSense AI 15-Day Team Plan, particularly the demo asset list, recommended units, simulator fault descriptions, data-generation plan, and Ravali's analytics / data-QA responsibilities.

Update this document whenever the team changes an asset ID, sensor field, unit, threshold, or fault label. Communicate changes to the backend, anomaly-detection, analytics, and frontend owners so that all modules use consistent definitions.

---

**Document status:** Initial draft — asset and sensor mapping documented; numerical thresholds and vibration unit pending confirmation.
