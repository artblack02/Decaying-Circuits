import { WAVEFORM_SAMPLES } from '../data/wavetableTools';
import { SynthMacroParams } from '../types/wavetable';

// Minor pentatonic / MPC chord scale across Pads 1..16
const MPC_PAD_MIDI_NOTES = [
  36, 39, 41, 43,
  46, 48, 51, 53,
  55, 58, 60, 63,
  65, 67, 70, 72,
];

interface LiveVoice {
  source: AudioBufferSourceNode;
  gain: GainNode;
  midiNote: number;
  stop: (releaseSec?: number) => void;
}

class WavetableSynthEngine {
  private ctx: AudioContext | null = null;
  private filter: BiquadFilterNode | null = null;
  private saturator: WaveShaperNode | null = null;
  private dryGain: GainNode | null = null;
  private delayL: DelayNode | null = null;
  private delayR: DelayNode | null = null;
  private wetGain: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;

  private liveBuffer: AudioBuffer | null = null;
  private currentFrame = new Float32Array(2048);
  private voices = new Map<number, LiveVoice>();
  private auditionVoiceId = -99;

  private macros: SynthMacroParams = {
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
  };

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.ctx = new AudioCtx();
      this.setupGraph(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private makeDriveCurve(drivePct: number): Float32Array<ArrayBuffer> {
    const samples = 512;
    const ab = new ArrayBuffer(samples * 4);
    const curve = new Float32Array(ab);
    const k = 1 + (drivePct / 100) * 14;
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = Math.tanh(x * k) / Math.tanh(k);
    }
    return curve;
  }

  private setupGraph(ctx: AudioContext) {
    this.liveBuffer = ctx.createBuffer(1, 2048, ctx.sampleRate);
    this.liveBuffer.copyToChannel(this.currentFrame, 0);

    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = this.macros.cutoff;
    this.filter.Q.value = this.macros.resonance;

    this.saturator = ctx.createWaveShaper();
    this.saturator.curve = this.makeDriveCurve(this.macros.drive);
    this.saturator.oversample = '2x';

    this.dryGain = ctx.createGain();
    this.wetGain = ctx.createGain();
    this.delayL = ctx.createDelay(1.0);
    this.delayR = ctx.createDelay(1.0);
    this.delayL.delayTime.value = 0.018;
    this.delayR.delayTime.value = 0.027;

    const merger = ctx.createChannelMerger(2);

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = Math.pow(10, this.macros.masterGainDb / 20);

    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -9;
    this.compressor.ratio.value = 3;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.78;

    this.filter.connect(this.saturator);
    this.saturator.connect(this.dryGain);
    this.dryGain.connect(this.masterGain);

    this.saturator.connect(this.delayL);
    this.saturator.connect(this.delayR);
    this.delayL.connect(merger, 0, 0);
    this.delayR.connect(merger, 0, 1);
    merger.connect(this.wetGain);
    this.wetGain.connect(this.masterGain);

    this.masterGain.connect(this.compressor);
    this.compressor.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    this.applyMacros();
  }

  public updateLiveWaveform(frame: Float32Array) {
    this.currentFrame.set(frame);
    if (this.liveBuffer) {
      // Updating the underlying AudioBuffer channel in place immediately morphs all currently playing / auditioning wavetable oscillators!
      this.liveBuffer.copyToChannel(this.currentFrame, 0);
    }
  }

  public updateMacros(next: Partial<SynthMacroParams>) {
    this.macros = { ...this.macros, ...next };
    this.applyMacros();
  }

  private applyMacros() {
    if (!this.ctx || !this.filter || !this.masterGain || !this.dryGain || !this.wetGain) {
      return;
    }
    const now = this.ctx.currentTime;
    this.filter.frequency.setTargetAtTime(this.macros.cutoff, now, 0.02);
    this.filter.Q.setTargetAtTime(this.macros.resonance, now, 0.02);
    if (this.saturator) {
      this.saturator.curve = this.makeDriveCurve(this.macros.drive);
    }
    const wet = (this.macros.chorusMix / 100) * 0.55;
    this.dryGain.gain.setTargetAtTime(1 - wet * 0.3, now, 0.02);
    this.wetGain.gain.setTargetAtTime(wet, now, 0.02);
    this.masterGain.gain.setTargetAtTime(
      Math.pow(10, this.macros.masterGainDb / 20),
      now,
      0.02
    );

    // Update pitch of active voices if octave changed
    for (const [, v] of this.voices) {
      const midi = v.midiNote + this.macros.octave * 12;
      const freq = 440 * Math.pow(2, (midi - 69) / 12);
      const playbackRate = (freq * 2048) / this.ctx.sampleRate;
      v.source.playbackRate.setTargetAtTime(playbackRate, now, 0.02);
    }
  }

