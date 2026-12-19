# Fault Test Sheet

| # | Fault | Asset | Injected by | Expected type / severity | Seen on page after (s) | Pipeline page OK? | Pass? |
|---|---|---|---|---|---|---|---|
| 1 | Pipeline leak | PL-3 | backend | leak / critical | 3 | Yes | Pass |
| 2 | Blockage | PL-1 | backend | blockage / critical | 3 | Yes | Pass |
| 3 | Overheating | H-301 | backend | overheating / critical | 0.85 | n/a | Pass |
| 4 | Bearing wear | P-101 | backend | high_vibration / critical | 0.75 | n/a | Pass |
| 5 | Stuck sensor | C-201 | browser | stuck_sensor | 0.8 | n/a | Pass |
| 6 | Energy spike | M-401 | browser | energy_spike | 0.9 | n/a | Pass |
