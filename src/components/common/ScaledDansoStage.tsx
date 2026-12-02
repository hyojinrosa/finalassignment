import { useEffect, useRef, useState, type ReactNode } from 'react';
import { RotateCcw, ZoomIn } from 'lucide-react';

interface ScaledDansoStageProps {
  scale: number;
  onScaleChange: (nextScale: number) => void;
  minScale?: number;
  maxScale?: number;
  baseWidthPx?: number;
  containerClassName?: string;
  topRightOverlay?: ReactNode;
  children: ReactNode;
}

/**
 * 악기 크기 조절 슬라이더(0.5~2.0x) + CSS transform: scale() + overflow: auto + touch-action: none을
 * 제공하는 가상 단소 확대/스크롤 스테이지 컴포넌트.
 * 부모 높이에 100% 맞춰 기본 렌더링되며, scale 변화 시 스크롤 영역과 터치 Hitbox가 정확히 동기화됩니다.
 */
export function ScaledDansoStage({
  scale,
  onScaleChange,
  minScale = 0.5,
  maxScale = 2.0,
  baseWidthPx = 220,
  containerClassName = '',
  topRightOverlay,
  children,
}: ScaledDansoStageProps) {
  const scrollViewportRef = useRef<HTMLDivElement | null>(null);
  const [viewportHeight, setViewportHeight] = useState(520);

  useEffect(() => {
    const el = scrollViewportRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;

    const update = () => {
      const inner = Math.max(440, el.clientHeight - 32);
      setViewportHeight(inner);
    };
    update();

    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const clampedScale = Math.min(maxScale, Math.max(minScale, scale));
  const scaledHeight = Math.round(viewportHeight * clampedScale);
  const scaledWidth = Math.round(baseWidthPx * clampedScale);

  return (
    <div className="flex flex-1 flex-col gap-3">
      {/* 악기 크기 조절 슬라이더 바 */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-amber-50/75 px-3.5 py-2 text-xs">
        <label className="flex flex-1 items-center gap-2.5 font-bold text-stone-700">
          <ZoomIn className="h-4 w-4 shrink-0 text-amber-700" />
          <span className="shrink-0">악기 크기 조절</span>
          <input
            type="range"
            min={minScale}
            max={maxScale}
            step={0.05}
            value={clampedScale}
            aria-label="악기 크기 조절"
            onChange={(e) => onScaleChange(Number(e.target.value))}
            className="w-full min-w-[110px] accent-bamboo-600"
          />
          <span className="w-12 shrink-0 text-right font-mono font-extrabold text-bamboo-700">
            {clampedScale.toFixed(2)}x
          </span>
        </label>

        <button
          type="button"
          onClick={() => onScaleChange(1)}
          title="기본 크기(1.0x)로 되돌리기"
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px] font-semibold text-stone-600 hover:bg-stone-50"
        >
          <RotateCcw className="h-3 w-3" />
          1.0x
        </button>
      </div>

      {/* 확대/축소 + overflow: auto + touch-action: none 가상 악기 무대 */}
      <div
        ref={scrollViewportRef}
        className={`relative flex-1 overflow-auto rounded-2xl border border-amber-800/15 bg-hanji p-4 select-none ${containerClassName}`}
        style={{
          touchAction: 'none',
          WebkitUserSelect: 'none',
          WebkitTouchCallout: 'none',
        }}
      >
        {topRightOverlay}

        <div className="flex min-h-full min-w-full items-start justify-center">
          <div
            className="relative flex shrink-0 justify-center"
            style={{
              width: `${scaledWidth}px`,
              height: `${scaledHeight}px`,
            }}
          >
            <div
              className="flex touch-none justify-center"
              style={{
                height: `${viewportHeight}px`,
                touchAction: 'none',
                transform: `scale(${clampedScale})`,
                transformOrigin: 'top center',
              }}
            >
              {children}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
