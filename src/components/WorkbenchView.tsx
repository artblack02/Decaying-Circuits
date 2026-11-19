import React, { useState } from 'react';
import { Plus, RotateCcw, Sliders } from 'lucide-react';
import {
  ARCHETYPE_LABELS,
  FACTORY_PATCHES,
  MPC_HARDWARE_MODELS,
} from '../data/presets';
import {
  ParameterCurve,
  ParameterGroup,
  PluginArchetypeId,
  PluginConfig,
  PluginMetadata,
  PluginParameter,
  QLinkBank,
} from '../types/plugin';
import { MpcHardwareDeck } from './MpcHardwareDeck';
import { OscilloscopeAnalyzer } from './OscilloscopeAnalyzer';
import { RotaryKnob } from './RotaryKnob';

interface WorkbenchViewProps {
  config: PluginConfig;
  activeBank: QLinkBank;
  onSelectBank: (bank: QLinkBank) => void;
  onSwitchArchetype: (archetype: PluginArchetypeId) => void;
  onApplyPatch: (patchId: string) => void;
  onResetDefaults: () => void;
  onUpdateMetadata: (patch: Partial<PluginMetadata>) => void;
  onParamChange: (paramId: string, nextValue: number) => void;
  onAddParameter: (param: PluginParameter) => void;
  onRemoveParameter: (paramId: string) => void;
}

const GROUP_ORDER: ParameterGroup[] = [
  'Oscillator',
  'Character',
  'Filter',
  'Envelope',
  'Time & Space',
  'Output',
];

