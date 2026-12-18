# PetroSense AI – Backend Documentation

## 1. Overview

PetroSense AI is an industrial monitoring system designed to monitor equipment and pipeline conditions using sensor data.

This document describes the backend components related to:

- Sensor Health Monitoring
- Anomaly Detection
- Feature Engineering
- Isolation Forest
- Pipeline Flow Assurance
- Pipeline Status API

The backend uses Python, FastAPI, SQLAlchemy and machine-learning utilities.

## 2. Backend Module Structure

The main files related to anomaly detection and pipeline flow assurance are organised as follows:

```text
backend/
├── app/
│   ├── api/
│   │   └── pipeline.py
│   ├── services/
│   │   ├── anomaly_scorer.py
│   │   └── pipeline_detector.py
│   ├── db/
│   │   ├── models.py
│   │   └── session.py
│   └── main.py
│
├── ml/
│   └── anomaly/
│       ├── features.py
│       ├── sensor_health.py
│       └── isolation_forest.py
│
├── tests/
│   └── ml/
│       └── anomaly/
│           └── test_features.py
│
└── test_pipeline_detector.py
```

## 3. Anomaly Detection

The anomaly detection module contains sensor-health monitoring, feature-engineering utilities and an Isolation Forest implementation. These components help identify abnormal sensor readings and unusual patterns in industrial sensor data.

### 3.1 Sensor Health Monitoring

**File:** `ml/anomaly/sensor_health.py`

The `AnomalyScorer` class monitors sensor readings and checks for the following issues:

| Check | Description |
|---|---|
| Missing Data | Detects missing readings from previously active sensors when no new reading is received for more than 10 seconds. |
| Stuck Sensor | Detects identical sensor readings over a complete 60-second window. |
| Out of Range | Identifies sensor values outside configured physical limits. |
| Sudden Spike | Detects a sudden sensor-value change followed by a return close to its previous value while available related sensors remain unchanged. |

The sensor-health checker maintains recent reading history for each asset and sensor.

**Sensor-Health Score:**

- **100:** One or more sensor issues are detected.
- **0:** No sensor issues are detected.

This is a binary sensor-health indicator. It is separate from the Isolation Forest anomaly score.

**Note:** Sudden-spike detection requires configured spike thresholds and return tolerances. It is not active by default when these settings are not provided.

### 3.2 Severity Mapping

**File:** `app/services/anomaly_scorer.py`

The `ReadingAnomalyScorer` class connects sensor-health checking with the application's database reading model.

It prepares sensor reading data, calls the sensor-health checker, assigns severity levels and can add detected anomalies to the database session.

Default issue severity levels:

| Detected Issue | Severity |
|---|---|
| Missing Data | Medium |
| Stuck Sensor | High |
| Sudden Spike | High |
| Out of Range | Critical |

When multiple issues are detected in one reading, the wrapper selects the highest severity level.

### 3.3 Feature Engineering

**File:** `ml/anomaly/features.py`

Feature engineering provides utility functions to analyse sensor readings and calculate useful statistical features.

| Feature | Description |
|---|---|
| Rolling Mean | Calculates the average sensor value over a five-minute time window. |
| Rolling Standard Deviation | Measures variation in sensor readings over five minutes. |
| Z-Score | Measures how far a reading differs from the mean in terms of standard deviations. |
| Rate of Change | Calculates how quickly a sensor value changes over time. |
| Difference from Normal | Calculates the difference between the current reading and a normal reference value. |

These functions are implemented as standalone utilities and have automated tests.

**Integration Status:** These feature-engineering functions are not currently established as part of the live application flow.

## 3.4 Live Isolation Forest

**File:** `ml/anomaly/live_model.py`

Isolation Forest is an unsupervised machine-learning algorithm used to identify unusual patterns in live sensor readings.

The implementation includes:

- Separate models for compressor, heat exchanger, motor, pipeline and pump assets.
- Sensor deviation from each asset's normal baseline.
- Flow loss as an additional feature for pipeline monitoring.
- Training using normal historical records (`is_anomaly = 0`).
- 200 estimators (`n_estimators = 200`).
- Contamination setting of 0.02.
- Anomaly scores on a scale of 0 to 100.
- Model storage in `models/anomaly_if.joblib`.
- Evaluation metrics in `models/anomaly_metrics.json`.

The live Isolation Forest model is loaded by `app/services/anomaly_engine.py`.

