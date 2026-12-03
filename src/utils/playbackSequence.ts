import {
  getCellTokens,
  type CellRectMetadata,
  type DansoScore,
  type JeongganCell,
  type JeongganToken,
} from '../constants/dansoScores';
import { getOverridePlaySequence } from '../data/scoreMapping';
import type { DansoScoreYulmyeong } from '../types/danso';

export type PlaybackOrderMode = 'visualRowMajor' | 'dataDriven';
export type SubdivisionPolicy = 'data-first' | 'visual-top-to-bottom';

export interface ScoreLayoutMetadata {
  layoutMode?: DansoScore['layoutMode'];
  columnRows?: number;
  columnsPerRow?: number;
  beatsPerMeasure?: number;
}

export interface ComputePlaybackSequenceOptions {
  /** 정렬 방식: 기본은 매핑 오버라이드 및 우->좌 DOM 좌표 기반 Spatial Sort */
  mode?: PlaybackOrderMode;
  /** 같은 세로 열(Column)로 취급할 좌우 X 오차 허용 범위 (기본 15px) */
  columnTolerancePx?: number;
  /** 셀 내부 분할음 순서 결정 정책 */
  subdivisionPolicy?: SubdivisionPolicy;
  /** 시뮬레이션 로그용 BPM (기본 80) */
  bpm?: number;
  /** 수동 재생 순서 매핑 조회용 악보 ID / 제목 */
  scoreId?: string;
  scoreTitle?: string;
  /** 셀 인덱스 -> (col, row) 변환용 격자 메타데이터 */
  layoutMeta?: ScoreLayoutMetadata;
}

export interface NormalizedNoteEvent {
  pitch: DansoScoreYulmyeong | null;
  durationUnits: number;
  tie: boolean;
  subIndex: number;
  simultaneous: boolean;
  isRest: boolean;
  startTokenIndex: number;
  endTokenIndex: number;
}

export interface PlaybackSequenceStep {
  seqIndex: number;
  cellIndex: number;
  cellId: string;
  rectLeft: number;
  rectTop: number;
  cell: JeongganCell;
  notes: NormalizedNoteEvent[];
  startTimeMs: number;
  durationMs: number;
}

export interface SimulationLogEntry {
  index: number;
  cellId: string;
  cellIndex: number;
  rectLeft: number;
  rectTop: number;
  notes: Array<DansoScoreYulmyeong | '-' | '△'>;
  startTimeMs: number;
  durationMs: number;
}

export interface PlaybackSequenceResult {
  sequence: PlaybackSequenceStep[];
  playbackOrder: number[];
  simulationLog: SimulationLogEntry[];
  mode: PlaybackOrderMode;
}

export interface ExpectedNoteSequenceItem {
  timeUnit: number;
  note: DansoScoreYulmyeong | '△' | null;
  durationUnit?: number;
}

export interface SequenceVerificationReport {
  matched: boolean;
  totalExpected: number;
  totalActual: number;
  mismatchCount: number;
  mismatches: Array<{
    index: number;
    expected: ExpectedNoteSequenceItem | null;
    actual: { timeUnit: number; note: DansoScoreYulmyeong | '△' | null } | null;
  }>;
}

/**
 * 셀 내부 음표 목록을 표준 NormalizedNoteEvent[] 로 변환합니다.
 */
export function normalizeCellNotes(cell: JeongganCell): NormalizedNoteEvent[] {
  const cellUnits = cell.duration > 0 ? cell.duration : 1;

  if (cell.notes && cell.notes.length > 0) {
    const isSim =
      cell.simultaneous === true || cell.notes.some((n) => n.simultaneous);
    const ordered = [...cell.notes].sort(
      (a, b) => (a.subIndex ?? 0) - (b.subIndex ?? 0),
    );
    const defaultUnits = isSim ? cellUnits : cellUnits / ordered.length;

    return ordered.map((item, idx) => ({
      pitch: item.pitch ?? null,
      durationUnits: item.durationUnits ?? defaultUnits,
      tie: Boolean(item.tie),
      subIndex: item.subIndex ?? idx,
      simultaneous: Boolean(item.simultaneous ?? isSim),
      isRest: Boolean(item.isRest || (!item.pitch && !item.tie)),
      startTokenIndex: idx,
      endTokenIndex: idx,
    }));
  }

  const tokens: JeongganToken[] = getCellTokens(cell);
  if (tokens.length === 0) {
    return [
      {
        pitch: null,
        durationUnits: cellUnits,
        tie: false,
        subIndex: 0,
        simultaneous: false,
        isRest: true,
        startTokenIndex: 0,
        endTokenIndex: 0,
      },
    ];
  }

  const slotUnits = cellUnits / tokens.length;
  return tokens.map((token, i) => {
    if (token === '△') {
      return {
        pitch: null,
        durationUnits: slotUnits,
        tie: false,
        subIndex: i,
        simultaneous: false,
        isRest: true,
        startTokenIndex: i,
        endTokenIndex: i,
      };
    }
    if (token === '-') {
      return {
        pitch: null,
        durationUnits: slotUnits,
        tie: true,
        subIndex: i,
        simultaneous: false,
        isRest: false,
        startTokenIndex: i,
        endTokenIndex: i,
      };
    }
    return {
      pitch: token,
      durationUnits: slotUnits,
      tie: false,
      subIndex: i,
      simultaneous: Boolean(cell.simultaneous),
      isRest: false,
      startTokenIndex: i,
      endTokenIndex: i,
    };
  });
}

