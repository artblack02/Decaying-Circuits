import { ToolCategory, WavetableToolDef } from '../types/wavetable';

export const CATEGORY_COLORS: Record<
  ToolCategory,
  { label: string; accent: string; border: string; bg: string }
> = {
  SCULPT: {
    label: '#00F0FF',
    accent: '#00F0FF',
    border: 'rgba(0, 240, 255, 0.45)',
    bg: 'rgba(0, 240, 255, 0.12)',
  },
  MODULATE: {
    label: '#D946EF',
    accent: '#D946EF',
    border: 'rgba(217, 70, 239, 0.45)',
    bg: 'rgba(217, 70, 239, 0.12)',
  },
  SPECTRAL: {
    label: '#818CF8',
    accent: '#818CF8',
    border: 'rgba(129, 140, 248, 0.45)',
    bg: 'rgba(129, 140, 248, 0.12)',
  },
  TEXTURE: {
    label: '#F59E0B',
    accent: '#00F0FF',
    border: 'rgba(0, 240, 255, 0.85)',
    bg: 'rgba(0, 240, 255, 0.14)',
  },
};

export const WAVETABLE_TOOLS: WavetableToolDef[] = [
  // SCULPT (11)
  {
    id: 'draw',
    name: 'DRAW',
    category: 'SCULPT',
    shortcut: '1',
    description: 'Freehand paint sample amplitudes directly across the 2048-sample cycle.',
    axisHint: 'Drag anywhere on the waveform to sculpt sample amplitude',
  },
  {
    id: 'warp',
    name: 'WARP',
    category: 'SCULPT',
    shortcut: '2',
    description: 'Asymmetrically bends phase timing around the painted cursor position.',
    axisHint: 'X = warp center, Y = bend intensity',
  },
  {
    id: 'mirror',
    name: 'MIRROR',
    category: 'SCULPT',
    shortcut: '3',
    description: 'Reflects waveform symmetry across the painted window for hollow odd harmonics.',
    axisHint: 'X = mirror region, Y = symmetry blend',
  },
  {
    id: 'blur',
    name: 'BLUR',
    category: 'SCULPT',
    shortcut: '4',
    description: 'Smooths sharp discontinuities in the brushed area to tame high-end fizz.',
    axisHint: 'X = brush region, Y = smoothing radius',
  },
  {
    id: 'edge',
    name: 'EDGE',
    category: 'SCULPT',
    shortcut: '5',
    description: 'Enhances steep slopes and transients inside the painted region.',
    axisHint: 'X = region, Y = edge sharpness',
  },
  {
    id: 'rectify',
    name: 'RECTIFY',
    category: 'SCULPT',
    shortcut: '6',
    description: 'Folds negative half-cycles upward for bright octave-doubled timbre.',
    axisHint: 'X = region, Y = rectification blend',
  },
  {
    id: 'transient',
    name: 'TRANSIENT',
    category: 'SCULPT',
    shortcut: '7',
    description: 'Concentrates energy into punchy spikes at the painted waveform zone.',
    axisHint: 'X = spike center, Y = transient gain',
  },
  {
    id: 'flatten',
    name: 'FLATTEN',
    category: 'SCULPT',
    shortcut: '8',
    description: 'Compresses or flattens peaks inside the brushed region toward zero.',
    axisHint: 'X = region, Y = flatten amount',
  },
  {
    id: 'phase_dist',
    name: 'PHASE DIST',
    category: 'SCULPT',
    shortcut: '9',
    description: 'Nonlinear phase distortion producing classic resonant synth sweeps.',
    axisHint: 'X = knee point, Y = distortion depth',
  },
  {
    id: 'morph',
    name: 'MORPH',
    category: 'SCULPT',
    shortcut: '0',
    description: 'Morphs the painted section toward a pure triangle-saw harmonic contour.',
    axisHint: 'X = region, Y = morph blend',
  },
  {
    id: 'vector',
    name: 'VECTOR',
    category: 'SCULPT',
    shortcut: '-',
    description: '4-pole vector crossfade across Sine, Triangle, Saw, and Square harmonics.',
    axisHint: 'X = Saw/Square balance, Y = harmonic blend',
  },

  // MODULATE (18)
  {
    id: 'fm',
    name: 'FM',
    category: 'MODULATE',
    shortcut: 'Q',
    description: 'Phase-modulates the painted region with a tuned harmonic carrier.',
    axisHint: 'X = carrier ratio, Y = FM index depth',
  },
  {
    id: 'comb_filter',
    name: 'COMB FILTER',
    category: 'MODULATE',
    shortcut: 'W',
    description: 'Applies short-tap comb delay resonance across the brushed region.',
    axisHint: 'X = comb delay tap, Y = feedback mix',
  },
  {
    id: 'phase',
    name: 'PHASE',
    category: 'MODULATE',
    shortcut: 'E',
    description: 'Shifts local waveform phase inside the painted mask.',
    axisHint: 'X = region, Y = phase offset',
  },
  {
    id: 'fold',
    name: 'FOLD',
    category: 'MODULATE',
    shortcut: 'R',
    description: 'West-coast sinusoidal wavefolder creating rich metallic overtones.',
    axisHint: 'X = region, Y = fold stages',
  },
  {
    id: 'sync',
    name: 'SYNC',
    category: 'MODULATE',
    shortcut: 'T',
    description: 'Hard-syncs sub-oscillator cycles inside the brushed span.',
    axisHint: 'X = sync region, Y = sync ratio',
  },
  {
    id: 'ring',
    name: 'RING',
    category: 'MODULATE',
    shortcut: 'Y',
    description: 'Ring-modulates the painted waveform area for bell-like sidebands.',
    axisHint: 'X = modulator freq, Y = ring depth',
  },
  {
    id: 'allpass',
    name: 'ALLPASS',
    category: 'MODULATE',
    shortcut: 'U',
    description: 'Disperses partial phases for laser-like transient chirps.',
    axisHint: 'X = dispersion center, Y = allpass coeff',
  },
  {
    id: 'low_pass',
    name: 'LOW PASS',
    category: 'MODULATE',
    shortcut: 'I',
    description: 'Sculpts away upper harmonics locally inside the painted region.',
    axisHint: 'X = region, Y = cutoff attenuation',
  },
  {
    id: 'high_pass',
    name: 'HIGH PASS',
    category: 'MODULATE',
    shortcut: 'O',
    description: 'Carves sub-bass weight out of the painted section.',
    axisHint: 'X = region, Y = highpass slope',
  },
  {
    id: 'stretch',
    name: 'STRETCH',
    category: 'MODULATE',
    shortcut: 'P',
    description: 'Time-stretches local cycles around the brush center.',
    axisHint: 'X = anchor, Y = stretch factor',
  },
  {
    id: 'harmonic_pin',
    name: 'HARMONIC PIN',
    category: 'MODULATE',
    shortcut: '[',
    description: 'Locks zero crossings and accentuates integer harmonic symmetry.',
    axisHint: 'X = region, Y = pin strength',
  },
  {
    id: 'saturate',
    name: 'SATURATE',
    category: 'MODULATE',
    shortcut: ']',
    description: 'Warm analog tanh tube saturation applied across the painted span.',
    axisHint: 'X = region, Y = drive amount',
  },
  {
    id: 'resonator',
    name: 'RESONATOR',
    category: 'MODULATE',
    shortcut: 'K',
    description: 'Excites a pitched bandpass resonator across the brushed samples.',
    axisHint: 'X = resonant pitch, Y = Q decay',
  },
  {
    id: 'feedback_fold',
    name: 'FEEDBACK FOLD',
    category: 'MODULATE',
    shortcut: 'L',
    description: 'Asymmetric feedback wavefolding for aggressive bass growl.',
    axisHint: 'X = region, Y = feedback fold drive',
  },
  {
    id: 'drift',
    name: 'DRIFT',
    category: 'MODULATE',
    shortcut: ';',
    description: 'Introduces organic analog pitch and amplitude micro-drift.',
    axisHint: 'X = drift phase, Y = drift depth',
  },
  {
    id: 'resonant_lp',
    name: 'RESONANT LP',
    category: 'MODULATE',
    shortcut: "'",
    description: '24dB resonant filter adding visible self-oscillation ripples.',
    axisHint: 'X = cutoff, Y = resonance peak',
  },
  {
    id: 'octave',
    name: 'OCTAVE',
    category: 'MODULATE',
    shortcut: '\\',
    description: 'Blends an octave-up harmonic sub-wave into the painted zone.',
    axisHint: 'X = region, Y = octave blend',
  },
  {
    id: 'wrap',
    name: 'WRAP',
    category: 'MODULATE',
    shortcut: '=',
    description: 'Hard digital modulo wraparound for biting glitch harmonics.',
    axisHint: 'X = region, Y = wrap gain',
  },

  // SPECTRAL (12)
  {
    id: 'tilt',
    name: 'TILT',
    category: 'SPECTRAL',
    shortcut: 'A',
    description: 'Pivots harmonic balance brighter or darker around the mid-partials.',
    axisHint: 'X = pivot harmonic, Y = tilt slope',
  },
  {
    id: 'harmonize',
    name: 'HARMONIZE',
    category: 'SPECTRAL',
    shortcut: 'S',
    description: 'Boosts octave and fifth partial series for organ-like richness.',
    axisHint: 'X = root bias, Y = harmonic mix',
  },
  {
    id: 'chord',
    name: 'CHORD',
    category: 'SPECTRAL',
    shortcut: 'D',
    description: 'Injects minor-7th chord harmonic partials into the single-cycle wave.',
    axisHint: 'X = chord voicing, Y = chord depth',
  },
  {
    id: 'notch',
    name: 'NOTCH',
    category: 'SPECTRAL',
    shortcut: 'F',
    description: 'Carves a sharp phaser-like spectral notch at harmonic X.',
    axisHint: 'X = notch frequency, Y = notch depth',
  },
  {
    id: 'formant',
    name: 'FORMANT',
    category: 'SPECTRAL',
    shortcut: 'G',
    description: 'Imprints vocal vowel formant peaks onto the spectrum.',
    axisHint: 'X = vowel morph (A-E-I-O-U), Y = resonance',
  },
  {
    id: 'peak',
    name: 'PEAK',
    category: 'SPECTRAL',
    shortcut: 'H',
    description: 'Emphasizes a focused harmonic band around cursor X.',
    axisHint: 'X = target partial, Y = peak boost',
  },
  {
    id: 'cheby',
    name: 'CHEBY',
    category: 'SPECTRAL',
    shortcut: 'J',
    description: 'Applies Chebyshev polynomial harmonic multiplication.',
    axisHint: 'X = polynomial order, Y = blend',
  },
  {
    id: 'freeze',
    name: 'FREEZE',
    category: 'SPECTRAL',
    shortcut: ',',
    description: 'Locks partial magnitudes while smearing phase dispersion.',
    axisHint: 'X = phase seed, Y = smear depth',
  },
  {
    id: 'fractal',
    name: 'FRACTAL',
    category: 'SPECTRAL',
    shortcut: '.',
    description: 'Stacks self-similar octave harmonics upward across the spectrum.',
    axisHint: 'X = harmonic step, Y = fractal depth',
  },
  {
    id: 'time_skew',
    name: 'TIME SKEW',
    category: 'SPECTRAL',
    shortcut: '/',
    description: 'Skews upper partial phases in time for glassy attack transients.',
    axisHint: 'X = skew curve, Y = dispersion',
  },
  {
    id: 'sieve',
    name: 'SIEVE',
    category: 'SPECTRAL',
    shortcut: 'M',
    description: 'Filters out alternating harmonic partials for hollow reed tones.',
    axisHint: 'X = sieve stride, Y = depth',
  },
  {
    id: 'de_resonat',
    name: 'DE-RESONAT',
    category: 'SPECTRAL',
    shortcut: 'N',
    description: 'Levels runaway resonant partial spikes for balanced mixing.',
    axisHint: 'X = threshold, Y = attenuation',
  },

  // TEXTURE (10)
  {
    id: 'dust',
    name: 'DUST',
    category: 'TEXTURE',
    shortcut: 'Z',
    description: 'Sprinkles subtle vinyl micro-impulses into the painted zone.',
    axisHint: 'X = region, Y = dust density',
  },
  {
    id: 'ripple',
    name: 'RIPPLE',
    category: 'TEXTURE',
    shortcut: 'X',
    description: 'Overlays damped sinusoidal ripples radiating from the brush center.',
    axisHint: 'X = ripple origin, Y = ripple depth',
  },
  {
    id: 'crush',
    name: 'CRUSH',
    category: 'TEXTURE',
    shortcut: 'C',
    description: 'Bit-depth and sample-rate staircase quantization inside the painted region.',
    axisHint: 'X = region, Y = bit/rate crush',
  },
  {
    id: 'shimmer',
    name: 'SHIMMER',
    category: 'TEXTURE',
    shortcut: 'V',
    description: 'Adds airy octave-up detuned partials for ambient pad shimmer.',
    axisHint: 'X = region, Y = shimmer depth',
  },
  {
    id: 'gate',
    name: 'GATE',
    category: 'TEXTURE',
    shortcut: 'B',
    description: 'Stutters and gates micro-slices of the waveform to silence.',
    axisHint: 'X = gate center, Y = gate width',
  },
  {
    id: 'noise_scatter',
    name: 'NOISE SCATTER',
    category: 'TEXTURE',
    shortcut: 'K',
    description: 'Scatters crisp high-frequency breath texture across the brushed span.',
    axisHint: 'X = region, Y = scatter level',
  },
  {
    id: 'prism',
    name: 'PRISM',
    category: 'TEXTURE',
    shortcut: ';',
    description: 'Refracts a fan of detuned high partials — lush metallic sparkle.',
    axisHint: 'X = center, Y = depth',
  },
  {
    id: 'aurora',
    name: 'AURORA',
    category: 'TEXTURE',
    shortcut: "'",
    description: 'Blooms lush chorused harmonic detune across the painted window.',
    axisHint: 'X = spread center, Y = bloom depth',
  },
  {
    id: 'glint',
    name: 'GLINT',
    category: 'TEXTURE',
    shortcut: ',',
    description: 'Adds sharp crystalline FM glints on waveform peaks.',
    axisHint: 'X = center, Y = glint sparkle',
  },
  {
    id: 'granulate',
    name: 'GRANULATE',
    category: 'TEXTURE',
    shortcut: '/',
    description: 'Scrambles and repeats micro-grains within the painted waveform slice.',
    axisHint: 'X = grain window, Y = scatter depth',
  },
];

