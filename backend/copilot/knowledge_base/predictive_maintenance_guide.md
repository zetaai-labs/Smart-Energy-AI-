---
doc_id: SOP-MT-02
title: Predictive Maintenance - Failure Probability and RUL
owner: Kuheli
assets: P-101, P-102, C-201, H-301, M-401
fault_types: none
version: 1.0
---

# Predictive Maintenance Guide: Failure Probability and RUL

## Purpose and scope

PetroSense AI predicts which machine is likely to fail next. This guide explains how to read
the predictions on the Predictive Maintenance page and what to do with them. It covers the
pumps P-101 and P-102, compressor C-201, heater H-301 and motor M-401. This is
condition-based (predictive) maintenance: fix machines when the data says so, not only on a
fixed calendar.

## What the numbers mean

- failure_prob: probability (0–100%) that the machine will have a failure in the next 24 hours.
  It comes from an XGBoost classifier trained on sensor history.
- rul_hours: Remaining Useful Life — estimated hours left before failure, from a Random Forest
  regressor. Shown as a countdown ring.
- risk: low, medium, high or critical, based on failure_prob.
- top_reasons: the three sensor changes that pushed the prediction most (from SHAP), written in
  plain words, for example "vibration up 22% in 6 h".
- recommendation: the suggested action, priority and best maintenance window.

## Risk levels and actions

| failure_prob | Risk | What to do |
|---|---|---|
| below 30% | Low | Normal operation. Follow the routine maintenance plan. |
| 30–60% | Medium | Inspect within 72 hours. Check the top reasons. |
| 60–85% | High | Plan repair in the next maintenance window, within 24 hours. Prepare parts. |
| above 85% | Critical | Act now. Switch to standby equipment if available and stop the machine safely. |

If rul_hours is below 24, treat the asset as High risk even if failure_prob is lower.

## Choosing the maintenance window

- Prefer low-load hours (usually night shift) so energy use and throughput loss are smallest.
- For P-101, use standby pump P-102 during the work so crude transfer continues.
- Do not take two machines in the same flow path out at the same time.
- C-201 and M-401 work needs the gas operations supervisor's approval.

## Plant KPIs used by maintenance

- MTBF (Mean Time Between Failures): average running hours between failures. Higher is better.
- MTTR (Mean Time To Repair): average hours to fix a failure. Lower is better.
- Uptime %: share of time the asset was running and healthy.

## Limits of the model

- Predictions are trained on simulated plant history and can be wrong. Always confirm with live
  sensor trends before stopping a machine.
- A sudden fault (for example a sensor failure or an electrical trip) may not be predicted in
  advance. Rule-based alerts and hard safety limits still run alongside the models.
- Bearing-wear faults raise failure probability over hours; see SOP-MT-01 for the repair steps.
