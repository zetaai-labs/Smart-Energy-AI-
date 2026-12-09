---
doc_id: SOP-CP-01
title: Gas Compressor C-201 Operation
owner: Kuheli
assets: C-201
fault_types: overheating, high_vibration, energy_spike
version: 1.0
---

# Gas Compressor C-201 Operation

## Purpose and scope

C-201 is the Gas Compressor. It raises the pressure of associated gas for transport and is the
largest single energy user in the plant (about 950 kW). This procedure covers normal operation
and the response to C-201 alerts.

## Normal operating values

| Sensor | Normal | Warning | Critical |
|---|---|---|---|
| temperature (discharge) | about 95 °C (88–102 °C) | 110 °C | 120 °C |
| pressure (discharge) | about 42 bar (40–44 bar) | 46 bar | 48 bar |
| vibration | about 3.2 mm/s (below 4.0) | 5.5 mm/s | 7.1 mm/s |
| power_kw | about 950 kW | 1050 kW | 1100 kW |

## Start-up checks

1. Confirm lube oil pressure is normal before starting.
2. Open the recycle (anti-surge) valve so the compressor starts unloaded.
3. Start and let it reach full speed (about 3000 rpm).
4. Close the recycle valve slowly to load the compressor.
5. Watch vibration and discharge temperature for the first 15 minutes.

## Surge

Surge is a dangerous flow reversal that happens when gas flow through the compressor is too low.
Signs: pressure and power swinging up and down quickly, loud noise, sudden vibration spikes. If
surge is suspected, open the recycle valve at once to increase flow, and inform the supervisor.

## Response to C-201 alerts

- High discharge temperature: check intercooler / aftercooler fans and cooling water, check for
  too high compression ratio. Reduce load. See SOP-HT-01 for the overheating steps.
- High discharge pressure: check that the downstream valve is open. Above 48 bar, unload the
  compressor (open recycle) and inform the supervisor.
- High vibration: check for surge first, then bearing wear (SOP-MT-01). Vibration above 7.1 mm/s
  needs a controlled stop.
- High power: check for fouling, leaking recycle valve, or bearing friction (SOP-EN-01).

## Shut-down

1. Open the recycle valve to unload.
2. Stop the driver.
3. Keep lube oil running for 20 minutes to cool the bearings.
4. Isolate and depressurise only if maintenance is planned.
