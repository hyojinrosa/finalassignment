import { Mic, MicOff, Wind } from 'lucide-react';

interface BreathGaugeProps {
  isActive: boolean;
  isBlowing: boolean;
  breathIntensity: number;
  threshold: number;
  sensitivity: number;
  onSensitivityChange: (value: number) => void;
  onToggleMic: () => void;
  error?: string | null;
  orientation?: 'horizontal' | 'vertical';
  compact?: boolean;
}

/**
 * 실시간 입바람 RMS 게이지, 임계값 기준선, 마이크 On/Off 및 민감도 조절 슬라이더를 통합한 공용 컴포넌트.
 */
export function BreathGauge({
  isActive,
  isBlowing,
  breathIntensity,
  threshold,
  sensitivity,
  onSensitivityChange,
  onToggleMic,
  error,
  orientation = 'horizontal',
  compact = false,
}: BreathGaugeProps) {
  const fillPercent = Math.round(Math.min(1, Math.max(0, breathIntensity)) * 100);
  const thresholdPercent = Math.min(
    92,
    Math.max(8, (threshold / Math.max(0.05, threshold * 4.2)) * 100),
  );

  if (orientation === 'vertical') {
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border border-sky-200 bg-sky-50/75 p-2.5 text-[11px]">
        <button
          type="button"
          onClick={onToggleMic}
          title={isActive ? '호흡 마이크 끄기' : '호흡 마이크 켜기'}
          className={`flex h-8 w-8 items-center justify-center rounded-lg text-white transition-colors ${
            isActive
              ? isBlowing
                ? 'bg-emerald-600 shadow-xs'
                : 'bg-sky-600 hover:bg-sky-700'
              : 'bg-stone-400 hover:bg-stone-500'
          }`}
        >
          {isActive ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
        </button>

        <div
          aria-label="세로 호흡 세기 게이지"
          className="relative flex h-28 w-4 items-end overflow-hidden rounded-full bg-white shadow-inner ring-1 ring-sky-200"
        >
          <div
            className={`w-full rounded-full transition-[height,background-color] duration-75 ${
              isBlowing
                ? 'bg-gradient-to-t from-sky-400 via-emerald-400 to-emerald-500'
                : 'bg-sky-300'
            }`}
            style={{ height: `${fillPercent}%` }}
          />
          <div
            title={`임계값 (${threshold.toFixed(3)})`}
            className="absolute inset-x-0 h-0.5 bg-amber-500"
            style={{ bottom: `${thresholdPercent.toFixed(1)}%` }}
          />
        </div>

        <span
          className={`font-bold ${
            isBlowing ? 'text-emerald-700' : 'text-sky-800'
          }`}
        >
          {fillPercent}%
        </span>
      </div>
    );
  }

  return (
    <div
      className={`rounded-xl border border-sky-200 bg-sky-50/60 text-xs ${
        compact ? 'p-2.5' : 'p-3.5'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Wind className="h-4 w-4 text-sky-700" />
          <span className="font-bold text-sky-950">
            입바람 호흡 인식 (Breath Gate)
          </span>
        </div>
        <button
          type="button"
          onClick={onToggleMic}
          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
            isActive
              ? 'bg-rose-500 text-white hover:bg-rose-600'
              : 'bg-sky-600 text-white hover:bg-sky-700'
          }`}
        >
          {isActive ? (
            <>
              <MicOff className="h-3 w-3" />
              마이크 끄기
            </>
          ) : (
            <>
              <Mic className="h-3 w-3" />
              마이크 켜기
            </>
          )}
        </button>
      </div>

      {error && (
        <p className="mt-2 rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] font-medium text-rose-700">
          {error}
        </p>
      )}

      <div className="mt-2.5">
        <div className="mb-1 flex items-center justify-between text-[11px]">
          <span className="font-semibold text-stone-700">
            실시간 호흡 세기 게이지
          </span>
          <span
            className={`rounded-full px-2 py-0.5 font-bold ${
              isActive
                ? isBlowing
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-white text-sky-700'
                : 'bg-stone-200/80 text-stone-600'
            }`}
          >
            {isActive
              ? isBlowing
                ? `바람 감지됨! (${fillPercent}%)`
                : '취구에 바람을 불어주세요'
              : '마이크 꺼짐 (터치·허공 자동 발음)'}
          </span>
        </div>

        <div className="relative h-3.5 w-full overflow-hidden rounded-full bg-white shadow-inner ring-1 ring-sky-200/80">
          <div
            className={`h-full rounded-full transition-[width,background-color] duration-75 ${
              isBlowing
                ? 'bg-gradient-to-r from-sky-400 via-emerald-400 to-emerald-500'
                : 'bg-sky-300'
            }`}
            style={{ width: `${fillPercent}%` }}
          />
          <div
            title={`감지 기준선 (RMS ${threshold.toFixed(3)})`}
            className="absolute inset-y-0 w-0.5 bg-amber-500 shadow-[0_0_4px_rgba(245,158,11,0.9)]"
            style={{ left: `${thresholdPercent.toFixed(1)}%` }}
          />
        </div>
        {!compact && (
          <p className="mt-1 text-[10px] text-stone-500">
            주황선(임계값)을 넘으면 발성 시작 · 입바람 강약이 음량에 반영됩니다.
          </p>
        )}
      </div>

      <label className="mt-2 flex items-center justify-between gap-3">
        <span className="font-medium text-stone-700">
          호흡 민감도 ({sensitivity}%)
        </span>
        <input
          type="range"
          min={1}
          max={100}
          step={1}
          value={sensitivity}
          onChange={(e) => onSensitivityChange(Number(e.target.value))}
          className="w-32 accent-sky-600 sm:w-36"
        />
      </label>
    </div>
  );
}
