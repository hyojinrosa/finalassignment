import type { HoleStates } from '../../types/danso';
import type { VirtualHoleZone } from '../../utils/fingeringDetection';

interface VirtualDansoOverlayProps {
  virtualHoles: readonly VirtualHoleZone[];
  coveredHoles: HoleStates;
  handSizeScale?: number;
}

/**
 * 뷰포트 CSS transform/scale이 적용된 요소에서 포인터 좌표를 정규화 (0~1) 좌표로 변환합니다.
 */
export function clientPointToNormalized(
  clientX: number,
  clientY: number,
  element: HTMLElement,
): { x: number; y: number } {
  const rect = element.getBoundingClientRect();
  const width = Math.max(1, rect.width);
  const height = Math.max(1, rect.height);
  return {
    x: Math.min(1, Math.max(0, (clientX - rect.left) / width)),
    y: Math.min(1, Math.max(0, (clientY - rect.top) / height)),
  };
}

/**
 * 웹캠 / 악보 스테이지 위에 겹쳐지는 반투명 3D 대나무 가상 단소 + 손가락 가이드 라인 오버레이.
 * 손 크기 스케일 변경 시 CSS transition(0.25s ease)으로 위치가 부드럽게 동기화됩니다.
 */
export function VirtualDansoOverlay({
  virtualHoles,
  coveredHoles,
  handSizeScale = 1,
}: VirtualDansoOverlayProps) {
  return (
    <div className="pointer-events-none absolute inset-0 z-10">
      {/* 반투명 가상 대나무 단소 몸체 */}
      <div
        className="absolute inset-y-[12%] left-1/2 w-14 -translate-x-1/2 rounded-t-xl rounded-b-3xl border-2 border-amber-300/65 shadow-[0_0_24px_rgba(251,191,36,0.25)] backdrop-blur-[1px] transition-transform duration-250 ease-out"
        style={{
          background:
            'linear-gradient(90deg, rgba(139,94,27,0.34) 0%, rgba(241,218,154,0.42) 48%, rgba(109,71,16,0.34) 100%)',
        }}
      >
        {/* 반투명 U자 취구 */}
        <div className="mx-auto -mt-0.5 h-4 w-7 rounded-b-full border-x-2 border-b-2 border-amber-200/80 bg-stone-950/45" />
        {/* 반투명 대나무 마디선 */}
        {[22, 54, 86].map((mTop) => (
          <div
            key={mTop}
            style={{ top: `${mTop}%` }}
            className="absolute -inset-x-[2px] h-1.5 -translate-y-1/2 rounded-full border-y border-amber-200/50 bg-amber-300/25"
          />
        ))}
        <span className="absolute -bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-stone-950/65 px-2 py-0.5 text-[9px] font-bold text-amber-200">
          간격 {handSizeScale}×
        </span>
      </div>

      {/* 손가락 가이드 수평 점선 (제1공~제5공 위치 안내 · 0.25s 부드러운 전환) */}
      {virtualHoles.map((hole) => {
        const isClosed = coveredHoles[hole.index];
        return (
          <div
            key={`guide-${hole.index}`}
            style={{ top: `${hole.y * 100}%` }}
            className="absolute inset-x-0 flex -translate-y-1/2 items-center transition-[top] duration-250 ease-out"
          >
            <div
              className={`h-[1px] flex-1 border-t border-dashed ${
                isClosed ? 'border-emerald-400/75' : 'border-amber-200/40'
              }`}
            />
            <span
              className={`mr-3 rounded-full px-2 py-0.5 text-[10px] font-bold backdrop-blur-xs ${
                isClosed
                  ? 'bg-emerald-500/85 text-white'
                  : 'bg-stone-950/55 text-amber-100'
              }`}
            >
              {hole.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}
