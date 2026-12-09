---
doc_id: SOP-AL-01
title: Alarm Management and Alert Response
owner: Biswabandita
assets: all
fault_types: none
version: 1.0
---

# Alarm Management and Alert Response

## Purpose and scope

This document explains how PetroSense AI alerts work, what each severity means, and how
operators acknowledge, escalate and resolve alerts. The design follows the approach of alarm
management practice (ISA-18.2 idea): fewer, better alarms, each with a clear action.

## Severity levels

| Severity | Meaning | Response time | Notification |
|---|---|---|---|
| Low | Small deviation, no immediate risk | Review within the shift | On screen |
| Medium | Developing problem | Investigate within 1 hour | On screen |
| High | Equipment damage or production loss is likely | Act within 15 minutes | On screen + sound + email |
| Critical | Safety, environment or major loss risk | Act immediately | On screen + red glow + alarm sound + email |

Anomaly scores map to severity: 60–70 Low, 70–80 Medium, 80–90 High, above 90 Critical. Any hard
safety limit crossed (see SOP-SF-01) is always Critical.

## What every alert contains

- asset_id (for example PL-3), severity, title, message with the live numbers, recommended
  action, and time (UTC).

## Duplicate suppression

The same alert for the same asset is not repeated within 5 minutes. This stops alarm floods
during one event. If the condition gets worse, a new alert with higher severity is raised.

## Acknowledge and resolve

1. Acknowledge (ack): "I have seen this and I own it." Do this as soon as you start working on
   the alert. Acknowledging stops the alarm sound for that alert.
2. Investigate using the related SOP and the "Explain with AI" button.
3. Resolve: only when the condition is back to normal. Write a short cause and action note.

Every acknowledge and resolve is saved in the audit log with the user name and time.

## Escalation

- High alert not acknowledged in 15 minutes → shift supervisor is called.
- Critical alert not acknowledged in 5 minutes → shift supervisor and plant manager are called.
- Two or more Critical alerts at the same time → follow the plant emergency plan.

## Roles

- Operator: watches the dashboard, acknowledges alerts, does first actions.
- Manager: reviews open alerts, approves equipment shut-downs and maintenance windows, can
  retrain models.
