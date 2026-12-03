import * as Tone from 'tone';
import type { JangdanPreset, JangguStroke } from '../constants/jangdanPresets';

/**
 * Web Audio API 기반 전통 장구 구음(덩, 쿵, 덕) 및 꽹과리 배경 비트 합성 엔진.
 */
export class JangdanAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.noiseBuffer) {
      const length = Math.floor(this.ctx.sampleRate * 0.25);
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
    return this.ctx;
  }

  private playKung(ctx: AudioContext, volume = 0.55): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(128, now);
    osc.frequency.exponentialRampToValueAtTime(56, now + 0.14);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  private playDeok(ctx: AudioContext, volume = 0.36): void {
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.05);

    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.linearRampToValueAtTime(volume * 0.65, now + 0.003);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);

    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2100, now);
      filter.Q.setValueAtTime(1.8, now);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(volume * 0.75, now + 0.002);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.07);
    }
  }

  /** 첫 박 강세용 은은한 꽹과리(금속 배음) 타격 */
  playKkwaenggwariAccent(volume = 0.12): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;

    for (const freq of [980, 1470, 2190]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(volume / 3, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.18);
    }
  }

  playStroke(stroke: JangguStroke, volumeScale = 1): void {
    if (!stroke) return;
    const ctx = this.ensureContext();

    if (stroke === '덩') {
      this.playKung(ctx, 0.58 * volumeScale);
      this.playDeok(ctx, 0.34 * volumeScale);
    } else if (stroke === '쿵') {
      this.playKung(ctx, 0.48 * volumeScale);
    } else if (stroke === '덕') {
      this.playDeok(ctx, 0.36 * volumeScale);
    }
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

/**
 * Tone.js 기반 '장단 미리 듣기' 전용 엔진.
 * - 각 분박 칸을 BPM에 따른 균일한 시간으로 순회하며,
 *   글자(덩/쿵/덕)가 있는 박자에서만 오디오 샘플과 UI 콜백 하이라이트를 갱신합니다.
 */
export class ToneJangdanPreviewEngine {
  private kungSynth: Tone.MembraneSynth | null = null;
  private deokStickSynth: Tone.MembraneSynth | null = null;
  private deokNoiseSynth: Tone.NoiseSynth | null = null;
  private deokFilter: Tone.Filter | null = null;
  private outputGain: Tone.Gain | null = null;
  private repeatEventId: number | null = null;

  private ensureInstruments(volume: number): void {
    if (!this.outputGain) {
      this.outputGain = new Tone.Gain(Math.max(0.05, Math.min(1, volume))).toDestination();
    } else {
      this.outputGain.gain.value = Math.max(0.05, Math.min(1, volume));
    }

    if (!this.kungSynth) {
      this.kungSynth = new Tone.MembraneSynth({
        pitchDecay: 0.06,
        octaves: 3.5,
        oscillator: { type: 'sine' },
        envelope: { attack: 0.004, decay: 0.24, sustain: 0.01, release: 0.1 },
      }).connect(this.outputGain);
    }

    if (!this.deokStickSynth) {
      this.deokStickSynth = new Tone.MembraneSynth({
        pitchDecay: 0.015,
        octaves: 2,
        oscillator: { type: 'triangle' },
        envelope: { attack: 0.002, decay: 0.06, sustain: 0, release: 0.04 },
      }).connect(this.outputGain);
    }

    if (!this.deokFilter) {
      this.deokFilter = new Tone.Filter(2100, 'bandpass').connect(this.outputGain);
    }

    if (!this.deokNoiseSynth) {
      this.deokNoiseSynth = new Tone.NoiseSynth({
        noise: { type: 'white' },
        envelope: { attack: 0.001, decay: 0.055, sustain: 0, release: 0.03 },
      }).connect(this.deokFilter);
    }
  }

  private triggerSample(
    stroke: Exclude<JangguStroke, null>,
    time: number,
  ): void {
    if (stroke === '덩') {
      this.kungSynth?.triggerAttackRelease('C2', '16n', time, 0.9);
      this.deokStickSynth?.triggerAttackRelease('E4', '32n', time, 0.65);
      this.deokNoiseSynth?.triggerAttackRelease('32n', time, 0.72);
    } else if (stroke === '쿵') {
      this.kungSynth?.triggerAttackRelease('C2', '16n', time, 0.85);
    } else if (stroke === '덕') {
      this.deokStickSynth?.triggerAttackRelease('E4', '32n', time, 0.7);
      this.deokNoiseSynth?.triggerAttackRelease('32n', time, 0.78);
    }
  }

  setVolume(volume: number): void {
    if (this.outputGain) {
      this.outputGain.gain.rampTo(Math.max(0, Math.min(1, volume)), 0.04);
    }
  }

  async startPreview(
    preset: JangdanPreset,
    bpm: number,
    volume: number,
    onSoundStep: (stepIndex: number, currentRepeat: number) => void,
    onComplete?: () => void,
    repeatCount = 2,
  ): Promise<void> {
    await Tone.start();
    this.stopPreview();
    this.ensureInstruments(volume);

    const transport = Tone.getTransport();
    transport.cancel(0);
    transport.seconds = 0;
    transport.bpm.value = bpm;

    const patternLen = preset.pattern.length;
    const totalSteps = patternLen * repeatCount;
    const stepSec = 60 / bpm / Math.max(1, preset.subdivisionsPerBeat);
    let stepCursor = 0;

    this.repeatEventId = transport.scheduleRepeat(
      (time) => {
        if (stepCursor >= totalSteps) {
          Tone.Draw.schedule(() => {
            this.stopPreview();
            onComplete?.();
          }, time);
          return;
        }

        const idx = stepCursor % patternLen;
        const currentRepeat = Math.floor(stepCursor / patternLen) + 1;
        stepCursor += 1;
        const step = preset.pattern[idx];

        // 빈칸('')이 아닌 글자가 있는 박자에만 오디오 샘플과 하이라이트를 발생
        if (step.stroke) {
          const stroke = step.stroke;
          this.triggerSample(stroke, time);
          Tone.Draw.schedule(() => {
            onSoundStep(idx, currentRepeat);
          }, time);
        }
      },
      stepSec,
      0,
    );

    transport.start();
  }

  stopPreview(): void {
    const transport = Tone.getTransport();
    if (this.repeatEventId !== null) {
      transport.clear(this.repeatEventId);
      this.repeatEventId = null;
    }
    if (transport.state !== 'stopped') {
      transport.stop();
    }
    transport.cancel(0);
    transport.seconds = 0;
  }

  dispose(): void {
    this.stopPreview();
    this.kungSynth?.dispose();
    this.deokStickSynth?.dispose();
    this.deokNoiseSynth?.dispose();
    this.deokFilter?.dispose();
    this.outputGain?.dispose();
    this.kungSynth = null;
    this.deokStickSynth = null;
    this.deokNoiseSynth = null;
    this.deokFilter = null;
    this.outputGain = null;
  }
}
