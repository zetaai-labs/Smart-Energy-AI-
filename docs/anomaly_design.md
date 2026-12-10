# Anomaly Detection and Pipeline Flow Assurance

## 1. Sensor Features

For each sensor, we calculate the following features:

1. **Rolling Mean (5 minutes):** Calculates the average sensor reading over the last 5 minutes.

2. **Rolling Standard Deviation (5 minutes):** Measures how much sensor readings change during the last 5 minutes.

3. **Z-Score:** Measures how far the current sensor reading is from its average value.

4. **Rate of Change:** Measures how quickly a sensor reading increases or decreases over time.

5. **Difference from Normal Value:** Compares the current sensor reading with the normal value of that asset.

## 2. Isolation Forest Model

We use the Isolation Forest algorithm to detect unusual sensor behaviour.

- **Model:** One Isolation Forest model per asset type.
- **Training Data:** The model is trained using fault-free historical sensor data.
- **Contamination:** Approximately 0.02 (2%).
- **Anomaly Score:** Convert the model's anomaly score into a value between 0 and 100.

A higher anomaly score indicates more unusual sensor behaviour.

## 3. Severity Rules

The anomaly score is used to classify the severity of an anomaly.

| Anomaly Score | Severity |
|---|---|
| 60–70 | Low |
| 70–80 | Medium |
| 80–90 | High |
| Above 90 | Critical |

- If any hard safety limit is crossed, the severity is Critical, regardless of the anomaly score.
- The severity thresholds will be tuned using Ravali's test results.
- The team should confirm the exact boundary values (70 and 80) to avoid overlapping severity ranges.

## 4. Sensor Health Rules

The system checks sensor readings to identify sensor inconsistencies.

1. **Stuck Sensor:** If the standard deviation is zero for 60 seconds, the sensor is considered stuck.

2. **Out of Physical Range:** If a sensor reading goes outside its defined physical range, it is considered inconsistent.

3. **Missing Data:** If sensor readings are not received, the system identifies missing data.

4. **Sudden Spike:** If a sensor reading changes suddenly, the system identifies a possible sensor inconsistency.

When any of these conditions are detected, the system reports the issue as "Sensor inconsistency".

## 5. Pipeline Flow Assurance Logic

The system monitors each pipeline segment to detect leaks, blockages and heating irregularities.

### 5.1 Leak Detection Rules

- Compare inlet flow and outlet flow.
- If the difference between inlet flow and outlet flow is greater than 5% for 10 seconds, along with a pressure drop, identify a possible leak.
- Report the affected pipeline segment and likely leak position.

### 5.2 Blockage Detection Rules

- Monitor upstream pressure and flow.
- If upstream pressure increases and flow decreases, identify a possible blockage.
- Report the affected pipeline segment and its blockage status.

### 5.3 Heating Irregularity Rules

- Monitor pipeline temperature.
- If temperature moves outside its defined safe range, identify a heating irregularity.
- Use the safe temperature range defined in the team's data dictionary.

## 6. Output JSON

The Anomaly Detection system returns anomaly details in JSON format.

The following JSON structure is a proposed example and must be aligned with the team's API contract.

Example:

{
  "asset_id": "P-101",
  "anomaly_score": 85,
  "severity": "High",
  "type": "Unusual pressure reading",
  "features": {
    "rolling_mean": 50.5,
    "rolling_std": 2.1,
    "z_score": 3.2,
    "rate_of_change": 5.0,
    "difference_from_normal": 12.0
  }
}

The Pipeline Flow Assurance system reports pipeline status, flow readings, pressure drop and possible leak position.

Proposed example:

{
  "segment": "PL-3",
  "inlet_flow": 100,
  "outlet_flow": 88,
  "pressure_drop": true,
  "state": "Possible leak",
  "likely_leak_position": "PL-3"
}


## 7. Evaluation

We evaluate the Isolation Forest models using labelled fault data.

We measure the following:

1. **Precision:** Measures how many detected faults are actually faults.

2. **Recall:** Measures how many actual faults are correctly detected.

3. **Detection Delay:** Measures how much time the system takes to detect a fault after it occurs. This has not yet been evaluated.

### Day 3 Evaluation Results

The models were evaluated separately for each asset type using an anomaly score threshold of 60.

| Asset Type | Precision | Recall |
|---|---:|---:|
| Compressor | 86.54% | 77.59% |
| Heat Exchanger | 92.47% | 100.00% |
| Motor | 86.21% | 100.00% |
| Pipeline | 73.74% | 98.78% |
| Pump | 83.78% | 90.84% |

### Target Goals

- Recall should be above 90%.
- False alarms should be below 1 per hour.

### Evaluation Notes

- Heat exchanger, motor, pipeline and pump achieved recall above 90%.
- Compressor recall is 77.59%, so further improvement is needed.
- False alarms per hour and detection delay have not yet been evaluated.
- These are initial offline evaluation results and may require tuning using Ravali's test results.


## 8. Completion Criteria

The task is considered complete when:

1. Every injected fault is detected by the system.
2. The system identifies the correct fault type.
3. The system assigns the correct severity.
4. The Anomaly Center page reacts live to detected anomalies.
5. The Pipeline Flow page reacts live to pipeline issues.