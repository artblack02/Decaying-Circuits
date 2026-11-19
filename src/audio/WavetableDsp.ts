import { WAVEFORM_SAMPLES } from '../data/wavetableTools';

const N = WAVEFORM_SAMPLES;
const TWO_PI = Math.PI * 2;

export function paintBrushMask(
  mask: Float32Array,
  normX: number,
  prevNormX: number,
  brushWidth = 0.085,
  strength = 1.0
): void {
  const x0 = Math.max(0, Math.min(1, prevNormX));
  const x1 = Math.max(0, Math.min(1, normX));
  const steps = Math.max(1, Math.ceil(Math.abs(x1 - x0) * N * 0.5));
  const radiusSamples = Math.max(12, brushWidth * N);

  for (let s = 0; s <= steps; s++) {
    const cx = (x0 + ((x1 - x0) * s) / steps) * (N - 1);
    const start = Math.max(0, Math.floor(cx - radiusSamples));
    const end = Math.min(N - 1, Math.ceil(cx + radiusSamples));
    for (let i = start; i <= end; i++) {
      const d = (i - cx) / radiusSamples;
      const weight = Math.exp(-d * d * 2.6) * strength;
      if (weight > mask[i]) {
        mask[i] = Math.min(1, weight);
      }
    }
  }
}

export function paintDrawStroke(
  frame: Float32Array,
  prevX: number,
  prevY: number,
  nextX: number,
  nextY: number
): Float32Array {
  const out = new Float32Array(frame);
  const idx0 = Math.max(0, Math.min(N - 1, Math.round(prevX * (N - 1))));
  const idx1 = Math.max(0, Math.min(N - 1, Math.round(nextX * (N - 1))));
  const amp0 = Math.max(-1, Math.min(1, prevY));
  const amp1 = Math.max(-1, Math.min(1, nextY));

  const lo = Math.min(idx0, idx1);
  const hi = Math.max(idx0, idx1);
  const span = Math.max(1, hi - lo);

  for (let i = lo; i <= hi; i++) {
    const t = idx1 >= idx0 ? (i - lo) / span : 1 - (i - lo) / span;
    out[i] = amp0 + (amp1 - amp0) * t;
  }
  return out;
}

function sampleLinear(buf: Float32Array, floatIdx: number): number {
  let wrapped = floatIdx % N;
  if (wrapped < 0) wrapped += N;
  const i0 = Math.floor(wrapped);
  const i1 = (i0 + 1) % N;
  const frac = wrapped - i0;
  return buf[i0] + frac * (buf[i1] - buf[i0]);
}

// Fast 64-harmonic DFT/iDFT for Spectral tools (<1ms for 2048 samples)
function computeHarmonics(buf: Float32Array, numHarmonics = 64) {
  const re = new Float32Array(numHarmonics + 1);
  const im = new Float32Array(numHarmonics + 1);
  // Subsample by 4 for 512-point DFT (covers up to harmonic 64 cleanly & ultra-fast)
  const stride = 4;
  const pts = N / stride;
  for (let k = 1; k <= numHarmonics; k++) {
    let sumRe = 0;
    let sumIm = 0;
    const stepAngle = (TWO_PI * k) / pts;
    for (let n = 0; n < pts; n++) {
      const val = buf[n * stride];
      const ang = stepAngle * n;
      sumRe += val * Math.cos(ang);
      sumIm -= val * Math.sin(ang);
    }
    re[k] = (2 * sumRe) / pts;
    im[k] = (2 * sumIm) / pts;
  }
  return { re, im };
}

function synthesizeFromHarmonics(
  re: Float32Array,
  im: Float32Array,
  numHarmonics = 64
): Float32Array {
  const out = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const baseAngle = (TWO_PI * i) / N;
    let sum = 0;
    for (let k = 1; k <= numHarmonics; k++) {
      const a = baseAngle * k;
      sum += re[k] * Math.cos(a) - im[k] * Math.sin(a);
    }
    out[i] = Math.max(-1, Math.min(1, sum));
  }
  return out;
}

