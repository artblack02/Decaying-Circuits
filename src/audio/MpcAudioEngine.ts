import { PAD_SYNTH_NOTES } from '../data/presets';
import { PluginArchetypeId, PluginParameter } from '../types/plugin';

interface ActiveVoice {
  stop: (releaseSec?: number) => void;
}

class MpcAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;
  private analyserL: AnalyserNode | null = null;
  private analyserR: AnalyserNode | null = null;

  // Shared Effect / Delay Bus
  private fxInput: GainNode | null = null;
  private fxDryGain: GainNode | null = null;
  private fxWetGain: GainNode | null = null;
  private fxBypassDry: GainNode | null = null;
  private fxBypassActive: GainNode | null = null;
  private fxHighpass: BiquadFilterNode | null = null;
  private fxLowpass: BiquadFilterNode | null = null;
  private fxSaturator: WaveShaperNode | null = null;
  private fxCrunch: WaveShaperNode | null = null;
  private delayL: DelayNode | null = null;
  private delayR: DelayNode | null = null;
  private delayFbL: GainNode | null = null;
  private delayFbR: GainNode | null = null;
  private wowLfo: OscillatorNode | null = null;
  private wowDepthL: GainNode | null = null;
  private wowDepthR: GainNode | null = null;

  private archetype: PluginArchetypeId = 'analog_sub_synth';
  private params: Record<string, number> = {};
  private activeVoices = new Map<number, ActiveVoice>();
  private noiseBuffer: AudioBuffer | null = null;

  // Built-in 16-step audition sequencer
  private loopTimer: number | null = null;
  private currentStep = 0;
  private bpm = 94;
  private isLooping = false;
  private stepListeners = new Set<(step: number, pads: number[]) => void>();

  // Scratch buffers for metering
  private timeBufL = new Float32Array(256);
  private timeBufR = new Float32Array(256);

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.setupGraph(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private makeDriveCurve(amount: number): Float32Array<ArrayBuffer> {
    const samples = 1024;
    const buffer = new ArrayBuffer(samples * 4);
    const curve = new Float32Array(buffer);
    const k = 1 + (amount / 100) * 18;
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = Math.tanh(x * k) / Math.tanh(k);
    }
    return curve;
  }

  private makeCrunchCurve(amount: number): Float32Array<ArrayBuffer> {
    const samples = 1024;
    const buffer = new ArrayBuffer(samples * 4);
    const curve = new Float32Array(buffer);
    if (amount <= 2) {
      for (let i = 0; i < samples; i++) {
        curve[i] = (i * 2) / samples - 1;
      }
      return curve;
    }
    // Quantize amplitude steps from 256 levels down to 6 levels for classic 12-bit/lo-fi grit
    const levels = Math.max(6, Math.round(128 - (amount / 100) * 120));
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = Math.round(x * levels) / levels;
    }
    return curve;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private setupGraph(ctx: AudioContext) {
    this.noiseBuffer = this.createNoiseBuffer(ctx);

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 0.78;

    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -8;
    this.compressor.knee.value = 12;
    this.compressor.ratio.value = 3.5;
    this.compressor.attack.value = 0.004;
    this.compressor.release.value = 0.16;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.8;

    const splitter = ctx.createChannelSplitter(2);
    this.analyserL = ctx.createAnalyser();
    this.analyserL.fftSize = 256;
    this.analyserR = ctx.createAnalyser();
    this.analyserR.fftSize = 256;

    // Effect & Stereo Tape Delay Bus
    this.fxInput = ctx.createGain();
    this.fxDryGain = ctx.createGain();
    this.fxWetGain = ctx.createGain();
    this.fxBypassDry = ctx.createGain();
    this.fxBypassActive = ctx.createGain();
    this.fxBypassDry.gain.value = 0;
    this.fxBypassActive.gain.value = 1;

    this.fxHighpass = ctx.createBiquadFilter();
    this.fxHighpass.type = 'highpass';
    this.fxHighpass.frequency.value = 30;

    this.fxLowpass = ctx.createBiquadFilter();
    this.fxLowpass.type = 'lowpass';
    this.fxLowpass.frequency.value = 14000;
    this.fxLowpass.Q.value = 0.8;

    this.fxSaturator = ctx.createWaveShaper();
    this.fxSaturator.curve = this.makeDriveCurve(20);
    this.fxSaturator.oversample = '2x';

    this.fxCrunch = ctx.createWaveShaper();
    this.fxCrunch.curve = this.makeCrunchCurve(0);

    this.delayL = ctx.createDelay(2.0);
    this.delayR = ctx.createDelay(2.0);
    this.delayL.delayTime.value = 0.32;
    this.delayR.delayTime.value = 0.34;

    this.delayFbL = ctx.createGain();
    this.delayFbR = ctx.createGain();
    this.delayFbL.gain.value = 0.35;
    this.delayFbR.gain.value = 0.35;

    const merger = ctx.createChannelMerger(2);

    // Wow/flutter LFO
    this.wowLfo = ctx.createOscillator();
    this.wowLfo.type = 'sine';
    this.wowLfo.frequency.value = 1.6;
    this.wowDepthL = ctx.createGain();
    this.wowDepthR = ctx.createGain();
    this.wowDepthL.gain.value = 0;
    this.wowDepthR.gain.value = 0;
    this.wowLfo.connect(this.wowDepthL);
    this.wowLfo.connect(this.wowDepthR);
    this.wowDepthL.connect(this.delayL.delayTime);
    this.wowDepthR.connect(this.delayR.delayTime);
    this.wowLfo.start();

    // Bypass straight path
    this.fxInput.connect(this.fxBypassDry);
    this.fxBypassDry.connect(this.masterGain);

    // Processed path
    this.fxInput.connect(this.fxSaturator);
    this.fxSaturator.connect(this.fxCrunch);
    this.fxCrunch.connect(this.fxHighpass);
    this.fxHighpass.connect(this.fxLowpass);

    // Dry portion of processed bus
    this.fxLowpass.connect(this.fxDryGain);
    this.fxDryGain.connect(this.fxBypassActive);

    // Stereo delay feedback loop
    this.fxLowpass.connect(this.delayL);
    this.fxLowpass.connect(this.delayR);

    this.delayL.connect(this.delayFbL);
    this.delayFbL.connect(this.delayR); // subtle cross-feedback
    this.delayR.connect(this.delayFbR);
    this.delayFbR.connect(this.delayL);

    this.delayL.connect(merger, 0, 0);
    this.delayR.connect(merger, 0, 1);
    merger.connect(this.fxWetGain);
    this.fxWetGain.connect(this.fxBypassActive);

    this.fxBypassActive.connect(this.masterGain);

    this.masterGain.connect(this.compressor);
    this.compressor.connect(this.analyser);
    this.compressor.connect(splitter);
    splitter.connect(this.analyserL, 0);
    splitter.connect(this.analyserR, 1);
    this.analyser.connect(ctx.destination);
  }

  public syncParameters(archetype: PluginArchetypeId, parameters: PluginParameter[]) {
    this.archetype = archetype;
    for (const p of parameters) {
      this.params[p.id] = p.value;
    }
    this.applyBusParameters();
  }

  private applyBusParameters() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const p = this.params;

    const dbGain = p.master_gain ?? p.output_trim ?? -2;
    const linearGain = Math.pow(10, dbGain / 20);
    this.masterGain.gain.setTargetAtTime(linearGain, now, 0.02);

    if (this.archetype === 'analog_sub_synth') {
      const dlyTime = (p.delay_time ?? 320) / 1000;
      const dlyFb = (p.delay_feedback ?? 36) / 100;
      const dlyMix = (p.delay_mix ?? 26) / 100;

      this.fxBypassDry?.gain.setTargetAtTime(0, now, 0.02);
      this.fxBypassActive?.gain.setTargetAtTime(1, now, 0.02);
      this.fxDryGain?.gain.setTargetAtTime(1 - dlyMix * 0.35, now, 0.02);
      this.fxWetGain?.gain.setTargetAtTime(dlyMix * 0.8, now, 0.02);
      this.delayL?.delayTime.setTargetAtTime(dlyTime, now, 0.03);
      this.delayR?.delayTime.setTargetAtTime(dlyTime * 1.12, now, 0.03);
      this.delayFbL?.gain.setTargetAtTime(Math.min(0.84, dlyFb), now, 0.02);
      this.delayFbR?.gain.setTargetAtTime(Math.min(0.84, dlyFb), now, 0.02);
      this.fxHighpass?.frequency.setTargetAtTime(24, now, 0.02);
      this.fxLowpass?.frequency.setTargetAtTime(17500, now, 0.02);
      if (this.fxSaturator) this.fxSaturator.curve = this.makeDriveCurve((p.drive ?? 22) * 0.6);
      if (this.fxCrunch) this.fxCrunch.curve = this.makeCrunchCurve(0);
      this.wowDepthL?.gain.setTargetAtTime(0, now, 0.02);
      this.wowDepthR?.gain.setTargetAtTime(0, now, 0.02);
    } else if (this.archetype === 'lofi_tape_delay') {
      const bypassed = (p.bypass ?? 0) >= 0.5;
      const dlyTime = (p.tape_time ?? 375) / 1000;
      const dlyFb = (p.tape_feedback ?? 48) / 100;
      const spread = ((p.stereo_spread ?? 65) / 100) * 0.045;
      const mix = (p.dry_wet ?? 45) / 100;
      const wowRate = p.wow_rate ?? 1.6;
      const wowDepth = ((p.wow_depth ?? 38) / 100) * 0.0045;

      this.fxBypassDry?.gain.setTargetAtTime(bypassed ? 1 : 0, now, 0.02);
      this.fxBypassActive?.gain.setTargetAtTime(bypassed ? 0 : 1, now, 0.02);
      this.fxDryGain?.gain.setTargetAtTime(1 - mix * 0.65, now, 0.02);
      this.fxWetGain?.gain.setTargetAtTime(mix * 0.9, now, 0.02);
      this.delayL?.delayTime.setTargetAtTime(dlyTime, now, 0.04);
      this.delayR?.delayTime.setTargetAtTime(Math.max(0.02, dlyTime + spread), now, 0.04);
      this.delayFbL?.gain.setTargetAtTime(Math.min(0.88, dlyFb), now, 0.02);
      this.delayFbR?.gain.setTargetAtTime(Math.min(0.88, dlyFb), now, 0.02);
      this.fxLowpass?.frequency.setTargetAtTime(p.tone_lowpass ?? 3600, now, 0.02);
      this.fxHighpass?.frequency.setTargetAtTime(p.tone_highpass ?? 140, now, 0.02);
      if (this.fxSaturator) this.fxSaturator.curve = this.makeDriveCurve(p.saturation ?? 42);
      if (this.fxCrunch) this.fxCrunch.curve = this.makeCrunchCurve(p.crunch ?? 28);
      this.wowLfo?.frequency.setTargetAtTime(wowRate, now, 0.03);
      this.wowDepthL?.gain.setTargetAtTime(wowDepth, now, 0.03);
      this.wowDepthR?.gain.setTargetAtTime(-wowDepth * 0.85, now, 0.03);
    } else {
      // fm_drum_machine
      const echoSend = (p.echo_send ?? 18) / 100;
      this.fxBypassDry?.gain.setTargetAtTime(0, now, 0.02);
      this.fxBypassActive?.gain.setTargetAtTime(1, now, 0.02);
      this.fxDryGain?.gain.setTargetAtTime(1, now, 0.02);
      this.fxWetGain?.gain.setTargetAtTime(echoSend * 0.75, now, 0.02);
      this.delayL?.delayTime.setTargetAtTime(0.24, now, 0.03);
      this.delayR?.delayTime.setTargetAtTime(0.32, now, 0.03);
      this.delayFbL?.gain.setTargetAtTime(0.38, now, 0.02);
      this.delayFbR?.gain.setTargetAtTime(0.38, now, 0.02);
      this.fxHighpass?.frequency.setTargetAtTime(22, now, 0.02);
      this.fxLowpass?.frequency.setTargetAtTime(p.drum_tone ?? 9500, now, 0.02);
      if (this.fxSaturator) this.fxSaturator.curve = this.makeDriveCurve(p.punch_drive ?? 35);
      if (this.fxCrunch) this.fxCrunch.curve = this.makeCrunchCurve(0);
      this.wowDepthL?.gain.setTargetAtTime(0, now, 0.02);
      this.wowDepthR?.gain.setTargetAtTime(0, now, 0.02);
    }
  }

  public triggerPad(padIndex: number, velocity = 0.88) {
    const ctx = this.ensureContext();
    if (!this.fxInput) return;

    // Release existing voice on same pad if held
    this.releasePad(padIndex);

    if (this.archetype === 'analog_sub_synth') {
      this.triggerSynthVoice(ctx, padIndex, velocity);
    } else if (this.archetype === 'fm_drum_machine') {
      this.triggerDrumVoice(ctx, padIndex, velocity);
    } else {
      this.triggerEffectAuditionVoice(ctx, padIndex, velocity);
    }
  }

  public releasePad(padIndex: number) {
    const voice = this.activeVoices.get(padIndex);
    if (voice) {
      voice.stop();
      this.activeVoices.delete(padIndex);
    }
  }

  private triggerSynthVoice(ctx: AudioContext, padIndex: number, velocity: number) {
    if (!this.fxInput) return;
    const p = this.params;
    const now = ctx.currentTime;

    const midi = PAD_SYNTH_NOTES[padIndex % PAD_SYNTH_NOTES.length] + (p.osc_tune ?? 0);
    const freq = 440 * Math.pow(2, (midi - 69) / 12);

    const waveforms: OscillatorType[] = ['sawtooth', 'square', 'triangle', 'sine'];
    const wave = waveforms[Math.round(p.osc_wave ?? 0) % 4];
    const detuneCents = p.osc_detune ?? 14;
    const subLvl = (p.sub_level ?? 48) / 100;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const subOsc = ctx.createOscillator();

    osc1.type = wave;
    osc2.type = wave;
    subOsc.type = 'sine';

    osc1.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq, now);
    osc1.detune.setValueAtTime(-detuneCents * 0.5, now);
    osc2.detune.setValueAtTime(detuneCents * 0.5, now);
    subOsc.frequency.setValueAtTime(freq * 0.5, now);

    const mix1 = ctx.createGain();
    const mix2 = ctx.createGain();
    const mixSub = ctx.createGain();
    mix1.gain.value = 0.42;
    mix2.gain.value = 0.42;
    mixSub.gain.value = subLvl * 0.55;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const baseCutoff = p.filter_cutoff ?? 2200;
    const envDepth = (p.filter_env ?? 55) / 100;
    const maxCutoff = Math.min(18500, baseCutoff + envDepth * 9500);
    filter.Q.setValueAtTime(p.filter_res ?? 4.2, now);

    const atk = Math.max(0.002, (p.amp_attack ?? 8) / 1000);
    const dec = Math.max(0.02, (p.amp_decay ?? 380) / 1000);
    const sus = Math.max(0.01, (p.amp_sustain ?? 52) / 100);
    const rel = Math.max(0.02, (p.amp_release ?? 240) / 1000);

    filter.frequency.setValueAtTime(baseCutoff, now);
    filter.frequency.linearRampToValueAtTime(maxCutoff, now + atk);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(45, baseCutoff + (maxCutoff - baseCutoff) * sus * 0.4),
      now + atk + dec
    );

    const amp = ctx.createGain();
    const peakGain = 0.34 * velocity;
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(peakGain, now + atk);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.001, peakGain * sus), now + atk + dec);

    osc1.connect(mix1);
    osc2.connect(mix2);
    subOsc.connect(mixSub);
    mix1.connect(filter);
    mix2.connect(filter);
    mixSub.connect(filter);
    filter.connect(amp);
    amp.connect(this.fxInput);

    osc1.start(now);
    osc2.start(now);
    subOsc.start(now);

    let stopped = false;
    const stop = (releaseOverride?: number) => {
      if (stopped) return;
      stopped = true;
      const t = ctx.currentTime;
      const r = releaseOverride ?? rel;
      amp.gain.cancelScheduledValues(t);
      amp.gain.setValueAtTime(Math.max(0.0001, amp.gain.value), t);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + r);
      filter.frequency.cancelScheduledValues(t);
      filter.frequency.setTargetAtTime(baseCutoff, t, r * 0.4);
      const killAt = t + r + 0.05;
      osc1.stop(killAt);
      osc2.stop(killAt);
      subOsc.stop(killAt);
    };

    this.activeVoices.set(padIndex, { stop });
  }

  private triggerDrumVoice(ctx: AudioContext, padIndex: number, velocity: number) {
    if (!this.fxInput || !this.noiseBuffer) return;
    const p = this.params;
    const now = ctx.currentTime;
    const pitchMult = Math.pow(2, (p.drum_tune ?? 0) / 12);
    const decayScale = (p.drum_decay ?? 100) / 100;
    const fmSnap = (p.fm_snap ?? 55) / 100;
    const subBoom = (p.sub_boom ?? 60) / 100;
    const gainScale = 0.7 * velocity;

    const triggerNoise = (hpFreq: number, bpFreq: number | null, dur: number, level: number) => {
      if (!this.noiseBuffer || !this.fxInput) return;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = bpFreq ? 'bandpass' : 'highpass';
      filter.frequency.value = (bpFreq ?? hpFreq) * Math.sqrt(pitchMult);
      filter.Q.value = bpFreq ? 2.2 : 0.9;
      const g = ctx.createGain();
      g.gain.setValueAtTime(level * gainScale, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur * decayScale);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.fxInput);
      src.start(now);
      src.stop(now + dur * decayScale + 0.05);
    };

    const triggerTone = (
      startHz: number,
      endHz: number,
      dur: number,
      wave: OscillatorType,
      level: number,
      fmRatio = 0
    ) => {
      if (!this.fxInput) return;
      const osc = ctx.createOscillator();
      osc.type = wave;
      osc.frequency.setValueAtTime(startHz * pitchMult, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endHz * pitchMult), now + Math.min(dur * 0.5, 0.09));

      if (fmRatio > 0 && fmSnap > 0.05) {
        const mod = ctx.createOscillator();
        const modGain = ctx.createGain();
        mod.frequency.setValueAtTime(startHz * fmRatio * pitchMult, now);
        modGain.gain.setValueAtTime(startHz * fmSnap * 2.5, now);
        modGain.gain.exponentialRampToValueAtTime(0.01, now + 0.06);
        mod.connect(modGain);
        modGain.connect(osc.frequency);
        mod.start(now);
        mod.stop(now + dur * decayScale + 0.05);
      }

      const g = ctx.createGain();
      g.gain.setValueAtTime(level * gainScale, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur * decayScale);
      osc.connect(g);
      g.connect(this.fxInput);
      osc.start(now);
      osc.stop(now + dur * decayScale + 0.05);
    };

    switch (padIndex) {
      case 0: // Sub Kick
        triggerTone(135, 38, 0.52 + subBoom * 0.35, 'sine', 0.95 + subBoom * 0.25, 1.5);
        break;
      case 1: // Punch Kick
        triggerTone(190, 48, 0.32, 'triangle', 0.92, 2.2);
        triggerNoise(1200, 1800, 0.03, 0.25);
        break;
      case 2: // Snare
        triggerTone(210, 130, 0.16, 'triangle', 0.48, 1.4);
        triggerNoise(1100, null, 0.24, 0.65);
        break;
      case 3: // Clap
        triggerNoise(900, 1750, 0.28, 0.72);
        break;
      case 4: // Rimshot
        triggerTone(480, 320, 0.07, 'square', 0.55, 2.7);
        triggerNoise(2200, 3400, 0.04, 0.35);
        break;
      case 5: // Closed Hat
        triggerNoise(6500, null, 0.075, 0.48);
        break;
      case 6: // Open Hat
        triggerNoise(5800, null, 0.42, 0.52);
        break;
      case 7: // Low Tom
        triggerTone(135, 72, 0.35, 'sine', 0.75, 1.2);
        break;
      case 8: // Mid Tom
        triggerTone(195, 105, 0.3, 'sine', 0.72, 1.2);
        break;
      case 9: // High Tom
        triggerTone(270, 145, 0.25, 'sine', 0.68, 1.2);
        break;
      case 10: // FM Cowbell
        triggerTone(540, 540, 0.22, 'square', 0.36, 1.48);
        break;
      case 11: // FM Zap
        triggerTone(1200, 95, 0.24, 'sawtooth', 0.45, 3.3);
        break;
      case 12: // Shaker
        triggerNoise(4500, 7200, 0.11, 0.35);
        break;
      case 13: // Crash / Ride
        triggerNoise(4800, null, 0.9, 0.45);
        break;
      case 14: // 808 Bass Hit
        triggerTone(98, 44, 0.72, 'sine', 0.95, 1.0);
        break;
      default: // Minor Chord Stab
        [261.63, 311.13, 392.0, 466.16].forEach((hz) => {
          triggerTone(hz, hz * 0.995, 0.42, 'sawtooth', 0.16, 0);
        });
        break;
    }
  }

  private triggerEffectAuditionVoice(ctx: AudioContext, padIndex: number, velocity: number) {
    if (!this.fxInput || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    // Play dusty MPC drum/chord source material into the live Lo-Fi Tape Delay effect chain
    if (padIndex < 4) {
      // Boom-bap kick / snare / hat / rim
      if (padIndex === 0) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.frequency.setValueAtTime(145, now);
        osc.frequency.exponentialRampToValueAtTime(46, now + 0.08);
        g.gain.setValueAtTime(0.75 * velocity, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
        osc.connect(g);
        g.connect(this.fxInput);
        osc.start(now);
        osc.stop(now + 0.35);
      } else if (padIndex === 1 || padIndex === 2) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const f = ctx.createBiquadFilter();
        f.type = padIndex === 1 ? 'bandpass' : 'highpass';
        f.frequency.value = padIndex === 1 ? 1600 : 6200;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.45 * velocity, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + (padIndex === 1 ? 0.18 : 0.08));
        src.connect(f);
        f.connect(g);
        g.connect(this.fxInput);
        src.start(now);
        src.stop(now + 0.22);
      } else {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(420, now);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.35 * velocity, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.connect(g);
        g.connect(this.fxInput);
        osc.start(now);
        osc.stop(now + 0.12);
      }
    } else {
      // Rhodes electric piano minor 9th chord chops across pads 4..15
      const rootMidi = 48 + (padIndex - 4) * 2;
      const intervals = [0, 3, 7, 10, 14];
      intervals.forEach((semi) => {
        if (!this.fxInput) return;
        const f = 440 * Math.pow(2, (rootMidi + semi - 69) / 12);
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.11 * velocity, now + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0005, now + 0.46);
        osc.connect(g);
        g.connect(this.fxInput);
        osc.start(now);
        osc.stop(now + 0.5);
      });
    }
  }

  public onStep(listener: (step: number, pads: number[]) => void): () => void {
    this.stepListeners.add(listener);
    return () => this.stepListeners.delete(listener);
  }

  public startLoop(bpm?: number) {
    this.ensureContext();
    if (bpm) this.bpm = bpm;
    if (this.loopTimer !== null) window.clearInterval(this.loopTimer);
    this.isLooping = true;
    this.currentStep = 0;

    const stepMs = (60 / this.bpm / 4) * 1000;
    const tick = () => {
      const s = this.currentStep % 16;
      const padsToFire = this.getPatternStepPads(s);
      for (const pad of padsToFire) {
        this.triggerPad(pad, s % 4 === 0 ? 0.92 : 0.72);
        if (this.archetype === 'analog_sub_synth') {
          window.setTimeout(() => this.releasePad(pad), stepMs * 0.75);
        }
      }
      this.stepListeners.forEach((cb) => cb(s, padsToFire));
      this.currentStep = (this.currentStep + 1) % 16;
    };

    tick();
    this.loopTimer = window.setInterval(tick, stepMs);
  }

  public stopLoop() {
    this.isLooping = false;
    if (this.loopTimer !== null) {
      window.clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
    for (const [pad] of this.activeVoices) {
      this.releasePad(pad);
    }
    this.stepListeners.forEach((cb) => cb(-1, []));
  }

  public setBpm(bpm: number) {
    this.bpm = bpm;
    if (this.isLooping) {
      this.startLoop(bpm);
    }
  }

  private getPatternStepPads(step: number): number[] {
    if (this.archetype === 'analog_sub_synth') {
      const bassRiff: Record<number, number[]> = {
        0: [0],
        2: [0],
        3: [3],
        6: [1],
        8: [0],
        10: [5],
        11: [4],
        14: [2],
      };
      return bassRiff[step] ?? [];
    }
    if (this.archetype === 'lofi_tape_delay') {
      const hits: number[] = [];
      if (step === 0 || step === 7 || step === 10) hits.push(0); // kick
      if (step === 4 || step === 12) hits.push(1); // snare
      if (step % 2 === 0) hits.push(2); // hat
      if (step === 0) hits.push(5); // chord 1
      if (step === 8) hits.push(7); // chord 2
      return hits;
    }
    // fm_drum_machine
    const hits: number[] = [];
    if (step === 0 || step === 6 || step === 10) hits.push(0); // Sub Kick
    if (step === 4 || step === 12) hits.push(2); // Snare
    if (step % 2 === 0) hits.push(5); // Closed Hat
    if (step === 14) hits.push(6); // Open Hat
    if (step === 15) hits.push(11); // FM Zap turnaround
    return hits;
  }

  public getAnalyserData(timeDomain: Uint8Array<ArrayBuffer>, freqDomain: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser) return false;
    this.analyser.getByteTimeDomainData(timeDomain);
    this.analyser.getByteFrequencyData(freqDomain);
    return true;
  }

  public getPeakLevels(): { left: number; right: number } {
    if (!this.analyserL || !this.analyserR) return { left: 0, right: 0 };
    this.analyserL.getFloatTimeDomainData(this.timeBufL);
    this.analyserR.getFloatTimeDomainData(this.timeBufR);

    let peakL = 0;
    let peakR = 0;
    for (let i = 0; i < this.timeBufL.length; i++) {
      const al = Math.abs(this.timeBufL[i]);
      const ar = Math.abs(this.timeBufR[i]);
      if (al > peakL) peakL = al;
      if (ar > peakR) peakR = ar;
    }
    return { left: Math.min(1.2, peakL), right: Math.min(1.2, peakR) };
  }
}

export const mpcAudioEngine = new MpcAudioEngine();
