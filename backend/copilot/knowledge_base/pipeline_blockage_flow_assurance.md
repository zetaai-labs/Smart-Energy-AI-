---
doc_id: SOP-PL-02
title: Pipeline Blockage and Flow Assurance
owner: Pavani
assets: PL-1, PL-2, PL-3, H-301
fault_types: blockage
version: 1.0
---

# Pipeline Blockage and Flow Assurance (PL-1, PL-2, PL-3)

## Purpose and scope

Flow assurance means keeping oil moving through the pipelines without blockage, wax build-up or
pressure problems. This procedure covers the "Possible blockage" alert on pipeline segments
PL-1, PL-2 and PL-3.

## Normal operating values

| Segment | Inlet pressure | Outlet pressure | Normal flow | Normal temperature |
|---|---|---|---|---|
| PL-1 | 56 bar | 54 bar | 800 m³/h | 48 °C |
| PL-2 | 53 bar | 51 bar | 760 m³/h | 46 °C |
| PL-3 | 49 bar | 47 bar | 700 m³/h | 44 °C |

A healthy segment has a pressure drop of about 2 bar from inlet to outlet.

## How a blockage is detected

- Upstream (inlet) pressure rises above normal, AND
- flow through the segment falls, AND
- the pressure drop across the segment grows (for example from 2 bar to 4 bar or more).

Unlike a leak, inlet_flow and outlet_flow stay roughly equal during a blockage — both fall
together. If inlet and outlet flow are different, follow SOP-PL-01 (leak) instead.

## Common causes

- Wax deposits when oil temperature drops too low (check H-301 heater output and pipeline
  temperature; temperature below 40 °C increases wax risk).
- A partly closed valve left after maintenance.
- Debris, scale or hydrate build-up.
- A stuck control valve.

## Severity

- Medium: pressure drop across a segment 3–4 bar, flow down 5–10%.
- High: pressure drop above 4 bar or flow down more than 10%.
- Critical: inlet pressure above the critical high limit in SOP-SF-01 (risk of over-pressure and
  rupture).

## Actions

1. Acknowledge the alert. Check the Pipeline Flow page: particles slowing down and the pressure
   profile showing a steep step mark the blocked area.
2. Check that all valves on the segment are fully open (ask the field crew or check the valve log).
3. Check temperature. If the segment is below 40 °C, increase H-301 heater duty to raise oil
   temperature back to the normal band (see SOP-HT-01).
4. If inlet pressure is rising fast towards the high limit, reduce P-101 / P-102 pump speed to
   protect the pipe.
5. If the blockage stays for more than 30 minutes, plan pigging (sending a cleaning pig through
   the line) with the maintenance team.
6. Resolve the alert after pressure drop and flow return to the normal values in the table above.

## Heating irregularity

If pipeline temperature leaves the normal band (40–52 °C) without a heater alarm, report a
"heating irregularity". Low temperature raises wax and blockage risk; high temperature above
58 °C can mean the heater controller is faulty. Inform the operator responsible for H-301.
