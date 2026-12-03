import {
  getCellTokens,
  type JeongganCell,
  type JeongganToken,
} from '../constants/dansoScores';
import type { DansoScoreYulmyeong } from '../types/danso';

export type PlaybackOrderMode = 'visualRowMajor' | 'dataDriven';
export type SubdivisionPolicy = 'data-first' | 'visual-top-to-bottom';

export interface ScoreGridLayoutMeta {
  layoutMode?: 'column-rtl' | 'grid-ltr';
  columnRows?: number;
  columnsPerRow?: number;
  beatsPerMeasure?: number;
}

export interface ComputePlaybackSequenceOptions {
  /** 정렬 방식: 기본은 데이터 인덱스 기반 세로 열 우선(Column-Major: col 0..max -> row 0..max) */
  mode?: PlaybackOrderMode;
  /** 셀 내부 분할음 순서 결정 정책 */
  subdivisionPolicy?: SubdivisionPolicy;
  /** 시뮬레이션 로그용 BPM (기본 80) */
  bpm?: number;
  /** 악보의 데이터 격자 구조 메타데이터 */
  layoutMeta?: ScoreGridLayoutMeta;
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
  columnIndex: number;
  rowIndex: number;
  cell: JeongganCell;
  notes: NormalizedNoteEvent[];
  startTimeMs: number;
  durationMs: number;
}

export interface SimulationLogEntry {
  index: number;
  cellId: string;
  cellIndex: number;
  row: number;
  col: number;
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
export function normalizeCellNotes(
  cell: JeongganCell,
): NormalizedNoteEvent[] {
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

/**
 * 악보 JSON 데이터의 격자 구조(layoutMode, columnRows, columnsPerRow) 또는
 * 셀 자체 row/col 인덱스를 기반으로 (row, col) 좌표를 결정합니다.
 */
function resolveCellGridCoords(
  cell: JeongganCell,
  idx: number,
  meta?: ScoreGridLayoutMeta,
): { row: number; col: number } {
  if (typeof cell.row === 'number' && typeof cell.col === 'number') {
    return { row: cell.row, col: cell.col };
  }

  const cols = Math.max(1, meta?.columnsPerRow ?? 4);
  if (meta?.layoutMode === 'grid-ltr') {
    return {
      row: Math.floor(idx / cols),
      col: idx % cols,
    };
  }

  // 전통 정간보 단(band) 구조: 각 단은 columnRows x columnsPerRow, 단 내부 열은 우->좌(col 0=맨 왼쪽 열)
  const columnRows = Math.max(1, meta?.columnRows ?? meta?.beatsPerMeasure ?? 3);
  const bandSize = columnRows * cols;
  const bandIdx = Math.floor(idx / bandSize);
  const inBandIdx = idx % bandSize;
  const colInBand = Math.floor(inBandIdx / columnRows);
  const rowInBand = inBandIdx % columnRows;

  return {
    row: bandIdx * columnRows + rowInBand,
    col: cols - 1 - colInBand,
  };
}

/**
 * DOM 좌표(getBoundingClientRect) 추론을 완전히 제거하고,
 * 악보 데이터의 (row, col) 인덱스를 바깥 루프 col(왼쪽->오른쪽), 안쪽 루프 row(위->아래)로
 * 순회해 Column-Major 재생 시퀀스를 추출합니다.
 */
export function computePlaybackSequence(
  scoreMetaOrUnused: ScoreGridLayoutMeta | null | undefined,
  cellsData: readonly JeongganCell[],
  options: ComputePlaybackSequenceOptions = {},
): PlaybackSequenceResult {
  const {
    mode = 'visualRowMajor',
    bpm = 80,
    layoutMeta = scoreMetaOrUnused ?? undefined,
  } = options;

  let orderedItems: Array<{
    cellIndex: number;
    cellId: string;
    cell: JeongganCell;
    columnIndex: number;
    rowIndex: number;
  }> = [];

  if (mode === 'dataDriven') {
    cellsData.forEach((cell, idx) => {
      if (cell.empty) return;
      const { row, col } = resolveCellGridCoords(cell, idx, layoutMeta);
      orderedItems.push({
        cellIndex: idx,
        cellId: cell.id ?? `cell-${idx}`,
        cell,
        columnIndex: col,
        rowIndex: row,
      });
    });
  } else {
    // 1) 데이터 (row, col) 격자 맵 구성 (특별 우측 독립 열 등 임의 maxCol/maxRow 모두 수용)
    const gridMap = new Map<string, { cell: JeongganCell; cellIndex: number }>();
    let maxRow = -1;
    let maxCol = -1;

    cellsData.forEach((cell, idx) => {
      if (cell.empty) return;
      const { row, col } = resolveCellGridCoords(cell, idx, layoutMeta);
      if (row < 0 || col < 0) return;

      let key = `${row}:${col}`;
      // 동일 (row, col) 충돌 시 데이터가 덮어쓰이지 않도록 다음 사용 가능 행으로 안전 배치
      let resolvedRow = row;
      while (gridMap.has(key)) {
        resolvedRow += 1;
        key = `${resolvedRow}:${col}`;
      }

      gridMap.set(key, { cell, cellIndex: idx });
      if (resolvedRow > maxRow) maxRow = resolvedRow;
      if (col > maxCol) maxCol = col;
    });

    // 2) 완전한 세로 열 우선(Column-Major) 중첩 루프
    // 바깥 루프: col 0 -> maxCol (왼쪽 열 -> 오른쪽 열)
    // 안쪽 루프: row 0 -> maxRow (위 행 -> 아래 행 끝까지, 이후 다음 우측 열 맨 위로 점프)
    orderedItems = [];
    for (let col = 0; col <= maxCol; col += 1) {
      for (let row = 0; row <= maxRow; row += 1) {
        const entry = gridMap.get(`${row}:${col}`);
        if (entry && !entry.cell.empty) {
          orderedItems.push({
            cellIndex: entry.cellIndex,
            cellId: entry.cell.id ?? `cell-${entry.cellIndex}`,
            cell: entry.cell,
            columnIndex: col,
            rowIndex: row,
          });
        }
      }
    }
  }

  const msPerBeat = 60000 / Math.max(20, bpm);
  let cursorMs = 0;

  const sequence: PlaybackSequenceStep[] = orderedItems.map((item, seqIndex) => {
    const durationBeats = item.cell.duration > 0 ? item.cell.duration : 1;
    const durationMs = Math.round(durationBeats * msPerBeat);
    const startTimeMs = Math.round(cursorMs);
    cursorMs += durationMs;

    const notes = normalizeCellNotes(item.cell);

    return {
      seqIndex,
      cellIndex: item.cellIndex,
      cellId: item.cellId,
      columnIndex: item.columnIndex,
      rowIndex: item.rowIndex,
      cell: item.cell,
      notes,
      startTimeMs,
      durationMs,
    };
  });

  const playbackOrder = sequence.map((step) => step.cellIndex);
  const simulationLog: SimulationLogEntry[] = sequence.map((step) => ({
    index: step.seqIndex,
    cellId: step.cellId,
    cellIndex: step.cellIndex,
    row: step.rowIndex,
    col: step.columnIndex,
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
