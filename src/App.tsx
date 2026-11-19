import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Code2,
  Download,
  Minus,
  Plus,
  Redo2,
  SlidersHorizontal,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  applyToolToFrame,
  encodeWavetableWav,
  interpolateFrames,
  normalizeAndCenterFrame,
  paintBrushMask,
  paintDrawStroke,
} from './audio/WavetableDsp';
import { wavetableSynthEngine } from './audio/WavetableSynthEngine';
import { FrameStrip } from './components/FrameStrip';
import { MpcAuditionDock } from './components/MpcAuditionDock';
import { SdkExportModal } from './components/SdkExportModal';
import { WaveformCanvas } from './components/WaveformCanvas';
import {
  CATEGORY_COLORS,
  createInitialFrame,
  createInitialWavetable,
  TOTAL_FRAMES,
  WAVEFORM_SAMPLES,
  WAVETABLE_TOOLS,
} from './data/wavetableTools';
import {
  DEFAULT_QLINK_MAPPINGS,
  downloadWavetableSdkZip,
  MPC_HARDWARE_MODELS,
} from './sdk/generateWavetableSdkBundle';
import {
  QLinkSlotMapping,
  SavedWaveform,
  SynthMacroParams,
  ToolCategory,
  WavetableToolDef,
} from './types/wavetable';

const STORAGE_KEY = 'mpc_sculptor_saved_waveforms_v1';

const TOOL_ROWS: Array<{ category: ToolCategory; tools: WavetableToolDef[] }> = [
  {
    category: 'SCULPT',
    tools: WAVETABLE_TOOLS.filter((t) => t.category === 'SCULPT'),
  },
  {
    category: 'MODULATE',
    tools: WAVETABLE_TOOLS.filter((t) => t.category === 'MODULATE'),
  },
  {
    category: 'SPECTRAL',
    tools: WAVETABLE_TOOLS.filter((t) => t.category === 'SPECTRAL'),
  },
  {
    category: 'TEXTURE',
    tools: WAVETABLE_TOOLS.filter((t) => t.category === 'TEXTURE'),
  },
];

