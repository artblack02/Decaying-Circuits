export type PluginType = 'instrument' | 'effect' | 'drum';

export type PluginArchetypeId =
  | 'analog_sub_synth'
  | 'lofi_tape_delay'
  | 'fm_drum_machine';

export type ParameterCurve = 'linear' | 'log' | 'exp';

export type ParameterGroup =
  | 'Oscillator'
  | 'Filter'
  | 'Envelope'
  | 'Time & Space'
  | 'Character'
  | 'Output';

export interface PluginParameter {
  id: string;
  name: string;
  shortName: string; // Max 8 chars for MPC hardware Q-Link OLED / touchscreen label
  group: ParameterGroup;
  min: number;
  max: number;
  defaultValue: number;
  value: number;
  unit: string;
  curve: ParameterCurve;
  step?: number;
  options?: string[];
}

export type QLinkBank = 'A' | 'B' | 'C' | 'D';

export interface QLinkAssignment {
  bank: QLinkBank;
  slot: 0 | 1 | 2 | 3;
  parameterId: string | null;
}

export type TouchWidgetType = 'knob' | 'fader' | 'xypad' | 'toggle' | 'selector';

export interface TouchWidget {
  id: string;
  type: TouchWidgetType;
  label: string;
  parameterId: string;
  secondaryParameterId?: string; // Y-axis for xypad
  page: 1 | 2;
  x: number; // Grid column 0..11
  y: number; // Grid row 0..5
  w: number; // Span cols 1..6
  h: number; // Span rows 1..4
  accentColor: string;
}

export interface PluginMetadata {
  id: string; // 4-char VST2 unique ID e.g. "MVSB"
  slug: string;
  name: string;
  vendor: string;
  version: string;
  type: PluginType;
  archetype: PluginArchetypeId;
  category: string;
  description: string;
  polyphony: number;
  targetHardware: string[];
}

export interface PluginUiTheme {
  background: string;
  panel: string;
  accent: string;
  headerTitle: string;
}

export interface PluginConfig {
  metadata: PluginMetadata;
  parameters: PluginParameter[];
  qlinks: QLinkAssignment[];
  widgets: TouchWidget[];
  uiTheme: PluginUiTheme;
}

export interface FactoryPatch {
  id: string;
  name: string;
  archetype: PluginArchetypeId;
  values: Record<string, number>;
}