function getValidElementRect(el: Element | null | undefined): CellRectMetadata | null {
  if (!el || typeof el.getBoundingClientRect !== 'function') return null;
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return null;
  return { left: r.left, top: r.top, width: r.width, height: r.height };
}

function resolveCellCoordinate(
  cell: JeongganCell,
  cellIndex: number,
  layoutMeta?: ScoreLayoutMetadata,
): { col: number; row: number } {
  if (typeof cell.col === 'number' && typeof cell.row === 'number') {
    return { col: cell.col, row: cell.row };
  }

  const cols = Math.max(1, layoutMeta?.columnsPerRow ?? 4);
  if (layoutMeta?.layoutMode === 'grid-ltr') {
    return {
      col: cellIndex % cols,
      row: Math.floor(cellIndex / cols),
    };
  }

  const columnRows = Math.max(
    1,
    layoutMeta?.columnRows ?? layoutMeta?.beatsPerMeasure ?? 3,
  );
  const bandSize = cols * columnRows;
  const bandIdx = Math.floor(cellIndex / bandSize);
  const inBandIdx = cellIndex % bandSize;
  const colInBand = Math.floor(inBandIdx / columnRows);
  const rowInBand = inBandIdx % columnRows;

  return {
    // 전통 정간보는 오른쪽 끝 열이 0번 밴드 첫 열이므로 col = cols - 1 - colInBand (0 = 맨 왼쪽, cols - 1 = 맨 오른쪽)
    col: cols - 1 - colInBand,
    row: bandIdx * columnRows + rowInBand,
  };
}

/**
 * 수동 재생 순서 매핑(scoreMapping) 우선 적용 후,
 * 매핑이 없는 곡은 DOM 좌표 기반 우->좌(RTL) 세로 열 우선 Spatial Sort로 재생 시퀀스를 결정합니다.
 * - 가장 오른쪽 열부터 차례대로(rect.left 내림차순, X_TOLERANCE = 15px 이내 동일 열),
 *   각 열 안에서는 위에서 아래로(rect.top 오름차순) 끝까지 읽습니다.
 */