export const WAVEFORM_SAMPLES = 2048;
export const TOTAL_FRAMES = 64;

export function createInitialFrame(variant: 'prism_seed' | 'saw' | 'sine' | 'empty' = 'prism_seed'): Float32Array {
  const buf = new Float32Array(WAVEFORM_SAMPLES);
  if (variant === 'empty') return buf;

  for (let i = 0; i < WAVEFORM_SAMPLES; i++) {
    const t = i / WAVEFORM_SAMPLES;
    const p = t * Math.PI * 2;
    if (variant === 'sine') {
      buf[i] = Math.sin(p);
    } else if (variant === 'saw') {
      buf[i] = 1 - 2 * t;
    } else {
      // Rich complex initial wavetable frame reminiscent of the screenshot's Prism-refracted harmonic wave
      const base =
        Math.sin(p * 1) * 0.42 +
        Math.sin(p * 3 + 0.4) * 0.28 +
        Math.sin(p * 7 - 0.3) * 0.18 +
        Math.sin(p * 11 + 0.8) * 0.12;
      const prismSparkle =
        Math.sin(p * 29 + Math.sin(p * 3) * 1.4) * 0.24 * Math.sin(p * 2 + 0.5) +
        Math.sin(p * 43) * 0.11;
      buf[i] = Math.max(-0.98, Math.min(0.98, (base + prismSparkle) * 0.92));
    }
  }
  return buf;
}

export function createInitialWavetable(): Float32Array[] {
  const frames: Float32Array[] = [];
  for (let f = 0; f < TOTAL_FRAMES; f++) {
    if (f === 0) {
      frames.push(createInitialFrame('prism_seed'));
    } else {
      frames.push(new Float32Array(WAVEFORM_SAMPLES));
    }
  }
  return frames;
}
