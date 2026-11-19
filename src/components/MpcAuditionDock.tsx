import React, { useEffect, useState } from 'react';
import { BookmarkPlus, Download, Trash2, Volume2, VolumeX } from 'lucide-react';
import { wavetableSynthEngine } from '../audio/WavetableSynthEngine';
import { midiToNoteName, PAD_KEY_HINTS } from '../data/presets';
import { SavedWaveform, SynthMacroParams } from '../types/wavetable';
import { RotaryKnob } from './RotaryKnob';

interface MpcAuditionDockProps {
  macros: SynthMacroParams;
  isAuditioning: boolean;
  savedWaveforms: SavedWaveform[];
  onToggleAudition: () => void;
  onUpdateMacro: (patch: Partial<SynthMacroParams>) => void;
  onSaveWaveform: (name: string) => void;
  onLoadSavedWaveform: (item: SavedWaveform) => void;
  onDeleteSavedWaveform: (id: string) => void;
  onDownloadWav: () => void;
}

// Classic MPC 4x4 layout: top row = Pads 13..16, bottom row = Pads 1..4
const PAD_ORDER = [
  12, 13, 14, 15,
  8, 9, 10, 11,
  4, 5, 6, 7,
  0, 1, 2, 3,
];

const KEY_TO_PAD: Record<string, number> = {
  z: 0, x: 1, c: 2, v: 3,
  a: 4, s: 5, d: 6, f: 7,
  q: 8, w: 9, e: 10, r: 11,
  '1': 12, '2': 13, '3': 14, '4': 15,
};

