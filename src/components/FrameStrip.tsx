import React from 'react';
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { TOTAL_FRAMES, WAVEFORM_SAMPLES } from '../data/wavetableTools';

interface FrameStripProps {
  frames: Float32Array[];
  activeFrameIndex: number;
  anchorIndex: number;
  viewMode: '2d' | '3d';
  canUndo: boolean;
  onSelectFrame: (idx: number) => void;
  onSetViewMode: (mode: '2d' | '3d') => void;
  onClearFrame: () => void;
  onInterpolateToEnd: () => void;
  onSetAnchor: () => void;
  onMorphFromAnchor: () => void;
  onUndo: () => void;
}

function buildMiniPath(frame: Float32Array): string {
  let hasSignal = false;
  for (let i = 0; i < WAVEFORM_SAMPLES; i += 32) {
    if (Math.abs(frame[i]) > 0.002) {
      hasSignal = true;
      break;
    }
  }
  if (!hasSignal) return '';

  const pts: string[] = [];
  const step = 64;
  for (let i = 0; i < WAVEFORM_SAMPLES; i += step) {
    const x = (i / (WAVEFORM_SAMPLES - 1)) * 28;
    const y = 14 - frame[i] * 11;
    pts.push(`${pts.length === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return pts.join(' ');
}

export const FrameStrip: React.FC<FrameStripProps> = ({
  frames,
  activeFrameIndex,
  anchorIndex,
  viewMode,
  canUndo,
  onSelectFrame,
  onSetViewMode,
  onClearFrame,
  onInterpolateToEnd,
  onSetAnchor,
  onMorphFromAnchor,
  onUndo,
}) => {
  return (
    <div className="rounded-md border border-[#1E232E] bg-[#0A0C10] p-3 space-y-2.5">
      {/* Top Frame Info Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="font-mono text-[11px] font-semibold tracking-wider text-[#8D95A5]">
            FRAMES
          </span>
          <span className="font-mono text-[11px] text-[#5B6373]">
            ← / → step · click to select · Anchor F{String(anchorIndex + 1).padStart(2, '0')}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center rounded border border-[#242936] bg-[#101319] overflow-hidden">
            <button
              type="button"
              onClick={onSetAnchor}
              title="Set current frame as morph anchor"
              className="inline-flex items-center gap-1 px-2.5 py-1 font-mono text-[11px] text-[#B8C0CE] hover:bg-[#191E28] transition-colors border-r border-[#242936]"
            >
              <ChevronLeft className="h-3 w-3" aria-hidden="true" />
              <span>ANCHOR</span>
            </button>
            <button
              type="button"
              onClick={onMorphFromAnchor}
              title="Morph frames between Anchor and current frame"
              className="inline-flex items-center gap-1 px-2.5 py-1 font-mono text-[11px] text-[#B8C0CE] hover:bg-[#191E28] transition-colors"
            >
              <span>MORPH</span>
              <ChevronRight className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>

          <span className="font-mono text-[11px] font-semibold text-[#00F0FF] tabular-nums">
            IDX {String(activeFrameIndex + 1).padStart(2, '0')}/{TOTAL_FRAMES}
          </span>
        </div>
      </div>

      {/* 64-Frame Thumbnail Strip */}
      <div className="grid grid-cols-[repeat(16,minmax(0,1fr))] lg:grid-cols-[repeat(32,minmax(0,1fr))] gap-1 pb-1">
        {frames.map((frame, idx) => {
          const isActive = idx === activeFrameIndex;
          const isAnchor = idx === anchorIndex;
          const path = buildMiniPath(frame);
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onSelectFrame(idx)}
              title={`Frame ${idx + 1}${isAnchor ? ' (Anchor)' : ''}`}
              className={`relative h-9 rounded-[3px] border transition-colors flex items-center justify-center overflow-hidden ${
                isActive
                  ? 'border-[#00F0FF] bg-[#00F0FF]/12'
                  : isAnchor
                    ? 'border-[#F59E0B]/60 bg-[#14171F]'
                    : 'border-[#1C2029] bg-[#0E1015] hover:border-[#323846]'
              }`}
            >
              {path ? (
                <svg
                  viewBox="0 0 28 28"
                  className="h-full w-full"
                  preserveAspectRatio="none"
                >
                  <path
                    d={path}
                    fill="none"
                    stroke={isActive ? '#00F0FF' : '#3594A6'}
                    strokeWidth={1.3}
                  />
                </svg>
              ) : (
                <span className="font-mono text-[9px] text-[#3B4252]">
                  {String(idx + 1).padStart(2, '0')}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Bottom Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          {/* 2D / 3D Switch */}
          <div className="flex items-center rounded border border-[#242936] bg-[#101319] p-0.5">
            <button
              type="button"
              onClick={() => onSetViewMode('2d')}
              className={`px-3 py-1 font-mono text-[11px] font-semibold rounded-[3px] transition-colors ${
                viewMode === '2d'
                  ? 'bg-[#00F0FF] text-[#050608]'
                  : 'text-[#8D95A5] hover:text-[#E4E7EE]'
              }`}
            >
              2D
            </button>
            <button
              type="button"
              onClick={() => onSetViewMode('3d')}
              className={`px-3 py-1 font-mono text-[11px] font-semibold rounded-[3px] transition-colors ${
                viewMode === '3d'
                  ? 'bg-[#00F0FF] text-[#050608]'
                  : 'text-[#8D95A5] hover:text-[#E4E7EE]'
              }`}
            >
              3D
            </button>
          </div>

          <button
            type="button"
            onClick={onClearFrame}
            className="rounded border border-[#49222A] bg-[#190D10] px-3 py-1.5 font-mono text-[11px] font-semibold text-[#F46B78] hover:bg-[#271217] transition-colors"
          >
            CLEAR
          </button>

          <button
            type="button"
            onClick={onInterpolateToEnd}
            title="Copy/morph current frame to next empty frame"
            className="rounded border border-[#242936] bg-[#101319] px-3 py-1.5 font-mono text-[11px] font-semibold text-[#C8D0DC] hover:bg-[#191E28] transition-colors"
          >
            END
          </button>

          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            className="inline-flex items-center gap-1.5 rounded border border-[#242936] bg-[#101319] px-3 py-1.5 font-mono text-[11px] font-semibold text-[#C8D0DC] hover:bg-[#191E28] disabled:opacity-40 disabled:pointer-events-none transition-colors"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>UNDO</span>
          </button>
        </div>

        {/* Frame Stepper */}
        <div className="flex items-center gap-1 rounded border border-[#242936] bg-[#101319] px-1.5 py-1">
          <button
            type="button"
            aria-label="Previous frame"
            onClick={() => onSelectFrame(Math.max(0, activeFrameIndex - 1))}
            className="p-1 text-[#8D95A5] hover:text-[#F2F4F8]"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <span className="font-mono text-[11px] text-[#D5DAE3] px-2 tabular-nums">
            F <strong className="text-[#00F0FF]">{String(activeFrameIndex + 1).padStart(2, '0')}</strong>/{TOTAL_FRAMES}
          </span>
          <button
            type="button"
            aria-label="Next frame"
            onClick={() =>
              onSelectFrame(Math.min(TOTAL_FRAMES - 1, activeFrameIndex + 1))
            }
            className="p-1 text-[#8D95A5] hover:text-[#F2F4F8]"
          >
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
};
