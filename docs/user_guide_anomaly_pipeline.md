# User guide: Anomaly Center and Pipeline Flow Assurance

For plant operators and maintenance managers using the PetroSense AI dashboard.

## Anomaly Center page

Open **Anomaly Center** from the left menu.

This page helps operators identify unusual sensor readings, understand anomaly severity and investigate possible equipment or pipeline problems.

### Summary cards

| Part of the page | What it shows | What to do |
|---|---|---|
| Anomalies now | Number of currently detected live anomalies | Review the detected anomalies below |
| Critical | Number of critical live anomalies | Investigate immediately |
| Assets flagged | Number of assets with a live anomaly | Identify affected equipment |
| Highest score | Highest live anomaly score | Review the asset with the highest score |

### Anomaly score

The anomaly score ranges from 0 to 1.

- 0 means normal.
- Higher scores indicate readings farther outside normal patterns.
- 0.60 and above are flagged.

| Severity | Score | Meaning |
|---|---|---|
| Normal | Below 0.60 | No anomaly flagged |
| Low | 0.60–0.69 | Unusual pattern; monitor the asset |
| Medium | 0.70–0.79 | Investigate the asset |
| High | 0.80–0.89 | Plan corrective action |
| Critical | 0.90 and above, or a hard safety limit crossed | Act immediately |

### Parts of the page

| Part of the page | What it shows | What to do |
|---|---|---|
| Anomaly score timeline | Anomaly scores over time for different assets | Look for increasing scores and flagged readings |
| Asset × hour heatmap | Maximum anomaly score for each asset during each hour | Identify assets and hours with unusual activity |
| Detected anomalies | Asset, anomaly type, severity, score and features | Review the affected asset |
| Severity filter | Filters anomalies by severity | Select the severity you want to investigate |
| Asset filter | Filters anomalies by asset ID | Select a particular asset |
| Type filter | Filters by anomaly type | Select a type such as overheating or pipeline leak |
| Explain with AI | Opens AI Copilot with the anomaly details | Ask Copilot about the likely cause and operator action |

### Supported anomaly types

- Pipeline leak
- Pipeline blockage
- Overheating
- High vibration
- Pressure anomaly
- Flow anomaly
- Energy spike
- Stuck sensor

### Understanding anomaly detection

The backend anomaly engine combines four checks:

1. Isolation Forest: identifies unusual sensor patterns.
2. Baseline rules: compares readings with normal asset behaviour.
3. Critical safety limits: checks readings against safety limits.
4. Pipeline detection: identifies possible leaks and blockages.

The highest applicable score is used as the final anomaly score.

An anomaly is reported when the score reaches the required threshold for three consecutive readings, or when the latest reading reaches 90 or above on the internal 0–100 scale.

### Historical data and heatmap

The detected anomalies table can contain both live and stored historical anomalies.

The heatmap uses backend data when available. If the backend heatmap is unavailable, earlier hours display sample values and the newest hour uses live readings.

The source badge indicates the data source.

### Try it (Demo Mode)

1. Open Demo Mode from the dashboard.
2. Choose a fault scenario.
3. Inject the fault.
4. Open Anomaly Center.
5. Review the anomaly score, severity and affected asset.
6. Click **Explain with AI** to ask Copilot about the anomaly.
7. Reset the demo fault when finished.

## Pipeline Flow Assurance page

Open **Pipeline Flow Assurance** from the left menu.

This page helps operators monitor pipeline segments and identify possible leaks or blockages by comparing inlet flow, outlet flow and pressure.

### Pipeline segment cards

Each pipeline segment has a card showing its current status.

| Part of the card | What it shows | What to do |
|---|---|---|
| Segment ID and name | Identifies the pipeline segment | Select the segment to inspect it |
| Status | Normal, warning, leak or blockage | Investigate warning or fault conditions |
| Pipe diagram | Visual representation of the pipeline | Check the estimated leak position when a leak is detected |
| Flow in | Flow entering the pipeline | Compare with outlet flow |
| Flow out | Flow leaving the pipeline | Check for a difference from inlet flow |
| Flow loss | Percentage difference between inlet and outlet flow | Investigate unusual flow loss |
| Pressure drop | Difference between inlet and outlet pressure | Review pressure changes |

### Pipeline status

| Status | Meaning |
|---|---|
| Normal | Pipeline is operating normally |
| Warning | An unusual condition requires investigation |
| Leak | Possible product loss has been detected |
| Blockage | Possible restriction or blockage has been detected |

### Pressure profile

The **Pressure profile** chart displays pressure from inlet to outlet.

- A normal profile shows a gradual pressure change.
- A sharp pressure drop can indicate a possible leak.
- A marked leak position shows the estimated location along the segment.

The profile is a visual representation calculated from inlet pressure, outlet pressure and the estimated leak position. It is not a direct pressure measurement at every point along the pipeline.

### Flow balance

The **Flow balance** chart compares inlet and outlet flow over time.

- The inlet and outlet lines should normally be close to each other.
- A gap between the lines indicates a difference in flow.
- An unusual or increasing gap should be investigated.

### Selecting a pipeline segment

1. Open Pipeline Flow Assurance.
2. Select a pipeline segment card.
3. Review its inlet flow, outlet flow, flow loss and pressure drop.
4. Check the pressure profile.
5. Review the flow balance chart for the selected segment.

A segment with a leak is selected by default when available. Otherwise, the first available segment is selected.

### Ask Copilot about a leak

When a segment has a detected leak:

1. Open its pipeline card.
2. Click **What do I do? Ask Copilot**.
3. Copilot opens with the segment ID and estimated leak position.
4. Review the guidance provided.

Follow the applicable plant safety procedures and SOPs when responding to a suspected leak.

## If something looks wrong

| You see | Possible reason | What to check |
|---|---|---|
| No anomalies displayed | No anomalies detected or filters are active | Clear filters or check the data feed |
| Sample values in the heatmap | Backend heatmap data is unavailable | Check backend connectivity |
| No pipeline segments displayed | No pipeline readings are available | Check the simulator or sensor data feed |
| Pipeline status does not change | New readings may not be available yet | Check the latest sensor readings |
| Data source badge shows sample data | The page is not receiving live backend data | Check backend connectivity |
| Copilot does not open | Copilot may not be available | Check the application connection |

**Important:** Anomaly scores and pipeline status support operational monitoring. Always follow the applicable safety procedures and site SOPs before taking corrective action.