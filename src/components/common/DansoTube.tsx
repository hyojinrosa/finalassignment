import { useMemo, type PointerEvent, type ReactNode } from 'react';
import { DANSO_HOLE_LABELS } from '../../constants/dansoNotes';
import { scaleHolePositions } from '../../constants/handSize';
import type { HoleStates } from '../../types/danso';

export interface DansoHolePosition {
  index: number;
  label: string;
  topPercent: number;
  isBack: boolean;
  /** 인접 지공 간격을 고려해 동적으로 동기화된 Hitbox 반경 (% 단위) */
  hitboxRadiusPercent?: number;
}

export const DEFAULT_DANSO_POSITIONS: readonly DansoHolePosition[] = [
  { index: 0, label: DANSO_HOLE_LABELS[0], topPercent: 43, isBack: true },
  { index: 1, label: DANSO_HOLE_LABELS[1], topPercent: 51, isBack: false },
  { index: 2, label: DANSO_HOLE_LABELS[2], topPercent: 60.5, isBack: false },
  { index: 3, label: DANSO_HOLE_LABELS[3], topPercent: 70, isBack: false },
  { index: 4, label: DANSO_HOLE_LABELS[4], topPercent: 79.5, isBack: false },
];

interface DansoTubeProps {
  holes: HoleStates;
  size?: 'sm' | 'lg' | 'zoom';
  isBlowing?: boolean;
  showBreathFlow?: boolean;
  showBackLabel?: boolean;
  showFrontLabels?: boolean;
  showChilseong?: boolean;
  holePositions?: readonly DansoHolePosition[];
  /** 손 크기 맞춤 지공 간격 배율 (작은 손 0.7 / 기본 1.0 / 큰 손 1.15) */
  handSizeScale?: number;
  onToggleHole?: (index: number) => void;
  onHolePointerDown?: (
    index: number,
    e: PointerEvent<HTMLButtonElement>,
  ) => void;
  onHolePointerUp?: (
    index: number,
    e: PointerEvent<HTMLButtonElement>,
  ) => void;
  onHolePointerLeave?: (
    index: number,
    e: PointerEvent<HTMLButtonElement>,
  ) => void;
  /** 추가 오버레이(예: 해부도 핫스팟 버튼) */
  children?: ReactNode;
}

/**
 * 3D 대나무 질감, U자형 입체 취구, 3단 마디, 5지공(+선택적 칠성공)을 공유 렌더링하는 공용 단소 그래픽.
 * Pointer Events 멀티터치 및 touch-action: none, zoom(vh 반응형) 크기를 지원합니다.
 */
