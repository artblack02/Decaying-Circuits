import React, { useEffect, useRef, useState } from 'react';
import { mpcAudioEngine } from '../audio/MpcAudioEngine';

interface OscilloscopeAnalyzerProps {
  accentColor?: string;
}

export const OscilloscopeAnalyzer: React.FC<OscilloscopeAnalyzerProps> = ({
  accentColor = '#E12D39',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [mode, setMode] = useState<'scope' | 'spectrum'>('scope');
  const [peakDb, setPeakDb] = useState<{ left: string; right: string; clipping: boolean }>({
    left: '-inf',
    right: '-inf',
    clipping: false,
  });

  useEffect(() => {
    let rafId = 0;
    const timeData = new Uint8Array(new ArrayBuffer(2048));
    const freqData = new Uint8Array(new ArrayBuffer(1024));
    let frameCounter = 0;

    const render = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          // Studio grid
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
          ctx.lineWidth = 1;
          for (let gx = 1; gx < 8; gx++) {
            const x = (w / 8) * gx;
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

          const hasAudio = mpcAudioEngine.getAnalyserData(timeData, freqData);

          if (mode === 'scope') {
            // Center zero-crossing line
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
            ctx.beginPath();
            ctx.moveTo(0, h / 2);
            ctx.lineTo(w, h / 2);
            ctx.stroke();

            ctx.strokeStyle = accentColor;
            ctx.lineWidth = 2;
            ctx.beginPath();

            if (!hasAudio) {
              ctx.moveTo(0, h / 2);
              ctx.lineTo(w, h / 2);
            } else {
              // Trigger on rising zero-crossing for stable waveform lock
              let triggerIndex = 0;
              for (let i = 1; i < timeData.length / 2; i++) {
                if (timeData[i - 1] < 128 && timeData[i] >= 128) {
                  triggerIndex = i;
                  break;
                }
              }
              const visibleSamples = 512;
              const sliceWidth = w / visibleSamples;
              for (let i = 0; i < visibleSamples; i++) {
                const v = (timeData[triggerIndex + i] - 128) / 128;
                const y = h / 2 + v * (h * 0.44);
                const x = i * sliceWidth;
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
              }
            }
            ctx.stroke();
          } else {
            // Logarithmic FFT bars
            const barCount = 48;
            const barWidth = w / barCount - 2;
            for (let b = 0; b < barCount; b++) {
              const bin = hasAudio
                ? Math.min(freqData.length - 1, Math.floor(Math.pow(b / barCount, 1.8) * 340))
                : 0;
              const mag = hasAudio ? freqData[bin] / 255 : 0;
              const barH = Math.max(2, mag * (h - 10));
              ctx.fillStyle = mag > 0.82 ? '#F59E0B' : accentColor;
              ctx.fillRect(b * (barWidth + 2), h - barH, barWidth, barH);
            }
          }

          frameCounter++;
          if (frameCounter % 5 === 0) {
            const peaks = mpcAudioEngine.getPeakLevels();
            const toDb = (amp: number) =>
              amp < 0.0008 ? '-inf' : (20 * Math.log10(amp)).toFixed(1);
            setPeakDb({
              left: toDb(peaks.left),
              right: toDb(peaks.right),
              clipping: peaks.left > 0.99 || peaks.right > 0.99,
            });
          }
        }
      }
      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [mode, accentColor]);

  return (
    <div className="flex flex-col gap-2.5 rounded-lg border border-[#242832] bg-[#101216] p-3.5">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-[#D5DAE3]">Audio Output Monitor</span>
          <span className="font-mono text-[11px] text-[#8D95A5] tabular-nums">
            L {peakDb.left} dB / R {peakDb.right} dB
          </span>
          {peakDb.clipping && (
            <span className="font-mono text-[11px] font-semibold text-[#F59E0B]">
              CLIP
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 rounded-md bg-[#181B22] p-0.5 border border-[#262A34]">
          <button
            type="button"
            onClick={() => setMode('scope')}
            className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              mode === 'scope'
                ? 'bg-[#252A35] text-[#F2F4F8]'
                : 'text-[#8D95A5] hover:text-[#D5DAE3]'
            }`}
          >
            Oscilloscope
          </button>
          <button
            type="button"
            onClick={() => setMode('spectrum')}
            className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              mode === 'spectrum'
                ? 'bg-[#252A35] text-[#F2F4F8]'
                : 'text-[#8D95A5] hover:text-[#D5DAE3]'
            }`}
          >
            FFT Spectrum
          </button>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        width={640}
        height={132}
        className="w-full h-[132px] rounded border border-[#1E222B] bg-[#090A0D]"
      />
    </div>
  );
};