  private startVoice(voiceId: number, baseMidi: number, velocity = 0.85) {
    const ctx = this.ensureContext();
    if (!this.liveBuffer || !this.filter) return;

    this.stopVoice(voiceId, 0.015);

    const midi = baseMidi + this.macros.octave * 12;
    const freq = 440 * Math.pow(2, (midi - 69) / 12);
    const detuneRatio = Math.pow(2, (this.macros.detune * 0.5) / 1200);
    const baseRate = (freq * 2048) / ctx.sampleRate;

    const source = ctx.createBufferSource();
    source.buffer = this.liveBuffer;
    source.loop = true;
    source.playbackRate.setValueAtTime(baseRate / detuneRatio, ctx.currentTime);

    const sourceB = ctx.createBufferSource();
    sourceB.buffer = this.liveBuffer;
    sourceB.loop = true;
    sourceB.playbackRate.setValueAtTime(baseRate * detuneRatio, ctx.currentTime);

    const subOsc = ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(freq * 0.5, ctx.currentTime);
    const subGain = ctx.createGain();
    subGain.gain.value = (this.macros.subLevel / 100) * 0.45;

    const gain = ctx.createGain();
    const now = ctx.currentTime;
    const atk = Math.max(0.003, this.macros.attackMs / 1000);
    const dec = Math.max(0.02, this.macros.decayMs / 1000);
    const sus = Math.max(0.01, this.macros.sustainPct / 100);
    const peak = 0.28 * velocity;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + atk);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, peak * sus), now + atk + dec);

    source.connect(gain);
    sourceB.connect(gain);
    subOsc.connect(subGain);
    subGain.connect(gain);
    gain.connect(this.filter);

    source.start(now);
    sourceB.start(now);
    subOsc.start(now);

    let stopped = false;
    const stop = (releaseOverride?: number) => {
      if (stopped) return;
      stopped = true;
      const t = ctx.currentTime;
      const rel = releaseOverride ?? Math.max(0.02, this.macros.releaseMs / 1000);
      gain.gain.cancelScheduledValues(t);
      gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + rel);
      const killAt = t + rel + 0.04;
      source.stop(killAt);
      sourceB.stop(killAt);
      subOsc.stop(killAt);
    };

    this.voices.set(voiceId, { source, gain, midiNote: baseMidi, stop });
  }

  private stopVoice(voiceId: number, releaseOverride?: number) {
    const v = this.voices.get(voiceId);
    if (v) {
      v.stop(releaseOverride);
      this.voices.delete(voiceId);
    }
  }

  public triggerPad(padIndex: number, velocity = 0.88) {
    const midi = MPC_PAD_MIDI_NOTES[padIndex % MPC_PAD_MIDI_NOTES.length];
    this.startVoice(padIndex, midi, velocity);
  }

  public releasePad(padIndex: number) {
    this.stopVoice(padIndex);
  }

  public startAudition(midiNote = 48) {
    this.startVoice(this.auditionVoiceId, midiNote, 0.9);
  }

  public stopAudition() {
    this.stopVoice(this.auditionVoiceId);
  }

  public getAnalyserData(timeDomain: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser) return false;
    this.analyser.getByteTimeDomainData(timeDomain);
    return true;
  }

  public getPadNote(padIndex: number): number {
    return (
      MPC_PAD_MIDI_NOTES[padIndex % MPC_PAD_MIDI_NOTES.length] +
      this.macros.octave * 12
    );
  }
}

export const wavetableSynthEngine = new WavetableSynthEngine();

export { WAVEFORM_SAMPLES };