export function computePlaybackSequence(
  containerElement: HTMLElement | { querySelectorAll?: (sel: string) => ArrayLike<Element> } | null,
  cellsData: readonly JeongganCell[],
  options: ComputePlaybackSequenceOptions = {},
): PlaybackSequenceResult {
  const {
    mode = 'visualRowMajor',
    columnTolerancePx = 15,
    bpm = 80,
    scoreId,
    scoreTitle,
    layoutMeta,
  } = options;

  // 1. 모든 유효한 셀 엘리먼트와 데이터 수집
  const domByCellIndex = new Map<number, Element>();
  if (containerElement && typeof containerElement.querySelectorAll === 'function') {
    const domNodes = Array.from(
      containerElement.querySelectorAll('.gangan-cell, .jeonggan'),
    );
    domNodes.forEach((el, domIdx) => {
      const attrIdx = (el as HTMLElement).dataset?.cellIndex;
      const cellIdx =
        attrIdx !== undefined && !Number.isNaN(Number(attrIdx))
          ? Number(attrIdx)
          : domIdx;
      if (!domByCellIndex.has(cellIdx)) {
        domByCellIndex.set(cellIdx, el);
      }
    });
  }

  const allValidCells = cellsData
    .map((cell, idx) => ({
      cellIndex: idx,
      cellId: cell.id ?? `cell-${idx}`,
      cellData: cell,
      element: domByCellIndex.get(idx) ?? null,
    }))
    .filter((item) => !item.cellData.empty);

  const cellsWithRect = allValidCells.map((item) => {
    const rect = getValidElementRect(item.element) ?? item.cellData.rect ?? null;
    return {
      ...item,
      rect,
    };
  });

  const hasSpatialRects = cellsWithRect.some((c) => c.rect !== null);

  let orderedCells = cellsWithRect;

  if (mode !== 'dataDriven') {
    const overrideSeq = getOverridePlaySequence(
      scoreId,
      scoreTitle,
      cellsData.length,
    );

    if (overrideSeq && overrideSeq.length > 0) {
      // 2-A. 수동 매핑(Override Mapping) 테이블의 (col, row) -> order 순번대로 엄격 정렬
      const orderByCoord = new Map<string, number>();
      overrideSeq.forEach((entry) => {
        orderByCoord.set(`${entry.col}:${entry.row}`, entry.order);
      });

      orderedCells = [...cellsWithRect].sort((a, b) => {
        const coordA = resolveCellCoordinate(a.cellData, a.cellIndex, layoutMeta);
        const coordB = resolveCellCoordinate(b.cellData, b.cellIndex, layoutMeta);
        const orderA = orderByCoord.get(`${coordA.col}:${coordA.row}`);
        const orderB = orderByCoord.get(`${coordB.col}:${coordB.row}`);

        if (orderA !== undefined && orderB !== undefined && orderA !== orderB) {
          return orderA - orderB;
        }
        if (orderA !== undefined && orderB === undefined) return -1;
        if (orderA === undefined && orderB !== undefined) return 1;
        return a.cellIndex - b.cellIndex;
      });
    } else if (hasSpatialRects) {
      // 2-B. Fallback: 전통 정간보 방향(우측 열 -> 좌측 열, 각 열 위 -> 아래) DOM Spatial Sort
      orderedCells = [...cellsWithRect].sort((a, b) => {
        const rectA = a.rect ?? { left: a.cellIndex, top: 0, width: 1, height: 1 };
        const rectB = b.rect ?? { left: b.cellIndex, top: 0, width: 1, height: 1 };
        const diffX = rectB.left - rectA.left;

        // X좌표가 확연히 다르면(다른 열이면) 무조건 오른쪽에서 왼쪽으로 정렬 (X 내림차순)
        if (Math.abs(diffX) > columnTolerancePx) {
          return diffX;
        }

        // 같은 열 안에 있다면 Y좌표 기준 위에서 아래로 정렬 (Y 오름차순)
        return rectA.top - rectB.top || a.cellIndex - b.cellIndex;
      });
    }
  }

  // 3. 정렬된 결과를 재생 시퀀스로 변환
  const msPerBeat = 60000 / Math.max(20, bpm);
  let cursorMs = 0;

  const sequence: PlaybackSequenceStep[] = orderedCells.map((item, seqIndex) => {
    const durationBeats = item.cellData.duration > 0 ? item.cellData.duration : 1;
    const durationMs = Math.round(durationBeats * msPerBeat);
    const startTimeMs = Math.round(cursorMs);
    cursorMs += durationMs;

    return {
      seqIndex,
      cellIndex: item.cellIndex,
      cellId: item.cellId,
      rectLeft: Math.round(item.rect?.left ?? 0),
      rectTop: Math.round(item.rect?.top ?? 0),
      cell: item.cellData,
      notes: normalizeCellNotes(item.cellData),
      startTimeMs,
      durationMs,
    };
  });

  const playbackOrder = sequence.map((step) => step.cellIndex);
  const simulationLog: SimulationLogEntry[] = sequence.map((step) => ({
    index: step.seqIndex,
    cellId: step.cellId,
    cellIndex: step.cellIndex,
    rectLeft: step.rectLeft,
    rectTop: step.rectTop,
    notes: step.notes.map((n) => (n.isRest ? '△' : n.tie ? '-' : n.pitch ?? '-')),
    startTimeMs: step.startTimeMs,
    durationMs: step.durationMs,
  }));

  return { sequence, playbackOrder, simulationLog, mode };
}

/**
 * 교사/QA가 제공한 정답 note sequence([{timeUnit, note}, ...])와
 * computePlaybackSequence() 결과를 자동 비교해 일치율/불일치 리포트를 반환합니다.
 */
export function verifyAgainstExpectedSequence(
  sequence: readonly PlaybackSequenceStep[],
  expected: readonly ExpectedNoteSequenceItem[],
): SequenceVerificationReport {
  const actualNotes: Array<{ timeUnit: number; note: DansoScoreYulmyeong | '△' | null }> = [];
  let beatCursor = 0;

  for (const step of sequence) {
    let innerOffset = 0;
    const hasSimultaneous = step.notes.some((n) => n.simultaneous);

    for (const ev of step.notes) {
      if (!ev.tie) {
        actualNotes.push({
          timeUnit: Number((beatCursor + (hasSimultaneous ? 0 : innerOffset)).toFixed(4)),
          note: ev.isRest ? '△' : ev.pitch,
        });
      }
      if (!hasSimultaneous) {
        innerOffset += ev.durationUnits;
      }
    }
    beatCursor += step.cell.duration > 0 ? step.cell.duration : 1;
  }

  const maxLen = Math.max(expected.length, actualNotes.length);
  const mismatches: SequenceVerificationReport['mismatches'] = [];

  for (let i = 0; i < maxLen; i += 1) {
    const exp = expected[i] ?? null;
    const act = actualNotes[i] ?? null;
    const sameNote = exp?.note === act?.note;
    const sameTime =
      exp !== null &&
      act !== null &&
      Math.abs(exp.timeUnit - act.timeUnit) < 0.02;

    if (!sameNote || !sameTime) {
      mismatches.push({ index: i, expected: exp, actual: act });
    }
  }

  return {
    matched: mismatches.length === 0,
    totalExpected: expected.length,
    totalActual: actualNotes.length,
    mismatchCount: mismatches.length,
    mismatches,
  };
}
