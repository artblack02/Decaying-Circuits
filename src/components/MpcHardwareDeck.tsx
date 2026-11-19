import React, { useEffect, useState } from 'react';
import { Play, Square, Volume2 } from 'lucide-react';
import { mpcAudioEngine } from '../audio/MpcAudioEngine';
import {
  midiToNoteName,
  PAD_DRUM_NAMES,
  PAD_KEY_HINTS,
  PAD_SYNTH_NOTES,
} from '../data/presets';
import { PluginConfig, QLinkBank } from '../types/plugin';
import { RotaryKnob } from './RotaryKnob';

interface MpcHardwareDeckProps {
  config: PluginConfig;
  activeBank: QLinkBank;
  onSelectBank: (bank: QLinkBank) => void;
  onParamChange: (paramId: string, nextValue: number) => void;
}

// Classic MPC 4x4 layout: top row = Pads 13..16, bottom row = Pads 1..4
const PAD_DISPLAY_ORDER = [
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

export const MpcHardwareDeck: React.FC<MpcHardwareDeckProps> = ({
  config,
  activeBank,
  onSelectBank,
  onParamChange,
}) => {
  const [pressedPads, setPressedPads] = useState<Set<number>>(new Set());
  const [seqPads, setSeqPads] = useState<Set<number>>(new Set());
  const [isPlaying, setIsPlaying] = useState(false);
  const [bpm, setBpm] = useState(94);
  const [currentStep, setCurrentStep] = useState(-1);

  useEffect(() => {
    const unsub = mpcAudioEngine.onStep((step, pads) => {
      setCurrentStep(step);
      setSeqPads(new Set(pads));
      if (pads.length > 0) {
        window.setTimeout(() => setSeqPads(new Set()), 110);
      }
    });
    return unsub;
  }, []);

  // Keyboard pad triggering
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.repeat) return;
      const padIdx = KEY_TO_PAD[e.key.toLowerCase()];
      if (padIdx !== undefined) {
        mpcAudioEngine.triggerPad(padIdx, 0.9);
        setPressedPads((prev) => new Set(prev).add(padIdx));
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const padIdx = KEY_TO_PAD[e.key.toLowerCase()];
      if (padIdx !== undefined) {
        mpcAudioEngine.releasePad(padIdx);
        setPressedPads((prev) => {
          const next = new Set(prev);
          next.delete(padIdx);
          return next;
        });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  const handlePadPress = (padIndex: number) => {
    mpcAudioEngine.triggerPad(padIndex, 0.92);
    setPressedPads((prev) => new Set(prev).add(padIndex));
  };

  const handlePadRelease = (padIndex: number) => {
    mpcAudioEngine.releasePad(padIndex);
    setPressedPads((prev) => {
      const next = new Set(prev);
      next.delete(padIndex);
      return next;
    });
  };

  const togglePlay = () => {
    if (isPlaying) {
      mpcAudioEngine.stopLoop();
      setIsPlaying(false);
    } else {
      mpcAudioEngine.startLoop(bpm);
      setIsPlaying(true);
    }
  };

  const getPadSubtitle = (padIdx: number) => {
    if (config.metadata.archetype === 'fm_drum_machine') {
      return PAD_DRUM_NAMES[padIdx] ?? `Voice ${padIdx + 1}`;
    }
    if (config.metadata.archetype === 'lofi_tape_delay') {
      if (padIdx === 0) return 'Kick Loop Hit';
      if (padIdx === 1) return 'Snare Hit';
      if (padIdx === 2) return 'Closed Hat';
      if (padIdx === 3) return 'Rim Tap';
      return `Rhodes Chord ${padIdx - 3}`;
    }
    const tune = config.parameters.find((p) => p.id === 'osc_tune')?.value ?? 0;
    return midiToNoteName(PAD_SYNTH_NOTES[padIdx] + Math.round(tune));
  };

  const bankSlots = ([0, 1, 2, 3] as const).map((slot) => {
    const assignment = config.qlinks.find((q) => q.bank === activeBank && q.slot === slot);
    const param = config.parameters.find((p) => p.id === assignment?.parameterId) ?? null;
    return { slot, param };
  });

  const banks: QLinkBank[] = ['A', 'B', 'C', 'D'];

  return (
    <section
      aria-label="MPC Hardware Performance & Q-Link Deck"
      className="rounded-lg border border-[#242832] bg-[#14161B] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 pb-3.5 mb-4 border-b border-[#222630]">
        <div className="flex items-center gap-3">
          <Volume2 className="h-4 w-4 text-[#E12D39]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[#F2F4F8]">
            Hardware Audition Deck
          </h2>
          <span className="text-xs text-[#8D95A5]">
            Click pads or press keys 1–4, Q–R, A–F, Z–V
          </span>
        </div>

        {/* Transport & Step Bar */}
        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-1" aria-hidden="true">
            {Array.from({ length: 16 }).map((_, idx) => (
              <span
                key={idx}
                className={`h-2 w-2 rounded-[2px] transition-colors ${
                  currentStep === idx
                    ? 'bg-[#E12D39]'
                    : idx % 4 === 0
                      ? 'bg-[#2E3442]'
                      : 'bg-[#1D212B]'
                }`}
              />
            ))}
          </div>

          <label className="flex items-center gap-1.5 text-xs text-[#8D95A5]">
            <span>BPM</span>
            <input
              type="number"
              min={55}
              max={180}
              value={bpm}
              onChange={(e) => {
                const next = Math.min(180, Math.max(55, Number(e.target.value) || 94));
                setBpm(next);
                mpcAudioEngine.setBpm(next);
              }}
              className="w-14 rounded border border-[#282D39] bg-[#0C0D10] px-2 py-1 font-mono text-xs text-[#F2F4F8] tabular-nums focus:border-[#E12D39] focus:outline-none"
            />
          </label>

          <button
            type="button"
            onClick={togglePlay}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              isPlaying
                ? 'bg-[#262B36] text-[#F2F4F8] border border-[#383F50]'
                : 'bg-[#E12D39] text-white hover:bg-[#C9222D]'
            }`}
          >
            {isPlaying ? (
              <>
                <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                <span>Stop Loop</span>
              </>
            ) : (
              <>
                <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                <span>Play Demo Loop</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* 4x4 MPC Pad Grid */}
        <div className="lg:col-span-7 grid grid-cols-4 gap-2.5">
          {PAD_DISPLAY_ORDER.map((padIdx) => {
            const isActive = pressedPads.has(padIdx) || seqPads.has(padIdx);
            return (
              <button
                key={padIdx}
                type="button"
                onPointerDown={() => handlePadPress(padIdx)}
                onPointerUp={() => handlePadRelease(padIdx)}
                onPointerLeave={() => {
                  if (pressedPads.has(padIdx)) handlePadRelease(padIdx);
                }}
                onPointerCancel={() => handlePadRelease(padIdx)}
                className={`group relative flex flex-col justify-between rounded-md border p-2.5 min-h-[64px] text-left transition-transform duration-75 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E12D39] ${
                  isActive
                    ? 'border-[#E12D39] bg-[#E12D39]/25 scale-[0.98]'
                    : 'border-[#2A2F3B] bg-[#1C2029] hover:border-[#3E4556] hover:bg-[#212632]'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="font-mono text-[10px] font-semibold text-[#8D95A5]">
                    PAD {String(padIdx + 1).padStart(2, '0')}
                  </span>
                  <span className="font-mono text-[10px] text-[#5C6475]">
                    {PAD_KEY_HINTS[padIdx]}
                  </span>
                </div>
                <span className="text-[11px] font-medium text-[#E4E7EE] truncate w-full mt-2">
                  {getPadSubtitle(padIdx)}
                </span>
              </button>
            );
          })}
        </div>

        {/* Physical Q-Link 4-Knob Bank Strip */}
        <div className="lg:col-span-5 flex flex-col justify-between rounded-lg border border-[#242832] bg-[#101216] p-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#1E222B]">
            <div>
              <h3 className="text-xs font-semibold text-[#F2F4F8]">
                Q-Link Encoders
              </h3>
              <p className="text-[11px] text-[#8D95A5]">
                Bank {activeBank} hardware strip
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-md bg-[#181B22] p-0.5 border border-[#262A34]">
              {banks.map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => onSelectBank(b)}
                  className={`px-2.5 py-1 font-mono text-[11px] font-semibold rounded transition-colors ${
                    activeBank === b
                      ? 'bg-[#E12D39] text-white'
                      : 'text-[#8D95A5] hover:text-[#F2F4F8]'
                  }`}
                >
                  {b}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-4 py-4">
            {bankSlots.map(({ slot, param }) => (
              <div
                key={slot}
                className="flex flex-col items-center justify-center rounded-md border border-[#1E222B] bg-[#15181F] py-3 px-2"
              >
                <span className="font-mono text-[10px] text-[#6E7687] mb-1.5">
                  Q-LINK {activeBank}
                  {slot + 1}
                </span>
                {param ? (
                  <RotaryKnob
                    label={param.shortName}
                    value={param.value}
                    min={param.min}
                    max={param.max}
                    defaultValue={param.defaultValue}
                    unit={param.unit}
                    curve={param.curve}
                    step={param.step}
                    options={param.options}
                    accentColor={config.uiTheme.accent}
                    size="sm"
                    onChange={(nextVal) => onParamChange(param.id, nextVal)}
                  />
                ) : (
                  <div className="flex h-[82px] items-center justify-center text-center">
                    <span className="font-mono text-[11px] text-[#4E5565]">
                      UNASSIGNED
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
