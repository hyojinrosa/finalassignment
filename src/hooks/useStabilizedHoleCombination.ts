import { useEffect, useRef, useState } from 'react';
import { inferIntendedNoteFromHoles } from '../constants/dansoNotes';
import type { DansoNote, HoleStates } from '../types/danso';

/**
 * 순수 함수: 최근 N개 프레임 배열에서 가장 빈도가 높은(modal) 지공 조합을 선택합니다.
 */
export function selectModalHoleState(frames: readonly HoleStates[]): HoleStates {
  if (frames.length === 0) {
    return [false, false, false, false, false];
  }
  const counts = new Map<string, { count: number; holes: HoleStates }>();
  let winner = frames[frames.length - 1];
  let bestCount = 0;

  for (const frame of frames) {
    const key = frame.map((v) => (v ? '1' : '0')).join('');
    const nextCount = (counts.get(key)?.count ?? 0) + 1;
    counts.set(key, { count: nextCount, holes: frame });
    if (nextCount >= bestCount) {
      bestCount = nextCount;
      winner = frame;
    }
  }
  return [...winner] as HoleStates;
}

/**
 * 지공 조합 변화에 대해 최근 N프레임 최빈(Modal) 선택 + Debounce(30~50ms)를 적용해
 * 전환기 중간 오음(글리산도 잡음, 예: 태->임 전환 중 황음 출력)을 방지합니다.
 */
export function useStabilizedHoleCombination(
  rawHoles: HoleStates,
  options: { debounceMs?: number; modalFrames?: number } = {},
) {
  const { debounceMs = 40, modalFrames = 3 } = options;

  const [settledHoles, setSettledHoles] = useState<HoleStates>(rawHoles);
  const [resolvedState, setResolvedState] = useState<{
    note: DansoNote | null;
    isExact: boolean;
  }>(() => inferIntendedNoteFromHoles(rawHoles, null));

  const recentFramesRef = useRef<HoleStates[]>([rawHoles]);
  const lastValidNoteRef = useRef<DansoNote | null>(resolvedState.note);

  useEffect(() => {
    recentFramesRef.current.push([...rawHoles] as HoleStates);
    if (recentFramesRef.current.length > modalFrames) {
      recentFramesRef.current.shift();
    }

    const modalHoles = selectModalHoleState(recentFramesRef.current);

    const timer = window.setTimeout(() => {
      setSettledHoles(modalHoles);
      const inferred = inferIntendedNoteFromHoles(
        modalHoles,
        lastValidNoteRef.current,
      );
      if (inferred.note && inferred.isExact) {
        lastValidNoteRef.current = inferred.note;
      }
      setResolvedState(inferred);
    }, debounceMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [rawHoles, debounceMs, modalFrames]);

  return {
    settledHoles,
    matchedNote: resolvedState.note,
    isExactMatch: resolvedState.isExact,
  };
}
