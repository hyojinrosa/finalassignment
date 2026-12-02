import * as Tone from 'tone';
import { getDansoFrequencyHz } from '../constants/dansoNotes';
import {
  getCellTokens,
  type DansoScore,
} from '../constants/dansoScores';
import type { DansoScoreYulmyeong } from '../types/danso';

interface ModelAudioNoteEvent {
  time: Tone.Unit.Time;
  startBeat: number;
  durationBeats: number;
  frequencyHz: number;
  yulmyeong: DansoScoreYulmyeong;
}

interface ModelVisualTickEvent {
  time: Tone.Unit.Time;
  startBeat: number;
  cellIndex: number;
  startToken: number;
  endToken: number;
}

export interface ModelPerformanceStartOptions {
  score: DansoScore;
  bpm: number;
  onHighlightStep: (
    cellIndex: number,
    startToken: number,
    endToken: number,
  ) => void;
  onComplete: () => void;
}

/**
 * 전체 악보를 하나의 Tone.Transport + Tone.Part 타임라인으로 스케줄링하는
 * 모범 연주 전용 시퀀서 엔진.
 * - 가상 단소(ToneDansoEngine)와 별도 신스 체인을 사용해 모범 연주 중 학생 합주 가능
 * - 분할 정간(N등분), 쉼표(△), 앞 칸/칸 내 붙임표(-) 길이 연장(Sustain) 모두 지원
 */
export class ModelPerformancePlayer {
  private sineOsc: Tone.Oscillator | null = null;
  private triOsc: Tone.Oscillator | null = null;
  private sineGain: Tone.Gain | null = null;
  private triGain: Tone.Gain | null = null;
  private filter: Tone.Filter | null = null;
  private env: Tone.AmplitudeEnvelope | null = null;

  private audioPart: Tone.Part<ModelAudioNoteEvent> | null = null;
  private visualPart: Tone.Part<ModelVisualTickEvent> | null = null;
  private endEventId: number | null = null;
  private initPromise: Promise<void> | null = null;

