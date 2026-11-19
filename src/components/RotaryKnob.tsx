import React, { useCallback, useRef, useState } from 'react';
import { ParameterCurve } from '../types/plugin';

interface RotaryKnobProps {
  label: string;
  value: number;
  min: number;
  max: number;
  defaultValue: number;
  unit?: string;
  curve?: ParameterCurve;
  step?: number;
  options?: string[];
  accentColor?: string;
  size?: 'sm' | 'md' | 'lg';
  qlinkTag?: string | null;
  onChange: (nextValue: number) => void;
}

export function normalizeValue(
  val: number,
  min: number,
  max: number,
  curve: ParameterCurve = 'linear'
): number {
  const clamped = Math.min(max, Math.max(min, val));
  if (max === min) return 0;
  if (curve === 'log' && min > 0 && max > min) {
    return Math.log(clamped / min) / Math.log(max / min);
  }
  return (clamped - min) / (max - min);
}

export function denormalizeValue(
  norm: number,
  min: number,
  max: number,
  curve: ParameterCurve = 'linear',
  step?: number
): number {
  const n = Math.min(1, Math.max(0, norm));
  let val =
    curve === 'log' && min > 0 && max > min
      ? min * Math.pow(max / min, n)
      : min + n * (max - min);

  if (step && step > 0) {
    val = Math.round(val / step) * step;
  }
  return Math.min(max, Math.max(min, val));
}

export function formatParamValue(
  value: number,
  unit = '',
  options?: string[],
  step?: number
): string {
  if (options && options.length > 0) {
    const idx = Math.min(options.length - 1, Math.max(0, Math.round(value)));
    return options[idx];
  }
  const abs = Math.abs(value);
  let numStr: string;
  if (step && step >= 1) {
    numStr = Math.round(value).toString();
  } else if (abs >= 1000) {
    numStr = `${(value / 1000).toFixed(2)}k`;
  } else if (abs >= 100) {
    numStr = Math.round(value).toString();
  } else if (abs >= 10) {
    numStr = value.toFixed(1);
  } else {
    numStr = value.toFixed(2);
  }
  return unit ? `${numStr} ${unit}` : numStr;
}

export const RotaryKnob: React.FC<RotaryKnobProps> = ({
  label,
  value,
  min,
  max,
  defaultValue,
  unit = '',
  curve = 'linear',
  step,
  options,
  accentColor = '#E12D39',
  size = 'md',
  qlinkTag,
  onChange,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const startYRef = useRef(0);
  const startNormRef = useRef(0);

  const norm = normalizeValue(value, min, max, curve);
  const startAngle = -135;
  const endAngle = 135;
  const currentAngle = startAngle + norm * (endAngle - startAngle);

  const dim = size === 'sm' ? 48 : size === 'lg' ? 68 : 56;
  const cx = dim / 2;
  const cy = dim / 2;
  const r = dim * 0.38;

  const polarToCartesian = (angleDeg: number, radius: number) => {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return {
      x: cx + radius * Math.cos(rad),
      y: cy + radius * Math.sin(rad),
    };
  };

  const describeArc = (startDeg: number, endDeg: number, radius: number) => {
    const start = polarToCartesian(endDeg, radius);
    const end = polarToCartesian(startDeg, radius);
    const largeArc = endDeg - startDeg <= 180 ? '0' : '1';
    return `M ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArc} 0 ${end.x} ${end.y}`;
  };

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      startYRef.current = e.clientY;
      startNormRef.current = norm;
      setIsDragging(true);
    },
    [norm]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isDragging) return;
      const sensitivity = e.shiftKey ? 360 : 140;
      const deltaNorm = (startYRef.current - e.clientY) / sensitivity;
      const nextNorm = Math.min(1, Math.max(0, startNormRef.current + deltaNorm));
      const nextVal = denormalizeValue(nextNorm, min, max, curve, step);
      onChange(nextVal);
    },
    [isDragging, min, max, curve, step, onChange]
  );

  const handlePointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (isDragging) {
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        // ignore if already released
      }
      setIsDragging(false);
    }
  }, [isDragging]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const delta = e.shiftKey ? 0.01 : 0.04;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      e.preventDefault();
      const nextVal = denormalizeValue(norm + delta, min, max, curve, step);
      onChange(nextVal);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const nextVal = denormalizeValue(norm - delta, min, max, curve, step);
      onChange(nextVal);
    }
  };

  const indicatorStart = polarToCartesian(currentAngle, r * 0.25);
  const indicatorEnd = polarToCartesian(currentAngle, r * 0.72);

  return (
    <div className="flex flex-col items-center select-none gap-1.5 min-w-[74px]">
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={Number(value.toFixed(2))}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={() => onChange(defaultValue)}
        onKeyDown={handleKeyDown}
        title={`${label} (Drag vertically, Shift for fine control, Double-click to reset)`}
        className="relative cursor-ns-resize rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E12D39] touch-none"
      >
        <svg width={dim} height={dim} viewBox={`0 0 ${dim} ${dim}`}>
          {/* Track Arc */}
          <path
            d={describeArc(startAngle, endAngle, r)}
            fill="none"
            stroke="#262A34"
            strokeWidth={3.5}
            strokeLinecap="round"
          />
          {/* Active Value Arc */}
          {norm > 0.005 && (
            <path
              d={describeArc(startAngle, currentAngle, r)}
              fill="none"
              stroke={accentColor}
              strokeWidth={3.5}
              strokeLinecap="round"
            />
          )}
          {/* Machined Knob Cap */}
          <circle
            cx={cx}
            cy={cy}
            r={r * 0.78}
            fill={isDragging ? '#222631' : '#181B22'}
            stroke="#323745"
            strokeWidth={1.25}
          />
          {/* Pointer Line */}
          <line
            x1={indicatorStart.x}
            y1={indicatorStart.y}
            x2={indicatorEnd.x}
            y2={indicatorEnd.y}
            stroke="#F2F4F8"
            strokeWidth={2}
            strokeLinecap="round"
          />
        </svg>
      </div>

      <div className="flex flex-col items-center text-center leading-tight">
        <span className="text-[11px] font-medium text-[#D5DAE3] truncate max-w-[84px]">
          {label}
        </span>
        <span className="font-mono text-[11px] text-[#8D95A5] tabular-nums">
          {formatParamValue(value, unit, options, step)}
        </span>
        {qlinkTag && (
          <span className="font-mono text-[10px] text-[#E12D39]/90 mt-0.5">
            {qlinkTag}
          </span>
        )}
      </div>
    </div>
  );
};
