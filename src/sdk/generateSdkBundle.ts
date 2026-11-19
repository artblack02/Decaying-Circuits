import JSZip from 'jszip';
import { PluginConfig, QLinkBank } from '../types/plugin';

export interface GeneratedSdkFile {
  path: string;
  language: 'json' | 'cmake' | 'cpp' | 'markdown';
  content: string;
}

function sanitizeIdentifier(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, '_');
}

function toPascalCase(str: string): string {
  return str
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('') || 'CustomMpcPlugin';
}

export function generateSdkFiles(config: PluginConfig): GeneratedSdkFile[] {
  const { metadata, parameters, qlinks, widgets, uiTheme } = config;
  const className = `${toPascalCase(metadata.name)}Processor`;
  const editorClass = `${toPascalCase(metadata.name)}Editor`;
  const banks: QLinkBank[] = ['A', 'B', 'C', 'D'];

  // 1. plugin.json
  const pluginJson = JSON.stringify(
    {
      schemaVersion: '1.0',
      sdk: 'inmusic-software/mpc-plugin-builder-sdk',
      targetOs: 'MPC OS 3.10.1+',
      plugin: {
        uniqueId: metadata.id.padEnd(4, 'X').slice(0, 4).toUpperCase(),
        name: metadata.name,
        vendor: metadata.vendor,
        version: metadata.version,
        type: metadata.type === 'effect' ? 'effect' : 'instrument',
        subType: metadata.type,
        category: metadata.category,
        description: metadata.description,
        isSynth: metadata.type !== 'effect',
        polyphony: metadata.type === 'effect' ? 0 : metadata.polyphony,
        audioIo: {
          inputs: metadata.type === 'effect' ? 2 : 0,
          outputs: 2,
        },
        targetArchitectures: ['aarch64-linux-gnu', 'x86_64-linux-gnu'],
        supportedHardware: metadata.targetHardware,
      },
      parameters: parameters.map((p, idx) => ({
        index: idx,
        id: p.id,
        name: p.name,
        shortName: p.shortName,
        group: p.group,
        min: p.min,
        max: p.max,
        default: p.defaultValue,
        unit: p.unit,
        curve: p.curve,
        ...(p.options ? { options: p.options } : {}),
      })),
    },
    null,
    2
  );

  // 2. layout.json
  const qlinkBanksObj: Record<string, Array<{ slot: number; parameterId: string | null; label: string }>> = {};
  for (const bank of banks) {
    qlinkBanksObj[`bank${bank}`] = [0, 1, 2, 3].map((slot) => {
      const assignment = qlinks.find((q) => q.bank === bank && q.slot === slot);
      const param = parameters.find((p) => p.id === assignment?.parameterId);
      return {
        slot,
        parameterId: assignment?.parameterId ?? null,
        label: param ? param.shortName : 'UNASSIGNED',
      };
    });
  }

  const layoutJson = JSON.stringify(
    {
      schemaVersion: '1.0',
      display: {
        width: 1280,
        height: 800,
        gridColumns: 12,
        gridRows: 6,
      },
      theme: {
        background: uiTheme.background,
        panelSurface: uiTheme.panel,
        accentColor: uiTheme.accent,
        headerTitle: uiTheme.headerTitle,
      },
      qlinks: qlinkBanksObj,
      pages: [1, 2].map((pageNum) => ({
        page: pageNum,
        title: pageNum === 1 ? 'Main Performance' : 'Modulation & Space',
        widgets: widgets
          .filter((w) => w.page === pageNum)
          .map((w) => ({
            id: w.id,
            type: w.type,
            label: w.label,
            parameterId: w.parameterId,
            ...(w.secondaryParameterId ? { secondaryParameterId: w.secondaryParameterId } : {}),
            bounds: { col: w.x, row: w.y, colSpan: w.w, rowSpan: w.h },
            accentColor: w.accentColor,
          })),
      })),
    },
    null,
    2
  );

  // 3. CMakeLists.txt
  const cmakeLists = `cmake_minimum_required(VERSION 3.20)
project(${sanitizeIdentifier(metadata.slug)} VERSION ${metadata.version} LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_POSITION_INDEPENDENT_CODE ON)

# Locate mpc-plugin-builder-sdk root (passed via -DMPC_SDK_ROOT=... or parent dir)
if(NOT DEFINED MPC_SDK_ROOT)
  set(MPC_SDK_ROOT "\${CMAKE_CURRENT_SOURCE_DIR}/../..")
endif()

include(\${MPC_SDK_ROOT}/cmake/MpcPluginHelpers.cmake OPTIONAL)

add_library(${sanitizeIdentifier(metadata.slug)} SHARED
  src/PluginProcessor.cpp
  src/PluginEditor.cpp
)

target_include_directories(${sanitizeIdentifier(metadata.slug)}
  PRIVATE
    \${CMAKE_CURRENT_SOURCE_DIR}/src
    \${MPC_SDK_ROOT}/include
)

target_compile_definitions(${sanitizeIdentifier(metadata.slug)}
  PRIVATE
    MPC_PLUGIN_ID="${metadata.id.padEnd(4, 'X').slice(0, 4).toUpperCase()}"
    MPC_PLUGIN_NAME="${metadata.name}"
    MPC_PLUGIN_VENDOR="${metadata.vendor}"
    MPC_IS_SYNTH=${metadata.type === 'effect' ? '0' : '1'}
)

# Output Linux VST2 shared library ready for MPC "VST2 Plugins" folder
set_target_properties(${sanitizeIdentifier(metadata.slug)} PROPERTIES
  PREFIX ""
  OUTPUT_NAME "${metadata.slug}"
  SUFFIX ".so"
)

# Copy manifest and declarative touchscreen layout alongside binary
add_custom_command(TARGET ${sanitizeIdentifier(metadata.slug)} POST_BUILD
  COMMAND \${CMAKE_COMMAND} -E copy_if_different
    \${CMAKE_CURRENT_SOURCE_DIR}/plugin.json
    $<TARGET_FILE_DIR:${sanitizeIdentifier(metadata.slug)}>/plugin.json
  COMMAND \${CMAKE_COMMAND} -E copy_if_different
    \${CMAKE_CURRENT_SOURCE_DIR}/layout.json
    $<TARGET_FILE_DIR:${sanitizeIdentifier(metadata.slug)}>/layout.json
)
`;

  // 4. src/PluginProcessor.h
  const enumEntries = parameters
    .map((p, i) => `    kParam_${sanitizeIdentifier(p.id)} = ${i},`)
    .join('\n');

  const processorHeader = `#pragma once

#include <array>
#include <atomic>
#include <cstdint>
#include <string>
#include <vector>

namespace mpc::custom {

enum ParamIndex : int {
${enumEntries}
    kNumParams
};

struct ParamSpec {
    const char* id;
    const char* name;
    const char* shortName;
    float minValue;
    float maxValue;
    float defaultValue;
    const char* unit;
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

    void processReplacing(float** inputs, float** outputs, int sampleFrames);

private:
    float denormalize(int index, float norm) const;
    float normalize(int index, float plain) const;

    double sampleRate_ = 44100.0;
    std::array<std::atomic<float>, kNumParams> paramTargets_{};
    std::array<float, kNumParams> smoothedValues_{};

    // Real-time DSP state (no heap allocations on audio thread)
    static constexpr int kMaxDelaySamples = 96000;
    std::array<float, kMaxDelaySamples> delayBufferL_{};
    std::array<float, kMaxDelaySamples> delayBufferR_{};
    int delayWritePos_ = 0;

    float lfoPhase_ = 0.0f;
    float lpStateL_ = 0.0f;
    float lpStateR_ = 0.0f;
    float hpStateL_ = 0.0f;
    float hpStateR_ = 0.0f;

    struct Voice {
        bool active = false;
        int midiNote = 60;
        float velocity = 0.0f;
        float phase1 = 0.0f;
        float phase2 = 0.0f;
        float subPhase = 0.0f;
        float envLevel = 0.0f;
        int envStage = 0; // 0=idle, 1=attack, 2=decay, 3=sustain, 4=release
        float filterZ1 = 0.0f;
        float filterZ2 = 0.0f;
    };
    static constexpr int kMaxVoices = ${Math.max(1, metadata.polyphony || 8)};
    std::array<Voice, kMaxVoices> voices_{};
};

} // namespace mpc::custom
`;

  // 5. src/PluginProcessor.cpp
  const specRows = parameters
    .map(
      (p) =>
        `    {"${p.id}", "${p.name}", "${p.shortName}", ${p.min.toFixed(4)}f, ${p.max.toFixed(4)}f, ${p.defaultValue.toFixed(4)}f, "${p.unit}"},`
    )
    .join('\n');

  const isEffect = metadata.type === 'effect';

  const dspLoopBody = isEffect
    ? `    const float delayMs = std::clamp(smoothedValues_[0], 10.0f, 1500.0f);
    const float feedback = std::clamp(smoothedValues_[1] * 0.01f, 0.0f, 0.90f);
    const float wowRate = ${parameters.some((p) => p.id === 'wow_rate') ? 'smoothedValues_[kParam_wow_rate]' : '1.6f'};
    const float wowDepth = ${parameters.some((p) => p.id === 'wow_depth') ? 'smoothedValues_[kParam_wow_depth] * 0.00004f' : '0.0015f'};
    const float lpCutoff = ${parameters.some((p) => p.id === 'tone_lowpass') ? 'smoothedValues_[kParam_tone_lowpass]' : '4200.0f'};
    const float satAmt = ${parameters.some((p) => p.id === 'saturation') ? '1.0f + smoothedValues_[kParam_saturation] * 0.06f' : '1.5f'};
    const float mix = ${parameters.some((p) => p.id === 'dry_wet') ? 'smoothedValues_[kParam_dry_wet] * 0.01f' : '0.45f'};
    const float outGain = std::pow(10.0f, ${parameters.some((p) => p.id === 'output_trim') ? 'smoothedValues_[kParam_output_trim]' : '0.0f'} / 20.0f);

    const float lpCoeff = 1.0f - std::exp(-2.0f * 3.14159265f * lpCutoff / static_cast<float>(sampleRate_));
    const float baseDelaySamples = (delayMs * 0.001f) * static_cast<float>(sampleRate_);

    for (int i = 0; i < sampleFrames; ++i) {
        const float inL = inputs ? inputs[0][i] : 0.0f;
        const float inR = (inputs && inputs[1]) ? inputs[1][i] : inL;

        // Wow/flutter LFO modulation
        lfoPhase_ += wowRate / static_cast<float>(sampleRate_);
        if (lfoPhase_ >= 1.0f) lfoPhase_ -= 1.0f;
        const float lfo = std::sin(lfoPhase_ * 6.2831853f) * wowDepth * static_cast<float>(sampleRate_);

        const float readOffset = std::clamp(baseDelaySamples + lfo, 1.0f, static_cast<float>(kMaxDelaySamples - 2));
        float readPos = static_cast<float>(delayWritePos_) - readOffset;
        if (readPos < 0.0f) readPos += static_cast<float>(kMaxDelaySamples);

        const int idx0 = static_cast<int>(readPos) % kMaxDelaySamples;
        const int idx1 = (idx0 + 1) % kMaxDelaySamples;
        const float frac = readPos - std::floor(readPos);

        const float tapL = delayBufferL_[idx0] + frac * (delayBufferL_[idx1] - delayBufferL_[idx0]);
        const float tapR = delayBufferR_[idx0] + frac * (delayBufferR_[idx1] - delayBufferR_[idx0]);

        // Soft tube saturation + lowpass damping in feedback path
        const float satL = std::tanh(inL * satAmt);
        const float satR = std::tanh(inR * satAmt);
        lpStateL_ += lpCoeff * (tapL - lpStateL_);
        lpStateR_ += lpCoeff * (tapR - lpStateR_);

        delayBufferL_[delayWritePos_] = satL + lpStateR_ * feedback;
        delayBufferR_[delayWritePos_] = satR + lpStateL_ * feedback;
        delayWritePos_ = (delayWritePos_ + 1) % kMaxDelaySamples;

        outputs[0][i] = ((satL * (1.0f - mix)) + (lpStateL_ * mix)) * outGain;
        outputs[1][i] = ((satR * (1.0f - mix)) + (lpStateR_ * mix)) * outGain;
    }`
    : `    const float outGain = std::pow(10.0f, ${
        parameters.some((p) => p.id === 'master_gain') ? 'smoothedValues_[kParam_master_gain]' : '-3.0f'
      } / 20.0f);
    const float cutoffHz = ${
      parameters.some((p) => p.id === 'filter_cutoff')
        ? 'smoothedValues_[kParam_filter_cutoff]'
        : parameters.some((p) => p.id === 'drum_tone')
          ? 'smoothedValues_[kParam_drum_tone]'
          : '4400.0f'
    };
    const float driveAmt = ${
      parameters.some((p) => p.id === 'drive')
        ? '1.0f + smoothedValues_[kParam_drive] * 0.05f'
        : parameters.some((p) => p.id === 'punch_drive')
          ? '1.0f + smoothedValues_[kParam_punch_drive] * 0.05f'
          : '1.2f'
    };
    const float fCoeff = std::clamp(
        1.0f - std::exp(-2.0f * 3.14159265f * cutoffHz / static_cast<float>(sampleRate_)),
        0.001f, 0.99f
    );

    for (int i = 0; i < sampleFrames; ++i) {
        float mixL = 0.0f;
        float mixR = 0.0f;

        for (auto& v : voices_) {
            if (!v.active) continue;
            const float freq = 440.0f * std::pow(2.0f, (static_cast<float>(v.midiNote) - 69.0f) / 12.0f);
            v.phase1 += freq / static_cast<float>(sampleRate_);
            v.phase2 += (freq * 1.005f) / static_cast<float>(sampleRate_);
            v.subPhase += (freq * 0.5f) / static_cast<float>(sampleRate_);
            if (v.phase1 >= 1.0f) v.phase1 -= 1.0f;
            if (v.phase2 >= 1.0f) v.phase2 -= 1.0f;
            if (v.subPhase >= 1.0f) v.subPhase -= 1.0f;

            const float saw1 = 2.0f * v.phase1 - 1.0f;
            const float saw2 = 2.0f * v.phase2 - 1.0f;
            const float sub = std::sin(v.subPhase * 6.2831853f);

            if (v.envStage == 1) {
                v.envLevel += 0.004f;
                if (v.envLevel >= 1.0f) { v.envLevel = 1.0f; v.envStage = 2; }
            } else if (v.envStage == 2) {
                v.envLevel *= 0.9994f;
                if (v.envLevel <= 0.5f) v.envStage = 3;
            } else if (v.envStage == 4) {
                v.envLevel *= 0.9988f;
                if (v.envLevel <= 0.0005f) { v.envLevel = 0.0f; v.active = false; }
            }

            const float raw = (saw1 * 0.4f + saw2 * 0.4f + sub * 0.3f) * v.envLevel * v.velocity;
            v.filterZ1 += fCoeff * (raw - v.filterZ1);
            const float driven = std::tanh(v.filterZ1 * driveAmt);

            mixL += driven;
            mixR += driven;
        }

        outputs[0][i] = mixL * outGain;
        outputs[1][i] = mixR * outGain;
    }`;

  const processorCpp = `#include "PluginProcessor.h"
#include <algorithm>
#include <cmath>
#include <cstdio>

namespace mpc::custom {

static constexpr std::array<ParamSpec, kNumParams> kParamSpecs = {{
${specRows}
}};

${className}::${className}() {
    for (int i = 0; i < kNumParams; ++i) {
        const float norm = normalize(i, kParamSpecs[i].defaultValue);
        paramTargets_[i].store(norm, std::memory_order_relaxed);
        smoothedValues_[i] = kParamSpecs[i].defaultValue;
    }
}

void ${className}::prepareToPlay(double sampleRate, int /*maxBlockSize*/) {
    sampleRate_ = sampleRate > 0.0 ? sampleRate : 44100.0;
    reset();
}

void ${className}::reset() {
    delayBufferL_.fill(0.0f);
    delayBufferR_.fill(0.0f);
    delayWritePos_ = 0;
    lpStateL_ = lpStateR_ = 0.0f;
    hpStateL_ = hpStateR_ = 0.0f;
    for (auto& v : voices_) {
        v.active = false;
        v.envLevel = 0.0f;
    }
}

void ${className}::setParameter(int index, float normalizedValue) {
    if (index < 0 || index >= kNumParams) return;
    paramTargets_[index].store(std::clamp(normalizedValue, 0.0f, 1.0f), std::memory_order_relaxed);
}

float ${className}::getParameter(int index) const {
    if (index < 0 || index >= kNumParams) return 0.0f;
    return paramTargets_[index].load(std::memory_order_relaxed);
}

std::string ${className}::getParameterDisplay(int index) const {
    if (index < 0 || index >= kNumParams) return "";
    const float plain = denormalize(index, getParameter(index));
    char buf[48];
    std::snprintf(buf, sizeof(buf), "%.2f %s", plain, kParamSpecs[index].unit);
    return std::string(buf);
}

float ${className}::denormalize(int index, float norm) const {
    const auto& spec = kParamSpecs[index];
    return spec.minValue + std::clamp(norm, 0.0f, 1.0f) * (spec.maxValue - spec.minValue);
}

float ${className}::normalize(int index, float plain) const {
    const auto& spec = kParamSpecs[index];
    const float span = spec.maxValue - spec.minValue;
    if (std::abs(span) < 1e-6f) return 0.0f;
    return std::clamp((plain - spec.minValue) / span, 0.0f, 1.0f);
}

void ${className}::handleMidiNoteOn(int /*channel*/, int note, float velocity) {
    for (auto& v : voices_) {
        if (!v.active) {
            v.active = true;
            v.midiNote = note;
            v.velocity = std::clamp(velocity, 0.05f, 1.0f);
            v.phase1 = v.phase2 = v.subPhase = 0.0f;
            v.envLevel = 0.0f;
            v.envStage = 1;
            return;
        }
    }
    // Voice steal oldest slot
    voices_[0].active = true;
    voices_[0].midiNote = note;
    voices_[0].velocity = std::clamp(velocity, 0.05f, 1.0f);
    voices_[0].envStage = 1;
}

void ${className}::handleMidiNoteOff(int /*channel*/, int note) {
    for (auto& v : voices_) {
        if (v.active && v.midiNote == note) {
            v.envStage = 4;
        }
    }
}

void ${className}::processReplacing(float** inputs, float** outputs, int sampleFrames) {
    if (!outputs || !outputs[0] || !outputs[1] || sampleFrames <= 0) return;

    // One-pole smoothing of Q-Link / touchscreen parameter targets
    for (int p = 0; p < kNumParams; ++p) {
        const float targetPlain = denormalize(p, paramTargets_[p].load(std::memory_order_relaxed));
        smoothedValues_[p] += 0.15f * (targetPlain - smoothedValues_[p]);
    }

${dspLoopBody}
}

} // namespace mpc::custom
`;

  // 6. src/PluginEditor.h & .cpp
  const editorHeader = `#pragma once

#include "PluginProcessor.h"
#include <string>

namespace mpc::custom {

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

} // namespace mpc::custom
`;

  const qlinkSwitchCases = qlinks
    .filter((q) => q.parameterId !== null)
    .map((q) => {
      const bankIdx = ['A', 'B', 'C', 'D'].indexOf(q.bank);
      return `    if (bankIndex == ${bankIdx} && knobSlot == ${q.slot}) return kParam_${sanitizeIdentifier(q.parameterId!)};`;
    })
    .join('\n');

  const paramIdLookup = parameters
    .map((p) => `    if (parameterId == "${p.id}") return kParam_${sanitizeIdentifier(p.id)};`)
    .join('\n');

  const editorCpp = `#include "PluginEditor.h"
#include <algorithm>

namespace mpc::custom {

static int resolveParamIndex(const std::string& parameterId) {
${paramIdLookup}
    return -1;
}

static int resolveQLinkParam(int bankIndex, int knobSlot) {
${qlinkSwitchCases}
    return -1;
}

${editorClass}::${editorClass}(${className}& processor)
    : processor_(processor) {}

bool ${editorClass}::loadLayoutJson(const std::string& jsonPath) {
    layoutPath_ = jsonPath;
    return !layoutPath_.empty();
}

void ${editorClass}::onTouchWidgetChanged(const std::string& parameterId, float normalizedValue) {
    const int idx = resolveParamIndex(parameterId);
    if (idx >= 0) {
        processor_.setParameter(idx, std::clamp(normalizedValue, 0.0f, 1.0f));
    }
}

void ${editorClass}::onQLinkRotated(int bankIndex, int knobSlot, float normalizedDelta) {
    const int idx = resolveQLinkParam(bankIndex, knobSlot);
    if (idx >= 0) {
        const float current = processor_.getParameter(idx);
        processor_.setParameter(idx, std::clamp(current + normalizedDelta, 0.0f, 1.0f));
    }
}

} // namespace mpc::custom
`;

  // 7. CLAUDE.md
  const claudeMd = `# ${metadata.name} — MPC Plugin Builder Context

This project was scaffolded for **inmusic-software/mpc-plugin-builder-sdk** (MPC OS 3.10.1+).

## Plugin Summary
- **Name**: ${metadata.name}
- **Unique ID**: \`${metadata.id.padEnd(4, 'X').slice(0, 4).toUpperCase()}\`
- **Type**: ${metadata.type} (${metadata.category})
- **Target Hardware**: ${metadata.targetHardware.join(', ')}

## Architecture
- \`plugin.json\`: Manifest and ${parameters.length} DSP parameter definitions.
- \`layout.json\`: Declarative 1280x800 MPC touchscreen layout (${widgets.length} widgets across 2 pages) and Bank A–D Q-Link hardware mappings.
- \`src/PluginProcessor.{h,cpp}\`: Real-time audio-thread-safe DSP (\`processReplacing\`, zero heap allocations in audio loop, atomic parameter smoothing).
- \`src/PluginEditor.{h,cpp}\`: Binds touchscreen widget events and Q-Link encoders to \`ParamIndex\`.

## Agent Instructions
When extending DSP features in this plugin:
1. Keep \`processReplacing\` completely allocation-free and lock-free.
2. Add any new parameters simultaneously to \`plugin.json\`, \`ParamIndex\` in \`src/PluginProcessor.h\`, and \`kParamSpecs\` in \`src/PluginProcessor.cpp\`.
3. Cross-compile for \`aarch64-linux-gnu\` using the SDK toolchain before copying to \`VST2 Plugins/\` on MPC storage.
`;

  // 8. README.md
  const readmeMd = `# ${metadata.name} (${metadata.version})

Custom ${metadata.type} plugin generated for **inmusic-software/mpc-plugin-builder-sdk** and Akai MPC standalone hardware running **MPC OS 3.10.1 or newer**.

## Quick Build & Deploy

1. Clone the official SDK:
   \`\`\`bash
   git clone https://github.com/inmusic-software/mpc-plugin-builder-sdk.git
   cd mpc-plugin-builder-sdk
   \`\`\`
2. Place this folder inside \`plugins/${metadata.slug}/\`.
3. Cross-compile for MPC ARM64 (\`aarch64\`):
   \`\`\`bash
   cmake -B build-arm -S plugins/${metadata.slug} -DCMAKE_TOOLCHAIN_FILE=cmake/aarch64-toolchain.cmake
   cmake --build build-arm --config Release
   \`\`\`
4. Copy the built \`${metadata.slug}.so\`, \`plugin.json\`, and \`layout.json\` into a folder named \`VST2 Plugins/${metadata.name}/\` on your MPC SD card, USB drive, or internal SSD.
5. On your MPC standalone unit (OS 3.10.1+):
   - Open **Preferences → Enhancements** and enable **External Plugin Support**.
   - Scan plugins or reboot, then load **${metadata.name}** on a Plugin Track (or Insert FX slot).
`;

  return [
    { path: 'plugin.json', language: 'json', content: pluginJson },
    { path: 'layout.json', language: 'json', content: layoutJson },
    { path: 'CMakeLists.txt', language: 'cmake', content: cmakeLists },
    { path: 'src/PluginProcessor.h', language: 'cpp', content: processorHeader },
    { path: 'src/PluginProcessor.cpp', language: 'cpp', content: processorCpp },
    { path: 'src/PluginEditor.h', language: 'cpp', content: editorHeader },
    { path: 'src/PluginEditor.cpp', language: 'cpp', content: editorCpp },
    { path: 'CLAUDE.md', language: 'markdown', content: claudeMd },
    { path: 'README.md', language: 'markdown', content: readmeMd },
  ];
}

export async function downloadSdkZip(config: PluginConfig): Promise<void> {
  const zip = new JSZip();
  const root = zip.folder(config.metadata.slug || 'custom-mpc-plugin');
  if (!root) return;

  const files = generateSdkFiles(config);
  for (const file of files) {
    root.file(file.path, file.content);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${config.metadata.slug || 'custom-mpc-plugin'}-mpc-sdk.zip`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
