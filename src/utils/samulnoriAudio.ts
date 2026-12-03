import { JangdanAudioEngine } from './jangdanEngine';

export type PreviewJangdanKind = 'semachi' | 'gutgeori' | 'jajinmori';
export type SamulnoriInstrument = 'kkwaenggwari' | 'janggu' | 'buk' | 'jing';

interface PatternStep {
  delayMs: number;
  label: string;
  stroke: '덩' | '쿵' | '따';
  gain?: number;
}

const JANGDAN_PREVIEW_PATTERNS: Record<PreviewJangdanKind, PatternStep[]> = {
  semachi: [
    { delayMs: 0, label: '덩', stroke: '덩', gain: 1.0 },
    { delayMs: 560, label: '덩', stroke: '덩', gain: 0.9 },
    { delayMs: 1120, label: '쿵', stroke: '쿵', gain: 0.85 },
    { delayMs: 1400, label: '따', stroke: '따', gain: 0.95 },
    { delayMs: 1680, label: '쿵', stroke: '쿵', gain: 0.85 },
    { delayMs: 2240, label: '덩!', stroke: '덩', gain: 1.05 },
  ],
  gutgeori: [
    { delayMs: 0, label: '덩', stroke: '덩', gain: 1.0 },
    { delayMs: 420, label: '기덕', stroke: '따', gain: 0.8 },
    { delayMs: 630, label: '쿵', stroke: '쿵', gain: 0.9 },
    { delayMs: 920, label: '더', stroke: '따', gain: 0.65 },
    { delayMs: 1050, label: '러', stroke: '따', gain: 0.7 },
    { delayMs: 1180, label: '러', stroke: '따', gain: 0.75 },
    { delayMs: 1380, label: '쿵', stroke: '쿵', gain: 0.9 },
    { delayMs: 1750, label: '기덕', stroke: '따', gain: 0.85 },
    { delayMs: 2000, label: '덩!', stroke: '덩', gain: 1.0 },
  ],
  jajinmori: [
    { delayMs: 0, label: '덩', stroke: '덩', gain: 1.05 },
    { delayMs: 260, label: '쿵', stroke: '쿵', gain: 0.85 },
    { delayMs: 520, label: '쿵', stroke: '쿵', gain: 0.85 },
    { delayMs: 780, label: '따', stroke: '따', gain: 0.95 },
    { delayMs: 1040, label: '쿵', stroke: '쿵', gain: 0.9 },
    { delayMs: 1300, label: '덩', stroke: '덩', gain: 1.05 },
    { delayMs: 1560, label: '따', stroke: '따', gain: 0.95 },
    { delayMs: 1820, label: '덩!', stroke: '덩', gain: 1.1 },
  ],
};

/**
 * 기초 학습 스토리용 장단/사물놀이 Web Audio 오디오 엔진
 */
export class SamulnoriAudioEngine {
  private ctx: AudioContext | null = null;
  private jangdanEngine = new JangdanAudioEngine();
  private timers: number[] = [];

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public stop(): void {
    for (const id of this.timers) {
      window.clearTimeout(id);
    }
    this.timers = [];
  }

  public playSingleInstrument(inst: SamulnoriInstrument): void {
    if (inst === 'janggu') {
      this.jangdanEngine.playStroke('덩', 1.0);
      return;
    }
    if (inst === 'kkwaenggwari') {
      this.jangdanEngine.playKkwaenggwariAccent(0.95);
      return;
    }
    if (inst === 'buk') {
      this.playBuk(1.0);
      return;
    }
    this.playJing(0.95);
  }

  private playBuk(volume = 1.0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(44, now + 0.34);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.75 * volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.52);
  }

  private playJing(volume = 0.9): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const partials = [
      { freq: 112, amp: 0.42, decay: 2.2 },
      { freq: 168, amp: 0.25, decay: 1.8 },
      { freq: 245, amp: 0.14, decay: 1.4 },
    ];

    for (const p of partials) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(p.freq, now);
      osc.frequency.linearRampToValueAtTime(p.freq * 0.985, now + p.decay);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(p.amp * volume, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + p.decay);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + p.decay + 0.05);
    }
  }

  public playJangdanPreview(
    kind: PreviewJangdanKind,
    callbacks?: {
      onStep?: (label: string, index: number) => void;
      onDone?: () => void;
    },
  ): void {
    this.stop();
    const steps = JANGDAN_PREVIEW_PATTERNS[kind];
    steps.forEach((step, idx) => {
      const id = window.setTimeout(() => {
        this.jangdanEngine.playStroke(step.stroke, step.gain ?? 1.0);
        callbacks?.onStep?.(step.label, idx);
        if (idx === steps.length - 1) {
          const endId = window.setTimeout(() => callbacks?.onDone?.(), 420);
          this.timers.push(endId);
        }
      }, step.delayMs);
      this.timers.push(id);
    });
  }

  public playSamulnoriEnsemble(callbacks?: {
    onInstrument?: (inst: SamulnoriInstrument, stepIndex: number) => void;
    onDone?: () => void;
  }): void {
    this.stop();
    const sequence: Array<{
      delayMs: number;
      inst: SamulnoriInstrument;
      action: () => void;
    }> = [
      { delayMs: 0, inst: 'jing', action: () => this.playJing(0.85) },
      {
        delayMs: 120,
        inst: 'kkwaenggwari',
        action: () => this.jangdanEngine.playKkwaenggwariAccent(0.7),
      },
      { delayMs: 260, inst: 'buk', action: () => this.playBuk(0.95) },
      {
        delayMs: 420,
        inst: 'janggu',
        action: () => this.jangdanEngine.playStroke('덩', 0.95),
      },
      {
        delayMs: 680,
        inst: 'kkwaenggwari',
        action: () => this.jangdanEngine.playKkwaenggwariAccent(0.8),
      },
      {
        delayMs: 840,
        inst: 'janggu',
        action: () => this.jangdanEngine.playStroke('따', 0.9),
      },
      { delayMs: 1020, inst: 'buk', action: () => this.playBuk(1.0) },
      {
        delayMs: 1180,
        inst: 'kkwaenggwari',
        action: () => this.jangdanEngine.playKkwaenggwariAccent(0.85),
      },
      {
        delayMs: 1360,
        inst: 'janggu',
        action: () => this.jangdanEngine.playStroke('쿵', 0.95),
      },
      { delayMs: 1560, inst: 'jing', action: () => this.playJing(0.9) },
      { delayMs: 1620, inst: 'buk', action: () => this.playBuk(1.0) },
      {
        delayMs: 1700,
        inst: 'kkwaenggwari',
        action: () => this.jangdanEngine.playKkwaenggwariAccent(0.95),
      },
      {
        delayMs: 1780,
        inst: 'janggu',
        action: () => this.jangdanEngine.playStroke('덩', 1.05),
      },
    ];

    sequence.forEach((item, idx) => {
      const id = window.setTimeout(() => {
        item.action();
        callbacks?.onInstrument?.(item.inst, idx);
        if (idx === sequence.length - 1) {
          const endId = window.setTimeout(() => callbacks?.onDone?.(), 600);
          this.timers.push(endId);
        }
      }, item.delayMs);
      this.timers.push(id);
    });
  }

  public dispose(): void {
    this.stop();
    this.jangdanEngine.dispose();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