The combined anomaly engine uses four checks:

1. Isolation Forest.
2. Baseline rules.
3. Critical safety limits.
4. Pipeline leak and blockage detection.

The highest applicable score is used for the final anomaly score.

An anomaly is reported when the score is at least 60 for three consecutive readings, or when the latest reading reaches 90 or above.

**Note:** Separate feature-engineering calculations are not automatically added to the live Isolation Forest model inputs.

## 4. Pipeline Flow Assurance

Pipeline Flow Assurance monitors pipeline sensor readings to identify possible leaks, blockages, temperature issues and safety-limit violations.

**Main Files:**

- `app/services/pipeline_detector.py`
- `app/api/pipeline.py`

The pipeline detector analyses readings for pipeline segments PL-1, PL-2 and PL-3.

### 4.1 Pipeline Baseline Values

The implementation uses the following reference values:

| Segment | Inlet Pressure | Outlet Pressure | Normal Flow | Normal Temperature |
|---|---:|---:|---:|---:|
| PL-1 | 56 bar | 54 bar | 800 m³/h | 48°C |
| PL-2 | 53 bar | 51 bar | 760 m³/h | 46°C |
| PL-3 | 49 bar | 47 bar | 700 m³/h | 44°C |

These values are used as reference baselines for pipeline monitoring.

### 4.2 Leak Detection

Leak detection compares inlet flow and outlet flow to calculate flow imbalance.

**Flow Imbalance Formula:**

```text
Flow Imbalance (%) =
((Inlet Flow - Outlet Flow) / Inlet Flow) × 100
```

The implementation checks for sustained flow imbalance and a simultaneous outlet-pressure decrease.

**Detection Conditions:**

- Flow imbalance greater than 5%.
- The condition is sustained for at least 10 seconds.
- Outlet pressure is falling during the same period.

**Leak Severity:**

| Condition | Severity |
|---|---|
| Flow imbalance greater than 5% and up to 8%, with falling outlet pressure | High |
| Flow imbalance greater than 8% | Critical |
| Outlet pressure below the configured critical low limit | Critical |

A flow imbalance without a corresponding pressure decrease may indicate a faulty flow meter rather than a confirmed leak.

### 4.3 Blockage Detection

Blockage detection identifies possible restrictions in pipeline flow.

The detector checks for:

- Inlet pressure increasing above the normal baseline.
- Pressure drop increasing across the pipeline segment.
- Flow rate decreasing below its normal baseline.
- Flow imbalance remaining within the leak threshold.

**Blockage Severity:**

| Condition | Severity |
|---|---|
| Pressure drop of 3–4 bar and flow reduction of 5–10% | Medium |
| Pressure drop greater than 4 bar or flow reduction greater than 10% | High |
| Inlet pressure exceeding the configured critical high limit | Critical |

### 4.4 Temperature Monitoring

The detector monitors pipeline temperature and identifies abnormal temperature conditions.

| Temperature Condition | Detection Result |
|---|---|
| Below 40°C | Low – Low Temperature |
| Above 52°C and up to 65°C | Low – Heating Irregularity |
| Above 65°C | Critical – High Temperature |

Temperatures above 58°C can indicate a possible heater-controller fault.

**Note:** Heater alarm information is not currently available in the reading model, so the detector cannot verify heater alarm status.

### 4.5 Safety Limit Monitoring

The detector checks critical pressure and temperature limits.

**Critical Inlet Pressure Limits:**

| Segment | Critical High Pressure |
|---|---:|
| PL-1 | 62 bar |
| PL-2 | 59 bar |
| PL-3 | 55 bar |

**Critical Outlet Pressure Limits:**

| Segment | Critical Low Pressure |
|---|---:|
| PL-1 | 48 bar |
| PL-2 | 45 bar |
| PL-3 | 41 bar |

A critical safety-limit violation is classified as Critical.

### 4.6 Pipeline Severity Classification

The pipeline detector classifies the overall condition of a segment using the following severity levels:

| Severity | Meaning |
|---|---|
| Normal | No pipeline issue detected. |
| Low | Minor temperature or operating irregularity. |
| Medium | Possible blockage or moderate operating issue. |
| High | Significant leak or blockage condition. |
| Critical | Critical pressure, temperature or severe leak condition. |

The detector also provides a segment state such as normal, warning or critical based on the detected issues.