  private async ensureVoice(): Promise<void> {
    if (this.env) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      await Tone.start();

      this.filter = new Tone.Filter({
        type: 'lowpass',
        frequency: 2600,
        Q: 0.8,
      });

      this.env = new Tone.AmplitudeEnvelope({
        attack: 0.04,
        decay: 0.08,
        sustain: 0.82,
        release: 0.14,
      });

      this.sineOsc = new Tone.Oscillator({ type: 'sine', frequency: 415.3 });
      this.sineGain = new Tone.Gain(0.45);

      this.triOsc = new Tone.Oscillator({ type: 'triangle', frequency: 415.3 });
      this.triGain = new Tone.Gain(0.15);

      this.sineOsc.connect(this.sineGain);
      this.triOsc.connect(this.triGain);
      this.sineGain.connect(this.filter);
      this.triGain.connect(this.filter);
      this.filter.chain(this.env, Tone.getDestination());

      this.sineOsc.start();
      this.triOsc.start();
    })();

    return this.initPromise;
  }

  /**
   * 악보 셀들을 순회하며 오디오 이벤트(붙임표 Sustain 연장)와
   * 시각적 하이라이트 이벤트(Tone.Draw.schedule용)를 생성합니다.
   */
  private buildTimeline(score: DansoScore, ppq: number): {
    audioEvents: ModelAudioNoteEvent[];
    visualEvents: ModelVisualTickEvent[];
    totalBeats: number;
  } {
    const audioEvents: ModelAudioNoteEvent[] = [];
    const visualEvents: ModelVisualTickEvent[] = [];

    let cursorBeats = 0;
    let lastNoteStartToken = 0;
    let lastNoteCellIdx = -1;

    score.cells.forEach((cell, cellIndex) => {
      const tokens = getCellTokens(cell);
      const cellBeats = cell.duration || 1;
      const slotBeats = cellBeats / tokens.length;

      tokens.forEach((token, tokenIndex) => {
        const tickTime = `${Math.round(cursorBeats * ppq)}i`;

        if (token === '△') {
          // 쉼표: 소리 없이 시간만 흘려보냄
          lastNoteCellIdx = -1;
          visualEvents.push({
            time: tickTime,
            startBeat: cursorBeats,
            cellIndex,
            startToken: tokenIndex,
            endToken: tokenIndex,
          });
        } else if (token === '-') {
          // 붙임표: 직전 음의 길이를 연장 (Sustain)
          const lastAudio = audioEvents[audioEvents.length - 1];
          if (lastAudio && lastNoteCellIdx !== -1) {
            lastAudio.durationBeats += slotBeats;
          }
          const highlightStart =
            lastNoteCellIdx === cellIndex ? lastNoteStartToken : tokenIndex;
          visualEvents.push({
            time: tickTime,
            startBeat: cursorBeats,
            cellIndex,
            startToken: highlightStart,
            endToken: tokenIndex,
          });
        } else {
          // 연주 율명 (평취 또는 청성)
          audioEvents.push({
            time: tickTime,
            startBeat: cursorBeats,
            durationBeats: slotBeats,
            frequencyHz: getDansoFrequencyHz(token),
            yulmyeong: token,
          });
          lastNoteCellIdx = cellIndex;
          lastNoteStartToken = tokenIndex;
          visualEvents.push({
            time: tickTime,
            startBeat: cursorBeats,
            cellIndex,
            startToken: tokenIndex,
            endToken: tokenIndex,
          });
        }

        cursorBeats += slotBeats;
      });
    });

    return { audioEvents, visualEvents, totalBeats: cursorBeats };
  }

  setBpm(bpm: number): void {
    Tone.getTransport().bpm.rampTo(bpm, 0.05);
  }

  async start(options: ModelPerformanceStartOptions): Promise<void> {
    const { score, bpm, onHighlightStep, onComplete } = options;

    await this.ensureVoice();
    this.stop();

    const transport = Tone.getTransport();
    transport.cancel(0);
    transport.seconds = 0;
    transport.bpm.value = bpm;

    const ppq = transport.PPQ || 192;
    const { audioEvents, visualEvents, totalBeats } = this.buildTimeline(
      score,
      ppq,
    );

    // 1) 오디오 Tone.Part 스케줄링 (ticks 단위로 실시간 BPM 변경에도 동기 유지)
    this.audioPart = new Tone.Part<ModelAudioNoteEvent>(
      (time, ev) => {
        if (!this.env || !this.sineOsc || !this.triOsc) return;
        const currentBpm = transport.bpm.value || bpm;
        const secPerBeat = 60 / currentBpm;
        const durSec = Math.max(0.08, ev.durationBeats * secPerBeat * 0.92);

        this.sineOsc.frequency.setValueAtTime(ev.frequencyHz, time);
        this.triOsc.frequency.setValueAtTime(ev.frequencyHz, time);
        this.env.triggerAttackRelease(durSec, time);
      },
      audioEvents,
    );
    this.audioPart.start(0);

    // 2) 시각적 하이라이트 Tone.Part + Tone.Draw.schedule 동기화
    this.visualPart = new Tone.Part<ModelVisualTickEvent>(
      (time, ev) => {
        Tone.Draw.schedule(() => {
          onHighlightStep(ev.cellIndex, ev.startToken, ev.endToken);
        }, time);
      },
      visualEvents,
    );
    this.visualPart.start(0);

    // 3) 악보 끝 도달 시 상태 초기화 & 정지
    this.endEventId = transport.scheduleOnce((time) => {
      Tone.Draw.schedule(() => {
        this.stop();
        onComplete();
      }, time);
    }, `${Math.round((totalBeats + 0.25) * ppq)}i`);

    transport.start();
  }

  stop(): void {
    const transport = Tone.getTransport();

    if (this.endEventId !== null) {
      transport.clear(this.endEventId);
      this.endEventId = null;
    }

    if (this.audioPart) {
      this.audioPart.stop();
      this.audioPart.dispose();
      this.audioPart = null;
    }

    if (this.visualPart) {
      this.visualPart.stop();
      this.visualPart.dispose();
      this.visualPart = null;
    }

    transport.stop();
    transport.cancel(0);
    transport.seconds = 0;

    if (this.env) {
      this.env.cancel(Tone.now());
      this.env.triggerRelease(Tone.now());
    }
  }

  dispose(): void {
    this.stop();
    this.sineOsc?.stop();
    this.triOsc?.stop();
    this.sineOsc?.dispose();
    this.triOsc?.dispose();
    this.sineGain?.dispose();
    this.triGain?.dispose();
    this.filter?.dispose();
    this.env?.dispose();

    this.sineOsc = null;
    this.triOsc = null;
    this.env = null;
    this.initPromise = null;
  }
}