export function applyToolToFrame(
  baseFrame: Float32Array,
  mask: Float32Array,
  toolId: string,
  centerX: number,
  intensityY: number
): Float32Array {
  const out = new Float32Array(baseFrame);
  const depth = Math.max(0.05, Math.min(1, intensityY));
  const cx = Math.max(0, Math.min(1, centerX));

  // Precompute spectral harmonics if spectral tool
  const spectralIds = new Set([
    'tilt', 'harmonize', 'chord', 'notch', 'formant', 'peak',
    'cheby', 'freeze', 'fractal', 'time_skew', 'sieve', 'de_resonat',
  ]);

  if (spectralIds.has(toolId)) {
    const H = 64;
    const { re, im } = computeHarmonics(baseFrame, H);
    const modRe = new Float32Array(re);
    const modIm = new Float32Array(im);

    for (let k = 1; k <= H; k++) {
      const mag = Math.hypot(re[k], im[k]);
      const phase = Math.atan2(im[k], re[k]);
      const normK = k / H;
      let nextMag = mag;
      let nextPhase = phase;

      switch (toolId) {
        case 'tilt': {
          const slope = (cx - 0.5) * 4 * depth;
          nextMag = mag * Math.pow(Math.max(0.1, k / 8), slope * 0.5);
          break;
        }
        case 'harmonize': {
          if (k % 2 === 0 || k % 3 === 0) {
            nextMag = mag * (1 + depth * 1.4) + 0.08 * depth / Math.sqrt(k);
          }
          break;
        }
        case 'chord': {
          const chordHarmonics = [1, 3, 4, 5, 7, 10, 12, 15];
          if (chordHarmonics.includes(k)) {
            nextMag = Math.max(mag, (0.28 * depth) / Math.sqrt(k));
          }
          break;
        }
        case 'notch': {
          const dist = Math.abs(normK - cx);
          const atten = dist < 0.09 ? 1 - depth * (1 - dist / 0.09) : 1;
          nextMag = mag * atten;
          break;
        }
        case 'formant': {
          const f1 = 0.06 + cx * 0.16;
          const f2 = 0.22 + (1 - cx) * 0.35;
          const boost =
            Math.exp(-Math.pow((normK - f1) * 14, 2)) +
            0.7 * Math.exp(-Math.pow((normK - f2) * 12, 2));
          nextMag = mag * (0.35 + boost * (1.2 + depth * 2.5));
          break;
        }
        case 'peak': {
          const boost = Math.exp(-Math.pow((normK - cx) * 12, 2));
          nextMag = mag * (1 + boost * depth * 3.5) + boost * 0.12 * depth;
          break;
        }
        case 'cheby': {
          const order = 2 + Math.round(cx * 6);
          if (k % order === 0 || k === order) {
            nextMag = mag + 0.25 * depth / (1 + k * 0.15);
          }
          break;
        }
        case 'freeze': {
          nextPhase = phase + Math.sin(k * (1 + cx * 9)) * Math.PI * depth;
          break;
        }
        case 'fractal': {
          const srcIdx = Math.max(1, Math.floor(k / 2));
          nextMag = mag * (1 - depth * 0.4) + Math.hypot(re[srcIdx], im[srcIdx]) * depth * 0.65;
          break;
        }
        case 'time_skew': {
          nextPhase = phase + k * k * 0.02 * depth * (cx - 0.5) * 4;
          break;
        }
        case 'sieve': {
          const stride = 2 + Math.round(cx * 3);
          if (k % stride !== 1) {
            nextMag = mag * (1 - depth * 0.92);
          }
          break;
        }
        case 'de_resonat': {
          const cap = 0.45 - depth * 0.32;
          if (mag > cap) nextMag = cap + (mag - cap) * 0.2;
          break;
        }
      }

      modRe[k] = nextMag * Math.cos(nextPhase);
      modIm[k] = nextMag * Math.sin(nextPhase);
    }

    const spectralBuf = synthesizeFromHarmonics(modRe, modIm, H);
    for (let i = 0; i < N; i++) {
      const m = mask[i];
      if (m > 0.001) {
        out[i] = baseFrame[i] * (1 - m) + spectralBuf[i] * m;
      }
    }
    return out;
  }

  // Time-domain & Texture DSP tools masked directly where user draws on waveform
  let lp = 0;
  let hpPrevIn = 0;
  let hpPrevOut = 0;
  let apState = 0;

  for (let i = 0; i < N; i++) {
    const m = mask[i];
    const x = baseFrame[i];
    const t = i / N;
    const p = t * TWO_PI;

    let fx = x;

    switch (toolId) {
      case 'warp': {
        const shift = Math.sin((t - cx) * TWO_PI) * depth * 180;
        fx = sampleLinear(baseFrame, i + shift);
        break;
      }
      case 'mirror': {
        const mirrored = -baseFrame[N - 1 - i];
        fx = x * (1 - depth) + mirrored * depth;
        break;
      }
      case 'blur': {
        const span = Math.max(2, Math.round(depth * 24));
        let sum = 0;
        for (let k = -span; k <= span; k++) {
          sum += sampleLinear(baseFrame, i + k);
        }
        fx = sum / (span * 2 + 1);
        break;
      }
      case 'edge': {
        const diff = sampleLinear(baseFrame, i + 2) - sampleLinear(baseFrame, i - 2);
        fx = x + diff * depth * 2.2;
        break;
      }
      case 'rectify': {
        fx = x * (1 - depth) + Math.abs(x) * depth;
        break;
      }
      case 'transient': {
        const gain = 1 + depth * 2.5 * Math.exp(-Math.pow((t - cx) * 8, 2));
        fx = Math.tanh(x * gain);
        break;
      }
      case 'flatten': {
        fx = x * (1 - depth * 0.92);
        break;
      }
      case 'phase_dist': {
        const knee = 0.15 + cx * 0.7;
        const warpedT = t < knee ? (t / knee) * 0.5 : 0.5 + ((t - knee) / (1 - knee)) * 0.5;
        const blendedIdx = (t * (1 - depth) + warpedT * depth) * N;
        fx = sampleLinear(baseFrame, blendedIdx);
        break;
      }
      case 'morph': {
        const tri = 1 - 4 * Math.abs(Math.round(t - 0.25) - (t - 0.25));
        fx = x * (1 - depth) + tri * depth;
        break;
      }
      case 'vector': {
        const saw = 1 - 2 * t;
        const sq = t < 0.5 ? 0.9 : -0.9;
        const target = saw * (1 - cx) + sq * cx;
        fx = x * (1 - depth) + target * depth;
        break;
      }
      case 'fm': {
        const ratio = 2 + Math.round(cx * 14);
        const modIdx = depth * 110;
        const displaced = i + Math.sin(p * ratio) * modIdx;
        fx = sampleLinear(baseFrame, displaced);
        break;
      }
      case 'comb_filter': {
        const tap = Math.max(8, Math.round(16 + cx * 240));
        fx = x * 0.65 + sampleLinear(baseFrame, i - tap) * depth * 0.65;
        break;
      }
      case 'phase': {
        fx = sampleLinear(baseFrame, i + depth * 512);
        break;
      }
      case 'fold': {
        const gain = 1 + depth * 5.5;
        fx = Math.sin(x * gain * 1.4);
        break;
      }
      case 'sync': {
        const syncRatio = 1 + depth * 4;
        const syncIdx = ((i * syncRatio) % N);
        fx = sampleLinear(baseFrame, syncIdx);
        break;
      }
      case 'ring': {
        const mult = 3 + Math.round(cx * 18);
        const ring = x * Math.sin(p * mult);
        fx = x * (1 - depth) + ring * depth * 1.4;
        break;
      }
      case 'allpass': {
        const a = -0.85 + depth * 1.6;
        const y = a * x + apState;
        apState = x - a * y;
        fx = y;
        break;
      }
      case 'low_pass': {
        const alpha = Math.max(0.015, 0.35 * (1 - depth * 0.9));
        lp += alpha * (x - lp);
        fx = lp;
        break;
      }
      case 'high_pass': {
        const r = 0.85 + depth * 0.13;
        const y = r * (hpPrevOut + x - hpPrevIn);
        hpPrevIn = x;
        hpPrevOut = y;
        fx = y;
        break;
      }
      case 'stretch': {
        const local = cx * N + (i - cx * N) * (1 - depth * 0.65);
        fx = sampleLinear(baseFrame, local);
        break;
      }
      case 'harmonic_pin': {
        const pinEnv = Math.sin(p * 2);
        fx = x * (1 - depth * 0.4) + Math.sign(pinEnv) * Math.abs(x) * depth * 0.7;
        break;
      }
      case 'saturate': {
        const drive = 1 + depth * 7;
        fx = Math.tanh(x * drive) / Math.tanh(drive);
        break;
      }
      case 'resonator': {
        const resFreq = 8 + Math.round(cx * 36);
        fx = x * 0.55 + Math.sin(p * resFreq) * Math.exp(-Math.abs(t - cx) * (6 - depth * 4)) * depth * 0.6;
        break;
      }
      case 'feedback_fold': {
        const fb = sampleLinear(baseFrame, i - 12) * 0.45 * depth;
        fx = Math.sin((x + fb) * (1.5 + depth * 4));
        break;
      }
      case 'drift': {
        fx = sampleLinear(baseFrame, i + Math.sin(p * 2 + cx * 6) * depth * 45) * (0.9 + 0.1 * Math.cos(p * 3));
        break;
      }
      case 'resonant_lp': {
        const alpha = 0.04 + (1 - cx) * 0.25;
        lp += alpha * (x - lp);
        const ripple = Math.sin(p * (14 + Math.round((1 - cx) * 24))) * depth * 0.25 * Math.abs(x);
        fx = lp + ripple;
        break;
      }
      case 'octave': {
        const oct = sampleLinear(baseFrame, (i * 2) % N);
        fx = x * (1 - depth * 0.5) + oct * depth * 0.65;
        break;
      }
      case 'wrap': {
        const g = 1 + depth * 3.2;
        let v = x * g;
        while (v > 1) v -= 2;
        while (v < -1) v += 2;
        fx = v;
        break;
      }
      case 'dust': {
        const hash = Math.sin(i * 12.9898 + cx * 78.233) * 43758.5453;
        const frac = hash - Math.floor(hash);
        const spike = frac > 1 - depth * 0.04 ? (frac - 0.96) * 18 : 0;
        fx = x + spike;
        break;
      }
      case 'ripple': {
        const dist = Math.abs(t - cx);
        const rip = Math.sin(dist * 95) * Math.exp(-dist * 7) * depth * 0.55;
        fx = x + rip;
        break;
      }
      case 'crush': {
        const holdStep = Math.max(1, Math.round(1 + depth * 42));
        const heldIdx = Math.floor(i / holdStep) * holdStep;
        const levels = Math.max(3, Math.round(28 - depth * 23));
        fx = Math.round(baseFrame[heldIdx] * levels) / levels;
        break;
      }
      case 'shimmer': {
        const sh =
          Math.sin(p * 16) * 0.22 +
          Math.sin(p * 24 + 0.9) * 0.16 +
          Math.sin(p * 32 + 1.7) * 0.12;
        fx = x * (1 - depth * 0.25) + sh * depth;
        break;
      }
      case 'gate': {
        const gateWindow = Math.sin(p * (4 + Math.round(cx * 10)));
        fx = gateWindow > -1 + depth * 1.4 ? x : 0;
        break;
      }
      case 'noise_scatter': {
        const hash = Math.sin(i * 91.73 + cx * 19.3) * 9137.41;
        const noise = (hash - Math.floor(hash)) * 2 - 1;
        fx = x * (1 - depth * 0.35) + noise * depth * 0.45;
        break;
      }
      case 'prism': {
        // Refracts a fan of detuned high partials — lush metallic sparkle
        const prismFan =
          Math.sin(p * 23 + Math.sin(p * 2) * 1.2) * 0.28 +
          Math.sin(p * 31 + Math.cos(p * 3) * 1.5) * 0.24 +
          Math.sin(p * 41 + 0.7) * 0.18 +
          Math.sin(p * 53 + Math.sin(p * 5)) * 0.14;
        fx = x * (1 - depth * 0.25) + prismFan * depth;
        break;
      }
      case 'aurora': {
        const bloom =
          sampleLinear(baseFrame, i + 29) * 0.35 +
          sampleLinear(baseFrame, i - 47) * 0.35 +
          Math.sin(p * 19) * 0.18;
        fx = x * (1 - depth * 0.5) + bloom * depth;
        break;
      }
      case 'glint': {
        const env = Math.pow(Math.abs(x), 1.4);
        const high = Math.sin(p * 47) * env * depth * 0.75;
        fx = x + high;
        break;
      }
      case 'granulate': {
        const grainSize = 32;
        const grainIdx = Math.floor(i / grainSize);
        const offset = ((grainIdx * 37) % 192) - 96;
        fx = x * (1 - depth) + sampleLinear(baseFrame, i + offset) * depth;
        break;
      }
      default:
        fx = x;
    }

    if (m > 0.001) {
      out[i] = Math.max(-1, Math.min(1, x * (1 - m) + fx * m));
    }
  }

  return out;
}

