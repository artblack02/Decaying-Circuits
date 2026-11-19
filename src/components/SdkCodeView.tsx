import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode2 } from 'lucide-react';
import { generateSdkFiles } from '../sdk/generateSdkBundle';
import { PluginConfig } from '../types/plugin';

interface SdkCodeViewProps {
  config: PluginConfig;
  onExportBundle: () => void;
}

export const SdkCodeView: React.FC<SdkCodeViewProps> = ({
  config,
  onExportBundle,
}) => {
  const files = useMemo(() => generateSdkFiles(config), [config]);
  const [selectedPath, setSelectedPath] = useState<string>(files[0]?.path ?? 'plugin.json');
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const activeFile =
    files.find((f) => f.path === selectedPath) ?? files[0];

  const handleCopy = async () => {
    if (!activeFile) return;
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopiedPath(activeFile.path);
      window.setTimeout(() => setCopiedPath(null), 1600);
    } catch {
      // Clipboard fallback ignored if blocked
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#222630] pb-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#F2F4F8]">
            Generated SDK Project Source
          </h1>
          <p className="text-sm text-[#8D95A5] mt-1">
            Live C++17 DSP, CMake cross-compilation config, and JSON schemas tailored for <span className="font-mono text-[#D5DAE3]">inmusic-software/mpc-plugin-builder-sdk</span>.
          </p>
        </div>

        <button
          type="button"
          onClick={onExportBundle}
          className="inline-flex items-center gap-2 rounded-md bg-[#E12D39] px-4 py-2 text-xs font-semibold text-white hover:bg-[#C9222D] transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Download {config.metadata.slug}-mpc-sdk.zip</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* File Tree */}
        <aside className="lg:col-span-3 rounded-lg border border-[#242832] bg-[#14161B] p-3 space-y-1">
          <div className="px-2 py-1.5 text-xs font-semibold text-[#8D95A5] border-b border-[#222630] mb-2">
            {config.metadata.slug}/
          </div>
          {files.map((file) => {
            const active = activeFile?.path === file.path;
            return (
              <button
                key={file.path}
                type="button"
                onClick={() => setSelectedPath(file.path)}
                className={`flex w-full items-center gap-2 rounded px-2.5 py-2 text-left font-mono text-xs transition-colors ${
                  active
                    ? 'bg-[#E12D39]/15 text-[#F2F4F8] border border-[#E12D39]/40'
                    : 'text-[#8D95A5] hover:bg-[#1C2029] hover:text-[#D5DAE3] border border-transparent'
                }`}
              >
                <FileCode2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{file.path}</span>
              </button>
            );
          })}
        </aside>

        {/* Code Viewer */}
        <div className="lg:col-span-9 flex flex-col rounded-lg border border-[#242832] bg-[#0B0C0F] overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#222630] bg-[#14161B] px-4 py-2.5">
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs font-semibold text-[#F2F4F8]">
                {activeFile?.path}
              </span>
              <span className="font-mono text-[11px] text-[#7D8596]">
                {activeFile?.content.split('\n').length} lines
              </span>
            </div>

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded border border-[#2A2F3B] bg-[#1A1D25] px-2.5 py-1 text-xs font-medium text-[#D5DAE3] hover:bg-[#242834] transition-colors"
            >
              {copiedPath === activeFile?.path ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#10B981]" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy File</span>
                </>
              )}
            </button>
          </div>

          <pre className="flex-1 overflow-auto p-4 font-mono text-xs leading-relaxed text-[#D5DAE3] max-h-[620px]">
            <code>{activeFile?.content}</code>
          </pre>
        </div>
      </div>
    </div>
  );
};
