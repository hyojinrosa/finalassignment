import { Music } from 'lucide-react';
import { DANSO_NOTE_MAP } from '../../constants/dansoNotes';
import type { DansoScore } from '../../constants/dansoScores';
import type { DansoYulmyeong } from '../../types/danso';

interface JeongganboViewerProps {
  score: DansoScore;
  activeCellIndex?: number | null;
  beatProgress?: number;
  isBeatPlaying?: boolean;
  isCompleted?: boolean;
  /** true이면 ScoreViewer 내부 임베드용으로 외곽 카드/헤더를 생략하고 격자만 렌더링 */
  embedded?: boolean;
  onSelectNote?: (yulmyeong: DansoYulmyeong, cellIndex: number) => void;
}

/**
 * 전통 정간보(井間譜) 악보 격자 및 뷰어 컴포넌트.
 * ScoreViewer와 RhythmGameTab에서 공통으로 사용합니다.
 */
export function JeongganboViewer({
  score,
  activeCellIndex = null,
  beatProgress = 1,
  isBeatPlaying = false,
  isCompleted = false,
  embedded = false,
  onSelectNote,
}: JeongganboViewerProps) {
  const gridContent = (
    <div
      className={`grid grid-cols-4 gap-2 rounded-xl border-2 border-amber-800/30 bg-hanji p-3 ${
        embedded ? 'sm:grid-cols-8' : 'mt-4 sm:grid-cols-6'
      }`}
    >
      {score.cells.map((cell, idx) => {
        const meta = cell.note ? DANSO_NOTE_MAP[cell.note] : null;
        const isActive = !isCompleted && activeCellIndex === idx;
        const isPast =
          isCompleted ||
          (activeCellIndex !== null &&
            idx < activeCellIndex &&
            cell.note !== null);
        const spanClass = cell.duration >= 2 ? 'col-span-2' : 'col-span-1';

        return (
          <button
            key={`${score.id}-${idx}`}
            type="button"
            disabled={!cell.note}
            onClick={() => {
              if (cell.note) {
                onSelectNote?.(cell.note, idx);
              }
            }}
            className={`relative flex min-h-[82px] flex-col items-center justify-center overflow-hidden rounded-lg border p-2 text-center transition-all duration-300 ease-out ${spanClass} ${
              isActive
                ? 'scale-[1.03] border-emerald-600 bg-emerald-50 shadow-sm ring-2 ring-emerald-500/40'
                : isPast
                  ? 'border-bamboo-500/30 bg-bamboo-50/60 text-bamboo-700'
                  : cell.note
                    ? 'border-amber-800/25 bg-white/95 hover:border-bamboo-500'
                    : 'cursor-default border-dashed border-stone-300 bg-stone-100/60'
            }`}
          >
            {isActive && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 bg-emerald-300/35 transition-[width] duration-75 ease-linear"
                style={{
                  width: `${isBeatPlaying ? beatProgress * 100 : 100}%`,
                }}
              />
            )}

            <span className="relative z-10 flex w-full items-center justify-between text-[9px] font-medium text-stone-400">
              <span>{idx + 1}</span>
              {cell.duration > 1 && (
                <span className="rounded bg-amber-100 px-1 text-amber-800">
                  {cell.duration}박
                </span>
              )}
            </span>

            {meta ? (
              <div className="relative z-10 flex flex-col items-center">
                <span
                  className={`text-xl font-black ${
                    isActive ? 'text-emerald-900' : 'text-stone-900'
                  }`}
                >
                  {meta.id}
                </span>
                <span className="text-[10px] font-semibold text-bamboo-700">
                  {meta.hanja} · {meta.westernNote}
                </span>
                {cell.label && (
                  <span className="mt-0.5 rounded bg-amber-100 px-1.5 text-[10px] font-medium text-amber-900">
                    {cell.label}
                  </span>
                )}
              </div>
            ) : (
              <span className="relative z-10 text-xs font-semibold text-stone-400">
                △ 쉼
              </span>
            )}
          </button>
        );
      })}
    </div>
  );

  if (embedded) {
    return gridContent;
  }

  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
            <Music className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-stone-900">
              정간보 악보 뷰어 — {score.title}
            </h3>
            <p className="text-xs text-stone-500">
              {score.jangdan} · BPM {score.bpm} · 각 정간 칸을 클릭하면 해당 율음 소리를 들을 수 있습니다.
            </p>
          </div>
        </div>
        <span className="rounded-full bg-bamboo-100 px-2.5 py-1 text-[11px] font-semibold text-bamboo-700">
          율명: 중 · 임 · 무 · 황 · 태
        </span>
      </div>

      <p className="mt-3 text-xs text-stone-600">{score.description}</p>
      {gridContent}
    </div>
  );
}
