import React, { useCallback, useEffect, useRef, useState } from 'react';
import { WAVEFORM_SAMPLES } from '../data/wavetableTools';
import { ToolCategory, WavetableToolDef } from '../types/wavetable';

interface WaveformCanvasProps {
  frames: Float32Array[];
  activeFrameIndex: number;
  viewMode: '2d' | '3d';
  activeTool: WavetableToolDef;
  brushWidth: number;
  activeMask: Float32Array | null;
  onSelectFrame: (idx: number) => void;
  onStrokeStart: (normX: number, ampY: number) => void;
  onStrokeMove: (normX: number, ampY: number) => void;
  onStrokeEnd: () => void;
}

const CATEGORY_HEX: Record<ToolCategory, string> = {
  SCULPT: '#00F0FF',
  MODULATE: '#D946EF',
  SPECTRAL: '#818CF8',
  TEXTURE: '#F59E0B',
};

export const WaveformCanvas: React.FC<WaveformCanvasProps> = ({
  frames,
  activeFrameIndex,
  viewMode,
  activeTool,
  brushWidth,
  activeMask,
  onSelectFrame,
  onStrokeStart,
  onStrokeMove,
  onStrokeEnd,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(null);

  const frame = frames[activeFrameIndex] ?? frames[0];

  // Resize observer for crisp HiDPI canvas rendering
  const [canvasSize, setCanvasSize] = useState({ width: 1200, height: 340 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const obs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(400, Math.floor(entry.contentRect.width));
        const h = Math.max(260, Math.floor(entry.contentRect.height));
        setCanvasSize({ width: w, height: h });
      }
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Draw 2D waveform + painted effect mask OR 3D stacked wavetable
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = canvasSize.width * dpr;
    canvas.height = canvasSize.height * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.scale(dpr, dpr);
    const w = canvasSize.width;
    const h = canvasSize.height;

    ctx.clearRect(0, 0, w, h);

    if (viewMode === '3d') {
      // Render populated frames (plus every 4th frame for depth) in isometric waterfall
      const activeIndices: number[] = [];
      for (let i = 0; i < frames.length; i++) {
        let hasSig = false;
        for (let s = 0; s < WAVEFORM_SAMPLES; s += 16) {
          if (Math.abs(frames[i][s]) > 0.002) {
            hasSig = true;
            break;
          }
        }
        if (hasSig || i === activeFrameIndex || i % 4 === 0) {
          activeIndices.push(i);
        }
      }
      const sliceList = activeIndices.slice(0, 24);
      const count = Math.max(1, sliceList.length);

      sliceList.forEach((fIdx, pos) => {
        const depthNorm = count === 1 ? 0.5 : pos / (count - 1);
        const offsetX = 28 + depthNorm * 95;
        const baseY = h - 38 - depthNorm * (h - 90);
        const traceW = w - 150;
        const ampScale = 34 * (1 - depthNorm * 0.25);
        const isCurrent = fIdx === activeFrameIndex;

        ctx.beginPath();
        const buf = frames[fIdx];
        const step = 8;
        for (let i = 0; i < WAVEFORM_SAMPLES; i += step) {
          const x = offsetX + (i / (WAVEFORM_SAMPLES - 1)) * traceW;
          const y = baseY - buf[i] * ampScale;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = isCurrent ? '#00F0FF' : 'rgba(0, 240, 255, 0.26)';
        ctx.lineWidth = isCurrent ? 2.2 : 1;
        ctx.stroke();
      });
      return;
    }

    // 2D Interactive Waveform Canvas
    // 1. Subtle studio grid
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
    ctx.lineWidth = 1;
    for (let gx = 1; gx < 16; gx++) {
      const x = (w / 16) * gx;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let gy = 1; gy < 4; gy++) {
      const y = (h / 4) * gy;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Center 0.0 line
    const midY = h / 2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(w, midY);
    ctx.stroke();

    // 2. Active Effect Paint Mask Highlight (shows WHERE on the waveform the effect is modifying the wave)
    if (activeMask && activeTool.id !== 'draw') {
      const accentHex = CATEGORY_HEX[activeTool.category];
      ctx.save();
      ctx.fillStyle = accentHex;
      for (let px = 0; px < w; px += 3) {
        const sIdx = Math.min(
          WAVEFORM_SAMPLES - 1,
          Math.floor((px / w) * WAVEFORM_SAMPLES)
        );
        const m = activeMask[sIdx];
        if (m > 0.02) {
          ctx.globalAlpha = m * 0.16;
          ctx.fillRect(px, 0, 3, h);
        }
      }
      ctx.restore();
    }

    // 3. Hover Brush Guide Ring / Span
    if (hoverPos && activeTool.id !== 'draw') {
      const brushPx = brushWidth * w;
      const hx = hoverPos.x * w;
      const hy = (1 - (hoverPos.y + 1) / 2) * h;
      ctx.save();
      ctx.fillStyle = 'rgba(0, 240, 255, 0.05)';
      ctx.fillRect(hx - brushPx, 0, brushPx * 2, h);
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.35)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(hx - brushPx, 0);
      ctx.lineTo(hx - brushPx, h);
      ctx.moveTo(hx + brushPx, 0);
      ctx.lineTo(hx + brushPx, h);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.beginPath();
      ctx.arc(hx, hy, 5, 0, Math.PI * 2);
      ctx.fillStyle = CATEGORY_HEX[activeTool.category];
      ctx.fill();
      ctx.restore();
    }

    // 4. Filled subtle cyan area under waveform toward center line
    const padY = 14;
    const ampPx = h / 2 - padY;

    ctx.beginPath();
    ctx.moveTo(0, midY);
    for (let px = 0; px <= w; px++) {
      const sIdx = Math.min(
        WAVEFORM_SAMPLES - 1,
        Math.round((px / w) * (WAVEFORM_SAMPLES - 1))
      );
      const y = midY - frame[sIdx] * ampPx;
      ctx.lineTo(px, y);
    }
    ctx.lineTo(w, midY);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(0, 240, 255, 0.16)');
    grad.addColorStop(0.5, 'rgba(0, 240, 255, 0.04)');
    grad.addColorStop(1, 'rgba(0, 240, 255, 0.16)');
    ctx.fillStyle = grad;
    ctx.fill();

    // 5. Crisp Electric-Cyan Glowing Waveform Trace
    ctx.save();
    ctx.shadowColor = '#00F0FF';
    ctx.shadowBlur = 10;
    ctx.strokeStyle = '#00F0FF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let px = 0; px <= w; px++) {
      const sIdx = Math.min(
        WAVEFORM_SAMPLES - 1,
        Math.round((px / w) * (WAVEFORM_SAMPLES - 1))
      );
      const y = midY - frame[sIdx] * ampPx;
      if (px === 0) ctx.moveTo(px, y);
      else ctx.lineTo(px, y);
    }
    ctx.stroke();
    ctx.restore();
  }, [
    frame,
    frames,
    activeFrameIndex,
    viewMode,
    canvasSize,
    activeMask,
    activeTool,
    brushWidth,
    hoverPos,
  ]);

  const extractNormalizedCoords = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const normX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const rawY = (e.clientY - rect.top) / rect.height;
      // Convert Y to [-1, +1] amplitude (+1 top, -1 bottom)
      const ampY = Math.max(-1, Math.min(1, 1 - rawY * 2));
      return { normX, ampY };
    },
    []
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (viewMode === '3d') {
      // Allow clicking vertically in 3D view to switch frames
      const rect = e.currentTarget.getBoundingClientRect();
      const relY = 1 - (e.clientY - rect.top) / rect.height;
      const targetFrame = Math.min(
        frames.length - 1,
        Math.max(0, Math.round(relY * 23))
      );
      onSelectFrame(targetFrame);
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    const { normX, ampY } = extractNormalizedCoords(e);
    setIsDrawing(true);
    setHoverPos({ x: normX, y: ampY });
    onStrokeStart(normX, ampY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { normX, ampY } = extractNormalizedCoords(e);
    setHoverPos({ x: normX, y: ampY });
    if (isDrawing && viewMode === '2d') {
      onStrokeMove(normX, ampY);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isDrawing) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      setIsDrawing(false);
      onStrokeEnd();
    }
  };

  return (
    <div className="flex flex-col rounded-md border border-[#1E232E] bg-[#060709] overflow-hidden">
      {/* Top Waveform Info Bar */}
      <div className="flex items-center justify-between px-3.5 py-2 border-b border-[#141820] bg-[#0A0C10]">
        <div className="flex items-center gap-3">
          <span className="font-mono text-[11px] font-medium tracking-wider text-[#7A8291]">
            WAVEFORM · FRAME {activeFrameIndex + 1}
          </span>
          <span className="font-mono text-[11px] text-[#00F0FF]/80">
            {activeTool.id === 'draw'
              ? 'Freehand Draw Active'
              : `Painting ${activeTool.name} Region`}
          </span>
        </div>

        <span className="font-mono text-[11px] font-semibold text-[#00F0FF] tabular-nums">
          {WAVEFORM_SAMPLES} SMPL
        </span>
      </div>

      {/* Main Canvas Viewport */}
      <div ref={containerRef} className="relative h-[320px] sm:h-[360px] w-full">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={() => {
            setHoverPos(null);
            if (isDrawing) {
              setIsDrawing(false);
              onStrokeEnd();
            }
          }}
          className="h-full w-full block cursor-crosshair touch-none"
        />
      </div>

      {/* Bottom Axis Scale */}
      <div className="flex items-center justify-between px-3.5 py-1.5 border-t border-[#141820] bg-[#0A0C10] font-mono text-[10px] text-[#5B6373] tabular-nums">
        <span>-1.0</span>
        <span>0.0</span>
        <span>+1.0</span>
      </div>
    </div>
  );
};
