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
  onComputed?: (result: PlaybackSequenceResult) => void;
  /** 재생 중 레이아웃 크기 변경 시 남은 시퀀스를 재스케줄링하는 콜백 */
  onLayoutReschedule?: (nextResult: PlaybackSequenceResult) => void;
}

/**
 * ScoreViewer 및 SongPracticeTab에서 공통으로 사용하는 시각적 재생 순서 계산 훅.
 * - 렌더링 직후 및 ResizeObserver/window resize 시 DOM 정규화 좌표로 행 우선 시퀀스 재계산
 * - debugMode일 때 개발 콘솔에 시뮬레이션 재생 로그 출력
 */
export function useVisualPlaybackSequence({
  containerRef,
  score,
  mode,
  bpm,
  debugMode,
  onComputed,
  onLayoutReschedule,
}: UseVisualPlaybackSequenceOptions) {
  const [sequenceResult, setSequenceResult] = useState<PlaybackSequenceResult>(
    () =>
      computePlaybackSequence(null, score.cells, {
        mode,
        rowThresholdRatio: 0.6,
        subdivisionPolicy: 'data-first',
        bpm,
        estimatedRows: score.columnRows ?? 4,
      }),
  );

  const prevOrderSigRef = useRef<string>(
    sequenceResult.playbackOrder.join(','),
  );
  const callbacksRef = useRef({ onComputed, onLayoutReschedule });
  callbacksRef.current = { onComputed, onLayoutReschedule };

  const recomputeNow = useCallback(
    (triggerRescheduleIfChanged = false): PlaybackSequenceResult => {
      const next = computePlaybackSequence(
        containerRef.current,
        score.cells,
        {
          mode,
          rowThresholdRatio: 0.6,
          subdivisionPolicy: 'data-first',
          bpm,
          estimatedRows: score.columnRows ?? 4,
        },
      );

      const nextSig = next.playbackOrder.join(',');
      const orderChanged = nextSig !== prevOrderSigRef.current;
      prevOrderSigRef.current = nextSig;

      setSequenceResult(next);
      callbacksRef.current.onComputed?.(next);

      if (debugMode) {
        console.debug(
          `[ScoreViewer] 시뮬레이션 재생 로그 (${score.title} · ${mode}):`,
          next.simulationLog,
        );
      }

      if (triggerRescheduleIfChanged && orderChanged) {
        callbacksRef.current.onLayoutReschedule?.(next);
      }

      return next;
    },
    [containerRef, score.cells, score.title, score.columnRows, mode, bpm, debugMode],
  );

  useLayoutEffect(() => {
    recomputeNow(false);
  }, [recomputeNow, score.id]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;

    let rafId = 0;
    const scheduleMeasure = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        recomputeNow(true);
      });
    };

    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(scheduleMeasure)
        : null;
    observer?.observe(el);
    window.addEventListener('resize', scheduleMeasure);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener('resize', scheduleMeasure);
    };
  }, [containerRef, recomputeNow]);

  return {
    sequenceResult,
    recomputeNow,
  };
}
