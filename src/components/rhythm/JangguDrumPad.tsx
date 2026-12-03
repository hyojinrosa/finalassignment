import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';

export type JangguSide = 'left' | 'right';

export interface JangguRipple {
  id: number;
  side: JangguSide;
  kind: 'kung' | 'tta' | 'deong';
}

interface JangguDrumPadProps {
  /** 궁편(left) / 채편(right) 포인터 또는 멀티터치 입력 발생 시 호출 */
  onSidePress: (side: JangguSide) => void;
  /** 외부(키보드 등) 또는 내부에서 발생한 최신 타격 시각 효과 */
  leftPressed: boolean;
  rightPressed: boolean;
  ripples: readonly JangguRipple[];
  disabled?: boolean;
}

/**
 * 실제 전통 장구 모양을 가로 꽉 차게 구현한 멀티터치 타격 UI 컴포넌트.
 * - 왼쪽 절반: 궁편 (쿵 / 키보드 F)
 * - 오른쪽 절반: 채편 (따·기덕 / 키보드 J)
 * - 양쪽 동시 터치 (또는 F+J): 합장단 '덩' 타격 연출
 */
export function JangguDrumPad({
  onSidePress,
  leftPressed,
  rightPressed,
  ripples,
  disabled = false,
}: JangguDrumPadProps) {
  const activePointersRef = useRef<Map<number, JangguSide>>(new Map());
  const [touchSides, setTouchSides] = useState<{ left: boolean; right: boolean }>({
    left: false,
    right: false,
  });

  const syncTouchSides = useCallback(() => {
    let left = false;
    let right = false;
    activePointersRef.current.forEach((s) => {
      if (s === 'left') left = true;
      if (s === 'right') right = true;
    });
    setTouchSides({ left, right });
  }, []);

  useEffect(() => {
    return () => {
      activePointersRef.current.clear();
    };
  }, []);

  const handlePointerDown = (
    side: JangguSide,
    e: PointerEvent<HTMLButtonElement>,
  ) => {
    e.preventDefault();
    if (disabled) return;
    if (activePointersRef.current.has(e.pointerId)) return;

    activePointersRef.current.set(e.pointerId, side);
    syncTouchSides();
    onSidePress(side);
  };

  const handlePointerRelease = (e: PointerEvent<HTMLButtonElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.delete(e.pointerId);
    syncTouchSides();
  };

  const isLeftActive = leftPressed || touchSides.left;
  const isRightActive = rightPressed || touchSides.right;
  const isBothActive = isLeftActive && isRightActive;

  const leftRipples = ripples.filter((r) => r.side === 'left');
  const rightRipples = ripples.filter((r) => r.side === 'right');

  return (
    <div className="relative w-full select-none overflow-hidden rounded-b-xl border-t-2 border-amber-700/50 bg-gradient-to-b from-stone-900 via-amber-950/75 to-stone-950 py-3">
      {/* 실제 장구 몸통(붉은 옻칠 모래시계 실루엣 + 조임줄 SVG 배경) — 상단 3레인(16.67%, 50%, 83.33%)과 수직 중심 정렬 */}
      <div className="relative flex h-36 w-full items-stretch overflow-hidden border-y-2 border-amber-500/45 bg-gradient-to-r from-red-950/85 via-amber-950/90 to-red-950/85 shadow-[inset_0_2px_18px_rgba(0,0,0,0.6)] sm:h-40">
        {/* 장식용 전통 장구 몸통·조임줄 SVG 레이어 */}
        <svg
          aria-hidden="true"
          viewBox="0 0 900 180"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-80"
        >
          <defs>
            <linearGradient id="jangguBodyGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#7f1d1d" />
              <stop offset="28%" stopColor="#991b1b" />
              <stop offset="50%" stopColor="#451a03" />
              <stop offset="72%" stopColor="#991b1b" />
              <stop offset="100%" stopColor="#7f1d1d" />
            </linearGradient>
          </defs>
          {/* 잘록한 모래시계 장구통 (궁편 150px=16.67% - 조롱목 450px=50% - 채편 750px=83.33%) */}
          <path
            d="M 48 16 Q 260 34 450 66 Q 640 34 852 16 L 852 164 Q 640 146 450 114 Q 260 146 48 164 Z"
            fill="url(#jangguBodyGrad)"
            stroke="#d97706"
            strokeWidth="2.5"
          />
          {/* 줄무늬 조임줄 */}
          {[195, 265, 335, 565, 635, 705].map((x, idx) => (
            <line
              key={x}
              x1={x}
              y1={24 + (idx % 2) * 4}
              x2={x + (x < 450 ? 45 : -45)}
              y2={156 - (idx % 2) * 4}
              stroke="#fcd34d"
              strokeOpacity="0.45"
              strokeWidth="2.5"
              strokeDasharray="6 4"
            />
          ))}
          {/* 중앙 조롱목 금색 띠 */}
          <rect
            x="438"
            y="62"
            width="24"
            height="56"
            rx="8"
            fill="#92400e"
            stroke="#fbbf24"
            strokeWidth="2.5"
          />
        </svg>

        {/* 왼쪽 절반: 궁편 (쿵 / 키보드 F) — 원반 중심을 정확히 전체 16.667%(Lane 0) 수직선에 정렬 */}
        <button
          type="button"
          aria-label="장구 왼쪽 궁편 타격 (쿵, F키)"
          style={{ touchAction: 'none' }}
          onPointerDown={(e) => handlePointerDown('left', e)}
          onPointerUp={handlePointerRelease}
          onPointerCancel={handlePointerRelease}
          onPointerLeave={handlePointerRelease}
          className={`group relative z-10 w-1/2 touch-none overflow-hidden border-r border-amber-400/35 transition-transform duration-75 focus:outline-none ${
            isLeftActive ? 'scale-[0.975]' : 'hover:bg-white/5'
          }`}
        >
          {/* 궁편 가죽면 원반 (left-[33.333%] of w-1/2 = 16.667% total width) */}
          <div
            className={`absolute top-1/2 left-[33.333%] flex h-24 w-24 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border-4 transition-all duration-75 sm:h-28 sm:w-28 ${
              isBothActive
                ? 'border-amber-300 bg-amber-100 text-amber-950 shadow-[0_0_32px_rgba(251,191,36,0.95)]'
                : isLeftActive
                  ? 'border-sky-300 bg-sky-100 text-sky-950 shadow-[0_0_28px_rgba(56,189,248,0.9)]'
                  : 'border-amber-200/80 bg-[#f6ecd9] text-stone-900 shadow-inner'
            }`}
          >
            <span className="text-[11px] font-extrabold text-sky-800">
              궁편 (왼쪽)
            </span>
            <span className="text-2xl font-black tracking-tight sm:text-3xl">
              쿵
            </span>
            <span className="mt-0.5 rounded-full bg-stone-900/85 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300">
              키: F
            </span>

            {/* 궁편 타격 물결파동 / 빛 반짝임 이펙트 */}
            {leftRipples.map((r) => (
              <span
                key={r.id}
                aria-hidden="true"
                className={`pointer-events-none absolute top-1/2 left-1/2 h-24 w-24 rounded-full border-4 animate-janggu-ripple ${
                  r.kind === 'deong'
                    ? 'border-amber-300 bg-amber-300/30 shadow-[0_0_22px_rgba(251,191,36,0.9)]'
                    : 'border-sky-300 bg-sky-300/30 shadow-[0_0_22px_rgba(56,189,248,0.9)]'
                }`}
              />
            ))}
          </div>
        </button>

        {/* 오른쪽 절반: 채편 (따·기덕 / 키보드 J) — 원반 중심을 정확히 전체 83.333%(Lane 2) 수직선에 정렬 */}
        <button
          type="button"
          aria-label="장구 오른쪽 채편 타격 (따/기덕, J키)"
          style={{ touchAction: 'none' }}
          onPointerDown={(e) => handlePointerDown('right', e)}
          onPointerUp={handlePointerRelease}
          onPointerCancel={handlePointerRelease}
          onPointerLeave={handlePointerRelease}
          className={`group relative z-10 w-1/2 touch-none overflow-hidden transition-transform duration-75 focus:outline-none ${
            isRightActive ? 'scale-[0.975]' : 'hover:bg-white/5'
          }`}
        >
          {/* 채편 가죽면 원반 (left-[66.667%] of right w-1/2 = 83.333% total width) */}
          <div
            className={`absolute top-1/2 left-[66.667%] flex h-24 w-24 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border-4 transition-all duration-75 sm:h-28 sm:w-28 ${
              isBothActive
                ? 'border-amber-300 bg-amber-100 text-amber-950 shadow-[0_0_32px_rgba(251,191,36,0.95)]'
                : isRightActive
                  ? 'border-emerald-300 bg-emerald-100 text-emerald-950 shadow-[0_0_28px_rgba(52,211,153,0.9)]'
                  : 'border-amber-200/80 bg-[#faf2e4] text-stone-900 shadow-inner'
            }`}
          >
            <span className="text-[11px] font-extrabold text-emerald-800">
              채편 (오른쪽)
            </span>
            <span className="text-xl font-black tracking-tight sm:text-2xl">
              따 · 기덕
            </span>
            <span className="mt-0.5 rounded-full bg-stone-900/85 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300">
              키: J
            </span>

            {/* 채편 타격 물결파동 / 빛 반짝임 이펙트 */}
            {rightRipples.map((r) => (
              <span
                key={r.id}
                aria-hidden="true"
                className={`pointer-events-none absolute top-1/2 left-1/2 h-24 w-24 rounded-full border-4 animate-janggu-ripple ${
                  r.kind === 'deong'
                    ? 'border-amber-300 bg-amber-300/30 shadow-[0_0_22px_rgba(251,191,36,0.9)]'
                    : 'border-emerald-300 bg-emerald-300/30 shadow-[0_0_22px_rgba(52,211,153,0.9)]'
                }`}
              />
            ))}
          </div>
        </button>

        {/* 중앙 합장단(덩) 안내 뱃지 */}
        <div
          className={`pointer-events-none absolute top-1/2 left-1/2 z-20 -translate-x-1/2 -translate-y-1/2 rounded-xl border px-2.5 py-1 text-center shadow-md transition-all duration-75 ${
            isBothActive
              ? 'scale-110 border-amber-300 bg-amber-500 text-white shadow-[0_0_22px_rgba(251,191,36,0.95)]'
              : 'border-amber-400/50 bg-stone-950/90 text-amber-200'
          }`}
        >
          <p className="text-xs font-black leading-tight">양손 동시 = 덩</p>
          <p className="font-mono text-[9px] font-bold text-amber-300">
            F + J (120ms 허용)
          </p>
        </div>
      </div>
    </div>
  );
}
