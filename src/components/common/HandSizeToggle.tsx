import {
  HAND_SIZE_OPTIONS,
  getHandSizeConfig,
  type HandSizeOption,
} from '../../constants/handSize';

interface HandSizeToggleProps {
  value: HandSizeOption;
  onChange: (next: HandSizeOption) => void;
  compact?: boolean;
  recommendedOption?: HandSizeOption | null;
}

/**
 * 학생 손 크기에 맞춘 3단계 지공 간격 토글 ([작은 손] / [기본] / [큰 손]).
 */
export function HandSizeToggle({
  value,
  onChange,
  compact = false,
  recommendedOption = null,
}: HandSizeToggleProps) {
  const activeConfig = getHandSizeConfig(value);

  return (
    <div
      className={`rounded-xl border border-amber-200/80 bg-amber-50/65 ${
        compact ? 'px-3 py-2' : 'px-3.5 py-2.5'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-bold text-amber-950">
            손 크기 지공 간격
          </span>
          <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-amber-800 ring-1 ring-amber-200/80">
            {activeConfig.scale}× · {activeConfig.description}
          </span>
        </div>
        <span className="text-[10px] font-medium text-amber-800/80">
          내 설정 자동 저장
        </span>
      </div>

      <div
        role="group"
        aria-label="손 크기별 지공 간격 선택"
        className="mt-2 grid grid-cols-3 gap-1.5 rounded-xl bg-amber-100/70 p-1"
      >
        {HAND_SIZE_OPTIONS.map((option) => {
          const isSelected = option.id === value;
          const isRecommended = recommendedOption === option.id;
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onChange(option.id)}
              className={`relative flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-xs font-bold transition-all duration-200 ${
                isSelected
                  ? 'bg-white text-amber-950 shadow-sm ring-1 ring-amber-300'
                  : 'text-amber-900/75 hover:bg-white/60 hover:text-amber-950'
              }`}
            >
              <span aria-hidden="true">{option.icon}</span>
              <span>{option.label}</span>
              <span
                className={`hidden text-[10px] font-semibold sm:inline ${
                  isSelected ? 'text-bamboo-700' : 'text-amber-800/60'
                }`}
              >
                ({option.scale}x)
              </span>
              {isRecommended && (
                <span className="ml-0.5 rounded bg-emerald-500 px-1 py-0.2 text-[9px] font-extrabold text-white">
                  추천
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