export const WorkbenchView: React.FC<WorkbenchViewProps> = ({
  config,
  activeBank,
  onSelectBank,
  onSwitchArchetype,
  onApplyPatch,
  onResetDefaults,
  onUpdateMetadata,
  onParamChange,
  onAddParameter,
  onRemoveParameter,
}) => {
  const [showAddParam, setShowAddParam] = useState(false);
  const [newParamName, setNewParamName] = useState('');
  const [newParamGroup, setNewParamGroup] = useState<ParameterGroup>('Character');
  const [newParamMin, setNewParamMin] = useState(0);
  const [newParamMax, setNewParamMax] = useState(100);
  const [newParamUnit, setNewParamUnit] = useState('%');
  const [newParamCurve, setNewParamCurve] = useState<ParameterCurve>('linear');

  const patchesForArchetype = FACTORY_PATCHES.filter(
    (p) => p.archetype === config.metadata.archetype
  );

  const getQLinkTag = (paramId: string): string | null => {
    const found = config.qlinks.find((q) => q.parameterId === paramId);
    return found ? `Q-${found.bank}${found.slot + 1}` : null;
  };

  const handleToggleHardware = (model: string) => {
    const exists = config.metadata.targetHardware.includes(model);
    const next = exists
      ? config.metadata.targetHardware.filter((m) => m !== model)
      : [...config.metadata.targetHardware, model];
    onUpdateMetadata({ targetHardware: next });
  };

  const handleCreateParam = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newParamName.trim();
    if (!cleanName) return;
    const id = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    if (!id || config.parameters.some((p) => p.id === id)) return;

    const min = Number(newParamMin);
    const max = Number(newParamMax) > min ? Number(newParamMax) : min + 100;
    const def = Number(((min + max) / 2).toFixed(2));

    onAddParameter({
      id,
      name: cleanName,
      shortName: cleanName.toUpperCase().slice(0, 8),
      group: newParamGroup,
      min,
      max,
      defaultValue: def,
      value: def,
      unit: newParamUnit.trim(),
      curve: newParamCurve,
    });
    setNewParamName('');
    setShowAddParam(false);
  };

  const groupedParams = GROUP_ORDER.map((group) => ({
    group,
    items: config.parameters.filter((p) => p.group === group),
  })).filter((g) => g.items.length > 0);

  return (
    <div className="space-y-6">
      {/* Archetype & Patch Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#222630] pb-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 text-xs text-[#8D95A5]">
            <span>inmusic-software/mpc-plugin-builder-sdk</span>
            <span aria-hidden="true">/</span>
            <span>MPC OS 3.10.1+</span>
            <span aria-hidden="true">/</span>
            <span>{config.parameters.length} Parameters</span>
          </div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#F2F4F8] text-balance">
            {config.metadata.name}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Blueprint Switcher */}
          <div
            role="group"
            aria-label="Plugin blueprint archetype"
            className="flex items-center gap-1 rounded-md border border-[#262A34] bg-[#14161B] p-1"
          >
            {(Object.keys(ARCHETYPE_LABELS) as PluginArchetypeId[]).map((arch) => {
              const active = config.metadata.archetype === arch;
              return (
                <button
                  key={arch}
                  type="button"
                  onClick={() => onSwitchArchetype(arch)}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#262B36] text-[#F2F4F8]'
                      : 'text-[#8D95A5] hover:text-[#D5DAE3]'
                  }`}
                >
                  {ARCHETYPE_LABELS[arch].title}
                </button>
              );
            })}
          </div>

          {/* Factory Patch Selector */}
          <select
            aria-label="Load factory sound patch"
            value=""
            onChange={(e) => {
              if (e.target.value) onApplyPatch(e.target.value);
            }}
            className="rounded-md border border-[#262A34] bg-[#14161B] px-3 py-2 text-xs font-medium text-[#D5DAE3] focus:border-[#E12D39] focus:outline-none"
          >
            <option value="" disabled>
              Load Sound Patch...
            </option>
            {patchesForArchetype.map((patch) => (
              <option key={patch.id} value={patch.id}>
                {patch.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onResetDefaults}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#262A34] bg-[#14161B] px-3 py-2 text-xs font-medium text-[#D5DAE3] hover:bg-[#1C2029] transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Main Split: Left Metadata Sidebar + Right DSP Engine & Monitor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Manifest & Hardware Target Panel */}
        <aside className="lg:col-span-3 rounded-lg border border-[#242832] bg-[#14161B] p-4 space-y-4">
          <div className="flex items-center justify-between border-b border-[#222630] pb-3">
            <h2 className="text-sm font-semibold text-[#F2F4F8]">
              Plugin Manifest
            </h2>
            <span className="font-mono text-[11px] text-[#8D95A5]">
              plugin.json
            </span>
          </div>

          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-xs text-[#8D95A5]">Plugin Name</span>
              <input
                type="text"
                value={config.metadata.name}
                onChange={(e) => {
                  const name = e.target.value;
                  const slug =
                    name
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, '-')
                      .replace(/^-|-$/g, '') || 'custom-mpc-plugin';
                  onUpdateMetadata({ name, slug });
                }}
                className="w-full rounded border border-[#282D39] bg-[#0C0D10] px-2.5 py-1.5 text-xs text-[#F2F4F8] focus:border-[#E12D39] focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-xs text-[#8D95A5]">VST2 ID (4ch)</span>
                <input
                  type="text"
                  maxLength={4}
                  value={config.metadata.id}
                  onChange={(e) =>
                    onUpdateMetadata({ id: e.target.value.toUpperCase() })
                  }
                  className="w-full rounded border border-[#282D39] bg-[#0C0D10] px-2.5 py-1.5 font-mono text-xs text-[#F2F4F8] uppercase focus:border-[#E12D39] focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs text-[#8D95A5]">Version</span>
                <input
                  type="text"
                  value={config.metadata.version}
                  onChange={(e) => onUpdateMetadata({ version: e.target.value })}
                  className="w-full rounded border border-[#282D39] bg-[#0C0D10] px-2.5 py-1.5 font-mono text-xs text-[#F2F4F8] focus:border-[#E12D39] focus:outline-none"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs text-[#8D95A5]">Vendor / Developer</span>
              <input
                type="text"
                value={config.metadata.vendor}
                onChange={(e) => onUpdateMetadata({ vendor: e.target.value })}
                className="w-full rounded border border-[#282D39] bg-[#0C0D10] px-2.5 py-1.5 text-xs text-[#F2F4F8] focus:border-[#E12D39] focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs text-[#8D95A5]">Category</span>
              <input
                type="text"
                value={config.metadata.category}
                onChange={(e) => onUpdateMetadata({ category: e.target.value })}
                className="w-full rounded border border-[#282D39] bg-[#0C0D10] px-2.5 py-1.5 text-xs text-[#F2F4F8] focus:border-[#E12D39] focus:outline-none"
              />
            </label>

            {config.metadata.type !== 'effect' && (
              <label className="block space-y-1">
                <span className="text-xs text-[#8D95A5]">Max Polyphony</span>
                <input
                  type="number"
                  min={1}
                  max={32}
                  value={config.metadata.polyphony}
                  onChange={(e) =>
                    onUpdateMetadata({
                      polyphony: Math.min(32, Math.max(1, Number(e.target.value) || 8)),
                    })
                  }
                  className="w-full rounded border border-[#282D39] bg-[#0C0D10] px-2.5 py-1.5 font-mono text-xs text-[#F2F4F8] tabular-nums focus:border-[#E12D39] focus:outline-none"
                />
              </label>
            )}
          </div>

          <div className="pt-2 border-t border-[#222630] space-y-2">
            <span className="block text-xs font-medium text-[#D5DAE3]">
              Target Standalone Units
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {MPC_HARDWARE_MODELS.map((model) => {
                const checked = config.metadata.targetHardware.includes(model);
                return (
                  <button
                    key={model}
                    type="button"
                    onClick={() => handleToggleHardware(model)}
                    className={`rounded border px-2 py-1.5 text-left text-[11px] transition-colors truncate ${
                      checked
                        ? 'border-[#E12D39]/70 bg-[#E12D39]/12 text-[#F2F4F8]'
                        : 'border-[#242832] bg-[#101216] text-[#7D8596] hover:text-[#D5DAE3]'
                    }`}
                  >
                    {model}
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Right DSP Parameter Rack + Oscilloscope */}
        <div className="lg:col-span-9 space-y-5">
          {/* DSP Rack */}
          <div className="rounded-lg border border-[#242832] bg-[#14161B] p-4 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#222630] pb-3">
              <div className="flex items-center gap-2.5">
                <Sliders className="h-4 w-4 text-[#E12D39]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[#F2F4F8]">
                  DSP Signal Chain & Parameters
                </h2>
                <span className="text-xs text-[#8D95A5]">
                  Drag knobs vertically · Double-click to reset
                </span>
              </div>

              <button
                type="button"
                onClick={() => setShowAddParam((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#2A2F3B] bg-[#1A1D25] px-3 py-1.5 text-xs font-medium text-[#D5DAE3] hover:bg-[#222631] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Custom Parameter</span>
              </button>
            </div>

            {showAddParam && (
              <form
                onSubmit={handleCreateParam}
                className="grid grid-cols-1 sm:grid-cols-6 gap-3 rounded-md border border-[#2A2F3B] bg-[#0F1116] p-3.5 items-end"
              >
                <label className="sm:col-span-2 block space-y-1">
                  <span className="text-[11px] text-[#8D95A5]">Parameter Name</span>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Stereo Width"
                    value={newParamName}
                    onChange={(e) => setNewParamName(e.target.value)}
                    className="w-full rounded border border-[#282D39] bg-[#0C0D10] px-2.5 py-1.5 text-xs text-[#F2F4F8] focus:border-[#E12D39] focus:outline-none"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] text-[#8D95A5]">Group</span>
                  <select
                    value={newParamGroup}
                    onChange={(e) => setNewParamGroup(e.target.value as ParameterGroup)}
                    className="w-full rounded border border-[#282D39] bg-[#0C0D10] px-2 py-1.5 text-xs text-[#F2F4F8] focus:border-[#E12D39] focus:outline-none"
                  >
                    {GROUP_ORDER.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="grid grid-cols-2 gap-1.5">
                  <label className="block space-y-1">
                    <span className="text-[11px] text-[#8D95A5]">Min</span>
                    <input
                      type="number"
                      value={newParamMin}
                      onChange={(e) => setNewParamMin(Number(e.target.value))}
                      className="w-full rounded border border-[#282D39] bg-[#0C0D10] px-2 py-1.5 font-mono text-xs text-[#F2F4F8]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] text-[#8D95A5]">Max</span>
                    <input
                      type="number"
                      value={newParamMax}
                      onChange={(e) => setNewParamMax(Number(e.target.value))}
                      className="w-full rounded border border-[#282D39] bg-[#0C0D10] px-2 py-1.5 font-mono text-xs text-[#F2F4F8]"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <label className="block space-y-1">
                    <span className="text-[11px] text-[#8D95A5]">Unit</span>
                    <input
                      type="text"
                      value={newParamUnit}
                      onChange={(e) => setNewParamUnit(e.target.value)}
                      className="w-full rounded border border-[#282D39] bg-[#0C0D10] px-2 py-1.5 font-mono text-xs text-[#F2F4F8]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] text-[#8D95A5]">Curve</span>
                    <select
                      value={newParamCurve}
                      onChange={(e) => setNewParamCurve(e.target.value as ParameterCurve)}
                      className="w-full rounded border border-[#282D39] bg-[#0C0D10] px-1.5 py-1.5 text-xs text-[#F2F4F8]"
                    >
                      <option value="linear">Lin</option>
                      <option value="log">Log</option>
                    </select>
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="w-full rounded bg-[#E12D39] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#C9222D] transition-colors"
                  >
                    Add
                  </button>
                </div>
              </form>
            )}

            {/* Grouped DSP Controls */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {groupedParams.map(({ group, items }) => (
                <div
                  key={group}
                  className="rounded-md border border-[#222630] bg-[#101216] p-3.5"
                >
                  <div className="flex items-center justify-between mb-3 pb-2 border-b border-[#1D2029]">
                    <h3 className="text-xs font-semibold text-[#D5DAE3]">
                      {group}
                    </h3>
                    <span className="font-mono text-[11px] text-[#6E7687] tabular-nums">
                      {items.length} {items.length === 1 ? 'param' : 'params'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-start gap-4">
                    {items.map((param) => {
                      if (param.options && param.options.length > 0) {
                        const selectedIdx = Math.round(param.value);
                        return (
                          <div
                            key={param.id}
                            className="flex flex-col gap-1.5 min-w-[140px] flex-1"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-medium text-[#D5DAE3]">
                                {param.name}
                              </span>
                              {getQLinkTag(param.id) && (
                                <span className="font-mono text-[10px] text-[#E12D39]/90">
                                  {getQLinkTag(param.id)}
                                </span>
                              )}
                            </div>
                            <div className="grid grid-cols-2 gap-1 rounded bg-[#161920] p-1 border border-[#242832]">
                              {param.options.map((opt, idx) => (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => onParamChange(param.id, idx)}
                                  className={`rounded px-2 py-1 text-[11px] font-medium transition-colors truncate ${
                                    selectedIdx === idx
                                      ? 'bg-[#E12D39] text-white'
                                      : 'text-[#8D95A5] hover:text-[#F2F4F8]'
                                  }`}
                                >
                                  {opt}
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      }

                      const isBuiltIn = [
                        'osc_wave', 'osc_detune', 'sub_level', 'osc_tune',
                        'filter_cutoff', 'filter_res', 'filter_env', 'drive',
                        'amp_attack', 'amp_decay', 'amp_sustain', 'amp_release',
                        'delay_time', 'delay_feedback', 'delay_mix', 'master_gain',
                        'tape_time', 'tape_feedback', 'wow_rate', 'wow_depth',
                        'tone_lowpass', 'tone_highpass', 'saturation', 'crunch',
                        'stereo_spread', 'dry_wet', 'output_trim', 'bypass',
                        'drum_tune', 'drum_decay', 'fm_snap', 'drum_tone',
                        'punch_drive', 'sub_boom', 'echo_send',
                      ].includes(param.id);

                      return (
                        <div key={param.id} className="relative group">
                          <RotaryKnob
                            label={param.name}
                            value={param.value}
                            min={param.min}
                            max={param.max}
                            defaultValue={param.defaultValue}
                            unit={param.unit}
                            curve={param.curve}
                            step={param.step}
                            accentColor={config.uiTheme.accent}
                            qlinkTag={getQLinkTag(param.id)}
                            onChange={(val) => onParamChange(param.id, val)}
                          />
                          {!isBuiltIn && (
                            <button
                              type="button"
                              onClick={() => onRemoveParameter(param.id)}
                              title="Remove custom parameter"
                              className="absolute -top-1 -right-1 hidden group-hover:flex h-4 w-4 items-center justify-center rounded-full bg-[#262B36] text-[10px] text-[#D5DAE3] hover:bg-[#E12D39] hover:text-white"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Live Oscilloscope + Spectrum */}
          <OscilloscopeAnalyzer accentColor={config.uiTheme.accent} />
        </div>
      </div>

      {/* Hardware Pad & Q-Link Audition Deck */}
      <MpcHardwareDeck
        config={config}
        activeBank={activeBank}
        onSelectBank={onSelectBank}
        onParamChange={onParamChange}
      />
    </div>
  );
};
