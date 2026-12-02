import * as Tone from 'tone';
import { getDansoFrequencyHz } from '../constants/dansoNotes';
import type { DansoScore } from '../constants/dansoScores';
import type { DansoScoreYulmyeong } from '../types/danso';
import {
  computePlaybackSequence,
  type PlaybackSequenceStep,
} from './playbackSequence';

export interface ModelAudioNoteEvent {
  time: Tone.Unit.Time;
  startBeat: number;
  durationBeats: number;
  frequencyHz: number;
  yulmyeong: DansoScoreYulmyeong;
  seqIndex: number;
  cellIndex: number;
}

export interface ModelVisualTickEvent {
  time: Tone.Unit.Time;
  startBeat: number;
  seqIndex: number;
  cellIndex: number;
  startToken: number;
  endToken: number;
}

export interface ModelPerformanceStartOptions {
  score: DansoScore;
  bpm: number;
  /** computePlaybackSequence()로 산출된 재생 순서 시퀀스 (미지정 시 dataDriven 폴백) */
  sequence?: PlaybackSequenceStep[];
  onHighlightStep: (
    cellIndex: number,
    startToken: number,
    endToken: number,
    seqIndex: number,
  ) => void;
  onComplete: () => void;
}

/**
 * 전체 악보를 하나의 Tone.Transport + Tone.Part 타임라인으로 스케줄링하는
 * 모범 연주 전용 시퀀서 엔진.
 * - computePlaybackSequence() 결과(시각적 행 우선 또는 데이터 순)를 그대로 순회
 * - PolySynth 기반으로 동시음(화음), 분할음(N등분), 붙임표(Cross-cell Tie Sustain), 쉼표(△) 모두 지원
 * - 재생 중 레이아웃 변경(resize/zoom) 시 남은 시퀀스만 즉시 재스케줄링
 */
export class ModelPerformancePlayer {
  private synth: Tone.PolySynth<Tone.Synth> | null = null;
  private filter: Tone.Filter | null = null;

  private audioPart: Tone.Part<ModelAudioNoteEvent> | null = null;
  private visualPart: Tone.Part<ModelVisualTickEvent> | null = null;
  private endEventId: number | null = null;
  private initPromise: Promise<void> | null = null;