export default function App() {
  const [frames, setFrames] = useState<Float32Array[]>(() =>
    createInitialWavetable()
  );
  const [activeFrameIndex, setActiveFrameIndex] = useState(0);
  const [anchorIndex, setAnchorIndex] = useState(0);
  const [viewMode, setViewMode] = useState<'2d' | '3d'>('2d');
  const [activeToolId, setActiveToolId] = useState<string>('prism');
  const [overwriteMode, setOverwriteMode] = useState(true);
  const [brushWidth, setBrushWidth] = useState(0.11);

  // Undo / Redo stacks for frames
  const [undoStack, setUndoStack] = useState<Float32Array[][]>([]);
  const [redoStack, setRedoStack] = useState<Float32Array[][]>([]);

  // Live stroke state refs (for smooth zero-lag painting across 2048 samples)
  const strokeBaseRef = useRef<Float32Array | null>(null);
  const strokeMaskRef = useRef<Float32Array | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const [visibleMask, setVisibleMask] = useState<Float32Array | null>(null);

  // Live audio audition & MPC Synth Macros
  const [isAuditioning, setIsAuditioning] = useState(false);
  const [macros, setMacros] = useState<SynthMacroParams>({
    cutoff: 12000,
    resonance: 2.2,
    drive: 14,
    frameScan: 0,
    attackMs: 12,
    decayMs: 320,
    sustainPct: 72,
    releaseMs: 280,
    subLevel: 30,
    detune: 12,
    chorusMix: 22,
    masterGainDb: -3,
    octave: 0,
  });

  // Saved waveforms bank
  const [savedWaveforms, setSavedWaveforms] = useState<SavedWaveform[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as SavedWaveform[]) : [];
    } catch {
      return [];
    }
  });

  // SDK Metadata & Modal
  const [sdkMeta, setSdkMeta] = useState<{
    pluginName: string;
    pluginId: string;
    vendor: string;
    version: string;
    polyphony: number;
    targetHardware: string[];
    qlinks: QLinkSlotMapping[];
  }>({
    pluginName: 'Prism Wave Sculptor',
    pluginId: 'PRSM',
    vendor: 'UserLab DSP',
    version: '1.0.0',
    polyphony: 8,
    targetHardware: MPC_HARDWARE_MODELS.slice(0, 6),
    qlinks: DEFAULT_QLINK_MAPPINGS,
  });
  const [showSdkModal, setShowSdkModal] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const activeTool = useMemo(
    () =>
      WAVETABLE_TOOLS.find((t) => t.id === activeToolId) ?? WAVETABLE_TOOLS[0],
    [activeToolId]
  );

  // Sync active frame to real-time Web Audio wavetable engine
  useEffect(() => {
    const activeFrame = frames[activeFrameIndex];
    if (activeFrame) {
      wavetableSynthEngine.updateLiveWaveform(activeFrame);
    }
  }, [frames, activeFrameIndex]);

  useEffect(() => {
    wavetableSynthEngine.updateMacros(macros);
  }, [macros]);

  // Persist saved waveforms
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(savedWaveforms));
    } catch {
      // ignore storage quota errors
    }
  }, [savedWaveforms]);

  // Arrow key frame navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setActiveFrameIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setActiveFrameIndex((i) => Math.min(TOTAL_FRAMES - 1, i + 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const flashNotice = (msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => setStatusNotice(null), 2400);
  };

  const pushUndoSnapshot = useCallback((currentFrames: Float32Array[]) => {
    const copy = currentFrames.map((f) => new Float32Array(f));
    setUndoStack((prev) => [...prev.slice(-24), copy]);
    setRedoStack([]);
  }, []);

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setRedoStack((r) => [...r, frames.map((f) => new Float32Array(f))]);
    setUndoStack((u) => u.slice(0, -1));
    setFrames(previous);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack((u) => [...u, frames.map((f) => new Float32Array(f))]);
    setRedoStack((r) => r.slice(0, -1));
    setFrames(next);
  };

  // Interactive Waveform Stroke Handlers
  const handleStrokeStart = useCallback(
    (normX: number, ampY: number) => {
      pushUndoSnapshot(frames);
      const current = frames[activeFrameIndex] ?? createInitialFrame('sine');
      // If starting on an empty frame with a modulation/texture tool, seed a clean sine so effects have signal to sculpt
      let hasSig = false;
      for (let i = 0; i < WAVEFORM_SAMPLES; i += 16) {
        if (Math.abs(current[i]) > 0.002) {
          hasSig = true;
          break;
        }
      }
      const base =
        !hasSig && activeTool.id !== 'draw'
          ? createInitialFrame('sine')
          : new Float32Array(current);

      strokeBaseRef.current = base;
      lastPointerRef.current = { x: normX, y: ampY };

      if (activeTool.id === 'draw') {
        const drawn = paintDrawStroke(base, normX, ampY, normX, ampY);
        setFrames((prev) => {
          const next = [...prev];
          next[activeFrameIndex] = drawn;
          return next;
        });
        wavetableSynthEngine.updateLiveWaveform(drawn);
        setVisibleMask(null);
      } else {
        const mask = new Float32Array(WAVEFORM_SAMPLES);
        paintBrushMask(mask, normX, normX, brushWidth, 1.0);
        strokeMaskRef.current = mask;
        setVisibleMask(new Float32Array(mask));

        const depth = Math.max(0.08, Math.min(1, (ampY + 1) * 0.5));
        const modified = applyToolToFrame(
          base,
          mask,
          activeTool.id,
          normX,
          depth
        );
        setFrames((prev) => {
          const next = [...prev];
          next[activeFrameIndex] = modified;
          return next;
        });
        wavetableSynthEngine.updateLiveWaveform(modified);
      }
    },
    [frames, activeFrameIndex, activeTool.id, brushWidth, pushUndoSnapshot]
  );

  const handleStrokeMove = useCallback(
    (normX: number, ampY: number) => {
      const prevPtr = lastPointerRef.current ?? { x: normX, y: ampY };
      lastPointerRef.current = { x: normX, y: ampY };

      if (activeTool.id === 'draw') {
        setFrames((prev) => {
          const cur = prev[activeFrameIndex];
          const drawn = paintDrawStroke(cur, prevPtr.x, prevPtr.y, normX, ampY);
          const next = [...prev];
          next[activeFrameIndex] = drawn;
          wavetableSynthEngine.updateLiveWaveform(drawn);
          return next;
        });
        return;
      }

      const base = strokeBaseRef.current;
      const mask = strokeMaskRef.current;
      if (!base || !mask) return;

      paintBrushMask(mask, normX, prevPtr.x, brushWidth, 1.0);
      setVisibleMask(new Float32Array(mask));

      const depth = Math.max(0.08, Math.min(1, (ampY + 1) * 0.5));
      const source = overwriteMode ? base : frames[activeFrameIndex];
      const modified = applyToolToFrame(
        source,
        mask,
        activeTool.id,
        normX,
        depth
      );

      setFrames((prev) => {
        const next = [...prev];
        next[activeFrameIndex] = modified;
        return next;
      });
      wavetableSynthEngine.updateLiveWaveform(modified);
    },
    [activeFrameIndex, activeTool.id, brushWidth, overwriteMode, frames]
  );

  const handleStrokeEnd = useCallback(() => {
    strokeBaseRef.current = null;
    strokeMaskRef.current = null;
    lastPointerRef.current = null;
    window.setTimeout(() => setVisibleMask(null), 420);
  }, []);

  const handleToggleAudition = () => {
    if (isAuditioning) {
      wavetableSynthEngine.stopAudition();
      setIsAuditioning(false);
    } else {
      wavetableSynthEngine.updateLiveWaveform(frames[activeFrameIndex]);
      wavetableSynthEngine.startAudition(48);
      setIsAuditioning(true);
    }
  };

  const handleClearFrame = () => {
    pushUndoSnapshot(frames);
    setFrames((prev) => {
      const next = [...prev];
      next[activeFrameIndex] = new Float32Array(WAVEFORM_SAMPLES);
      return next;
    });
  };

  const handleInterpolateToEnd = () => {
    pushUndoSnapshot(frames);
    const targetIdx = Math.min(TOTAL_FRAMES - 1, activeFrameIndex + 7);
    const copy = frames.map((f) => new Float32Array(f));
    copy[targetIdx] = new Float32Array(copy[activeFrameIndex]);
    const morphed = interpolateFrames(copy, activeFrameIndex, targetIdx);
    setFrames(morphed);
    flashNotice(`Morphed Frame ${activeFrameIndex + 1} → Frame ${targetIdx + 1}`);
  };

  const handleMorphFromAnchor = () => {
    if (anchorIndex === activeFrameIndex) {
      flashNotice('Select a different target frame first, then click MORPH');
      return;
    }
    pushUndoSnapshot(frames);
    setFrames((prev) => interpolateFrames(prev, anchorIndex, activeFrameIndex));
    flashNotice(
      `Interpolated frames ${Math.min(anchorIndex, activeFrameIndex) + 1}–${
        Math.max(anchorIndex, activeFrameIndex) + 1
      }`
    );
  };

  const handleSaveWaveform = (name: string) => {
    const active = frames[activeFrameIndex];
    const item: SavedWaveform = {
      id: `wf_${Date.now().toString(36)}`,
      name,
      createdAt: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
      frameCount: 1,
      activeFrameIndex,
      samples: Array.from(active),
    };
    setSavedWaveforms((prev) => [item, ...prev]);
    flashNotice(`Saved "${name}" to waveform bank`);
  };

  const handleLoadSavedWaveform = (item: SavedWaveform) => {
    pushUndoSnapshot(frames);
    const loaded = new Float32Array(item.samples);
    setFrames((prev) => {
      const next = [...prev];
      next[activeFrameIndex] = loaded;
      return next;
    });
    flashNotice(`Loaded "${item.name}" into Frame ${activeFrameIndex + 1}`);
  };

  const handleDownloadWav = () => {
    const blob = encodeWavetableWav(frames[activeFrameIndex], 44100);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sdkMeta.pluginName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')}-frame-${activeFrameIndex + 1}.wav`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    flashNotice(`Exported Frame ${activeFrameIndex + 1} as 16-bit PCM .WAV`);
  };

  const handleNormalizeActiveFrame = () => {
    pushUndoSnapshot(frames);
    const cleaned = normalizeAndCenterFrame(frames[activeFrameIndex]);
    setFrames((prev) => {
      const next = [...prev];
      next[activeFrameIndex] = cleaned;
      return next;
    });
    wavetableSynthEngine.updateLiveWaveform(cleaned);
    flashNotice(`Centered DC & smoothed loop seam on Frame ${activeFrameIndex + 1}`);
  };

  const handleExportSdkZip = async () => {
    await downloadWavetableSdkZip({
      ...sdkMeta,
      activeToolName: activeTool.name,
      activeFrameIndex,
      frames,
      macros,
    });
    flashNotice('Downloaded finalized MPC Plugin SDK bundle (.zip)');
  };

  return (
    <div className="min-h-screen bg-[#07080A] text-[#F2F4F8] flex flex-col">
      {/* Top Studio Utility Bar (resembling the reference top bar + MPC SDK actions) */}
      <header className="sticky top-0 z-30 border-b border-[#1A1E28] bg-[#090B0F]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-2.5">
          {/* Left Cluster: OVR, Undo/Redo, AUDITION, OCT */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setOverwriteMode((v) => !v)}
              title="Toggle Overwrite vs Cumulative stroke blending"
              className={`rounded border px-2.5 py-1.5 font-mono text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                overwriteMode
                  ? 'border-[#00F0FF]/50 bg-[#00F0FF]/12 text-[#00F0FF]'
                  : 'border-[#252A36] bg-[#101319] text-[#8D95A5]'
              }`}
            >
              OVR
            </button>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                aria-label="Undo waveform edit"
                className="rounded border border-[#222734] bg-[#101319] p-1.5 text-[#8D95A5] hover:text-[#F2F4F8] disabled:opacity-35"
              >
                <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                aria-label="Redo waveform edit"
                className="rounded border border-[#222734] bg-[#101319] p-1.5 text-[#8D95A5] hover:text-[#F2F4F8] disabled:opacity-35"
              >
                <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleToggleAudition}
              className={`inline-flex items-center gap-1.5 rounded border px-3 py-1.5 font-mono text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                isAuditioning
                  ? 'border-[#00F0FF] bg-[#00F0FF] text-[#050608]'
                  : 'border-[#252A36] bg-[#101319] text-[#D5DAE3] hover:border-[#00F0FF]/60'
              }`}
            >
              {isAuditioning ? (
                <>
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>AUDITIONING</span>
                </>
              ) : (
                <>
                  <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>AUDITION</span>
                </>
              )}
            </button>

            <div className="flex items-center rounded border border-[#222734] bg-[#101319] font-mono text-[11px]">
              <button
                type="button"
                aria-label="Octave down"
                onClick={() =>
                  setMacros((m) => ({
                    ...m,
                    octave: Math.max(-2, m.octave - 1),
                  }))
                }
                className="px-2 py-1.5 text-[#8D95A5] hover:text-[#F2F4F8]"
              >
                <Minus className="h-3 w-3" aria-hidden="true" />
              </button>
              <span className="px-2 text-[#D5DAE3] tabular-nums whitespace-nowrap">
                OCT {macros.octave >= 0 ? `+${macros.octave}` : macros.octave}
              </span>
              <button
                type="button"
                aria-label="Octave up"
                onClick={() =>
                  setMacros((m) => ({
                    ...m,
                    octave: Math.min(2, m.octave + 1),
                  }))
                }
                className="px-2 py-1.5 text-[#8D95A5] hover:text-[#F2F4F8]"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>

            <label className="hidden md:flex items-center gap-2 rounded border border-[#222734] bg-[#101319] px-2.5 py-1 text-[11px] text-[#8D95A5]">
              <SlidersHorizontal className="h-3 w-3 text-[#00F0FF]" aria-hidden="true" />
              <span>Brush</span>
              <input
                type="range"
                min={3}
                max={32}
                value={Math.round(brushWidth * 100)}
                onChange={(e) => setBrushWidth(Number(e.target.value) / 100)}
                style={{ accentColor: '#00F0FF' }}
                className="w-16 cursor-pointer"
              />
              <span className="font-mono text-[#D5DAE3] tabular-nums w-7 text-right">
                {Math.round(brushWidth * 100)}%
              </span>
            </label>
          </div>

          {/* Right Cluster: Quick Save WAV, SDK Code Modal, Export MPC SDK */}
          <div className="flex items-center gap-2.5">
            {statusNotice && (
              <span className="hidden xl:inline font-mono text-[11px] text-[#00F0FF]">
                {statusNotice}
              </span>
            )}

            <button
              type="button"
              onClick={() => handleSaveWaveform(`${activeTool.name} F${activeFrameIndex + 1}`)}
              className="inline-flex items-center gap-1.5 rounded border border-[#252A36] bg-[#101319] px-3 py-1.5 text-xs font-medium text-[#D5DAE3] hover:border-[#00F0FF]/50 transition-colors whitespace-nowrap shrink-0"
            >
              <BookmarkPlus className="h-3.5 w-3.5 text-[#00F0FF]" aria-hidden="true" />
              <span>Save Wave</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSdkModal(true)}
              className="inline-flex items-center gap-1.5 rounded border border-[#252A36] bg-[#101319] px-3 py-1.5 text-xs font-medium text-[#D5DAE3] hover:border-[#00F0FF]/50 transition-colors whitespace-nowrap shrink-0"
            >
              <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Finalize for MPC</span>
            </button>

            <button
              type="button"
              onClick={handleExportSdkZip}
              className="inline-flex items-center gap-1.5 rounded bg-[#00F0FF] px-3.5 py-1.5 text-xs font-semibold text-[#050608] hover:bg-[#33F3FF] transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export MPC SDK</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Studio Workspace */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-3.5 space-y-3.5">
        {/* 4 Categorized DSP Effect Tool Rows */}
        <section
          aria-label="Waveform DSP Manipulation Tools"
          className="space-y-2.5"
        >
          {TOOL_ROWS.map(({ category, tools }) => {
            const catStyle = CATEGORY_COLORS[category];
            // Split MODULATE into 2 crisp rows matching the screenshot
            const renderToolsGrid = (slice: WavetableToolDef[], colsClass: string) => (
              <div className={`grid gap-1.5 ${colsClass}`}>
                {slice.map((tool) => {
                  const isActive = tool.id === activeToolId;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => setActiveToolId(tool.id)}
                      style={
                        isActive
                          ? {
                              backgroundColor: '#00F0FF',
                              borderColor: '#00F0FF',
                              color: '#050608',
                            }
                          : undefined
                      }
                      className={`flex items-center justify-between gap-1.5 rounded-[4px] border px-2.5 py-2 text-left transition-colors ${
                        isActive
                          ? 'font-bold shadow-[0_0_14px_rgba(0,240,255,0.38)]'
                          : 'border-[#1E232E] bg-[#0D1016] text-[#B8C0CE] hover:border-[#343C4F] hover:bg-[#131720] hover:text-[#F2F4F8]'
                      }`}
                    >
                      <span className="font-mono text-[10px] tracking-wide truncate">
                        {tool.name}
                      </span>
                      <span
                        className={`font-mono text-[9px] shrink-0 ${
                          isActive ? 'text-[#050608]/70' : 'text-[#555E70]'
                        }`}
                      >
                        {tool.shortcut}
                      </span>
                    </button>
                  );
                })}
              </div>
            );

            return (
              <div key={category} className="space-y-1.5">
                <div
                  className="font-mono text-[10px] font-semibold tracking-widest"
                  style={{ color: catStyle.label }}
                >
                  {category}
                </div>

                {category === 'SCULPT' &&
                  renderToolsGrid(tools, 'grid-cols-3 sm:grid-cols-6 lg:grid-cols-11')}

                {category === 'MODULATE' && (
                  <div className="space-y-1.5">
                    {renderToolsGrid(
                      tools.slice(0, 7),
                      'grid-cols-2 sm:grid-cols-4 lg:grid-cols-7'
                    )}
                    {renderToolsGrid(
                      tools.slice(7),
                      'grid-cols-3 sm:grid-cols-6 lg:grid-cols-11'
                    )}
                  </div>
                )}

                {category === 'SPECTRAL' &&
                  renderToolsGrid(tools, 'grid-cols-3 sm:grid-cols-6 lg:grid-cols-12')}

                {category === 'TEXTURE' &&
                  renderToolsGrid(tools, 'grid-cols-2 sm:grid-cols-5 lg:grid-cols-10')}
              </div>
            );
          })}

          {/* Active Tool Hint Line matching screenshot */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs">
            <span className="text-[#7A8291]">
              Drag directly across the waveform below to paint where{' '}
              <strong className="text-[#00F0FF] font-medium">{activeTool.name}</strong>{' '}
              alters the sound
            </span>
            <p className="font-mono text-[11px] text-[#F59E0B] truncate">
              {activeTool.category} › {activeTool.description} {activeTool.axisHint}
            </p>
          </div>
        </section>

        {/* Central Interactive 2048-Sample Waveform Canvas */}
        <WaveformCanvas
          frames={frames}
          activeFrameIndex={activeFrameIndex}
          viewMode={viewMode}
          activeTool={activeTool}
          brushWidth={brushWidth}
          activeMask={visibleMask}
          onSelectFrame={setActiveFrameIndex}
          onStrokeStart={handleStrokeStart}
          onStrokeMove={handleStrokeMove}
          onStrokeEnd={handleStrokeEnd}
        />

        {/* Bottom 64-Frame Strip */}
        <FrameStrip
          frames={frames}
          activeFrameIndex={activeFrameIndex}
          anchorIndex={anchorIndex}
          viewMode={viewMode}
          canUndo={undoStack.length > 0}
          onSelectFrame={setActiveFrameIndex}
          onSetViewMode={setViewMode}
          onClearFrame={handleClearFrame}
          onInterpolateToEnd={handleInterpolateToEnd}
          onSetAnchor={() => {
            setAnchorIndex(activeFrameIndex);
            flashNotice(`Anchor set to Frame ${activeFrameIndex + 1}`);
          }}
          onMorphFromAnchor={handleMorphFromAnchor}
          onUndo={handleUndo}
        />

        {/* MPC Pad Performance Deck + Q-Link Macros + Save Waveform Bank */}
        <MpcAuditionDock
          macros={macros}
          isAuditioning={isAuditioning}
          savedWaveforms={savedWaveforms}
          onToggleAudition={handleToggleAudition}
          onUpdateMacro={(patch) => setMacros((m) => ({ ...m, ...patch }))}
          onSaveWaveform={handleSaveWaveform}
          onLoadSavedWaveform={handleLoadSavedWaveform}
          onDeleteSavedWaveform={(id) =>
            setSavedWaveforms((prev) => prev.filter((item) => item.id !== id))
          }
          onDownloadWav={handleDownloadWav}
        />
      </main>

      {/* Finalize & Export for MPC Modal */}
      {showSdkModal && (
        <SdkExportModal
          config={{
            ...sdkMeta,
            activeToolName: activeTool.name,
            activeFrameIndex,
            frames,
            macros,
          }}
          onUpdatePluginMeta={(patch) =>
            setSdkMeta((prev) => ({ ...prev, ...patch }))
          }
          onNormalizeActiveFrame={handleNormalizeActiveFrame}
          onDownloadZip={handleExportSdkZip}
          onDownloadWav={handleDownloadWav}
          onClose={() => setShowSdkModal(false)}
        />
      )}
    </div>
  );
}
