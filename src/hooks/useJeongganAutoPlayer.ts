import { useEffect, useRef } from 'react';
import type { JeongganCell } from '../constants/dansoScores';

interface UseJeongganAutoPlayerOptions {
  isPlaying: boolean;
  isCompleted: boolean;
  bpm: number;
  cells: JeongganCell[];
  activeIndex: number;
  /** computePlaybackSequence()로 산출된 셀 재생 순서 배열 (기본 0..n-1) */
  playbackOrder?: number[];
  onCellEnter?: (index: number) => void;
  onProgressChange: (progress: number) => void;
  onAdvanceCell: (nextIndex: number) => void;
  onComplete: () => void;
}

/**
 * 정간보 셀의 duration과 BPM, 그리고 계산된 playbackOrder(visualRowMajor/dataDriven)에 맞춰
 * 하이라이트 진행률과 다음 칸 자동 이동을 처리하는 공용 훅.
 */
export function useJeongganAutoPlayer({
  isPlaying,
  isCompleted,
  bpm,
  cells,
  activeIndex,
  playbackOrder,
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

  const orderRef = useRef<number[]>(
    playbackOrder && playbackOrder.length === cells.length
      ? playbackOrder
      : cells.map((_, i) => i),
  );
  orderRef.current =
    playbackOrder && playbackOrder.length === cells.length
      ? playbackOrder
      : cells.map((_, i) => i);

  useEffect(() => {
    if (!isPlaying || isCompleted) {
      callbacksRef.current.onProgressChange(0);
      return undefined;
    }

    let rafId = 0;
    const order = orderRef.current;
    const foundPos = order.indexOf(activeIndex);
    let seqCursor = foundPos >= 0 ? foundPos : 0;
    let currentIdx = order[seqCursor] ?? activeIndex;
    let cellStart = performance.now();

    callbacksRef.current.onCellEnter?.(currentIdx);

    const frame = (now: number) => {
      const liveOrder = orderRef.current;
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
        const nextCursor = seqCursor + 1;
        if (nextCursor >= liveOrder.length) {
          callbacksRef.current.onProgressChange(0);
          callbacksRef.current.onComplete();
          return;
        }
        seqCursor = nextCursor;
        currentIdx = liveOrder[nextCursor];
        cellStart = now;
        callbacksRef.current.onAdvanceCell(currentIdx);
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
