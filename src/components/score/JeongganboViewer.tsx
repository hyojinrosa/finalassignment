import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { Music } from 'lucide-react';
import { getBaseYulmyeong, getScoreNoteMeta } from '../../constants/dansoNotes';
import {
  getCellTokens,
  type DansoScore,
  type JeongganCell,
  type JeongganToken,
} from '../../constants/dansoScores';
import type { ActiveSubHighlight } from '../../hooks/useCellSequencePlayback';
import type { DansoScoreYulmyeong } from '../../types/danso';

interface JeongganboViewerProps {
  score: DansoScore;
  activeCellIndex?: number | null;
  /** 클릭/재생 중 분할된 정간 내부(위/아래) 하이라이트 범위 */
  activeSubHighlight?: ActiveSubHighlight | null;
  beatProgress?: number;
  isBeatPlaying?: boolean;
  isCompleted?: boolean;
  /** true이면 ScoreViewer/SongPracticeTab 내부 임베드용으로 외곽 카드/헤더를 생략하고 격자만 렌더링 */
  embedded?: boolean;
  /** computePlaybackSequence()에서 DOM 좌표를 측정할 컨테이너 ref */
  containerRef?: RefObject<HTMLDivElement | null>;
  /** computePlaybackSequence()로 산출된 재생 순서 (cellIndex 배열) */
  playbackOrder?: number[];
  /** 디버그 모드: 각 셀에 시각적 재생 인덱스(.debug-index) 오버레이 표시 */
  debugMode?: boolean;
  /** 현재 웹캠/악기로 불고 있는 율명 — 악보 내 일치하는 칸에 불빛 하이라이트 표시 */
  playingYulmyeong?: DansoScoreYulmyeong | null;
  /** false이면 정간보 칸/음표 클릭 및 터치 발성 이벤트를 비활성화 */
  interactive?: boolean;
  /** 칸 전체(div.jeonggan) 클릭 시: 분할된 음들을 박자에 맞춰 순차 재생 */
  onSelectCell?: (cell: JeongganCell, cellIndex: number) => void;
  /** 분할 칸 내 특정 음 버튼 직접 클릭 시: 클릭한 개별 음만 즉시 재생 */
  onSelectSubNote?: (
    yulmyeong: DansoScoreYulmyeong,
    cellIndex: number,
    tokenIndex: number,
  ) => void;
  /** 하위 호환 콜백 */
  onSelectNote?: (yulmyeong: DansoScoreYulmyeong, cellIndex: number) => void;
}

