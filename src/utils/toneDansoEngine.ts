import * as Tone from 'tone';

export interface ToneDansoPlayOptions {
  /** 정확한 목표 주파수 (Hz) — 중 415.3, 임 466.16, 무 554.37, 황 622.25, 태 698.46 (역취 2배) */
  frequencyHz: number;
  breathAmount?: number;
  vibratoDepth?: number;
  durationSec?: number;
}

/**
 * Tone.js 기반 관악기(단소) 음향 합성 엔진.
 * - Sine(맑은 기본음) + Triangle(대나무 배음) 오실레이터 블렌딩
 * - Bandpass 필터링된 Pink Noise(취구 바람/숨소리)
 * - 부드러운 Attack/Release 엔벨로프 + 요성(Vibrato) + 잔향(Reverb)
 */
export class ToneDansoEngine {
  private sineOsc: Tone.Oscillator | null = null;
  private triOsc: Tone.Oscillator | null = null;
  private harmonicOsc: Tone.Oscillator | null = null;
  private noise: Tone.Noise | null = null;

  private sineGain: Tone.Gain | null = null;
  private triGain: Tone.Gain | null = null;
  private harmonicGain: Tone.Gain | null = null;
  private noiseFilter: Tone.Filter | null = null;
  private noiseGain: Tone.Gain | null = null;

  private toneFilter: Tone.Filter | null = null;
  private vibrato: Tone.Vibrato | null = null;
  private env: Tone.AmplitudeEnvelope | null = null;
  private reverb: Tone.Reverb | null = null;

  private initPromise: Promise<void> | null = null;
  private isHolding = false;
  private releaseTimer: number | null = null;

  async ensureInitialized(): Promise<void> {
    if (this.env) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      await Tone.start();

      this.toneFilter = new Tone.Filter({
        type: 'lowpass',
        frequency: 2800,
        Q: 0.9,
      });

      this.vibrato = new Tone.Vibrato({
        frequency: 5.2,
        depth: 0.16,
      });

      // 관악기 호흡처럼 부드러운 Attack & 자연스러운 Release
      this.env = new Tone.AmplitudeEnvelope({
        attack: 0.085,
        decay: 0.14,
        sustain: 0.85,
        release: 0.24,
      });

      this.reverb = new Tone.Reverb({
        decay: 1.5,
        wet: 0.22,
      });

      // Sine + Triangle 혼합 오실레이터 구성
      this.sineOsc = new Tone.Oscillator({ type: 'sine', frequency: 415.3 });
      this.sineGain = new Tone.Gain(0.55);

      this.triOsc = new Tone.Oscillator({ type: 'triangle', frequency: 415.3 });
      this.triGain = new Tone.Gain(0.18);

      this.harmonicOsc = new Tone.Oscillator({
        type: 'sine',
        frequency: 415.3 * 2,
      });
      this.harmonicGain = new Tone.Gain(0.11);

      // 취구 바람(숨소리) 노이즈 체인
      this.noise = new Tone.Noise('pink');
      this.noiseFilter = new Tone.Filter({
        type: 'bandpass',
        frequency: 1750,
        Q: 2.3,
      });
      this.noiseGain = new Tone.Gain(0.08);

      this.sineOsc.connect(this.sineGain);
      this.triOsc.connect(this.triGain);
      this.harmonicOsc.connect(this.harmonicGain);
      this.noise.connect(this.noiseFilter);
      this.noiseFilter.connect(this.noiseGain);

      this.sineGain.connect(this.toneFilter);
      this.triGain.connect(this.toneFilter);
      this.harmonicGain.connect(this.toneFilter);
      this.noiseGain.connect(this.toneFilter);

      this.toneFilter.chain(
        this.vibrato,
        this.env,
        this.reverb,
        Tone.getDestination(),
      );

      this.sineOsc.start();
      this.triOsc.start();
      this.harmonicOsc.start();
      this.noise.start();
    })();

    return this.initPromise;
  }

  private applyVoiceParams(
    options: ToneDansoPlayOptions,
    rampSec = 0.015,
  ): void {
    const freq = options.frequencyHz;
    const breathAmount = options.breathAmount ?? 0.55;
    const vibratoDepth = options.vibratoDepth ?? 0.16;

    this.sineOsc?.frequency.rampTo(freq, rampSec);
    this.triOsc?.frequency.rampTo(freq, rampSec);
    this.harmonicOsc?.frequency.rampTo(freq * 2, rampSec);

    if (this.toneFilter) {
      this.toneFilter.frequency.rampTo(
        Math.min(4800, 1400 + breathAmount * 2400),
        0.04,
      );
    }
    if (this.noiseFilter) {
      this.noiseFilter.frequency.rampTo(
        Math.min(3200, Math.max(1100, freq * 2.1)),
        0.04,
      );
    }
    if (this.noiseGain) {
      this.noiseGain.gain.rampTo(0.03 + breathAmount * 0.09, 0.04);
    }
    if (this.vibrato) {
      this.vibrato.depth.value = vibratoDepth;
    }
  }

  async playSample(options: ToneDansoPlayOptions): Promise<void> {
    await this.ensureInitialized();
    if (!this.env) return;

    if (this.releaseTimer !== null) {
      window.clearTimeout(this.releaseTimer);
      this.releaseTimer = null;
    }

    this.isHolding = false;
    this.applyVoiceParams(options, 0.005);

    const duration = options.durationSec ?? 0.85;
    this.env.triggerAttackRelease(duration);
  }

  async startHold(options: ToneDansoPlayOptions): Promise<void> {
    await this.ensureInitialized();
    if (!this.env) return;

    if (this.releaseTimer !== null) {
      window.clearTimeout(this.releaseTimer);
      this.releaseTimer = null;
    }

    this.applyVoiceParams(options, 0.005);
    this.isHolding = true;
    this.env.triggerAttack();
  }

  async updateHoldFrequency(options: ToneDansoPlayOptions): Promise<void> {
    if (!this.env || !this.isHolding) return;
    this.applyVoiceParams(options, 0.025);
  }

  stopHold(): void {
    if (this.env && this.isHolding) {
      this.env.triggerRelease();
      this.isHolding = false;
    }
  }

  dispose(): void {
    if (this.releaseTimer !== null) {
      window.clearTimeout(this.releaseTimer);
      this.releaseTimer = null;
    }
    this.stopHold();
    this.sineOsc?.stop();
    this.triOsc?.stop();
    this.harmonicOsc?.stop();
    this.noise?.stop();

    this.sineOsc?.dispose();
    this.triOsc?.dispose();
    this.harmonicOsc?.dispose();
    this.noise?.dispose();
    this.sineGain?.dispose();
    this.triGain?.dispose();
    this.harmonicGain?.dispose();
    this.noiseFilter?.dispose();
    this.noiseGain?.dispose();
    this.toneFilter?.dispose();
    this.vibrato?.dispose();
    this.env?.dispose();
    this.reverb?.dispose();

    this.sineOsc = null;
    this.triOsc = null;
    this.harmonicOsc = null;
    this.noise = null;
    this.env = null;
    this.initPromise = null;
  }
}
