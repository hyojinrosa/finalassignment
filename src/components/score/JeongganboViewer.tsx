import { Music, Wind } from 'lucide-react';
import { getScoreNoteMeta } from '../../constants/dansoNotes';
import type {
  DansoScore,
  JeongganCell,
  JeongganToken,
} from '../../constants/dansoScores';
import type { DansoScoreYulmyeong } from '../../types/danso';

interface JeongganboViewerProps {
  score: DansoScore;
  activeCellIndex?: number | null;
  beatProgress?: number;
  isBeatPlaying?: boolean;
  isCompleted?: boolean;
  /** true이면 ScoreViewer/SongPracticeTab 내부 임베드용으로 외곽 카드/헤더를 생략하고 격자만 렌더링 */
  embedded?: boolean;
  onSelectNote?: (yulmyeong: DansoScoreYulmyeong, cellIndex: number) => void;
}

function renderTokenContent(
  token: JeongganToken,
  isActive: boolean,
  isCompact: boolean,
) {
  if (token === '-') {
    return (
      <span
        className={`font-black leading-none text-stone-400 ${
          isCompact ? 'text-xs' : 'text-sm'
        }`}
      >
        —
      </span>
    );
  }

  if (token === '△') {
    return (
      <span
        className={`font-black leading-none text-rose-500 ${
          isCompact ? 'text-xs' : 'text-sm'
        }`}
      >
        △
      </span>
    );
  }

  const meta = getScoreNoteMeta(token);
  return (
    <span className="inline-flex items-center justify-center gap-1 leading-tight">
      {/* 한자 표기: 청성은 왼쪽에 삼수변(氵) 명시 */}
      <span
        className={`inline-flex items-baseline font-serif font-bold ${
          isCompact ? 'text-[11px]' : 'text-sm'
        } ${isActive ? 'text-emerald-950' : 'text-stone-800'}`}
      >
        {meta.isCheongseong && (
          <span
            title="청성(氵) — 한 옥타브 높은음"
            className="mr-[1px] font-black text-sky-600"
          >
            氵
          </span>
        )}
        <span>{meta.hanja}</span>
      </span>

      {/* 한글 율명 표기 (청황, 청태, 청중 등) */}
      <span
        className={`font-extrabold ${
          isCompact ? 'text-[11px]' : 'text-xs'
        } ${
          meta.isCheongseong
            ? 'rounded bg-sky-100 px-1 text-sky-800'
            : isActive
              ? 'text-emerald-800'
              : 'text-amber-800'
        }`}
      >
        {meta.id}
      </span>
    </span>
  );
}

