import { useCallback, useEffect, useRef, useState } from 'react';
import { getDansoFrequencyHz } from '../constants/dansoNotes';
import {
  buildCellSubEvents,
  getCellTokens,
  type JeongganCell,
} from '../constants/dansoScores';
import type { DansoScoreYulmyeong } from '../types/danso';
import type { ToneDansoEngine } from '../utils/toneDansoEngine';

export interface ActiveSubHighlight {
  cellIndex: number;
  startToken: number;
  endToken: number;
}

/**
 * 한 정간 칸의 분할 음(N등분 순차 재생) 및 개별 분할 음 클릭 시
 * 오디오 스케줄과 화면 하이라이트 타이밍을 동기화하는 공용 훅.
 */
export function useCellSequencePlayback() {
  const [subHighlight, setSubHighlight] = useState<ActiveSubHighlight | null>(
    null,
  );
  const timersRef = useRef<number[]>([]);

  const clearSequenceTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  useEffect(() => clearSequenceTimers, [clearSequenceTimers]);

  const stopCellSequence = useCallback(() => {
    clearSequenceTimers();
    setSubHighlight(null);
  }, [clearSequenceTimers]);

  const playCellSequence = useCallback(
    (
      cell: JeongganCell,
      cellIndex: number,
      bpm: number,
      options?: {
        engine?: ToneDansoEngine | null;
        isYeokchwi?: boolean;
        withAudio?: boolean;
        voiceOptions?: { breathAmount?: number; vibratoDepth?: number };
      },
    ) => {
      clearSequenceTimers();

      const cellDurationSec = Math.max(
        0.28,
        (60 / bpm) * (cell.duration || 1),
      );
      const events = buildCellSubEvents(
        cell,
        cellDurationSec,
        options?.isYeokchwi ?? false,
      );

      if (
        options?.withAudio !== false &&
        options?.engine &&
        events.length > 0
      ) {
        void options.engine.playScheduledSequence(events, options.voiceOptions);
      }

      const tokens = getCellTokens(cell);
      if (tokens.length > 1 && events.length > 0) {
        for (const ev of events) {
          const delayMs = Math.round(ev.offsetSec * 1000);
          const timerId = window.setTimeout(() => {
            setSubHighlight({
              cellIndex,
              startToken: ev.tokenIndex,
              endToken: ev.endTokenIndex,
            });
          }, delayMs);
          timersRef.current.push(timerId);
        }

        const endTimerId = window.setTimeout(() => {
          setSubHighlight((curr) =>
            curr?.cellIndex === cellIndex ? null : curr,
          );
        }, Math.round(cellDurationSec * 1000));
        timersRef.current.push(endTimerId);
      } else {
        setSubHighlight(null);
      }

      return { events, cellDurationSec };
    },
    [clearSequenceTimers],
  );

  const playSingleSubNote = useCallback(
    (
      noteId: DansoScoreYulmyeong,
      cellIndex: number,
      tokenIndex: number,
      options?: {
        engine?: ToneDansoEngine | null;
        isYeokchwi?: boolean;
        voiceOptions?: { breathAmount?: number; vibratoDepth?: number };
      },
    ) => {
      clearSequenceTimers();

      if (options?.engine) {
        void options.engine.playSample({
          frequencyHz: getDansoFrequencyHz(
            noteId,
            options.isYeokchwi ?? false,
          ),
          breathAmount: options.voiceOptions?.breathAmount,
          vibratoDepth: options.voiceOptions?.vibratoDepth,
          durationSec: 0.65,
        });
      }

      setSubHighlight({
        cellIndex,
        startToken: tokenIndex,
        endToken: tokenIndex,
      });

      const timerId = window.setTimeout(() => {
        setSubHighlight((curr) =>
          curr?.cellIndex === cellIndex ? null : curr,
        );
      }, 650);
      timersRef.current.push(timerId);
    },
    [clearSequenceTimers],
  );

  return {
    subHighlight,
    playCellSequence,
    playSingleSubNote,
    stopCellSequence,
  };
}
