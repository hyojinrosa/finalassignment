import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react';
import type { DansoScore } from '../constants/dansoScores';
import {
  computePlaybackSequence,
  type PlaybackOrderMode,
  type PlaybackSequenceResult,
} from '../utils/playbackSequence';

interface UseVisualPlaybackSequenceOptions {
  containerRef: RefObject<HTMLDivElement | null>;
  score: DansoScore;
  mode: PlaybackOrderMode;
  bpm: number;
  debugMode: boolean;
  /** 현재 정간보가 화면에 마운트·표시 중인지 여부 */
  active?: boolean;
  onComputed?: (result: PlaybackSequenceResult) => void;
}

/**
 * 수동 매핑(scoreMapping) 우선 적용 후, 미등록 곡은 화면 렌더링 완료(useLayoutEffect + ResizeObserver) 시
 * DOM 위치(getBoundingClientRect)를 측정하여 우->좌, 위->아래 Spatial Sort 재생 시퀀스를 계산하는 공용 훅.
 */
export function useVisualPlaybackSequence({
  containerRef,
  score,
  mode,
  bpm,
  debugMode,
  active = true,
  onComputed,
}: UseVisualPlaybackSequenceOptions) {
  const layoutMeta = {
    layoutMode: score.layoutMode,
    columnRows: score.columnRows,
    columnsPerRow: score.columnsPerRow,
    beatsPerMeasure: score.beatsPerMeasure,
  };

  const [sequenceResult, setSequenceResult] = useState<PlaybackSequenceResult>(
    () =>
      computePlaybackSequence(null, score.cells, {
        mode,
        columnTolerancePx: 15,
        bpm,
        scoreId: score.id,
        scoreTitle: score.title,
        layoutMeta,
      }),
  );

  const onComputedRef = useRef(onComputed);
  onComputedRef.current = onComputed;

  const recomputeNow = useCallback((): PlaybackSequenceResult => {
    const next = computePlaybackSequence(containerRef.current, score.cells, {
      mode,
      columnTolerancePx: 15,
      bpm,
      scoreId: score.id,
      scoreTitle: score.title,
      layoutMeta: {
        layoutMode: score.layoutMode,
        columnRows: score.columnRows,
        columnsPerRow: score.columnsPerRow,
        beatsPerMeasure: score.beatsPerMeasure,
      },
    });
    setSequenceResult(next);
    onComputedRef.current?.(next);

    if (debugMode) {
      console.debug(
        `[ScoreViewer] 재생 시퀀스 (${score.title} · ${mode}):`,
        next.simulationLog,
      );
    }
    return next;
  }, [
    containerRef,
    score.id,
    score.cells,
    score.title,
    score.layoutMode,
    score.columnRows,
    score.columnsPerRow,
    score.beatsPerMeasure,
    mode,
    bpm,
    debugMode,
  ]);

  // 1) 화면 렌더링 완료 직후 DOM getBoundingClientRect() 측정하여 정렬
  useLayoutEffect(() => {
    if (!active) return;
    recomputeNow();
  }, [recomputeNow, score.id, active]);

  // 2) 반응형 레이아웃/창 크기 변화 시에도 DOM 좌표 재측정
  useEffect(() => {
    if (!active) return undefined;
    const el = containerRef.current;
    if (!el) return undefined;

    let rafId = 0;
    const schedule = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        recomputeNow();
      });
    };

    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    observer?.observe(el);
    window.addEventListener('resize', schedule);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener('resize', schedule);
    };
  }, [containerRef, recomputeNow, active, score.id]);

  return {
    sequenceResult,
    recomputeNow,
  };
}