export function DansoTube({
  holes,
  size = 'lg',
  isBlowing = false,
  showBreathFlow = false,
  showBackLabel = false,
  showFrontLabels = false,
  showChilseong = false,
  holePositions = DEFAULT_DANSO_POSITIONS,
  handSizeScale = 1,
  onToggleHole,
  onHolePointerDown,
  onHolePointerUp,
  onHolePointerLeave,
  children,
}: DansoTubeProps) {
  const scaledHolePositions = useMemo(
    () => scaleHolePositions(holePositions, handSizeScale),
    [holePositions, handSizeScale],
  );
  const isSmall = size === 'sm';
  const isZoom = size === 'zoom';
  const nodePositions = isSmall ? [28, 58, 88] : [26, 55.5, 86];
  const isInteractive = Boolean(
    onToggleHole || onHolePointerDown || onHolePointerUp,
  );

  const bodySizeClass = isSmall
    ? 'h-64 w-11 rounded-t-lg rounded-b-2xl shadow-[inset_2px_0_5px_rgba(255,251,230,0.5),inset_-4px_0_8px_rgba(69,39,8,0.4)]'
    : isZoom
      ? 'h-full min-h-[440px] w-24 sm:w-28 rounded-t-[16px] rounded-b-[36px] shadow-[inset_6px_0_12px_rgba(255,251,230,0.6),inset_-9px_0_18px_rgba(69,39,8,0.48),0_18px_36px_rgba(68,42,10,0.24)]'
      : 'h-[440px] w-16 rounded-t-[11px] rounded-b-[26px] shadow-[inset_4px_0_9px_rgba(255,251,230,0.6),inset_-7px_0_14px_rgba(69,39,8,0.48),0_14px_30px_rgba(68,42,10,0.22)]';

  const holeSizeClass = isSmall
    ? 'h-4.5 w-4.5'
    : isZoom
      ? 'h-10 w-10 sm:h-11 sm:w-11'
      : 'h-6 w-6';

  return (
    <div
      className={`relative touch-none select-none border border-amber-950/40 ${bodySizeClass}`}
      style={{
        touchAction: 'none',
        WebkitUserSelect: 'none',
        WebkitTouchCallout: 'none',
        background:
          'linear-gradient(90deg, #8b5e1b 0%, #c89b44 18%, #f1da9a 42%, #dfbc68 68%, #9f7024 92%, #6d4710 100%)',
      }}
    >
      {/* 대나무 미세 세로 섬유질 결 */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 opacity-25 ${
          isSmall
            ? 'rounded-t-lg rounded-b-2xl'
            : isZoom
              ? 'rounded-t-[16px] rounded-b-[36px]'
              : 'rounded-t-[11px] rounded-b-[26px]'
        }`}
        style={{
          backgroundImage:
            'repeating-linear-gradient(90deg, transparent 0px, transparent 3px, rgba(92,54,12,0.28) 3px, rgba(92,54,12,0.28) 4px)',
        }}
      />

      {/* 상단 단면 음영 */}
      {!isSmall && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-1 top-0 h-2.5 rounded-full bg-gradient-to-b from-amber-950/75 to-amber-800/40"
        />
      )}

      {/* U자형 입체 취구 */}
      <div
        title="취구 (U자 입김 홈)"
        className={`absolute -top-0.5 left-1/2 z-10 -translate-x-1/2 rounded-b-full border-x-2 border-b-2 transition-all ${
          isSmall ? 'h-3.5 w-6' : isZoom ? 'h-8 w-12' : 'h-6 w-8'
        } ${
          isBlowing
            ? 'border-sky-300 bg-gradient-to-b from-sky-900 via-sky-700 to-sky-500 shadow-[inset_0_4px_8px_rgba(0,0,0,0.75),0_0_14px_rgba(56,189,248,0.65)]'
            : 'border-amber-950/70 bg-gradient-to-b from-stone-950 via-stone-900 to-amber-950/90 shadow-[inset_0_5px_8px_rgba(0,0,0,0.95)]'
        }`}
      >
        {showBreathFlow && (
          <span className="absolute -left-5 top-1 h-2 w-4 rounded-full bg-sky-400/75 blur-[1px] animate-breath-flow" />
        )}
        {!isSmall && (
          <span
            aria-hidden="true"
            className="absolute inset-x-1.5 bottom-0.5 h-1 rounded-full bg-amber-100/20"
          />
        )}
      </div>

      {/* 돌출 대나무 마디 3개 */}
      {nodePositions.map((nodeTop) => (
        <div
          key={nodeTop}
          style={{ top: `${nodeTop}%` }}
          className={`pointer-events-none absolute -translate-y-1/2 rounded-full border-y border-amber-950/40 bg-gradient-to-r from-[#7f5418] via-[#f6e3ae] to-[#633f0d] shadow-[0_2px_4px_rgba(69,39,8,0.35)] ${
            isSmall ? '-inset-x-[1px] h-1.5' : '-inset-x-[3px] h-2.5'
          }`}
        >
          {!isSmall && (
            <div className="mt-[3px] h-[2px] w-full rounded-full bg-amber-950/25" />
          )}
        </div>
      ))}

      {/* 제1공~제5공 지공 (Pointer Events 다중 터치 최적화 + 손 크기 간격 부드러운 전환) */}
      {scaledHolePositions.map((hole) => {
        const isClosed = holes[hole.index];
        const holeAppearance = `touch-none select-none rounded-full border-2 transition-all duration-100 ${holeSizeClass} ${
          isClosed
            ? 'scale-110 border-emerald-900 bg-gradient-to-br from-emerald-400 via-emerald-500 to-emerald-700 shadow-[inset_0_2px_4px_rgba(255,255,255,0.45),0_3px_7px_rgba(6,78,59,0.55)] ring-4 ring-emerald-400/35'
            : 'border-amber-950/75 bg-gradient-to-b from-stone-950 via-stone-900 to-stone-700 shadow-[inset_0_3px_6px_rgba(0,0,0,0.95)]'
        }`;

        return (
          <div
            key={hole.label}
            style={{ top: `${hole.topPercent}%` }}
            className="absolute left-1/2 z-10 -translate-x-1/2 -translate-y-1/2 transition-[top,transform] duration-250 ease-out"
          >
            {showBackLabel && hole.isBack && (
              <span
                className={`pointer-events-none absolute top-1/2 -translate-y-1/2 rounded bg-stone-800/90 px-1.5 py-0.5 text-[9px] font-bold text-white shadow-xs ${
                  isZoom ? '-left-14' : '-left-11'
                }`}
              >
                뒤·1공
              </span>
            )}

            {isInteractive ? (
              <button
                type="button"
                aria-label={hole.label}
                style={{
                  touchAction: 'none',
                  padding: hole.hitboxRadiusPercent
                    ? `${Math.max(2, Math.min(8, Math.round(hole.hitboxRadiusPercent * 1.4)))}px`
                    : undefined,
                }}
                onPointerDown={
                  onHolePointerDown
                    ? (e) => onHolePointerDown(hole.index, e)
                    : undefined
                }
                onPointerUp={
                  onHolePointerUp
                    ? (e) => onHolePointerUp(hole.index, e)
                    : undefined
                }
                onPointerCancel={
                  onHolePointerUp
                    ? (e) => onHolePointerUp(hole.index, e)
                    : undefined
                }
                onPointerLeave={
                  onHolePointerLeave
                    ? (e) => onHolePointerLeave(hole.index, e)
                    : undefined
                }
                onClick={
                  !onHolePointerDown && onToggleHole
                    ? () => onToggleHole(hole.index)
                    : undefined
                }
                className="flex items-center justify-center rounded-full touch-none select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                <span className={`block ${holeAppearance}`} />
              </button>
            ) : (
              <div className={holeAppearance} />
            )}

            {showFrontLabels && !hole.isBack && (
              <span
                className={`pointer-events-none absolute top-1/2 -translate-y-1/2 whitespace-nowrap font-bold text-stone-600 ${
                  isZoom ? 'left-13 text-xs' : 'left-9 text-[10px]'
                }`}
              >
                {hole.index + 1}공
              </span>
            )}
          </div>
        );
      })}

      {/* 칠성공 (선택 사항) */}
      {showChilseong && (
        <div
          style={{ top: '91%' }}
          title="칠성공 (七星孔)"
          className="absolute left-1/2 z-10 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-amber-950/70 bg-gradient-to-b from-stone-950 to-stone-700 shadow-[inset_0_2px_4px_rgba(0,0,0,0.95)]"
        />
      )}

      {children}
    </div>
  );
}
