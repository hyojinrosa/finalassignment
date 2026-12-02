import { Maximize2, Minimize2 } from 'lucide-react';
import { useFullscreen } from '../../hooks/useFullscreen';

interface FullscreenButtonProps {
  className?: string;
  compact?: boolean;
}

/**
 * 브라우저 전체 화면(Fullscreen) 전환 토글 버튼.
 */
export function FullscreenButton({
  className = '',
  compact = false,
}: FullscreenButtonProps) {
  const { isFullscreen, isSupported, toggleFullscreen } = useFullscreen();

  if (!isSupported) return null;

  return (
    <button
      type="button"
      onClick={() => void toggleFullscreen()}
      aria-label={isFullscreen ? '전체 화면 종료' : '전체 화면으로 보기'}
      title={isFullscreen ? '전체 화면 종료 (ESC)' : '전체 화면 (⛶)'}
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border font-bold transition-colors ${
        compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-1.5 text-xs'
      } ${
        isFullscreen
          ? 'border-amber-400 bg-amber-500 text-white hover:bg-amber-600'
          : 'border-stone-200 bg-white text-stone-700 hover:border-amber-300 hover:bg-amber-50'
      } ${className}`}
    >
      {isFullscreen ? (
        <>
          <Minimize2 className="h-3.5 w-3.5" />
          <span>창 모드</span>
        </>
      ) : (
        <>
          <Maximize2 className="h-3.5 w-3.5" />
          <span>전체 화면</span>
        </>
      )}
    </button>
  );
}
