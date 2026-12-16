# Copilot Knowledge Base

These Markdown files are the documents the AI Copilot searches (RAG) before it answers.
Every answer cites the `doc_id` and section it used, so **what is written here is what the
Copilot will tell the plant manager**. Keep it correct.

## Documents

| doc_id | File | Area | Owner (reviews + updates) |
|---|---|---|---|
| SOP-PL-01 | `pipeline_leak_response.md` | Pipeline leak | Pavani |
| SOP-PL-02 | `pipeline_blockage_flow_assurance.md` | Pipeline blockage / flow assurance | Pavani |
| SOP-MT-01 | `bearing_wear_replacement.md` | High vibration / bearing wear | Kuheli |
| SOP-MT-02 | `predictive_maintenance_guide.md` | Failure probability, RUL, maintenance windows | Kuheli |
| SOP-EN-01 | `energy_spike_and_saving.md` | Energy spike, energy waste, saving | Ravali |
| SOP-DQ-01 | `sensor_fault_handling.md` | Stuck / faulty sensor, data quality | Ravali |
| SOP-PU-01 | `pump_operations.md` | P-101, P-102 pumps | Biswabandita |
| SOP-AL-01 | `alarm_management.md` | Alert severity, ack, escalation | Biswabandita |
| SOP-HT-01 | `heater_overheating.md` | H-301 heater, overheating | Shivanshu |
| SOP-CP-01 | `compressor_c201.md` | C-201 compressor | Kuheli |
| SOP-SF-01 | `safety_limits.md` | Plant-wide safety limits | Kuheli |

The first versions were drafted by Kuheli from the simulator baselines
(`backend/scripts/generate_history.py`) so the Copilot could be built on Day 2.
**Each owner: read your file, fix anything wrong, and open a PR.** When Ravali's
`docs/data_dictionary.md` is merged, the limits in these files must match it.

## How to write a document

1. Start with the front-matter block (copy it from any existing file):

   ```text
   ---
   doc_id: SOP-XX-01
   title: Short title
   owner: Your name
   assets: P-101, P-102        (or "all")
   fault_types: pipeline_leak  (comma-separated; "none" if general)
   version: 1.0
   ---
   ```

2. Use `##` headings for sections. Each section becomes one or more search chunks, so a
   section should make sense on its own — repeat the asset ID in it, don't write "see above".
3. Use plain words and real numbers with units (bar, m³/h, °C, kW, mm/s).
4. Use the six fault names exactly: pipeline leak, blockage, overheating, high vibration
   (bearing wear), stuck/faulty sensor, energy spike.
5. Never write "certified" or "compliant" with a standard. Write "follows the approach of".

## Rebuild the index after any change

```bash
cd backend
python -m copilot.ingest          # rebuilds chroma_db/ from these files
python -m copilot.check_retrieval # checks that test questions find the right document
```
