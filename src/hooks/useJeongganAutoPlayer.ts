import { useEffect, useRef } from 'react';
import type { JeongganCell } from '../constants/dansoScores';

interface UseJeongganAutoPlayerOptions {
  isPlaying: boolean;
  isCompleted: boolean;
  bpm: number;
  cells: JeongganCell[];
  activeIndex: number;
  onCellEnter?: (index: number) => void;
  onProgressChange: (progress: number) => void;
  onAdvanceCell: (nextIndex: number) => void;
  onComplete: () => void;
}

/**
 * 정간보 셀의 duration과 BPM에 맞춰 하이라이트 진행률과 다음 칸 자동 이동을 처리하는 공용 훅.
 * ScoreViewer와 SongPracticeTab에서 공통으로 사용합니다.
 */
export function useJeongganAutoPlayer({
  isPlaying,
  isCompleted,
  bpm,
  cells,
  activeIndex,
  onCellEnter,
  onProgressChange,
  onAdvanceCell,
  onComplete,
}: UseJeongganAutoPlayerOptions): void {
  const callbacksRef = useRef({
    onCellEnter,
    onProgressChange,
    onAdvanceCell,
    onComplete,
  });
  callbacksRef.current = {
    onCellEnter,
    onProgressChange,
    onAdvanceCell,
    onComplete,
  };

  useEffect(() => {
    if (!isPlaying || isCompleted) {
      callbacksRef.current.onProgressChange(0);
      return undefined;
    }

    let rafId = 0;
    let currentIdx = activeIndex;
    let cellStart = performance.now();

    callbacksRef.current.onCellEnter?.(currentIdx);

    const frame = (now: number) => {
      const cell = cells[currentIdx];
      if (!cell) {
        callbacksRef.current.onProgressChange(0);
        return;
      }

      const beatMs = (60 / bpm) * 1000;
      const cellDurationMs = Math.max(250, cell.duration * beatMs);
      const elapsed = now - cellStart;
      callbacksRef.current.onProgressChange(Math.min(1, elapsed / cellDurationMs));

      if (elapsed >= cellDurationMs) {
        const nextIdx = currentIdx + 1;
        if (nextIdx >= cells.length) {
          callbacksRef.current.onProgressChange(0);
          callbacksRef.current.onComplete();
          return;
        }
        currentIdx = nextIdx;
        cellStart = now;
        callbacksRef.current.onAdvanceCell(nextIdx);
        callbacksRef.current.onProgressChange(0);
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [isPlaying, isCompleted, bpm, cells, activeIndex]);
}
