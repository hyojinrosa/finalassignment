import { useCallback, useRef, useState, type PointerEvent } from 'react';
import type { HoleStates } from '../types/danso';

interface UseMultiTouchHolesOptions {
  initialHoles?: HoleStates;
  onHolesCommit?: (nextHoles: HoleStates) => void;
}

function buildHolesFromPointers(
  pointersMap: Map<number, number>,
  mouseToggleHoles: HoleStates,
): HoleStates {
  const next: HoleStates = [...mouseToggleHoles] as HoleStates;
  for (const holeIndex of pointersMap.values()) {
    if (holeIndex >= 0 && holeIndex < 5) {
      next[holeIndex] = true;
    }
  }
  return next;
}

/**
 * Pointer Events(pointers Map<pointerId, holeIndex>) 기반으로
 * 태블릿/터치스크린의 다중 손가락 동시 입력과 데스크톱 마우스 클릭 토글을 모두 추적하는 공용 지공 훅.
 * 한 손가락을 떼기 전 다른 손가락이 닿아도 전체 지공 조합을 즉시 재계산합니다.
 */
export function useMultiTouchHoles({
  initialHoles = [true, true, true, true, false],
  onHolesCommit,
}: UseMultiTouchHolesOptions = {}) {
  const [holes, setHolesState] = useState<HoleStates>(initialHoles);
  const holesRef = useRef<HoleStates>(holes);
  // pointerId -> holeIndex 마스터 포인터 맵 (멀티터치 조합 동시 추적)
  const pointersMapRef = useRef<Map<number, number>>(new Map());
  const mouseHolesRef = useRef<HoleStates>([...initialHoles] as HoleStates);
  const lastTouchAtRef = useRef(0);
  const onCommitRef = useRef(onHolesCommit);
  onCommitRef.current = onHolesCommit;

  const setHoles = useCallback((nextHoles: HoleStates) => {
    mouseHolesRef.current = [...nextHoles] as HoleStates;
    holesRef.current = nextHoles;
    setHolesState(nextHoles);
  }, []);

  const commitFromPointers = useCallback(() => {
    const nextHoles = buildHolesFromPointers(
      pointersMapRef.current,
      mouseHolesRef.current,
    );
    const changed = nextHoles.some((val, idx) => val !== holesRef.current[idx]);
    if (changed) {
      holesRef.current = nextHoles;
      setHolesState(nextHoles);
      onCommitRef.current?.(nextHoles);
    }
  }, []);

  const commitHoles = useCallback((nextHoles: HoleStates) => {
    mouseHolesRef.current = [...nextHoles] as HoleStates;
    holesRef.current = nextHoles;
    setHolesState(nextHoles);
    onCommitRef.current?.(nextHoles);
  }, []);

  const toggleHole = useCallback(
    (index: number) => {
      if (performance.now() - lastTouchAtRef.current < 450) {
        return;
      }
      const nextHoles = [...holesRef.current] as HoleStates;
      nextHoles[index] = !nextHoles[index];
      commitHoles(nextHoles);
    },
    [commitHoles],
  );

  const handleHolePointerDown = useCallback(
    (index: number, e: PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      lastTouchAtRef.current = performance.now();

      // 데스크톱 단일 마우스 클릭은 지공 토글로 동작
      if (e.pointerType === 'mouse') {
        const nextHoles = [...holesRef.current] as HoleStates;
        nextHoles[index] = !nextHoles[index];
        commitHoles(nextHoles);
        return;
      }

      // 터치/펜 멀티터치: 첫 터치가 시작되면 마우스 토글 잔여 상태 대신 순수 포인터 조합 기준으로 계산
      if (pointersMapRef.current.size === 0) {
        mouseHolesRef.current = [false, false, false, false, false];
      }
      pointersMapRef.current.set(e.pointerId, index);
      commitFromPointers();
    },
    [commitFromPointers, commitHoles],
  );

  const releasePointer = useCallback(
    (index: number, e: PointerEvent<HTMLButtonElement>) => {
      if (e.pointerType === 'mouse') return;

      lastTouchAtRef.current = performance.now();
      if (pointersMapRef.current.get(e.pointerId) !== index) {
        if (!pointersMapRef.current.has(e.pointerId)) return;
      }
      pointersMapRef.current.delete(e.pointerId);
      commitFromPointers();
    },
    [commitFromPointers],
  );

  const handleHolePointerUp = useCallback(
    (index: number, e: PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      releasePointer(index, e);
    },
    [releasePointer],
  );

  const handleHolePointerLeave = useCallback(
    (index: number, e: PointerEvent<HTMLButtonElement>) => {
      if (e.pointerType !== 'mouse') {
        releasePointer(index, e);
      }
    },
    [releasePointer],
  );

  return {
    holes,
    setHoles,
    lastTouchAtRef,
    activePointerCount: pointersMapRef.current.size,
    toggleHole,
    handleHolePointerDown,
    handleHolePointerUp,
    handleHolePointerLeave,
  };
}