  private async ensureVoice(): Promise<void> {
    if (this.synth) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      await Tone.start();

      this.filter = new Tone.Filter({
        type: 'lowpass',
        frequency: 2600,
        Q: 0.8,
      });

      this.synth = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'sine' },
        envelope: {
          attack: 0.04,
          decay: 0.08,
          sustain: 0.84,
          release: 0.14,
        },
      });
      this.synth.maxPolyphony = 6;
      this.synth.volume.value = -5;
      this.synth.chain(this.filter, Tone.getDestination());
    })();

    return this.initPromise;
  }

  /**
   * PlaybackSequenceStep[] 배열을 순회하며 오디오 이벤트(동시음·붙임표 Sustain 연장 포함)와
   * 시각적 하이라이트 이벤트를 생성합니다.
   */
  static buildTimelineFromSequence(
    sequence: readonly PlaybackSequenceStep[],
    ppq = 192,
  ): {
    audioEvents: ModelAudioNoteEvent[];
    visualEvents: ModelVisualTickEvent[];
    totalBeats: number;
  } {
    const audioEvents: ModelAudioNoteEvent[] = [];
    const visualEvents: ModelVisualTickEvent[] = [];

    let cursorBeats = 0;
    let lastActivePitchEvents: ModelAudioNoteEvent[] = [];
    let lastNoteStartToken = 0;
    let lastNoteSeqIdx = -1;

    sequence.forEach((step, stepIdx) => {
      const notes = step.notes;
      const cellBeats = step.cell.duration > 0 ? step.cell.duration : 1;
      const hasSimultaneous = notes.some((n) => n.simultaneous);

      if (hasSimultaneous) {
        const tickTime = `${Math.round(cursorBeats * ppq)}i`;
        const validNotes = notes.filter((n) => !n.isRest && n.pitch !== null);
        const createdForCell: ModelAudioNoteEvent[] = [];

        if (validNotes.length === 0) {
          lastActivePitchEvents = [];
          lastNoteSeqIdx = -1;
        } else {
          for (const n of validNotes) {
            if (n.tie && lastActivePitchEvents.length > 0) {
              for (const prev of lastActivePitchEvents) {
                prev.durationBeats += cellBeats;
              }
            } else if (n.pitch) {
              const ev: ModelAudioNoteEvent = {
                time: tickTime,
                startBeat: cursorBeats,
                durationBeats: n.durationUnits > 0 ? n.durationUnits : cellBeats,
                frequencyHz: getDansoFrequencyHz(n.pitch),
                yulmyeong: n.pitch,
                seqIndex: stepIdx,
                cellIndex: step.cellIndex,
              };
              audioEvents.push(ev);
              createdForCell.push(ev);
            }
          }
          if (createdForCell.length > 0) {
            lastActivePitchEvents = createdForCell;
            lastNoteSeqIdx = stepIdx;
            lastNoteStartToken = 0;
          }
        }

        visualEvents.push({
          time: tickTime,
          startBeat: cursorBeats,
          seqIndex: stepIdx,
          cellIndex: step.cellIndex,
          startToken: 0,
          endToken: Math.max(0, notes.length - 1),
        });
        cursorBeats += cellBeats;
        return;
      }

      // 순차 분할음 / 단일음 / 붙임표 / 쉼표 처리
      let innerCursor = cursorBeats;
      for (let i = 0; i < notes.length; i += 1) {
        const note = notes[i];
        const slotBeats =
          note.durationUnits > 0 ? note.durationUnits : cellBeats / Math.max(1, notes.length);
        const tickTime = `${Math.round(innerCursor * ppq)}i`;

        if (note.isRest || (!note.tie && !note.pitch)) {
          lastActivePitchEvents = [];
          lastNoteSeqIdx = -1;
          visualEvents.push({
            time: tickTime,
            startBeat: innerCursor,
            seqIndex: stepIdx,
            cellIndex: step.cellIndex,
            startToken: note.startTokenIndex,
            endToken: note.endTokenIndex,
          });
        } else if (note.tie) {
          // 붙임표(tie): 재발음하지 않고 직전 음의 지속(sustain) 길이를 연장
          if (lastActivePitchEvents.length > 0 && lastNoteSeqIdx !== -1) {
            for (const prev of lastActivePitchEvents) {
              prev.durationBeats += slotBeats;
            }
          }
          const highlightStart =
            lastNoteSeqIdx === stepIdx ? lastNoteStartToken : note.startTokenIndex;
          visualEvents.push({
            time: tickTime,
            startBeat: innerCursor,
            seqIndex: stepIdx,
            cellIndex: step.cellIndex,
            startToken: highlightStart,
            endToken: note.endTokenIndex,
          });
        } else if (note.pitch) {
          const ev: ModelAudioNoteEvent = {
            time: tickTime,
            startBeat: innerCursor,
            durationBeats: slotBeats,
            frequencyHz: getDansoFrequencyHz(note.pitch),
            yulmyeong: note.pitch,
            seqIndex: stepIdx,
            cellIndex: step.cellIndex,
          };
          audioEvents.push(ev);
          lastActivePitchEvents = [ev];
          lastNoteSeqIdx = stepIdx;
          lastNoteStartToken = note.startTokenIndex;

          visualEvents.push({
            time: tickTime,
            startBeat: innerCursor,
            seqIndex: stepIdx,
            cellIndex: step.cellIndex,
            startToken: note.startTokenIndex,
            endToken: note.endTokenIndex,
          });
        }

        innerCursor += slotBeats;
      }

      cursorBeats += cellBeats;
    });

    return { audioEvents, visualEvents, totalBeats: cursorBeats };
  }

  setBpm(bpm: number): void {
    Tone.getTransport().bpm.rampTo(bpm, 0.05);
  }

  private clearScheduledParts(): void {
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
  }

  private scheduleTimeline(
    sequence: readonly PlaybackSequenceStep[],
    bpm: number,
    onHighlightStep: ModelPerformanceStartOptions['onHighlightStep'],
    onComplete: ModelPerformanceStartOptions['onComplete'],
  ): void {
    const transport = Tone.getTransport();
    const ppq = transport.PPQ || 192;
    const { audioEvents, visualEvents, totalBeats } =
      ModelPerformancePlayer.buildTimelineFromSequence(sequence, ppq);

    this.audioPart = new Tone.Part<ModelAudioNoteEvent>(
      (time, ev) => {
        if (!this.synth) return;
        const currentBpm = transport.bpm.value || bpm;
        const secPerBeat = 60 / currentBpm;
        const durSec = Math.max(0.08, ev.durationBeats * secPerBeat * 0.94);
        this.synth.triggerAttackRelease(ev.frequencyHz, durSec, time);
      },
      audioEvents,
    );
    this.audioPart.start(0);

    this.visualPart = new Tone.Part<ModelVisualTickEvent>(
      (time, ev) => {
        Tone.Draw.schedule(() => {
          onHighlightStep(ev.cellIndex, ev.startToken, ev.endToken, ev.seqIndex);
        }, time);
      },
      visualEvents,
    );
    this.visualPart.start(0);

    this.endEventId = transport.scheduleOnce((time) => {
      Tone.Draw.schedule(() => {
        this.stop();
        onComplete();
      }, time);
    }, `${Math.round((totalBeats + 0.25) * ppq)}i`);
  }

  async start(options: ModelPerformanceStartOptions): Promise<void> {
    const { score, bpm, sequence, onHighlightStep, onComplete } = options;
    const effectiveSequence =
      sequence && sequence.length > 0
        ? sequence
        : computePlaybackSequence(null, score.cells, {
            mode: 'dataDriven',
            bpm,
          }).sequence;

    await this.ensureVoice();
    this.stop();

    const transport = Tone.getTransport();
    transport.cancel(0);
    transport.seconds = 0;
    transport.bpm.value = bpm;

    this.scheduleTimeline(effectiveSequence, bpm, onHighlightStep, onComplete);
    transport.start();
  }

  /**
   * 재생 중 레이아웃 크기 변경(zoom/resize) 시 남은 시퀀스(fromSeqIndex 이후)만
   * 새로운 정렬로 즉시 재스케줄링합니다.
   */
  rescheduleFromStep(
    fromSeqIndex: number,
    nextSequence: readonly PlaybackSequenceStep[],
    bpm: number,
    onHighlightStep: ModelPerformanceStartOptions['onHighlightStep'],
    onComplete: ModelPerformanceStartOptions['onComplete'],
  ): void {
    const remaining = nextSequence.slice(Math.max(0, fromSeqIndex));
    if (remaining.length === 0) {
      this.stop();
      onComplete();
      return;
    }

    const transport = Tone.getTransport();
    this.clearScheduledParts();
    transport.stop();
    transport.cancel(0);
    transport.seconds = 0;
    transport.bpm.value = bpm;

    const reindexed = remaining.map((step, offset) => ({
      ...step,
      seqIndex: fromSeqIndex + offset,
    }));
    this.scheduleTimeline(
      reindexed,
      bpm,
      (cellIdx, startTok, endTok, localSeqIdx) =>
        onHighlightStep(cellIdx, startTok, endTok, fromSeqIndex + localSeqIdx),
      onComplete,
    );
    transport.start();
  }

  stop(): void {
    const transport = Tone.getTransport();
    this.clearScheduledParts();
    transport.stop();
    transport.cancel(0);
    transport.seconds = 0;

    if (this.synth) {
      this.synth.releaseAll(Tone.now());
    }
  }

  dispose(): void {
    this.stop();
    this.synth?.dispose();
    this.filter?.dispose();

    this.synth = null;
    this.filter = null;
    this.initPromise = null;
  }
}
