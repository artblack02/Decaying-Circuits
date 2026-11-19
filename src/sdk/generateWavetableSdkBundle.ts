import JSZip from 'jszip';
import { WAVEFORM_SAMPLES } from '../data/wavetableTools';
import {
  QLinkBank,
  QLinkSlotMapping,
  SynthMacroParams,
} from '../types/wavetable';

export const MPC_HARDWARE_MODELS = [
  'MPC Live II',
  'MPC Live III',
  'MPC One+',
  'MPC X SE',
  'MPC XL',
  'MPC Key 37',
  'MPC Key 61',
  'Akai Force',
];

export interface MpcParameterOption {
  id: string;
  name: string;
  shortName: string;
  min: number;
  max: number;
  defaultVal: number;
  unit: string;
  curve: 'linear' | 'log';
}

export const MPC_PLUGIN_PARAMETERS: MpcParameterOption[] = [
  { id: 'frame_scan', name: 'Frame Scan', shortName: 'FRAME', min: 0, max: 63, defaultVal: 0, unit: '', curve: 'linear' },
  { id: 'filter_cutoff', name: 'Filter Cutoff', shortName: 'CUTOFF', min: 80, max: 18000, defaultVal: 12000, unit: 'Hz', curve: 'log' },
  { id: 'filter_res', name: 'Resonance', shortName: 'RESO', min: 0.5, max: 14, defaultVal: 2.2, unit: 'Q', curve: 'linear' },
  { id: 'drive', name: 'Analog Drive', shortName: 'DRIVE', min: 0, max: 100, defaultVal: 14, unit: '%', curve: 'linear' },
  { id: 'sub_level', name: 'Sub Osc Level', shortName: 'SUB OSC', min: 0, max: 100, defaultVal: 30, unit: '%', curve: 'linear' },
  { id: 'unison_detune', name: 'Unison Detune', shortName: 'DETUNE', min: 0, max: 50, defaultVal: 12, unit: 'ct', curve: 'linear' },
  { id: 'amp_attack', name: 'Amp Attack', shortName: 'ATTACK', min: 2, max: 800, defaultVal: 12, unit: 'ms', curve: 'log' },
  { id: 'amp_decay', name: 'Amp Decay', shortName: 'DECAY', min: 20, max: 2000, defaultVal: 320, unit: 'ms', curve: 'log' },
  { id: 'amp_sustain', name: 'Amp Sustain', shortName: 'SUSTAIN', min: 0, max: 100, defaultVal: 72, unit: '%', curve: 'linear' },
  { id: 'amp_release', name: 'Amp Release', shortName: 'RELEASE', min: 20, max: 2000, defaultVal: 280, unit: 'ms', curve: 'log' },
  { id: 'chorus_mix', name: 'Stereo Chorus', shortName: 'CHORUS', min: 0, max: 100, defaultVal: 22, unit: '%', curve: 'linear' },
  { id: 'master_gain', name: 'Output Gain', shortName: 'OUTPUT', min: -24, max: 6, defaultVal: -3, unit: 'dB', curve: 'linear' },
];

export const DEFAULT_QLINK_MAPPINGS: QLinkSlotMapping[] = [
  { bank: 'A', slot: 0, parameterId: 'frame_scan' },
  { bank: 'A', slot: 1, parameterId: 'filter_cutoff' },
  { bank: 'A', slot: 2, parameterId: 'filter_res' },
  { bank: 'A', slot: 3, parameterId: 'drive' },
  { bank: 'B', slot: 0, parameterId: 'sub_level' },
  { bank: 'B', slot: 1, parameterId: 'unison_detune' },
  { bank: 'B', slot: 2, parameterId: 'chorus_mix' },
  { bank: 'B', slot: 3, parameterId: 'master_gain' },
  { bank: 'C', slot: 0, parameterId: 'amp_attack' },
  { bank: 'C', slot: 1, parameterId: 'amp_decay' },
  { bank: 'C', slot: 2, parameterId: 'amp_sustain' },
  { bank: 'C', slot: 3, parameterId: 'amp_release' },
];

export interface WavetableSdkConfig {
  pluginName: string;
  pluginId: string;
  vendor: string;
  version: string;
  polyphony: number;
  targetHardware: string[];
  qlinks: QLinkSlotMapping[];
  activeToolName: string;
  activeFrameIndex: number;
  frames: Float32Array[];
  macros: SynthMacroParams;
}

export interface GeneratedWavetableFile {
  path: string;
  language: 'json' | 'cmake' | 'cpp' | 'markdown' | 'shell';
  content: string;
}

function toSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'mpc-wavetable-synth'
  );
}