/**
 * 전통 정간보(井間譜) 악보 격자 및 뷰어 컴포넌트.
 * - 오른쪽 줄 위->아래, 왼쪽 줄(←)로 진행하는 실제 정간보 배치 지원
 * - 한 정간 칸에 여러 율명/붙임(-)/쉼표(△)가 들어갈 때 위아래 분할 렌더링
 * - 청성(氵·청황/청태/청중/청임/청무) 삼수변 한자 및 한글 구분 표기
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
  const columnRows = score.columnRows ?? score.beatsPerMeasure;
  const columnsPerRow = score.columnsPerRow ?? 4;

  // 전체 셀을 세로 줄(Column) 단위로 묶고, 가로 단(Band)마다 오른쪽->왼쪽으로 배치
  const columns: Array<Array<{ cell: JeongganCell; index: number }>> = [];
  for (let i = 0; i < score.cells.length; i += columnRows) {
    const col: Array<{ cell: JeongganCell; index: number }> = [];
    for (let r = 0; r < columnRows && i + r < score.cells.length; r += 1) {
      col.push({ cell: score.cells[i + r], index: i + r });
    }
    columns.push(col);
  }

  const bands: Array<typeof columns> = [];
  for (let c = 0; c < columns.length; c += columnsPerRow) {
    bands.push(columns.slice(c, c + columnsPerRow));
  }

  const hasCheongseong = score.cells.some((c) =>
    (c.tokens ?? (c.note ? [c.note] : [])).some(
      (t) => t !== '-' && t !== '△' && t.startsWith('청'),
    ),
  );

  const renderCellButton = (cell: JeongganCell, idx: number) => {
    const tokens: JeongganToken[] =
      cell.tokens && cell.tokens.length > 0
        ? cell.tokens
        : cell.note
          ? [cell.note]
          : cell.kind === 'rest'
            ? ['△']
            : ['-'];

    const isRestOnly = cell.kind === 'rest' || (tokens.length === 1 && tokens[0] === '△');
    const isHoldOnly = cell.kind === 'hold' || (tokens.length === 1 && tokens[0] === '-');
    const isPlayable = cell.note !== null;
    const isActive = !isCompleted && activeCellIndex === idx;
    const isPast =
      isCompleted ||
      (activeCellIndex !== null && idx < activeCellIndex && isPlayable);
    const isSubdivided = tokens.length > 1;

    return (
      <button
        key={`${score.id}-${idx}`}
        type="button"
        disabled={!isPlayable}
        onClick={() => {
          if (cell.note) {
            onSelectNote?.(cell.note, idx);
          }
        }}
        className={`relative flex min-h-[78px] w-full flex-col items-center justify-center overflow-hidden rounded-lg border p-1.5 text-center transition-all duration-200 ${
          isActive
            ? 'z-10 scale-[1.03] border-emerald-600 bg-emerald-50 shadow-sm ring-2 ring-emerald-500/45'
            : isPast
              ? 'border-bamboo-500/30 bg-bamboo-50/55 text-bamboo-700'
              : isPlayable
                ? 'border-amber-800/30 bg-white/95 hover:border-bamboo-500'
                : isRestOnly
                  ? 'cursor-default border-dashed border-rose-300/80 bg-rose-50/40'
                  : 'cursor-default border-amber-800/20 bg-amber-50/30'
        }`}
      >
        {isActive && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 bg-emerald-300/30 transition-[width] duration-75 ease-linear"
            style={{
              width: `${isBeatPlaying ? beatProgress * 100 : 100}%`,
            }}
          />
        )}

        {/* 좌측 상단 칸 번호 + 우측 상단 가사 */}
        <span className="relative z-10 flex w-full items-center justify-between text-[9px] font-medium text-stone-400">
          <span>{idx + 1}</span>
          {cell.label && (
            <span className="rounded bg-amber-100 px-1 text-[10px] font-bold text-amber-900">
              {cell.label}
            </span>
          )}
        </span>

        {/* 칸 내부: 단일 / 위아래 분할(배열) / 붙임표(-) / 쉼표(△) */}
        <div
          className={`relative z-10 mt-0.5 flex w-full flex-1 flex-col items-center justify-center ${
            isSubdivided ? 'divide-y divide-amber-800/15' : ''
          }`}
        >
          {isHoldOnly ? (
            <span className="text-xs font-bold text-stone-400">—</span>
          ) : isRestOnly ? (
            <span className="text-sm font-black text-rose-500">△</span>
          ) : (
            tokens.map((tok, tIdx) => (
              <div
                key={`${idx}-${tIdx}`}
                className={`flex w-full items-center justify-center ${
                  isSubdivided ? 'py-0.5' : 'py-1'
                }`}
              >
                {renderTokenContent(tok, isActive, isSubdivided)}
              </div>
            ))
          )}
        </div>
      </button>
    );
  };

  const gridContent = (
    <div className="space-y-4 rounded-xl border-2 border-amber-800/30 bg-hanji p-3">
      {/* 읽기 방향 & 기호 범례 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-800/15 pb-2 text-[11px] text-stone-600">
        <span className="font-semibold text-amber-900">
          ← 읽는 순서: 오른쪽 줄 위에서 아래로 읽은 뒤 왼쪽 줄로 이동
        </span>
        <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold">
          <span className="rounded bg-white/90 px-1.5 py-0.5 text-stone-600">
            — 이어 불기
          </span>
          <span className="rounded bg-rose-50 px-1.5 py-0.5 text-rose-600">
            △ 쉼표
          </span>
          {hasCheongseong && (
            <span className="inline-flex items-center gap-1 rounded bg-sky-100 px-1.5 py-0.5 text-sky-800">
              <Wind className="h-3 w-3" />
              氵 청성(높은음 · 세찬 입김)
            </span>
          )}
        </div>
      </div>

      {/* 정간보 단(Band)별 렌더링 — 각 단 안에서 오른쪽->왼쪽(flex-row-reverse) */}
      <div className="space-y-4">
        {bands.map((bandCols, bandIdx) => (
          <div
            key={`band-${bandIdx}`}
            className="flex flex-row-reverse items-stretch gap-2 overflow-x-auto pb-1"
          >
            {bandCols.map((colCells, colIdx) => (
              <div
                key={`band-${bandIdx}-col-${colIdx}`}
                className="flex min-w-[104px] flex-1 flex-col gap-1.5 rounded-xl border border-amber-800/20 bg-white/45 p-1.5"
              >
                {colCells.map(({ cell, index }) => renderCellButton(cell, index))}
              </div>
            ))}
          </div>
        ))}
      </div>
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
      <div className="mt-4">{gridContent}</div>
    </div>
  );
}
