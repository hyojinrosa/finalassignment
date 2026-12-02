import { useCallback, useRef, useState, type PointerEvent } from 'react';
import type { HoleStates } from '../types/danso';

interface UseMultiTouchHolesOptions {
  initialHoles?: HoleStates;
  onHolesCommit?: (nextHoles: HoleStates) => void;
}

/**
 * Pointer Events(onPointerDown, onPointerUp, onPointerCancel, onPointerLeave) 기반으로
 * 태블릿/터치스크린의 다중 손가락 동시 입력과 데스크톱 마우스 클릭 토글을 모두 지원하는 공용 지공 훅.
 */
export function useMultiTouchHoles({
  initialHoles = [true, true, true, true, false],
  onHolesCommit,
}: UseMultiTouchHolesOptions = {}) {
  const [holes, setHolesState] = useState<HoleStates>(initialHoles);
  const holesRef = useRef<HoleStates>(holes);
  // pointerId별로 각 지공 위를 누르고 있는 손가락(포인터)들을 독립 추적
  const activePointersByHoleRef = useRef<Array<Set<number>>>([
    new Set(),
    new Set(),
    new Set(),
    new Set(),
    new Set(),
  ]);
  const lastTouchAtRef = useRef(0);
  const onCommitRef = useRef(onHolesCommit);
  onCommitRef.current = onHolesCommit;

  const setHoles = useCallback((nextHoles: HoleStates) => {
    holesRef.current = nextHoles;
    setHolesState(nextHoles);
  }, []);

  const commitHoles = useCallback((nextHoles: HoleStates) => {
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

      // 데스크톱 단일 마우스 클릭은 지공 토글로 동작 (조합 테스트 편의성)
      if (e.pointerType === 'mouse') {
        lastTouchAtRef.current = performance.now();
        const nextHoles = [...holesRef.current] as HoleStates;
        nextHoles[index] = !nextHoles[index];
        commitHoles(nextHoles);
        return;
      }

      // 터치/펜 멀티터치: 여러 포인터가 동시에 눌려도 각각 추적해 한 손가락을 떼기 전까지 조합 유지
      lastTouchAtRef.current = performance.now();
      activePointersByHoleRef.current[index].add(e.pointerId);

      if (!holesRef.current[index]) {
        const nextHoles = [...holesRef.current] as HoleStates;
        nextHoles[index] = true;
        commitHoles(nextHoles);
      }
    },
    [commitHoles],
  );

  const releasePointer = useCallback(
    (index: number, e: PointerEvent<HTMLButtonElement>) => {
      if (e.pointerType === 'mouse') return;

      lastTouchAtRef.current = performance.now();
      const set = activePointersByHoleRef.current[index];
      if (!set.has(e.pointerId)) return;

      set.delete(e.pointerId);
      if (set.size === 0 && holesRef.current[index]) {
        const nextHoles = [...holesRef.current] as HoleStates;
        nextHoles[index] = false;
        commitHoles(nextHoles);
      }
    },
    [commitHoles],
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
    toggleHole,
    handleHolePointerDown,
    handleHolePointerUp,
    handleHolePointerLeave,
  };
}