function toClassName(name: string): string {
  return (
    name
      .replace(/[^a-zA-Z0-9]+/g, ' ')
      .trim()
      .split(/\s+/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join('') || 'MpcWavetable'
  );
}

function frameHasSignal(frame: Float32Array): boolean {
  for (let i = 0; i < frame.length; i += 8) {
    if (Math.abs(frame[i]) > 0.001) return true;
  }
  return false;
}

export function generateWavetableSdkFiles(
  cfg: WavetableSdkConfig
): GeneratedWavetableFile[] {
  const slug = toSlug(cfg.pluginName);
  const cmakeTarget = slug.replace(/-/g, '_');
  const baseClass = toClassName(cfg.pluginName);
  const className = `${baseClass}Processor`;
  const editorClass = `${baseClass}Editor`;
  const uniqueId = cfg.pluginId.padEnd(4, 'X').slice(0, 4).toUpperCase();

  // Gather active frames (always include activeFrameIndex + all non-empty frames)
  const nonEmptyIndices: number[] = [];
  cfg.frames.forEach((frame, idx) => {
    if (idx === cfg.activeFrameIndex || frameHasSignal(frame)) {
      nonEmptyIndices.push(idx);
    }
  });
  if (nonEmptyIndices.length === 0) nonEmptyIndices.push(0);

  // 1. src/WavetableData.h
  const frameArraysCpp = nonEmptyIndices
    .map((frameIdx) => {
      const buf = cfg.frames[frameIdx];
      const rows: string[] = [];
      for (let i = 0; i < WAVEFORM_SAMPLES; i += 8) {
        const chunk = Array.from(buf.slice(i, i + 8))
          .map((v) => `${v.toFixed(5)}f`)
          .join(', ');
        rows.push(`    ${chunk}`);
      }
      return `  // Sculpted Frame ${frameIdx + 1}\n  {\n${rows.join(',\n')}\n  }`;
    })
    .join(',\n');

  const wavetableHeader = `#pragma once
#include <array>

namespace mpc::wavetable {

static constexpr int kTableSize = ${WAVEFORM_SAMPLES};
static constexpr int kNumFrames = ${nonEmptyIndices.length};

// Sculpted in MPC Plugin Studio (last active tool: ${cfg.activeToolName})
alignas(16) static constexpr std::array<std::array<float, kTableSize>, kNumFrames> kSculptedFrames = {{
${frameArraysCpp}
}};

} // namespace mpc::wavetable
`;

  // 2. plugin.json
  const pluginJson = JSON.stringify(
    {
      schemaVersion: '1.0',
      sdk: 'inmusic-software/mpc-plugin-builder-sdk',
      targetOs: 'MPC OS 3.10.1+',
      plugin: {
        uniqueId,
        name: cfg.pluginName,
        vendor: cfg.vendor,
        version: cfg.version,
        type: 'instrument',
        category: 'Wavetable Synthesizer',
        description: `Custom 2048-sample sculpted wavetable synthesizer (${nonEmptyIndices.length} active frames, ${cfg.polyphony}-voice polyphony) built for Akai MPC standalone hardware.`,
        isSynth: true,
        polyphony: cfg.polyphony,
        audioIo: { inputs: 0, outputs: 2 },
        targetArchitectures: ['aarch64-linux-gnu', 'x86_64-linux-gnu'],
        supportedHardware: cfg.targetHardware,
      },
      presets: [
        {
          name: 'Default Sculpt',
          values: {
            frame_scan: 0,
            filter_cutoff: cfg.macros.cutoff,
            filter_res: cfg.macros.resonance,
            drive: cfg.macros.drive,
            sub_level: cfg.macros.subLevel,
            unison_detune: cfg.macros.detune,
            amp_attack: cfg.macros.attackMs,
            amp_decay: cfg.macros.decayMs,
            amp_sustain: cfg.macros.sustainPct,
            amp_release: cfg.macros.releaseMs,
            chorus_mix: cfg.macros.chorusMix,
            master_gain: cfg.macros.masterGainDb,
          },
        },
        {
          name: 'MPC Sub Lead',
          values: {
            frame_scan: 0,
            filter_cutoff: 1850,
            filter_res: 4.5,
            drive: 34,
            sub_level: 65,
            unison_detune: 18,
            amp_attack: 6,
            amp_decay: 420,
            amp_sustain: 55,
            amp_release: 180,
            chorus_mix: 26,
            master_gain: -2,
          },
        },
        {
          name: 'Glass Prism Pad',
          values: {
            frame_scan: Math.max(0, nonEmptyIndices.length - 1),
            filter_cutoff: 13500,
            filter_res: 2.0,
            drive: 10,
            sub_level: 20,
            unison_detune: 28,
            amp_attack: 220,
            amp_decay: 900,
            amp_sustain: 82,
            amp_release: 740,
            chorus_mix: 58,
            master_gain: -3,
          },
        },
      ],
      parameters: MPC_PLUGIN_PARAMETERS.map((p, idx) => ({
        index: idx,
        id: p.id,
        name: p.name,
        shortName: p.shortName,
        min: p.id === 'frame_scan' ? 0 : p.min,
        max: p.id === 'frame_scan' ? Math.max(1, nonEmptyIndices.length - 1) : p.max,
        default: p.defaultVal,
        unit: p.unit,
        curve: p.curve,
      })),
    },
    null,
    2
  );

  // 3. layout.json
  const banks: QLinkBank[] = ['A', 'B', 'C'];
  const qlinkObj: Record<
    string,
    Array<{ slot: number; parameterId: string; label: string }>
  > = {};
  for (const b of banks) {
    qlinkObj[`bank${b}`] = [0, 1, 2, 3].map((slot) => {
      const mapping = cfg.qlinks.find((q) => q.bank === b && q.slot === slot);
      const paramId = mapping?.parameterId ?? 'frame_scan';
      const paramMeta = MPC_PLUGIN_PARAMETERS.find((p) => p.id === paramId);
      return {
        slot,
        parameterId: paramId,
        label: paramMeta?.shortName ?? 'PARAM',
      };
    });
  }

  const layoutJson = JSON.stringify(
    {
      schemaVersion: '1.0',
      display: { width: 1280, height: 800, gridColumns: 12, gridRows: 6 },
      theme: {
        background: '#07080A',
        panelSurface: '#0E1117',
        accentColor: '#00F0FF',
        headerTitle: cfg.pluginName.toUpperCase(),
      },
      qlinks: qlinkObj,
      pages: [
        {
          page: 1,
          title: 'Oscillator & Filter',
          widgets: [
            { id: 'w_table', type: 'waveform', label: 'Sculpted Table', parameterId: 'frame_scan', bounds: { col: 0, row: 0, colSpan: 8, rowSpan: 4 }, accentColor: '#00F0FF' },
            { id: 'w_cutoff', type: 'knob', label: 'Cutoff', parameterId: 'filter_cutoff', bounds: { col: 8, row: 0, colSpan: 2, rowSpan: 2 }, accentColor: '#00F0FF' },
            { id: 'w_reso', type: 'knob', label: 'Resonance', parameterId: 'filter_res', bounds: { col: 10, row: 0, colSpan: 2, rowSpan: 2 }, accentColor: '#00F0FF' },
            { id: 'w_drive', type: 'knob', label: 'Drive', parameterId: 'drive', bounds: { col: 8, row: 2, colSpan: 2, rowSpan: 2 }, accentColor: '#F59E0B' },
            { id: 'w_out', type: 'fader', label: 'Output', parameterId: 'master_gain', bounds: { col: 10, row: 2, colSpan: 2, rowSpan: 4 }, accentColor: '#00F0FF' },
            { id: 'w_sub', type: 'knob', label: 'Sub Osc', parameterId: 'sub_level', bounds: { col: 0, row: 4, colSpan: 2, rowSpan: 2 }, accentColor: '#D946EF' },
            { id: 'w_detune', type: 'knob', label: 'Detune', parameterId: 'unison_detune', bounds: { col: 2, row: 4, colSpan: 2, rowSpan: 2 }, accentColor: '#D946EF' },
            { id: 'w_chorus', type: 'knob', label: 'Chorus', parameterId: 'chorus_mix', bounds: { col: 4, row: 4, colSpan: 2, rowSpan: 2 }, accentColor: '#818CF8' },
          ],
        },
        {
          page: 2,
          title: 'Amp Envelope (ADSR)',
          widgets: [
            { id: 'w_atk', type: 'fader', label: 'Attack', parameterId: 'amp_attack', bounds: { col: 0, row: 0, colSpan: 3, rowSpan: 6 }, accentColor: '#00F0FF' },
            { id: 'w_dec', type: 'fader', label: 'Decay', parameterId: 'amp_decay', bounds: { col: 3, row: 0, colSpan: 3, rowSpan: 6 }, accentColor: '#00F0FF' },
            { id: 'w_sus', type: 'fader', label: 'Sustain', parameterId: 'amp_sustain', bounds: { col: 6, row: 0, colSpan: 3, rowSpan: 6 }, accentColor: '#00F0FF' },
            { id: 'w_rel', type: 'fader', label: 'Release', parameterId: 'amp_release', bounds: { col: 9, row: 0, colSpan: 3, rowSpan: 6 }, accentColor: '#00F0FF' },
          ],
        },
      ],
    },
    null,
    2
  );

  // 4. src/PluginProcessor.h
  const processorH = `#pragma once
#include "WavetableData.h"
#include <array>
#include <atomic>
#include <string>

namespace mpc::wavetable {

enum ParamIndex : int {
    kFrameScan = 0,
    kFilterCutoff,
    kFilterRes,
    kDrive,
    kSubLevel,
    kUnisonDetune,
    kAmpAttack,
    kAmpDecay,
    kAmpSustain,
    kAmpRelease,
    kChorusMix,
    kMasterGain,
    kNumParams
};

class ${className} {
public:
    ${className}();
    ~${className}() = default;

    void prepareToPlay(double sampleRate, int maxBlockSize);
    void reset();

    void setParameter(int index, float normalizedValue);
    float getParameter(int index) const;
    std::string getParameterDisplay(int index) const;

    void handleMidiNoteOn(int channel, int note, float velocity);
    void handleMidiNoteOff(int channel, int note);
    void handlePitchBend(float normalizedBend);

    // Real-time audio-thread safe (zero allocations, lock-free)
    void processReplacing(float** inputs, float** outputs, int sampleFrames);

private:
    double sampleRate_ = 44100.0;
    std::array<std::atomic<float>, kNumParams> params_{};
    std::array<float, kNumParams> smoothed_{};
    std::atomic<float> pitchBendSemitones_{0.0f};

    struct Voice {
        bool active = false;
        int midiNote = 60;
        float velocity = 0.0f;
        float phaseA = 0.0f;
        float phaseB = 0.0f;
        float subPhase = 0.0f;
        float envLevel = 0.0f;
        int envStage = 0; // 0=idle, 1=attack, 2=decay, 3=sustain, 4=release
        // 2-pole State Variable Filter state
        float svfIc1eq = 0.0f;
        float svfIc2eq = 0.0f;
        uint32_t age = 0;
    };

    static constexpr int kMaxVoices = ${Math.max(1, Math.min(16, cfg.polyphony))};
    std::array<Voice, kMaxVoices> voices_{};
    uint32_t voiceCounter_ = 0;

    // Pre-allocated stereo chorus delay buffer (no heap alloc in audio loop)
    static constexpr int kChorusBufferSize = 4096;
    std::array<float, kChorusBufferSize> chorusBufL_{};
    std::array<float, kChorusBufferSize> chorusBufR_{};
    int chorusWritePos_ = 0;
    float chorusLfoPhase_ = 0.0f;
};

} // namespace mpc::wavetable
`;

  // 5. src/PluginProcessor.cpp
  const normCutoff = Math.log(cfg.macros.cutoff / 80) / Math.log(18000 / 80);
  const normRes = (cfg.macros.resonance - 0.5) / (14 - 0.5);
  const normAtk = Math.log(cfg.macros.attackMs / 2) / Math.log(800 / 2);
  const normDec = Math.log(cfg.macros.decayMs / 20) / Math.log(2000 / 20);
  const normRel = Math.log(cfg.macros.releaseMs / 20) / Math.log(2000 / 20);
  const normGain = (cfg.macros.masterGainDb - -24) / (6 - -24);

  const processorCpp = `#include "PluginProcessor.h"
#include <algorithm>
#include <cmath>
#include <cstdio>

namespace mpc::wavetable {

static constexpr float kTwoPi = 6.28318530718f;
static constexpr float kPi = 3.14159265359f;

${className}::${className}() {
    params_[kFrameScan].store(0.0f);
    params_[kFilterCutoff].store(${Math.max(0, Math.min(1, normCutoff)).toFixed(4)}f);
    params_[kFilterRes].store(${Math.max(0, Math.min(1, normRes)).toFixed(4)}f);
    params_[kDrive].store(${(cfg.macros.drive / 100).toFixed(4)}f);
    params_[kSubLevel].store(${(cfg.macros.subLevel / 100).toFixed(4)}f);
    params_[kUnisonDetune].store(${(cfg.macros.detune / 50).toFixed(4)}f);
    params_[kAmpAttack].store(${Math.max(0, Math.min(1, normAtk)).toFixed(4)}f);
    params_[kAmpDecay].store(${Math.max(0, Math.min(1, normDec)).toFixed(4)}f);
    params_[kAmpSustain].store(${(cfg.macros.sustainPct / 100).toFixed(4)}f);
    params_[kAmpRelease].store(${Math.max(0, Math.min(1, normRel)).toFixed(4)}f);
    params_[kChorusMix].store(${(cfg.macros.chorusMix / 100).toFixed(4)}f);
    params_[kMasterGain].store(${Math.max(0, Math.min(1, normGain)).toFixed(4)}f);

    for (int i = 0; i < kNumParams; ++i) {
        smoothed_[i] = params_[i].load(std::memory_order_relaxed);
    }
}

void ${className}::prepareToPlay(double sampleRate, int /*maxBlockSize*/) {
    sampleRate_ = sampleRate > 0.0 ? sampleRate : 44100.0;
    reset();
}

void ${className}::reset() {
    chorusBufL_.fill(0.0f);
    chorusBufR_.fill(0.0f);
    chorusWritePos_ = 0;
    chorusLfoPhase_ = 0.0f;
    for (auto& v : voices_) {
        v.active = false;
        v.envLevel = 0.0f;
        v.envStage = 0;
        v.svfIc1eq = 0.0f;
        v.svfIc2eq = 0.0f;
    }
}

void ${className}::setParameter(int index, float normalizedValue) {
    if (index >= 0 && index < kNumParams) {
        params_[index].store(std::clamp(normalizedValue, 0.0f, 1.0f), std::memory_order_relaxed);
    }
}

float ${className}::getParameter(int index) const {
    if (index < 0 || index >= kNumParams) return 0.0f;
    return params_[index].load(std::memory_order_relaxed);
}

std::string ${className}::getParameterDisplay(int index) const {
    const float n = getParameter(index);
    char buf[48];
    switch (index) {
        case kFrameScan:
            std::snprintf(buf, sizeof(buf), "F %d/%d", 1 + static_cast<int>(n * std::max(0, kNumFrames - 1)), kNumFrames);
            break;
        case kFilterCutoff:
            std::snprintf(buf, sizeof(buf), "%.0f Hz", 80.0f * std::pow(225.0f, n));
            break;
        case kFilterRes:
            std::snprintf(buf, sizeof(buf), "%.1f Q", 0.5f + n * 13.5f);
            break;
        case kMasterGain:
            std::snprintf(buf, sizeof(buf), "%.1f dB", -24.0f + n * 30.0f);
            break;
        default:
            std::snprintf(buf, sizeof(buf), "%.0f %%", n * 100.0f);
            break;
    }
    return std::string(buf);
}

void ${className}::handleMidiNoteOn(int /*channel*/, int note, float velocity) {
    Voice* target = nullptr;
    for (auto& v : voices_) {
        if (!v.active) {
            target = &v;
            break;
        }
    }
    if (!target) {
        // Steal oldest voice
        target = &voices_[0];
        for (auto& v : voices_) {
            if (v.age < target->age) target = &v;
        }
    }
    target->active = true;
    target->midiNote = note;
    target->velocity = std::clamp(velocity, 0.05f, 1.0f);
    target->phaseA = 0.0f;
    target->phaseB = 0.25f;
    target->subPhase = 0.0f;
    target->envLevel = 0.0f;
    target->envStage = 1;
    target->svfIc1eq = 0.0f;
    target->svfIc2eq = 0.0f;
    target->age = ++voiceCounter_;
}

void ${className}::handleMidiNoteOff(int /*channel*/, int note) {
    for (auto& v : voices_) {
        if (v.active && v.midiNote == note) {
            v.envStage = 4;
        }
    }
}

void ${className}::handlePitchBend(float normalizedBend) {
    pitchBendSemitones_.store(std::clamp(normalizedBend, -1.0f, 1.0f) * 2.0f, std::memory_order_relaxed);
}

void ${className}::processReplacing(float** /*inputs*/, float** outputs, int sampleFrames) {
    if (!outputs || !outputs[0] || !outputs[1] || sampleFrames <= 0) return;

    const float sr = static_cast<float>(sampleRate_);
    for (int i = 0; i < kNumParams; ++i) {
        const float target = params_[i].load(std::memory_order_relaxed);
        smoothed_[i] += 0.12f * (target - smoothed_[i]);
    }

    const float framePos = smoothed_[kFrameScan] * static_cast<float>(std::max(0, kNumFrames - 1));
    const int f0 = std::min(kNumFrames - 1, static_cast<int>(framePos));
    const int f1 = std::min(kNumFrames - 1, f0 + 1);
    const float fMix = framePos - static_cast<float>(f0);

    const float cutoffHz = std::clamp(80.0f * std::pow(225.0f, smoothed_[kFilterCutoff]), 60.0f, sr * 0.45f);
    const float resQ = 0.5f + smoothed_[kFilterRes] * 13.5f;
    const float driveAmt = 1.0f + smoothed_[kDrive] * 6.5f;
    const float subAmt = smoothed_[kSubLevel] * 0.55f;
    const float detuneRatio = std::pow(2.0f, (smoothed_[kUnisonDetune] * 0.50f) / 12.0f);

    const float atkSec = 0.002f * std::pow(400.0f, smoothed_[kAmpAttack]);
    const float decSec = 0.020f * std::pow(100.0f, smoothed_[kAmpDecay]);
    const float susLvl = std::clamp(smoothed_[kAmpSustain], 0.01f, 1.0f);
    const float relSec = 0.020f * std::pow(100.0f, smoothed_[kAmpRelease]);

    const float atkStep = 1.0f / std::max(1.0f, atkSec * sr);
    const float decCoeff = std::exp(-4.6f / std::max(1.0f, decSec * sr));
    const float relCoeff = std::exp(-6.9f / std::max(1.0f, relSec * sr));

    // Cytomic SVF coefficients
    const float g = std::tan(kPi * cutoffHz / sr);
    const float k = 1.0f / resQ;
    const float a1 = 1.0f / (1.0f + g * (g + k));
    const float a2 = g * a1;
    const float a3 = g * a2;

    const float chorusMix = smoothed_[kChorusMix] * 0.55f;
    const float outGain = std::pow(10.0f, (-24.0f + smoothed_[kMasterGain] * 30.0f) / 20.0f);
    const float bendSemi = pitchBendSemitones_.load(std::memory_order_relaxed);

    for (int i = 0; i < sampleFrames; ++i) {
        float monoSum = 0.0f;

        for (auto& v : voices_) {
            if (!v.active) continue;

            const float freq = 440.0f * std::pow(2.0f, (static_cast<float>(v.midiNote) + bendSemi - 69.0f) / 12.0f);
            const float incA = (freq / detuneRatio) / sr;
            const float incB = (freq * detuneRatio) / sr;
            const float incSub = (freq * 0.5f) / sr;

            v.phaseA += incA;
            v.phaseB += incB;
            v.subPhase += incSub;
            if (v.phaseA >= 1.0f) v.phaseA -= 1.0f;
            if (v.phaseB >= 1.0f) v.phaseB -= 1.0f;
            if (v.subPhase >= 1.0f) v.subPhase -= 1.0f;

            auto readTable = [&](float ph) -> float {
                const float idxF = ph * static_cast<float>(kTableSize);
                const int i0 = static_cast<int>(idxF) % kTableSize;
                const int i1 = (i0 + 1) % kTableSize;
                const float frac = idxF - std::floor(idxF);
                const float s0 = kSculptedFrames[f0][i0] + frac * (kSculptedFrames[f0][i1] - kSculptedFrames[f0][i0]);
                const float s1 = kSculptedFrames[f1][i0] + frac * (kSculptedFrames[f1][i1] - kSculptedFrames[f1][i0]);
                return s0 + fMix * (s1 - s0);
            };

            const float osc = 0.5f * (readTable(v.phaseA) + readTable(v.phaseB));
            const float sub = std::sin(v.subPhase * kTwoPi) * subAmt;

            // ADSR state machine
            if (v.envStage == 1) {
                v.envLevel += atkStep;
                if (v.envLevel >= 1.0f) { v.envLevel = 1.0f; v.envStage = 2; }
            } else if (v.envStage == 2) {
                v.envLevel = susLvl + (v.envLevel - susLvl) * decCoeff;
                if (std::abs(v.envLevel - susLvl) < 0.001f) { v.envLevel = susLvl; v.envStage = 3; }
            } else if (v.envStage == 4) {
                v.envLevel *= relCoeff;
                if (v.envLevel < 0.0004f) { v.envLevel = 0.0f; v.active = false; }
            }

            const float voiceRaw = (osc + sub) * v.envLevel * v.velocity * 0.45f;

            // 2-pole SVF lowpass
            const float v3 = voiceRaw - v.svfIc2eq;
            const float v1 = a1 * v.svfIc1eq + a2 * v3;
            const float v2 = v.svfIc2eq + a2 * v.svfIc1eq + a3 * v3;
            v.svfIc1eq = 2.0f * v1 - v.svfIc1eq;
            v.svfIc2eq = 2.0f * v2 - v.svfIc2eq;

            monoSum += std::tanh(v2 * driveAmt) / std::tanh(driveAmt);
        }

        // Stereo chorus delay modulation
        chorusLfoPhase_ += 0.55f / sr;
        if (chorusLfoPhase_ >= 1.0f) chorusLfoPhase_ -= 1.0f;
        const float lfo = std::sin(chorusLfoPhase_ * kTwoPi);

        chorusBufL_[chorusWritePos_] = monoSum;
        chorusBufR_[chorusWritePos_] = monoSum;

        auto readChorus = [&](const std::array<float, kChorusBufferSize>& buf, float delaySamples) -> float {
            float pos = static_cast<float>(chorusWritePos_) - delaySamples;
            while (pos < 0.0f) pos += static_cast<float>(kChorusBufferSize);
            const int i0 = static_cast<int>(pos) % kChorusBufferSize;
            const int i1 = (i0 + 1) % kChorusBufferSize;
            const float frac = pos - std::floor(pos);
            return buf[i0] + frac * (buf[i1] - buf[i0]);
        };

        const float wetL = readChorus(chorusBufL_, (0.014f + 0.004f * lfo) * sr);
        const float wetR = readChorus(chorusBufR_, (0.019f - 0.004f * lfo) * sr);
        chorusWritePos_ = (chorusWritePos_ + 1) % kChorusBufferSize;

        outputs[0][i] = (monoSum * (1.0f - chorusMix * 0.35f) + wetL * chorusMix) * outGain;
        outputs[1][i] = (monoSum * (1.0f - chorusMix * 0.35f) + wetR * chorusMix) * outGain;
    }
}

} // namespace mpc::wavetable
`;

  // 6. src/PluginEditor.h & src/PluginEditor.cpp
  const editorH = `#pragma once
#include "PluginProcessor.h"
#include <string>

namespace mpc::wavetable {

class ${editorClass} {
public:
    explicit ${editorClass}(${className}& processor);
    ~${editorClass}() = default;

    bool loadLayoutJson(const std::string& jsonPath);
    void onTouchWidgetChanged(const std::string& parameterId, float normalizedValue);
    void onQLinkRotated(int bankIndex, int knobSlot, float normalizedDelta);

private:
    ${className}& processor_;
    std::string layoutPath_ = "layout.json";
};

} // namespace mpc::wavetable
`;

  const paramIdLookup = MPC_PLUGIN_PARAMETERS.map((p, idx) => {
    const enumNames = [
      'kFrameScan',
      'kFilterCutoff',
      'kFilterRes',
      'kDrive',
      'kSubLevel',
      'kUnisonDetune',
      'kAmpAttack',
      'kAmpDecay',
      'kAmpSustain',
      'kAmpRelease',
      'kChorusMix',
      'kMasterGain',
    ];
    return `    if (parameterId == "${p.id}") return ${enumNames[idx]};`;
  }).join('\n');

  const qlinkLookup = cfg.qlinks
    .map((q) => {
      const bankIdx = ['A', 'B', 'C'].indexOf(q.bank);
      return `    if (bankIndex == ${bankIdx} && knobSlot == ${q.slot}) return resolveParam("${q.parameterId}");`;
    })
    .join('\n');

  const editorCpp = `#include "PluginEditor.h"
#include <algorithm>

namespace mpc::wavetable {

static int resolveParam(const std::string& parameterId) {
${paramIdLookup}
    return -1;
}

static int resolveQLinkParam(int bankIndex, int knobSlot) {
${qlinkLookup}
    return -1;
}

${editorClass}::${editorClass}(${className}& processor)
    : processor_(processor) {}

bool ${editorClass}::loadLayoutJson(const std::string& jsonPath) {
    layoutPath_ = jsonPath;
    return !layoutPath_.empty();
}

void ${editorClass}::onTouchWidgetChanged(const std::string& parameterId, float normalizedValue) {
    const int idx = resolveParam(parameterId);
    if (idx >= 0) {
        processor_.setParameter(idx, std::clamp(normalizedValue, 0.0f, 1.0f));
    }
}

void ${editorClass}::onQLinkRotated(int bankIndex, int knobSlot, float normalizedDelta) {
    const int idx = resolveQLinkParam(bankIndex, knobSlot);
    if (idx >= 0) {
        const float cur = processor_.getParameter(idx);
        processor_.setParameter(idx, std::clamp(cur + normalizedDelta, 0.0f, 1.0f));
    }
}

} // namespace mpc::wavetable
`;

  // 7. CMakeLists.txt
  const cmakeLists = `cmake_minimum_required(VERSION 3.20)
project(${cmakeTarget} VERSION ${cfg.version} LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_POSITION_INDEPENDENT_CODE ON)

if(NOT DEFINED MPC_SDK_ROOT)
  set(MPC_SDK_ROOT "\${CMAKE_CURRENT_SOURCE_DIR}/../..")
endif()

include(\${MPC_SDK_ROOT}/cmake/MpcPluginHelpers.cmake OPTIONAL)

add_library(${cmakeTarget} SHARED
  src/PluginProcessor.cpp
  src/PluginEditor.cpp
)

target_include_directories(${cmakeTarget}
  PRIVATE
    \${CMAKE_CURRENT_SOURCE_DIR}/src
    \${MPC_SDK_ROOT}/include
)

target_compile_definitions(${cmakeTarget}
  PRIVATE
    MPC_PLUGIN_ID="${uniqueId}"
    MPC_PLUGIN_NAME="${cfg.pluginName}"
    MPC_PLUGIN_VENDOR="${cfg.vendor}"
    MPC_IS_SYNTH=1
)

set_target_properties(${cmakeTarget} PROPERTIES
  PREFIX ""
  OUTPUT_NAME "${slug}"
  SUFFIX ".so"
)

add_custom_command(TARGET ${cmakeTarget} POST_BUILD
  COMMAND \${CMAKE_COMMAND} -E copy_if_different
    \${CMAKE_CURRENT_SOURCE_DIR}/plugin.json
    $<TARGET_FILE_DIR:${cmakeTarget}>/plugin.json
  COMMAND \${CMAKE_COMMAND} -E copy_if_different
    \${CMAKE_CURRENT_SOURCE_DIR}/layout.json
    $<TARGET_FILE_DIR:${cmakeTarget}>/layout.json
)
`;

  // 8. build-mpc.sh
  const buildScript = `#!/usr/bin/env bash
set -euo pipefail

# Cross-compile ${cfg.pluginName} for Akai MPC standalone hardware (aarch64)
# Run from the root of your cloned inmusic-software/mpc-plugin-builder-sdk repository.

PLUGIN_SLUG="${slug}"
PLUGIN_DISPLAY_NAME="${cfg.pluginName}"
BUILD_DIR="build-arm-\${PLUGIN_SLUG}"
OUT_DIR="dist/VST2 Plugins/\${PLUGIN_DISPLAY_NAME}"

cmake -B "\${BUILD_DIR}" -S "plugins/\${PLUGIN_SLUG}" \\
  -DCMAKE_BUILD_TYPE=Release \\
  -DCMAKE_TOOLCHAIN_FILE=cmake/aarch64-toolchain.cmake \\
  -DMPC_SDK_ROOT="$(pwd)"

cmake --build "\${BUILD_DIR}" --config Release -j"$(nproc 2>/dev/null || sysctl -n hw.ncpu || echo 4)"

mkdir -p "\${OUT_DIR}"
cp "\${BUILD_DIR}/\${PLUGIN_SLUG}.so" "\${OUT_DIR}/"
cp "plugins/\${PLUGIN_SLUG}/plugin.json" "\${OUT_DIR}/"
cp "plugins/\${PLUGIN_SLUG}/layout.json" "\${OUT_DIR}/"

echo ""
echo "Ready for MPC standalone hardware:"
echo "  Copy '\${OUT_DIR}' into 'VST2 Plugins/' on your SD card, USB drive, or MPC SSD."
`;

  // 9. CLAUDE.md
  const claudeMd = `# ${cfg.pluginName} — MPC Plugin Builder SDK Guide

Generated for **inmusic-software/mpc-plugin-builder-sdk** (MPC OS 3.10.1+).

## Architecture
- \`src/WavetableData.h\`: Embedded \`constexpr\` 2048-sample sculpted wavetable frames (${nonEmptyIndices.length} active frames).
- \`src/PluginProcessor.{h,cpp}\`: Lock-free, zero-allocation C++17 wavetable synth with unison detune, sub-oscillator, 2-pole Cytomic SVF resonant filter, ADSR envelope, and stereo chorus.
- \`src/PluginEditor.{h,cpp}\`: Touchscreen widget bindings and Bank A–C Q-Link rotary encoder mapping.
- \`plugin.json\` & \`layout.json\`: Manifest, 3 factory presets, and 1280×800 MPC touchscreen UI definitions.

## Verification Checklist
- Never allocate memory or lock mutexes inside \`processReplacing()\`.
- Keep \`CMakeLists.txt\` targeting \`aarch64-linux-gnu\` via \`cmake/aarch64-toolchain.cmake\`.
`;

  // 10. README.md
  const readmeMd = `# ${cfg.pluginName} (${cfg.version})

Custom ${cfg.polyphony}-voice Wavetable Synthesizer finalized for **inmusic-software/mpc-plugin-builder-sdk** and standalone Akai MPC hardware running **MPC OS 3.10.1+**.

## Target Hardware
${cfg.targetHardware.map((h) => `- ${h}`).join('\n')}

## Build & Install on MPC Standalone
1. Clone the official SDK and extract this folder into \`plugins/${slug}/\`:
   \`\`\`bash
   git clone https://github.com/inmusic-software/mpc-plugin-builder-sdk.git
   cd mpc-plugin-builder-sdk
   unzip ~/Downloads/${slug}-mpc-sdk.zip -d plugins/
   \`\`\`
2. Run the included build & staging script:
   \`\`\`bash
   chmod +x plugins/${slug}/build-mpc.sh
   ./plugins/${slug}/build-mpc.sh
   \`\`\`
3. Copy \`dist/VST2 Plugins/${cfg.pluginName}/\` onto your SD card, USB drive, or internal MPC drive inside the top-level \`VST2 Plugins/\` folder.
4. On your MPC (OS 3.10.1+): open **Preferences → Enhancements**, enable **External Plugin Support**, rescan plugins, and load **${cfg.pluginName}** on any Plugin Track.
`;

  return [
    { path: 'src/WavetableData.h', language: 'cpp', content: wavetableHeader },
    { path: 'src/PluginProcessor.h', language: 'cpp', content: processorH },
    { path: 'src/PluginProcessor.cpp', language: 'cpp', content: processorCpp },
    { path: 'src/PluginEditor.h', language: 'cpp', content: editorH },
    { path: 'src/PluginEditor.cpp', language: 'cpp', content: editorCpp },
    { path: 'plugin.json', language: 'json', content: pluginJson },
    { path: 'layout.json', language: 'json', content: layoutJson },
    { path: 'CMakeLists.txt', language: 'cmake', content: cmakeLists },
    { path: 'build-mpc.sh', language: 'shell', content: buildScript },
    { path: 'CLAUDE.md', language: 'markdown', content: claudeMd },
    { path: 'README.md', language: 'markdown', content: readmeMd },
  ];
}

export async function downloadWavetableSdkZip(cfg: WavetableSdkConfig): Promise<void> {
  const slug = toSlug(cfg.pluginName);
  const zip = new JSZip();
  const folder = zip.folder(slug);
  if (!folder) return;

  const files = generateWavetableSdkFiles(cfg);
  for (const f of files) {
    folder.file(f.path, f.content);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug}-mpc-sdk.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