export const MpcAuditionDock: React.FC<MpcAuditionDockProps> = ({
  macros,
  isAuditioning,
  savedWaveforms,
  onToggleAudition,
  onUpdateMacro,
  onSaveWaveform,
  onLoadSavedWaveform,
  onDeleteSavedWaveform,
  onDownloadWav,
}) => {
  const [pressedPads, setPressedPads] = useState<Set<number>>(new Set());
  const [saveName, setSaveName] = useState('');

  // Optional Shift+Pad or direct pad press
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (!e.shiftKey || e.repeat) return;
      const pad = KEY_TO_PAD[e.key.toLowerCase()];
      if (pad !== undefined) {
        wavetableSynthEngine.triggerPad(pad, 0.9);
        setPressedPads((prev) => new Set(prev).add(pad));
      }
    };
    const up = (e: KeyboardEvent) => {
      const pad = KEY_TO_PAD[e.key.toLowerCase()];
      if (pad !== undefined) {
        wavetableSynthEngine.releasePad(pad);
        setPressedPads((prev) => {
          const next = new Set(prev);
          next.delete(pad);
          return next;
        });
      }
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  const handlePadDown = (padIdx: number) => {
    wavetableSynthEngine.triggerPad(padIdx, 0.9);
    setPressedPads((prev) => new Set(prev).add(padIdx));
  };

  const handlePadUp = (padIdx: number) => {
    wavetableSynthEngine.releasePad(padIdx);
    setPressedPads((prev) => {
      const next = new Set(prev);
      next.delete(padIdx);
      return next;
    });
  };

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = saveName.trim() || `Prism Wave ${savedWaveforms.length + 1}`;
    onSaveWaveform(trimmed);
    setSaveName('');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Left: 4x4 MPC Performance Pads */}
      <section className="lg:col-span-5 rounded-md border border-[#1E232E] bg-[#0A0C10] p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#161A22]">
          <div>
            <h2 className="text-xs font-semibold text-[#F2F4F8]">
              MPC Performance Pads
            </h2>
            <p className="text-[11px] text-[#7A8291]">
              Press any pad (or Shift + Z/X/C/V...) to play your live wave
            </p>
          </div>

          <button
            type="button"
            onClick={onToggleAudition}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 font-mono text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
              isAuditioning
                ? 'bg-[#00F0FF] text-[#050608]'
                : 'border border-[#262C38] bg-[#12151C] text-[#D5DAE3] hover:border-[#00F0FF]/60'
            }`}
          >
            {isAuditioning ? (
              <>
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>AUDITION ON</span>
              </>
            ) : (
              <>
                <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                <span>AUDITION</span>
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {PAD_ORDER.map((padIdx) => {
            const active = pressedPads.has(padIdx);
            const noteName = midiToNoteName(wavetableSynthEngine.getPadNote(padIdx));
            return (
              <button
                key={padIdx}
                type="button"
                onPointerDown={() => handlePadDown(padIdx)}
                onPointerUp={() => handlePadUp(padIdx)}
                onPointerLeave={() => {
                  if (pressedPads.has(padIdx)) handlePadUp(padIdx);
                }}
                onPointerCancel={() => handlePadUp(padIdx)}
                className={`flex flex-col justify-between rounded border px-2 py-2 min-h-[54px] text-left transition-transform duration-75 select-none ${
                  active
                    ? 'border-[#00F0FF] bg-[#00F0FF]/20 scale-[0.97]'
                    : 'border-[#232834] bg-[#12151D] hover:border-[#363E50]'
                }`}
              >
                <div className="flex items-center justify-between w-full font-mono text-[10px]">
                  <span className="text-[#8D95A5]">P{String(padIdx + 1).padStart(2, '0')}</span>
                  <span className="text-[#555E70]">{PAD_KEY_HINTS[padIdx]}</span>
                </div>
                <span className="font-mono text-[11px] font-medium text-[#E4E7EE]">
                  {noteName}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Center: MPC Q-Link Synth Tone Controls */}
      <section className="lg:col-span-3 rounded-md border border-[#1E232E] bg-[#0A0C10] p-3.5 flex flex-col justify-between space-y-3">
        <div className="pb-2 border-b border-[#161A22]">
          <h2 className="text-xs font-semibold text-[#F2F4F8]">
            Q-Link Synth Voice
          </h2>
          <p className="text-[11px] text-[#7A8291]">
            Real-time filter & output stage
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 py-1">
          <RotaryKnob
            label="Cutoff"
            value={macros.cutoff}
            min={80}
            max={18000}
            defaultValue={12000}
            unit="Hz"
            curve="log"
            accentColor="#00F0FF"
            size="sm"
            qlinkTag="Q-A1"
            onChange={(v) => onUpdateMacro({ cutoff: v })}
          />
          <RotaryKnob
            label="Resonance"
            value={macros.resonance}
            min={0.5}
            max={14}
            defaultValue={2.2}
            unit="Q"
            accentColor="#00F0FF"
            size="sm"
            qlinkTag="Q-A2"
            onChange={(v) => onUpdateMacro({ resonance: v })}
          />
          <RotaryKnob
            label="Drive"
            value={macros.drive}
            min={0}
            max={100}
            defaultValue={14}
            unit="%"
            accentColor="#F59E0B"
            size="sm"
            qlinkTag="Q-A3"
            onChange={(v) => onUpdateMacro({ drive: v })}
          />
          <RotaryKnob
            label="Chorus"
            value={macros.chorusMix}
            min={0}
            max={100}
            defaultValue={22}
            unit="%"
            accentColor="#818CF8"
            size="sm"
            qlinkTag="Q-A4"
            onChange={(v) => onUpdateMacro({ chorusMix: v })}
          />
        </div>
      </section>

      {/* Right: Save Waveform & Presets Bank */}
      <section className="lg:col-span-4 rounded-md border border-[#1E232E] bg-[#0A0C10] p-3.5 flex flex-col justify-between space-y-3">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#161A22]">
          <div>
            <h2 className="text-xs font-semibold text-[#F2F4F8]">
              Save & Recall Waveforms
            </h2>
            <p className="text-[11px] text-[#7A8291]">
              Store sculpted frames or export 16-bit PCM .WAV
            </p>
          </div>
          <button
            type="button"
            onClick={onDownloadWav}
            className="inline-flex items-center gap-1.5 rounded border border-[#262C38] bg-[#12151C] px-2.5 py-1.5 font-mono text-[11px] font-medium text-[#00F0FF] hover:border-[#00F0FF]/60 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="h-3 w-3" aria-hidden="true" />
            <span>.WAV</span>
          </button>
        </div>

        <form onSubmit={handleSaveSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={saveName}
            onChange={(e) => setSaveName(e.target.value)}
            placeholder="Name this waveform..."
            className="flex-1 rounded border border-[#242936] bg-[#060709] px-2.5 py-1.5 text-xs text-[#F2F4F8] placeholder:text-[#555E70] focus:border-[#00F0FF] focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded bg-[#00F0FF] px-3 py-1.5 text-xs font-semibold text-[#050608] hover:bg-[#33F3FF] transition-colors whitespace-nowrap shrink-0"
          >
            <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Save Wave</span>
          </button>
        </form>

        <div className="flex-1 max-h-[146px] overflow-y-auto space-y-1.5 pr-1">
          {savedWaveforms.length === 0 ? (
            <div className="flex h-[108px] items-center justify-center rounded border border-dashed border-[#222734] text-center px-3">
              <span className="text-xs text-[#6B7384]">
                No saved waveforms yet. Sculpt a wave and click Save Wave.
              </span>
            </div>
          ) : (
            savedWaveforms.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded border border-[#1E232E] bg-[#10131A] px-2.5 py-1.5"
              >
                <button
                  type="button"
                  onClick={() => onLoadSavedWaveform(item)}
                  className="flex-1 text-left truncate text-xs font-medium text-[#D5DAE3] hover:text-[#00F0FF] transition-colors"
                >
                  {item.name}
                </button>
                <span className="font-mono text-[10px] text-[#6E7687] shrink-0">
                  {item.createdAt}
                </span>
                <button
                  type="button"
                  onClick={() => onDeleteSavedWaveform(item.id)}
                  aria-label={`Delete ${item.name}`}
                  className="p-1 text-[#6E7687] hover:text-[#F46B78] transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