function renderTokenContent(
  token: JeongganToken,
  isTokenActive: boolean,
  density: 'normal' | 'double' | 'triple',
) {
  const isCompact = density !== 'normal';
  const isTriple = density === 'triple';

  if (token === '-') {
    return (
      <span
        className={`font-black leading-none ${
          isTokenActive ? 'text-emerald-700' : 'text-stone-400'
        } ${isTriple ? 'text-[11px]' : isCompact ? 'text-xs' : 'text-sm'}`}
      >
        —
      </span>
    );
  }

  if (token === '△') {
    return (
      <span
        className={`font-black leading-none text-rose-500 ${
          isTriple ? 'text-[11px]' : isCompact ? 'text-xs' : 'text-sm'
        }`}
      >
        △
      </span>
    );
  }

  const meta = getScoreNoteMeta(token);
  const textSize = isTriple
    ? 'text-[10px]'
    : isCompact
      ? 'text-[11px]'
      : 'text-sm';
  const badgeSize = isTriple
    ? 'text-[10px]'
    : isCompact
      ? 'text-[11px]'
      : 'text-xs';

  return (
    <span className="inline-flex items-center justify-center gap-0.5 leading-none">
      {/* 한자 표기: 청성은 왼쪽에 삼수변(氵) 명시 */}
      <span
        className={`inline-flex items-baseline font-serif font-bold ${textSize} ${
          isTokenActive ? 'text-emerald-950' : 'text-stone-800'
        }`}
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
        className={`font-extrabold ${badgeSize} ${
          meta.isCheongseong
            ? `rounded bg-sky-100 ${isTriple ? 'px-0.5' : 'px-1'} text-sky-800`
            : isTokenActive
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
 * - div.jeonggan 클릭 시 칸 내부 분할 음을 N등분(+붙임표 연장)으로 순차 재생
 * - 분할 칸 내부의 특정 음 클릭 시 e.stopPropagation()으로 해당 개별 음만 즉시 재생
 * - 오디오 분할 타이밍과 동기화되는 위->아래 토큰 하이라이트 지원
 */
export function JeongganboViewer({
  score,
  activeCellIndex = null,
  activeSubHighlight = null,
  beatProgress = 1,
  isBeatPlaying = false,
  isCompleted = false,
  embedded = false,
  containerRef,
  playbackOrder,
  debugMode = false,
  playingYulmyeong = null,
  interactive = true,
  onSelectCell,
  onSelectSubNote,
  onSelectNote,
}: JeongganboViewerProps) {
  const columnRows = score.columnRows ?? score.beatsPerMeasure;
  const columnsPerRow = score.columnsPerRow ?? 4;
  const cellRefs = useRef<Record<number, HTMLDivElement | null>>({});

  // 재생 순서 배열(cellIndex[]) -> 각 셀의 화면상 재생 순번(0..N-1) 매핑
  const positionByCellIndex = useMemo(() => {
    const map = new Map<number, number>();
    if (playbackOrder && playbackOrder.length === score.cells.length) {
      playbackOrder.forEach((cellIdx, seqPos) => {
        map.set(cellIdx, seqPos);
      });
    } else {
      score.cells.forEach((_, idx) => {
        map.set(idx, idx);
      });
    }
    return map;
  }, [playbackOrder, score.cells]);

  const activeSeqPosition =
    activeCellIndex !== null ? (positionByCellIndex.get(activeCellIndex) ?? activeCellIndex) : null;

  // 모범 연주·자동 재생 중 활성 정간이 화면 밖으로 벗어나지 않도록 부드러운 자동 스크롤
  useEffect(() => {
    if (activeCellIndex === null || isCompleted) return;
    const targetEl = cellRefs.current[activeCellIndex];
    if (targetEl && typeof targetEl.scrollIntoView === 'function') {
      targetEl.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
        inline: 'nearest',
      });
    }
  }, [activeCellIndex, isCompleted]);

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
    getCellTokens(c).some(
      (t) => t !== '-' && t !== '△' && t.startsWith('청'),
    ),
  );

  const handleCellActivate = (cell: JeongganCell, idx: number) => {
    if (!interactive || !cell.note) return;
    if (onSelectCell) {
      onSelectCell(cell, idx);
    } else {
      onSelectNote?.(cell.note, idx);
    }
  };

  const renderCell = (cell: JeongganCell, idx: number) => {
    const tokens = getCellTokens(cell);
    const isRestOnly =
      cell.kind === 'rest' || (tokens.length === 1 && tokens[0] === '△');
    const isHoldOnly =
      cell.kind === 'hold' || (tokens.length === 1 && tokens[0] === '-');
    const isPlayable = cell.note !== null;
    const isCellClickable = interactive && isPlayable;
    const isActive = !isCompleted && activeCellIndex === idx;
    const cellSeqPosition = positionByCellIndex.get(idx) ?? idx;
    const isPast =
      isCompleted ||
      (activeSeqPosition !== null &&
        cellSeqPosition < activeSeqPosition &&
        isPlayable);
    const isSubdivided = tokens.length > 1;
    const playingBaseId = playingYulmyeong
      ? getBaseYulmyeong(playingYulmyeong)
      : null;
    const isMatchedNoteGlow = Boolean(
      playingBaseId &&
        tokens.some(
          (tok) =>
            tok !== '-' &&
            tok !== '△' &&
            getBaseYulmyeong(tok as DansoScoreYulmyeong) === playingBaseId,
        ),
    );

    // 현재 칸 내부의 분할 하이라이트 범위 결정 (클릭 시퀀스 우선, 그 다음 자동 재생 beatProgress)
    let activeRange: { start: number; end: number } | null = null;
    if (activeSubHighlight && activeSubHighlight.cellIndex === idx) {
      activeRange = {
        start: activeSubHighlight.startToken,
        end: activeSubHighlight.endToken,
      };
    } else if (isActive && isBeatPlaying && isSubdivided) {
      const autoIdx = Math.min(
        tokens.length - 1,
        Math.max(0, Math.floor(beatProgress * tokens.length)),
      );
      // 현재 진행 중인 토큰이 붙임표('-')면 그 붙임표가 이어주는 앞 음까지 함께 강조
      let startIdx = autoIdx;
      while (startIdx > 0 && tokens[startIdx] === '-') {
        startIdx -= 1;
      }
      activeRange = { start: startIdx, end: autoIdx };
    }

    return (
      <div
        key={`${score.id}-${idx}`}
        ref={(el) => {
          cellRefs.current[idx] = el;
        }}
        data-cell-index={idx}
        data-cell-id={cell.id ?? `${score.id}-cell-${idx}`}
        role={isCellClickable ? 'button' : undefined}
        tabIndex={isCellClickable ? 0 : undefined}
        aria-disabled={!isCellClickable}
        data-matched-playing={isMatchedNoteGlow ? 'true' : undefined}
        onClick={isCellClickable ? () => handleCellActivate(cell, idx) : undefined}
        onKeyDown={
          isCellClickable
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleCellActivate(cell, idx);
                }
              }
            : undefined
        }
        className={`jeonggan gangan-cell relative flex min-h-[78px] w-full flex-col items-center justify-center overflow-hidden rounded-lg border p-1.5 text-center transition-all duration-200 ${
          isActive && isMatchedNoteGlow
            ? 'z-10 scale-[1.04] border-emerald-500 bg-emerald-100/95 shadow-[0_0_20px_rgba(16,185,129,0.7)] ring-4 ring-amber-400/80'
            : isActive
              ? 'z-10 scale-[1.03] border-emerald-600 bg-emerald-50 shadow-sm ring-2 ring-emerald-500/45'
              : isMatchedNoteGlow
                ? 'z-[5] border-amber-400 bg-amber-50/95 shadow-[0_0_16px_rgba(245,158,11,0.55)] ring-2 ring-amber-400/85'
                : isPast
                  ? 'border-bamboo-500/30 bg-bamboo-50/55 text-bamboo-700'
                  : isCellClickable
                    ? 'cursor-pointer border-amber-800/30 bg-white/95 hover:border-bamboo-500'
                    : isPlayable
                      ? 'cursor-default border-amber-800/30 bg-white/95'
                      : isRestOnly
                        ? 'cursor-default border-dashed border-rose-300/80 bg-rose-50/40'
                        : 'cursor-default border-amber-800/20 bg-amber-50/30'
        }`}
      >
        {isMatchedNoteGlow && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 animate-pulse bg-amber-300/20"
          />
        )}
        {debugMode && (
          <span
            title={`재생 순번 ${cellSeqPosition + 1} (원본 칸 #${idx + 1})`}
            className="debug-index pointer-events-none absolute top-1 left-1 z-20 rounded bg-blue-600 px-1.5 py-0.5 font-mono text-[10px] font-black leading-none text-white shadow-xs"
          >
            {cellSeqPosition + 1}
          </span>
        )}
        {isActive && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 bg-emerald-300/25 transition-[width] duration-75 ease-linear"
            style={{
              width: `${isBeatPlaying ? beatProgress * 100 : 100}%`,
            }}
          />
        )}

        {/* 좌측 상단 칸 번호 + 우측 상단 가사 */}
        <span className="relative z-10 flex w-full items-center justify-between text-[9px] font-medium text-stone-400">
          <span className={debugMode ? 'invisible' : ''}>{idx + 1}</span>
          {cell.label && (
            <span className="rounded bg-amber-100 px-1 text-[10px] font-bold text-amber-900">
              {cell.label}
            </span>
          )}
        </span>

        {/* 칸 내부: 단일 / 위아래 2~3분할(배열) / 붙임표(-) / 쉼표(△) */}
        <div
          className={`relative z-10 mt-0.5 flex w-full flex-1 flex-col items-stretch justify-center ${
            isSubdivided ? 'divide-y divide-amber-800/15' : ''
          }`}
        >
          {isHoldOnly ? (
            <span className="text-xs font-bold text-stone-400">—</span>
          ) : isRestOnly ? (
            <span className="text-sm font-black text-rose-500">△</span>
          ) : (
            tokens.map((tok, tIdx) => {
              const tokenDensity =
                tokens.length >= 3
                  ? 'triple'
                  : tokens.length === 2
                    ? 'double'
                    : 'normal';
              const isTokenMatchedGlow = Boolean(
                playingBaseId &&
                  tok !== '-' &&
                  tok !== '△' &&
                  getBaseYulmyeong(tok as DansoScoreYulmyeong) === playingBaseId,
              );
              const isTokenActive =
                (activeRange !== null &&
                  tIdx >= activeRange.start &&
                  tIdx <= activeRange.end) ||
                isTokenMatchedGlow;
              const isIndividualNote =
                interactive && isSubdivided && tok !== '-' && tok !== '△';

              if (isIndividualNote) {
                return (
                  <button
                    key={`${idx}-${tIdx}`}
                    type="button"
                    data-sub-token={tok}
                    aria-label={`${idx + 1}번 칸 ${tok} 개별 재생`}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (onSelectSubNote) {
                        onSelectSubNote(tok, idx, tIdx);
                      } else if (onSelectNote) {
                        onSelectNote(tok, idx);
                      }
                    }}
                    className={`flex w-full flex-1 items-center justify-center rounded px-1 transition-all ${
                      tokenDensity === 'triple' ? 'py-[1px]' : 'py-0.5'
                    } ${
                      isTokenActive
                        ? 'bg-emerald-500/25 font-black ring-1 ring-emerald-600/60'
                        : 'hover:bg-amber-200/45'
                    }`}
                  >
                    {renderTokenContent(tok, isTokenActive, tokenDensity)}
                  </button>
                );
              }

              return (
                <div
                  key={`${idx}-${tIdx}`}
                  data-sub-token={tok}
                  className={`flex w-full flex-1 items-center justify-center rounded transition-all ${
                    tokenDensity === 'triple'
                      ? 'py-[1px]'
                      : isSubdivided
                        ? 'py-0.5'
                        : 'py-1'
                  } ${
                    isTokenActive
                      ? 'bg-emerald-500/20 ring-1 ring-emerald-500/50'
                      : ''
                  }`}
                >
                  {renderTokenContent(tok, isTokenActive, tokenDensity)}
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  };

  const gridContent = (
    <div
      ref={containerRef}
      className={`space-y-4 rounded-xl border-2 border-amber-800/30 bg-hanji p-3 ${
        embedded ? 'max-h-[62vh] overflow-y-auto' : ''
      }`}
    >
      {/* 읽기 방향 & 기호 범례 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-800/15 pb-2 text-[11px] text-stone-600">
        <span className="font-semibold text-amber-900">
          {interactive
            ? '← 칸 테두리 클릭: 분할 음 순차 재생 · 칸 안 개별 율명 클릭: 그 음만 즉시 듣기'
            : '📷 웹캠 손가락 운지가 인식되면 악보에서 일치하는 율명 칸에 불빛이 켜집니다'}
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
              氵 청성(높은음 · 2옥타브)
            </span>
          )}
        </div>
      </div>

      {/* 정간보 격자 — 사용자 창작(grid-ltr)은 좌->우 행 우선, 교과서 악보(column-rtl)는 전통 우->좌 세로단 */}
      {score.layoutMode === 'grid-ltr' ? (
        <div
          className="grid gap-1.5 overflow-x-auto pb-1"
          style={{
            gridTemplateColumns: `repeat(${columnsPerRow}, minmax(74px, 1fr))`,
          }}
        >
          {score.cells.map((cell, index) => renderCell(cell, index))}
        </div>
      ) : (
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
                  {colCells.map(({ cell, index }) => renderCell(cell, index))}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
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
