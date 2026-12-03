import { useCallback, useEffect, useMemo } from 'react';
import type { DansoScore } from '../constants/dansoScores';
import {
  computePlaybackSequence,
  type PlaybackOrderMode,
  type PlaybackSequenceResult,
} from '../utils/playbackSequence';

interface UseVisualPlaybackSequenceOptions {
  score: DansoScore;
  mode: PlaybackOrderMode;
  bpm: number;
  debugMode: boolean;
  onComputed?: (result: PlaybackSequenceResult) => void;
}

/**
 * 악보 JSON 데이터의 row/col 인덱스를 직접 순회해
 * Column-Major(왼쪽 열->오른쪽 열, 위->아래) 또는 dataDriven 재생 순서를 산출하는 공용 훅.
 */
export function useVisualPlaybackSequence({
  score,
  mode,
  bpm,
  debugMode,
  onComputed,
}: UseVisualPlaybackSequenceOptions) {
  const layoutMeta = useMemo(
    () => ({
      layoutMode: score.layoutMode,
      columnRows: score.columnRows,
      columnsPerRow: score.columnsPerRow,
      beatsPerMeasure: score.beatsPerMeasure,
    }),
    [
      score.layoutMode,
      score.columnRows,
      score.columnsPerRow,
      score.beatsPerMeasure,
    ],
  );

  const sequenceResult = useMemo(
    () =>
      computePlaybackSequence(layoutMeta, score.cells, {
        mode,
        bpm,
        layoutMeta,
      }),
    [layoutMeta, score.cells, mode, bpm],
  );

  useEffect(() => {
    onComputed?.(sequenceResult);
    if (debugMode) {
      console.debug(
        `[ScoreViewer] 데이터 기반 Column-Major 재생 로그 (${score.title} · ${mode}):`,
        sequenceResult.simulationLog,
      );
    }
  }, [sequenceResult, onComputed, debugMode, score.title, mode]);

  const recomputeNow = useCallback(
    (): PlaybackSequenceResult =>
      computePlaybackSequence(layoutMeta, score.cells, {
        mode,
        bpm,
        layoutMeta,
      }),
    [layoutMeta, score.cells, mode, bpm],
  );

  return {
    sequenceResult,
    recomputeNow,
  };
}
