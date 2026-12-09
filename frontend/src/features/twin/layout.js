// Plant layout shared by the 3D twin and the 2D SVG fallback (x right, z down, metres-ish)
export const LAYOUT = {
  'P-101': { x: -7, z: -3, shape: 'pump' },
  'P-102': { x: -7, z: 0.5, shape: 'pump' },
  'M-401': { x: -7, z: 4, shape: 'motor' },
  'C-201': { x: -1.5, z: -3, shape: 'compressor' },
  'H-301': { x: -1.5, z: 2, shape: 'heat_exchanger' },
  'PL-1': { x: 3, z: -3.5, x2: 11, shape: 'pipeline' },
  'PL-2': { x: 3, z: 0.5, x2: 11, shape: 'pipeline' },
  'PL-3': { x: 3, z: 4.5, x2: 11, shape: 'pipeline' },
}

// process connections drawn as thin pipes
export const LINKS = [
  ['P-101', 'C-201'], ['P-102', 'H-301'], ['M-401', 'H-301'], ['C-201', 'PL-1'], ['H-301', 'PL-2'], ['H-301', 'PL-3'],
]