## 5. Pipeline Status API

**File:** `app/api/pipeline.py`

The backend provides an API endpoint to retrieve the latest status of pipeline segments.

### 5.1 Endpoint

```http
GET /api/pipeline/status
```

### 5.2 Functionality

The API performs the following operations:

1. Retrieves pipeline assets from the database.
2. Gets the latest sensor reading for each pipeline segment.
3. Retrieves recent readings from the last 10 seconds for leak analysis.
4. Passes the readings to the pipeline detector.
5. Collects the analysis results for each segment.
6. Returns the pipeline status and the time at which the status was checked.

### 5.3 Response Structure

The API returns a JSON response containing:

- `segments`: Analysis results for the available pipeline segments.
- `checked_at`: Timestamp indicating when the status was checked.

The segment results include the information produced by the pipeline detector, such as the segment identifier, detected issues, severity and operating state.

### 5.4 API Documentation

After starting the backend, open the following URL in a browser:

```text
http://127.0.0.1:8000/docs
```

The FastAPI Swagger interface allows users to view and test available API endpoints.

## 6. Automated Testing

Automated tests are used to verify the pipeline detector and anomaly feature-engineering utilities.

### 6.1 Pipeline Detector Tests

**Test File:** `test_pipeline_detector.py`

Run the tests from the `backend` directory:

```powershell
python -m unittest test_pipeline_detector -v
```

The test cases cover:

- Normal pipeline condition.
- Pipeline leak detection.
- Pipeline blockage detection.
- Low-temperature detection.
- Heating irregularity detection.
- Critical temperature detection.
- Critical inlet-pressure detection.

**Latest verified result:** 7 tests passed.

### 6.2 Anomaly Feature Tests

**Test File:** `tests/ml/anomaly/test_features.py`

Run the tests from the project root directory:

```powershell
python -m pytest backend/tests/ml/anomaly/test_features.py -v
```

These tests verify the feature-engineering utility functions.

**Latest verified result:** 13 tests passed.

### 6.3 Test Summary

| Test Suite | Tests Passed |
|---|---:|
| Pipeline Detector | 7 |
| Anomaly Feature Engineering | 13 |
| Total | 20 |

## 7. Running the Backend

### Step 1: Open the Project

Open the `Smart-Energy-AI-` project in VS Code.

### Step 2: Activate the Virtual Environment

If the virtual environment is not already activated, run the appropriate activation command from the project root:

```powershell
.\.venv\Scripts\Activate.ps1
```

### Step 3: Navigate to Backend

```powershell
cd backend
```

### Step 4: Start the FastAPI Server

```powershell
uvicorn app.main:app --reload
```

### Step 5: Open the API Documentation

Open:

```text
http://127.0.0.1:8000/docs
```

To check pipeline status, use:

```text
http://127.0.0.1:8000/api/pipeline/status
```

The backend must have its required dependencies and database configuration available before starting successfully.

## 8. Implementation Notes and Limitations

- Sensor-health monitoring uses a binary score of 0 or 100.
- Sudden-spike detection requires configured thresholds and return tolerances.
- Feature-engineering utilities are implemented separately and are not currently established in the live application flow.
- Isolation Forest is implemented separately and is not currently integrated into the live application flow.
- Pipeline leak-position estimation requires intermediate pressure measurements. The current implementation does not have the intermediate pressure profile needed to estimate the exact leak position.
- Heater alarm information is not currently available in the reading model.
- Pipeline detection results provide monitoring and advisory information. They do not automatically operate valves, pumps or other equipment.

## 9. Conclusion

The backend provides sensor-health monitoring, anomaly-related utilities and pipeline flow assurance capabilities.

The pipeline detector analyses sensor readings to identify possible leaks, blockages, temperature irregularities and critical safety-limit violations. The Pipeline Status API exposes these results for other application components.

The anomaly feature-engineering and Isolation Forest modules provide additional capabilities that can be integrated into the live application as development progresses.

## 10. Development Contribution

The development work covered in this documentation includes:

- Implementing pipeline leak, blockage and temperature detection logic.
- Developing pipeline flow assurance functionality for PL-1, PL-2 and PL-3.
- Integrating the Pipeline Status API with the FastAPI application.
- Preparing automated tests for pipeline detection.
- Documenting sensor-health monitoring, anomaly detection and feature-engineering modules.

**Project:** PetroSense AI