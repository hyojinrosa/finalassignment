import * as Tone from 'tone';

export interface ToneDansoPlayOptions {
  /** 정확한 목표 주파수 (Hz) — 중 415.3, 임 466.16, 무 554.37, 황 622.25, 태 698.46 (역취 2배) */
  frequencyHz: number;
  breathAmount?: number;
  vibratoDepth?: number;
  durationSec?: number;
}

export interface ToneScheduledNote {
  frequencyHz: number;
  offsetSec: number;
  durationSec: number;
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
  private masterGain: Tone.Gain | null = null;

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

      this.masterGain = new Tone.Gain(1);

      this.toneFilter.chain(
        this.vibrato,
        this.env,
        this.reverb,
        this.masterGain,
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

    const now = Tone.now();
    this.env.cancel(now);
    this.sineOsc?.frequency.cancelScheduledValues(now);
    this.triOsc?.frequency.cancelScheduledValues(now);
    this.harmonicOsc?.frequency.cancelScheduledValues(now);
    this.noiseFilter?.frequency.cancelScheduledValues(now);

    this.isHolding = false;
    this.applyVoiceParams(options, 0.005);

    const duration = options.durationSec ?? 0.85;
    this.env.triggerAttackRelease(duration, now);
  }

  /**
   * 한 정간 칸 안에 분할된 여러 음(예: 중·임, 황·태·황 등)을
   * Tone.now() 기준으로 정확한 오프셋과 길이로 순차 스케줄링하여 재생합니다.
   */
  async playScheduledSequence(
    notes: ToneScheduledNote[],
    voiceOptions?: { breathAmount?: number; vibratoDepth?: number },
  ): Promise<void> {
    if (notes.length === 0) return;
    await this.ensureInitialized();
    if (!this.env) return;

    if (this.releaseTimer !== null) {
      window.clearTimeout(this.releaseTimer);
      this.releaseTimer = null;
    }

    this.isHolding = false;
    const baseTime = Tone.now();
    this.env.cancel(baseTime);
    const breathAmount = voiceOptions?.breathAmount ?? 0.55;
    const vibratoDepth = voiceOptions?.vibratoDepth ?? 0.16;

    this.sineOsc?.frequency.cancelScheduledValues(baseTime);
    this.triOsc?.frequency.cancelScheduledValues(baseTime);
    this.harmonicOsc?.frequency.cancelScheduledValues(baseTime);
    this.noiseFilter?.frequency.cancelScheduledValues(baseTime);

    if (this.toneFilter) {
      this.toneFilter.frequency.setValueAtTime(
        Math.min(4800, 1400 + breathAmount * 2400),
        baseTime,
      );
    }
    if (this.noiseGain) {
      this.noiseGain.gain.setValueAtTime(
        0.03 + breathAmount * 0.09,
        baseTime,
      );
    }
    if (this.vibrato) {
      this.vibrato.depth.value = vibratoDepth;
    }

    for (const item of notes) {
      const startTime = baseTime + Math.max(0, item.offsetSec);
      const dur = Math.max(0.06, item.durationSec * 0.9);
      const freq = item.frequencyHz;

      this.sineOsc?.frequency.setValueAtTime(freq, startTime);
      this.triOsc?.frequency.setValueAtTime(freq, startTime);
      this.harmonicOsc?.frequency.setValueAtTime(freq * 2, startTime);
      this.noiseFilter?.frequency.setValueAtTime(
        Math.min(3200, Math.max(1100, freq * 2.1)),
        startTime,
      );
      this.env.triggerAttackRelease(dur, startTime);
    }
  }

  /** 호흡 세기(RMS 다이내믹스)에 따라 신스 출력 음량을 부드럽게 조절합니다. */
  setOutputGain(gain: number, rampSec = 0.04): void {
    if (!this.masterGain) return;
    const clamped = Math.max(0.08, Math.min(1.3, gain));
    this.masterGain.gain.rampTo(clamped, rampSec);
  }

  async startHold(options: ToneDansoPlayOptions): Promise<void> {
    await this.ensureInitialized();
    if (!this.env) return;

    if (this.releaseTimer !== null) {
      window.clearTimeout(this.releaseTimer);
      this.releaseTimer = null;
    }

    if (this.isHolding) {
      this.applyVoiceParams(options, 0.02);
      return;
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
    this.masterGain?.dispose();

    this.sineOsc = null;
    this.triOsc = null;
    this.harmonicOsc = null;
    this.noise = null;
    this.env = null;
    this.masterGain = null;
    this.initPromise = null;
  }
}
