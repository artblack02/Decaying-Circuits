import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Sparkles,
  X,
} from 'lucide-react';
import { inspectFrameHealth } from '../audio/WavetableDsp';
import {
  generateWavetableSdkFiles,
  MPC_HARDWARE_MODELS,
  MPC_PLUGIN_PARAMETERS,
  WavetableSdkConfig,
} from '../sdk/generateWavetableSdkBundle';
import { QLinkBank, QLinkSlotMapping } from '../types/wavetable';

interface SdkExportModalProps {
  config: WavetableSdkConfig;
  onUpdatePluginMeta: (patch: {
    pluginName?: string;
    pluginId?: string;
    vendor?: string;
    version?: string;
    polyphony?: number;
    targetHardware?: string[];
    qlinks?: QLinkSlotMapping[];
  }) => void;
  onNormalizeActiveFrame: () => void;
  onDownloadZip: () => void;
  onDownloadWav: () => void;
  onClose: () => void;
}

type ModalTab = 'hardware' | 'files' | 'deploy';

const BANKS: QLinkBank[] = ['A', 'B', 'C'];

export const SdkExportModal: React.FC<SdkExportModalProps> = ({
  config,
  onUpdatePluginMeta,
  onNormalizeActiveFrame,
  onDownloadZip,
  onDownloadWav,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<ModalTab>('hardware');
  const files = useMemo(() => generateWavetableSdkFiles(config), [config]);
  const [selectedPath, setSelectedPath] = useState(
    files[0]?.path ?? 'src/WavetableData.h'
  );
  const [copied, setCopied] = useState(false);

  const activeFile = files.find((f) => f.path === selectedPath) ?? files[0];
  const activeFrame = config.frames[config.activeFrameIndex] ?? config.frames[0];
  const health = useMemo(() => inspectFrameHealth(activeFrame), [activeFrame]);

  const populatedCount = useMemo(() => {
    let count = 0;
    for (const f of config.frames) {
      for (let i = 0; i < f.length; i += 16) {
        if (Math.abs(f[i]) > 0.002) {
          count++;
          break;
        }
      }
    }
    return count;
  }, [config.frames]);

  const slug =
    config.pluginName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'mpc-wavetable-synth';

  const handleCopy = async () => {
    if (!activeFile) return;
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const toggleHardware = (model: string) => {
    const exists = config.targetHardware.includes(model);
    const next = exists
      ? config.targetHardware.filter((m) => m !== model)
      : [...config.targetHardware, model];
    onUpdatePluginMeta({ targetHardware: next });
  };

  const assignQLink = (bank: QLinkBank, slot: 0 | 1 | 2 | 3, paramId: string) => {
    const next = config.qlinks.map((q) =>
      q.bank === bank && q.slot === slot ? { ...q, parameterId: paramId } : q
    );
    onUpdatePluginMeta({ qlinks: next });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Finalize Plugin for MPC Standalone"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="flex h-[88vh] w-full max-w-[1180px] flex-col rounded-lg border border-[#262B38] bg-[#0B0D12] overflow-hidden">
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1E232E] bg-[#101319] px-5 py-3.5">
          <div>
            <h2 className="font-display text-base font-semibold text-[#F2F4F8]">
              Finalize Plugin for MPC Hardware
            </h2>
            <p className="text-xs text-[#8D95A5]">
              Pre-flight wavetable conditioning, Q-Link mappings, and full C++17 bundle for{' '}
              <span className="font-mono text-[#D5DAE3]">
                inmusic-software/mpc-plugin-builder-sdk
              </span>
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onDownloadWav}
              className="inline-flex items-center gap-1.5 rounded border border-[#2A303E] bg-[#161A22] px-3 py-2 text-xs font-medium text-[#D5DAE3] hover:border-[#00F0FF]/50 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export .WAV</span>
            </button>
            <button
              type="button"
              onClick={onDownloadZip}
              className="inline-flex items-center gap-2 rounded bg-[#00F0FF] px-4 py-2 text-xs font-semibold text-[#050608] hover:bg-[#33F3FF] transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download Final MPC SDK (.ZIP)</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="rounded border border-[#262B38] bg-[#161A22] p-2 text-[#8D95A5] hover:text-[#F2F4F8] transition-colors"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center justify-between border-b border-[#1E232E] bg-[#0D0F14] px-5">
          <div className="flex items-center gap-6">
            {(
              [
                { id: 'hardware', label: '01. Hardware & Q-Links' },
                { id: 'files', label: `02. Generated SDK Files (${files.length})` },
                { id: 'deploy', label: '03. Build & MPC Install' },
              ] as Array<{ id: ModalTab; label: string }>
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative py-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-[#00F0FF]'
                      : 'text-[#8D95A5] hover:text-[#D5DAE3]'
                  }`}
                >
                  {tab.label}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-[2px] bg-[#00F0FF]"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="hidden sm:flex items-center gap-4 font-mono text-[11px] text-[#8D95A5] tabular-nums">
            <span>{populatedCount} active frames</span>
            <span>·</span>
            <span>{config.polyphony} voices</span>
            <span>·</span>
            <span>ID: {config.pluginId.padEnd(4, 'X').slice(0, 4)}</span>
          </div>
        </div>

        {/* Tab Body */}
        <div className="flex-1 min-h-0 overflow-y-auto">
          {activeTab === 'hardware' && (
            <div className="p-5 space-y-6">
              {/* Pre-Flight DSP & Hardware Readiness Strip */}
              <section className="rounded-md border border-[#1E232E] bg-[#10131A] p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {health.isHardwareReady ? (
                      <CheckCircle2
                        className="h-4 w-4 text-[#10B981]"
                        aria-hidden="true"
                      />
                    ) : (
                      <AlertTriangle
                        className="h-4 w-4 text-[#F59E0B]"
                        aria-hidden="true"
                      />
                    )}
                    <h3 className="text-sm font-semibold text-[#F2F4F8]">
                      {health.isHardwareReady
                        ? 'Wavetable Pre-Flight Passed — Ready for MPC Standalone'
                        : 'Wavetable Conditioning Recommended Before MPC Export'}
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] text-[#8D95A5] tabular-nums">
                    <span>
                      DC Offset: {(health.dcOffset * 100).toFixed(2)}%
                    </span>
                    <span>·</span>
                    <span>
                      Loop Seam Delta: {health.loopDiscontinuity.toFixed(3)}
                    </span>
                    <span>·</span>
                    <span>
                      Peak Level: {(health.peakAmplitude * 100).toFixed(1)}%
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onNormalizeActiveFrame}
                  className="inline-flex items-center gap-1.5 rounded border border-[#00F0FF]/50 bg-[#00F0FF]/12 px-3.5 py-2 text-xs font-semibold text-[#00F0FF] hover:bg-[#00F0FF]/20 transition-colors whitespace-nowrap shrink-0"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Fix Loop Seam, Remove DC & Normalize</span>
                </button>
              </section>

              {/* Plugin Identity + Target MPC Hardware */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-6 rounded-md border border-[#1E232E] bg-[#0E1016] p-4 space-y-3.5">
                  <h3 className="text-xs font-semibold text-[#F2F4F8] border-b border-[#1B1F2A] pb-2">
                    Plugin Manifest Identity (plugin.json)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block space-y-1 sm:col-span-2">
                      <span className="text-[11px] text-[#8D95A5]">
                        Plugin Display Name
                      </span>
                      <input
                        type="text"
                        value={config.pluginName}
                        onChange={(e) =>
                          onUpdatePluginMeta({ pluginName: e.target.value })
                        }
                        className="w-full rounded border border-[#242936] bg-[#07080A] px-3 py-1.5 text-xs text-[#F2F4F8] focus:border-[#00F0FF] focus:outline-none"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-[#8D95A5]">
                        VST2 4-Char ID
                      </span>
                      <input
                        type="text"
                        maxLength={4}
                        value={config.pluginId}
                        onChange={(e) =>
                          onUpdatePluginMeta({
                            pluginId: e.target.value.toUpperCase(),
                          })
                        }
                        className="w-full rounded border border-[#242936] bg-[#07080A] px-3 py-1.5 font-mono text-xs text-[#F2F4F8] uppercase focus:border-[#00F0FF] focus:outline-none"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-[#8D95A5]">Version</span>
                      <input
                        type="text"
                        value={config.version}
                        onChange={(e) =>
                          onUpdatePluginMeta({ version: e.target.value })
                        }
                        className="w-full rounded border border-[#242936] bg-[#07080A] px-3 py-1.5 font-mono text-xs text-[#F2F4F8] focus:border-[#00F0FF] focus:outline-none"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-[#8D95A5]">
                        Vendor / Developer
                      </span>
                      <input
                        type="text"
                        value={config.vendor}
                        onChange={(e) =>
                          onUpdatePluginMeta({ vendor: e.target.value })
                        }
                        className="w-full rounded border border-[#242936] bg-[#07080A] px-3 py-1.5 text-xs text-[#F2F4F8] focus:border-[#00F0FF] focus:outline-none"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-[#8D95A5]">
                        Polyphony (Voices)
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={16}
                        value={config.polyphony}
                        onChange={(e) =>
                          onUpdatePluginMeta({
                            polyphony: Math.min(
                              16,
                              Math.max(1, Number(e.target.value) || 8)
                            ),
                          })
                        }
                        className="w-full rounded border border-[#242936] bg-[#07080A] px-3 py-1.5 font-mono text-xs text-[#F2F4F8] tabular-nums focus:border-[#00F0FF] focus:outline-none"
                      />
                    </label>
                  </div>
                </div>

                <div className="lg:col-span-6 rounded-md border border-[#1E232E] bg-[#0E1016] p-4 space-y-3.5">
                  <h3 className="text-xs font-semibold text-[#F2F4F8] border-b border-[#1B1F2A] pb-2">
                    Target MPC Hardware Units (MPC OS 3.10.1+)
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {MPC_HARDWARE_MODELS.map((model) => {
                      const active = config.targetHardware.includes(model);
                      return (
                        <button
                          key={model}
                          type="button"
                          onClick={() => toggleHardware(model)}
                          className={`rounded border px-3 py-2 text-left text-xs transition-colors ${
                            active
                              ? 'border-[#00F0FF]/60 bg-[#00F0FF]/12 text-[#F2F4F8]'
                              : 'border-[#222734] bg-[#090B0F] text-[#7D8596] hover:text-[#D5DAE3]'
                          }`}
                        >
                          {model}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-[#7D8596] pt-1">
                    Compiles via <span className="font-mono text-[#D5DAE3]">aarch64-toolchain.cmake</span> to a native ARM64 Linux VST2 <span className="font-mono text-[#D5DAE3]">.so</span> binary with embedded <span className="font-mono text-[#D5DAE3]">WavetableData.h</span>.
                  </p>
                </div>
              </div>

              {/* Q-Link Hardware Bank Assignments */}
              <div className="rounded-md border border-[#1E232E] bg-[#0E1016] p-4 space-y-3.5">
                <div className="flex items-center justify-between border-b border-[#1B1F2A] pb-2">
                  <h3 className="text-xs font-semibold text-[#F2F4F8]">
                    MPC Hardware Q-Link Knobs (Banks A–C)
                  </h3>
                  <span className="font-mono text-[11px] text-[#7D8596]">
                    Written to layout.json &amp; PluginEditor.cpp
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {BANKS.map((bank) => (
                    <div
                      key={bank}
                      className="rounded border border-[#1E232E] bg-[#090B0F] p-3 space-y-2"
                    >
                      <div className="font-mono text-xs font-semibold text-[#00F0FF] pb-1 border-b border-[#181C24]">
                        Bank {bank}
                      </div>
                      {([0, 1, 2, 3] as const).map((slot) => {
                        const mapping = config.qlinks.find(
                          (q) => q.bank === bank && q.slot === slot
                        );
                        return (
                          <label
                            key={slot}
                            className="flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="font-mono text-[11px] text-[#8D95A5] shrink-0">
                              Q{slot + 1}
                            </span>
                            <select
                              value={mapping?.parameterId ?? 'frame_scan'}
                              onChange={(e) =>
                                assignQLink(bank, slot, e.target.value)
                              }
                              className="w-full rounded border border-[#242936] bg-[#101319] px-2 py-1 text-xs text-[#D5DAE3] focus:border-[#00F0FF] focus:outline-none"
                            >
                              {MPC_PLUGIN_PARAMETERS.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name} ({p.shortName})
                                </option>
                              ))}
                            </select>
                          </label>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'files' && (
            <div className="flex h-full min-h-[480px]">
              <aside className="w-60 shrink-0 border-r border-[#1E232E] bg-[#0D0F14] p-3 space-y-1 overflow-y-auto">
                {files.map((f) => {
                  const active = f.path === activeFile?.path;
                  return (
                    <button
                      key={f.path}
                      type="button"
                      onClick={() => setSelectedPath(f.path)}
                      className={`flex w-full items-center gap-2 rounded px-2.5 py-2 text-left font-mono text-xs transition-colors ${
                        active
                          ? 'bg-[#00F0FF]/12 text-[#00F0FF] border border-[#00F0FF]/35'
                          : 'text-[#8D95A5] hover:bg-[#151821] hover:text-[#D5DAE3] border border-transparent'
                      }`}
                    >
                      <FileCode2
                        className="h-3.5 w-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="truncate">{f.path}</span>
                    </button>
                  );
                })}
              </aside>

              <div className="flex flex-1 flex-col min-w-0 bg-[#07080A]">
                <div className="flex items-center justify-between border-b border-[#181C24] px-4 py-2">
                  <span className="font-mono text-xs text-[#D5DAE3]">
                    {activeFile?.path}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 rounded border border-[#242936] bg-[#12151C] px-2.5 py-1 text-xs text-[#D5DAE3] hover:border-[#00F0FF]/50 transition-colors"
                  >
                    {copied ? (
                      <>
                        <Check
                          className="h-3.5 w-3.5 text-[#10B981]"
                          aria-hidden="true"
                        />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="flex-1 overflow-auto p-4 font-mono text-xs leading-relaxed text-[#C9D2E0]">
                  <code>{activeFile?.content}</code>
                </pre>
              </div>
            </div>
          )}

          {activeTab === 'deploy' && (
            <div className="p-6 max-w-[900px] mx-auto space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E232E] pb-4">
                <div>
                  <h3 className="text-base font-semibold text-[#F2F4F8]">
                    Compile &amp; Load {config.pluginName} on Standalone MPC
                  </h3>
                  <p className="text-xs text-[#8D95A5] mt-0.5">
                    Requires MPC OS 3.10.1 or newer with External Plugin Support enabled.
                  </p>
                </div>
                <a
                  href="https://github.com/inmusic-software/mpc-plugin-builder-sdk"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded border border-[#262C38] bg-[#12151C] px-3 py-1.5 text-xs font-medium text-[#D5DAE3] hover:border-[#00F0FF]/50"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Open mpc-plugin-builder-sdk</span>
                </a>
              </div>

              <div className="space-y-4">
                <div className="rounded-md border border-[#1E232E] bg-[#0E1016] p-4 space-y-2">
                  <h4 className="text-xs font-semibold text-[#00F0FF]">
                    01. Download &amp; Extract into the MPC SDK
                  </h4>
                  <pre className="rounded border border-[#1A1E28] bg-[#060709] p-3 font-mono text-xs text-[#D5DAE3] overflow-x-auto">
{`git clone https://github.com/inmusic-software/mpc-plugin-builder-sdk.git
cd mpc-plugin-builder-sdk
unzip ~/Downloads/${slug}-mpc-sdk.zip -d plugins/`}
                  </pre>
                </div>

                <div className="rounded-md border border-[#1E232E] bg-[#0E1016] p-4 space-y-2">
                  <h4 className="text-xs font-semibold text-[#00F0FF]">
                    02. Cross-Compile for MPC ARM64 (aarch64)
                  </h4>
                  <pre className="rounded border border-[#1A1E28] bg-[#060709] p-3 font-mono text-xs text-[#D5DAE3] overflow-x-auto">
{`chmod +x plugins/${slug}/build-mpc.sh
./plugins/${slug}/build-mpc.sh`}
                  </pre>
                </div>

                <div className="rounded-md border border-[#1E232E] bg-[#0E1016] p-4 space-y-2">
                  <h4 className="text-xs font-semibold text-[#00F0FF]">
                    03. Transfer to MPC Storage &amp; Enable External Plugins
                  </h4>
                  <pre className="rounded border border-[#1A1E28] bg-[#060709] p-3 font-mono text-xs text-[#D5DAE3] overflow-x-auto">
{`# Copy dist/VST2 Plugins/${config.pluginName}/ to your SD card, USB drive, or MPC SSD:
VST2 Plugins/
└── ${config.pluginName}/
    ├── ${slug}.so
    ├── plugin.json
    └── layout.json`}
                  </pre>
                  <p className="text-xs text-[#A2AAB8] pt-1">
                    On your MPC hardware: open <strong className="text-[#F2F4F8]">Preferences → Enhancements</strong>, enable <strong className="text-[#F2F4F8]">External Plugin Support</strong>, scan plugins, and insert <strong className="text-[#F2F4F8]">{config.pluginName}</strong> on a Plugin Track.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
