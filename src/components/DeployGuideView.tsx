import React from 'react';
import { Download, ExternalLink, Terminal } from 'lucide-react';
import { PluginConfig } from '../types/plugin';

interface DeployGuideViewProps {
  config: PluginConfig;
  onExportBundle: () => void;
}

export const DeployGuideView: React.FC<DeployGuideViewProps> = ({
  config,
  onExportBundle,
}) => {
  return (
    <div className="mx-auto max-w-[980px] space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#222630] pb-5">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#F2F4F8]">
            Build & Deploy to Standalone MPC Hardware
          </h1>
          <p className="text-sm text-[#8D95A5]">
            Follow these steps to cross-compile <span className="text-[#F2F4F8] font-medium">{config.metadata.name}</span> with <span className="font-mono text-[#D5DAE3]">inmusic-software/mpc-plugin-builder-sdk</span> and load it on MPC OS 3.10.1 or newer.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <a
            href="https://github.com/inmusic-software/mpc-plugin-builder-sdk"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#2A2F3B] bg-[#14161B] px-3.5 py-2 text-xs font-medium text-[#D5DAE3] hover:bg-[#1E222B] transition-colors whitespace-nowrap shrink-0"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Open Official SDK Repo</span>
          </a>

          <button
            type="button"
            onClick={onExportBundle}
            className="inline-flex items-center gap-2 rounded-md bg-[#E12D39] px-4 py-2 text-xs font-semibold text-white hover:bg-[#C9222D] transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export SDK Bundle</span>
          </button>
        </div>
      </div>

      {/* Numbered Editorial Deployment Workflow */}
      <div className="space-y-5">
        <section className="rounded-lg border border-[#242832] bg-[#14161B] p-5 space-y-3">
          <h2 className="text-base font-semibold text-[#F2F4F8]">
            01. Clone the Official MPC Plugin Builder SDK
          </h2>
          <p className="text-sm text-[#A2AAB8] leading-relaxed">
            Clone the MIT-licensed repository from inMusic and unzip your exported <span className="font-mono text-[#D5DAE3]">{config.metadata.slug}-mpc-sdk.zip</span> inside the <span className="font-mono text-[#D5DAE3]">plugins/</span> directory.
          </p>
          <pre className="rounded-md border border-[#222630] bg-[#0B0C0F] p-3.5 font-mono text-xs text-[#D5DAE3] overflow-x-auto">
{`git clone https://github.com/inmusic-software/mpc-plugin-builder-sdk.git
cd mpc-plugin-builder-sdk
unzip ~/Downloads/${config.metadata.slug}-mpc-sdk.zip -d plugins/`}
          </pre>
        </section>

        <section className="rounded-lg border border-[#242832] bg-[#14161B] p-5 space-y-3">
          <h2 className="text-base font-semibold text-[#F2F4F8]">
            02. Cross-Compile for MPC Standalone ARM64 (aarch64)
          </h2>
          <p className="text-sm text-[#A2AAB8] leading-relaxed">
            Standalone MPC units (Live II, Live III, One+, X SE, XL, Key 37/61, Force) run Linux on ARM64 processors. Use the SDK&apos;s CMake toolchain or Docker build container to compile the VST2-compatible <span className="font-mono text-[#D5DAE3]">.so</span> binary.
          </p>
          <pre className="rounded-md border border-[#222630] bg-[#0B0C0F] p-3.5 font-mono text-xs text-[#D5DAE3] overflow-x-auto">
{`cmake -B build-arm -S plugins/${config.metadata.slug} \\
  -DCMAKE_TOOLCHAIN_FILE=cmake/aarch64-toolchain.cmake \\
  -DMPC_SDK_ROOT=$(pwd)
cmake --build build-arm --config Release`}
          </pre>
        </section>

        <section className="rounded-lg border border-[#242832] bg-[#14161B] p-5 space-y-3">
          <h2 className="text-base font-semibold text-[#F2F4F8]">
            03. Copy to the VST2 Plugins Folder on MPC Storage
          </h2>
          <p className="text-sm text-[#A2AAB8] leading-relaxed">
            On your SD card, USB drive, or internal MPC SSD, create a top-level folder named <span className="font-mono text-[#F2F4F8]">VST2 Plugins</span> and place the compiled binary alongside the JSON manifests:
          </p>
          <pre className="rounded-md border border-[#222630] bg-[#0B0C0F] p-3.5 font-mono text-xs text-[#D5DAE3] overflow-x-auto">
{`VST2 Plugins/
└── ${config.metadata.name}/
    ├── ${config.metadata.slug}.so
    ├── plugin.json
    └── layout.json`}
          </pre>
        </section>

        <section className="rounded-lg border border-[#242832] bg-[#14161B] p-5 space-y-3">
          <h2 className="text-base font-semibold text-[#F2F4F8]">
            04. Enable External Plugin Support in MPC OS 3.10.1+
          </h2>
          <ul className="space-y-2 text-sm text-[#A2AAB8] list-disc pl-5">
            <li>
              Insert your SD card or USB drive into the MPC hardware and boot into <strong className="text-[#F2F4F8] font-medium">MPC OS 3.10.1 or newer</strong>.
            </li>
            <li>
              Navigate to <strong className="text-[#F2F4F8] font-medium">Preferences → Enhancements</strong> and enable <strong className="text-[#F2F4F8] font-medium">External Plugin Support</strong>.
            </li>
            <li>
              Rescan plugins or restart the unit, then instantiate <strong className="text-[#F2F4F8] font-medium">{config.metadata.name}</strong> on a {config.metadata.type === 'effect' ? 'Channel Insert FX Slot' : 'Plugin Instrument Track'}.
            </li>
          </ul>
        </section>

        <section className="rounded-lg border border-[#3A2D1E] bg-[#181410] p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#F59E0B]">
            <Terminal className="h-4 w-4" aria-hidden="true" />
            <span>Standalone Real-Time DSP Safety Note</span>
          </div>
          <p className="text-sm text-[#C8BFA8] leading-relaxed">
            External plugins on MPC OS run natively inside the host audio engine without a crash sandbox. Keep <span className="font-mono text-[#F2F4F8]">processReplacing()</span> completely free of heap allocations, mutex locks, and file I/O, and test your compiled plugin before live stage use. You can also drop the included <span className="font-mono text-[#F2F4F8]">CLAUDE.md</span> into your AI coding agent inside the SDK repo to extend the C++ DSP safely.
          </p>
        </section>
      </div>
    </div>
  );
};