export function interpolateFrames(
  frames: Float32Array[],
  startIdx: number,
  endIdx: number
): Float32Array[] {
  const lo = Math.min(startIdx, endIdx);
  const hi = Math.max(startIdx, endIdx);
  if (hi - lo <= 1) return frames;

  const next = frames.map((f) => new Float32Array(f));
  const a = next[lo];
  const b = next[hi];
  for (let idx = lo + 1; idx < hi; idx++) {
    const t = (idx - lo) / (hi - lo);
    const dest = next[idx];
    for (let i = 0; i < N; i++) {
      dest[i] = a[i] * (1 - t) + b[i] * t;
    }
  }
  return next;
}

export function encodeWavetableWav(
  samples: Float32Array,
  sampleRate = 44100
): Blob {
  const numSamples = samples.length;
  const bytesPerSample = 2; // 16-bit PCM
  const dataSize = numSamples * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * bytesPerSample, true);
  view.setUint16(32, bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export interface FrameHealthReport {
  hasSignal: boolean;
  dcOffset: number;
  peakAmplitude: number;
  loopDiscontinuity: number;
  isHardwareReady: boolean;
}

export function inspectFrameHealth(frame: Float32Array): FrameHealthReport {
  let sum = 0;
  let peak = 0;
  for (let i = 0; i < N; i++) {
    const v = frame[i];
    sum += v;
    const abs = Math.abs(v);
    if (abs > peak) peak = abs;
  }
  const dcOffset = sum / N;
  const loopDiscontinuity = Math.abs(frame[0] - frame[N - 1]);
  const hasSignal = peak > 0.005;
  const isHardwareReady =
    hasSignal && Math.abs(dcOffset) < 0.04 && loopDiscontinuity < 0.08 && peak <= 1.0;

  return {
    hasSignal,
    dcOffset,
    peakAmplitude: peak,
    loopDiscontinuity,
    isHardwareReady,
  };
}

export function normalizeAndCenterFrame(frame: Float32Array): Float32Array {
  const out = new Float32Array(frame);

  // 1. Remove DC offset so wavetable does not thump or shift bias on MPC hardware
  let sum = 0;
  for (let i = 0; i < N; i++) sum += out[i];
  const mean = sum / N;
  for (let i = 0; i < N; i++) out[i] -= mean;

  // 2. Smooth 16-sample crossfade at loop seam (index 0 <-> N-1) for click-free cycling
  const seamLen = 16;
  const midEdge = (out[0] + out[N - 1]) * 0.5;
  for (let k = 0; k < seamLen; k++) {
    const t = k / seamLen;
    out[k] = midEdge * (1 - t) + out[k] * t;
    out[N - 1 - k] = midEdge * (1 - t) + out[N - 1 - k] * t;
  }

  // 3. Peak normalize to 0.94 (-0.5 dBFS headroom)
  let peak = 0;
  for (let i = 0; i < N; i++) {
    const a = Math.abs(out[i]);
    if (a > peak) peak = a;
  }
  if (peak > 0.001) {
    const scale = 0.94 / peak;
    for (let i = 0; i < N; i++) {
      out[i] = Math.max(-0.98, Math.min(0.98, out[i] * scale));
    }
  }

  return out;
}

