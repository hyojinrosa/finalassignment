import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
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
 * - window pointerup/pointercancel 리스너를 등록·해제(removeEventListener)해 화면 밖 릴리즈 시 지공 고착 방지
 * - programmatic setHoles(가이드 동기화)와 실제 사용자 터치 입력(userInputSeq)을 엄격히 분리
 */
export function useMultiTouchHoles({
  initialHoles = [true, true, true, true, false],
  onHolesCommit,
}: UseMultiTouchHolesOptions = {}) {
  const [holes, setHolesState] = useState<HoleStates>(initialHoles);
  const [userInputSeq, setUserInputSeq] = useState(0);
  const holesRef = useRef<HoleStates>(holes);
  // pointerId -> holeIndex 마스터 포인터 맵 (멀티터치 조합 동시 추적)
  const pointersMapRef = useRef<Map<number, number>>(new Map());
  const mouseHolesRef = useRef<HoleStates>([...initialHoles] as HoleStates);
  const lastTouchAtRef = useRef(0);
  const onCommitRef = useRef(onHolesCommit);
  onCommitRef.current = onHolesCommit;

  /** 가이드 표시 등 프로그램적 동기화 (사용자 입력 시퀀스를 증가시키지 않으므로 자동 발성되지 않음) */
  const setHoles = useCallback((nextHoles: HoleStates) => {
    mouseHolesRef.current = [...nextHoles] as HoleStates;
    holesRef.current = nextHoles;
    setHolesState(nextHoles);
  }, []);

  const commitFromPointers = useCallback((fromUser = true) => {
    const nextHoles = buildHolesFromPointers(
      pointersMapRef.current,
      mouseHolesRef.current,
    );
    const changed = nextHoles.some((val, idx) => val !== holesRef.current[idx]);
    if (changed) {
      holesRef.current = nextHoles;
      setHolesState(nextHoles);
      if (fromUser) {
        setUserInputSeq((s) => s + 1);
      }
      onCommitRef.current?.(nextHoles);
    }
  }, []);

  const commitHoles = useCallback((nextHoles: HoleStates) => {
    mouseHolesRef.current = [...nextHoles] as HoleStates;
    holesRef.current = nextHoles;
    setHolesState(nextHoles);
    setUserInputSeq((s) => s + 1);
    onCommitRef.current?.(nextHoles);
  }, []);

  // 화면 바깥에서 손가락을 떼더라도 포인터 맵을 안전하게 정리 (cleanup에서 반드시 removeEventListener)
  useEffect(() => {
    const handleGlobalPointerEnd = (ev: globalThis.PointerEvent) => {
      if (ev.pointerType === 'mouse') return;
      if (pointersMapRef.current.has(ev.pointerId)) {
        pointersMapRef.current.delete(ev.pointerId);
        commitFromPointers(true);
      }
    };

    window.addEventListener('pointerup', handleGlobalPointerEnd);
    window.addEventListener('pointercancel', handleGlobalPointerEnd);
    return () => {
      window.removeEventListener('pointerup', handleGlobalPointerEnd);
      window.removeEventListener('pointercancel', handleGlobalPointerEnd);
    };
  }, [commitFromPointers]);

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
      commitFromPointers(true);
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
      commitFromPointers(true);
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
    userInputSeq,
    lastTouchAtRef,
    activePointerCount: pointersMapRef.current.size,
    toggleHole,
    handleHolePointerDown,
    handleHolePointerUp,
    handleHolePointerLeave,
  };
}
