export type ToolCategory = 'SCULPT' | 'MODULATE' | 'SPECTRAL' | 'TEXTURE';

export interface WavetableToolDef {
  id: string;
  name: string;
  category: ToolCategory;
  shortcut: string;
  description: string;
  axisHint: string;
}

export interface SavedWaveform {
  id: string;
  name: string;
  createdAt: string;
  frameCount: number;
  activeFrameIndex: number;
  samples: number[];
  frames?: number[][];
}

export interface SynthMacroParams {
  cutoff: number; // Hz 80..18000
  resonance: number; // Q 0.5..14
  drive: number; // 0..100
  frameScan: number; // 0..63
  attackMs: number; // 2..800
  decayMs: number; // 20..2000
  sustainPct: number; // 0..100
  releaseMs: number; // 20..2000
  subLevel: number; // 0..100
  detune: number; // 0..50 cents
  chorusMix: number; // 0..100
  masterGainDb: number; // -24..6
  octave: number; // -2..+2
}

export type QLinkBank = 'A' | 'B' | 'C';

export interface QLinkSlotMapping {
  bank: QLinkBank;
  slot: 0 | 1 | 2 | 3;
  parameterId: string;
}

export interface MpcPluginIdentity {
  pluginName: string;
  pluginId: string; // 4-char VST2 unique ID
  vendor: string;
  version: string;
  polyphony: number;
  targetHardware: string[];
  qlinks: QLinkSlotMapping[];
}
