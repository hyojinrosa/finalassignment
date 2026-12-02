import {
  getCellTokens,
  type CellRectMetadata,
  type JeongganCell,
  type JeongganToken,
} from '../constants/dansoScores';
import type { DansoScoreYulmyeong } from '../types/danso';

export type PlaybackOrderMode = 'visualRowMajor' | 'dataDriven';
export type SubdivisionPolicy = 'data-first' | 'visual-top-to-bottom';

export interface ComputePlaybackSequenceOptions {
  /** 정렬 방식: 기본은 시각적 행 우선(왼쪽->오른쪽, 위->아래) */
  mode?: PlaybackOrderMode;
  /** 행 군집화 임계값 비율 = rowHeightEstimate * rowThresholdRatio */
  rowThresholdRatio?: number;
  /** 셀 내부 분할음 순서 결정 정책 */
  subdivisionPolicy?: SubdivisionPolicy;
  /** 시뮬레이션 로그용 BPM (기본 80) */
  bpm?: number;
  /** 반응형 추정 행 수 (DOM 높이가 없을 때 폴백 추정용) */
  estimatedRows?: number;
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
  relX: number;
  relY: number;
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

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

function getValidRect(el: Element | null | undefined): CellRectMetadata | null {
  if (!el || typeof el.getBoundingClientRect !== 'function') return null;
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return null;
  return { left: r.left, top: r.top, width: r.width, height: r.height };
}

/**
 * 셀 내부 음표 목록을 표준 NormalizedNoteEvent[] 로 변환합니다.
 * - simultaneous === true -> 동시음(화음)
 * - simultaneous === false && length > 1 -> 순차 분할음(위->아래 또는 subIndex 순)
 * - '-' -> 직전 음 연장(tie: true), '△'/빈 셀 -> 쉼표(isRest: true)
 */
export function normalizeCellNotes(
  cell: JeongganCell,
  domElement?: Element | null,
  subdivisionPolicy: SubdivisionPolicy = 'data-first',
): NormalizedNoteEvent[] {
  const cellUnits = cell.duration > 0 ? cell.duration : 1;

  if (cell.notes && cell.notes.length > 0) {
    const isSim = cell.simultaneous === true || cell.notes.some((n) => n.simultaneous);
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

  // DOM 기반 상->하 분할 순서를 우선 적용해야 하는 경우 sub-note 요소 좌표 확인
  let tokens: JeongganToken[] = getCellTokens(cell);
  if (subdivisionPolicy === 'visual-top-to-bottom' && domElement) {
    const subEls = Array.from(
      domElement.querySelectorAll<HTMLElement>('[data-sub-token]'),
    );
    if (subEls.length > 1) {
      const sortedSubEls = [...subEls].sort((a, b) => {
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        return ra.top - rb.top || ra.left - rb.left;
      });
      const domTokens = sortedSubEls
        .map((el) => el.dataset.subToken as JeongganToken | undefined)
        .filter((t): t is JeongganToken => Boolean(t));
      if (domTokens.length === tokens.length) {
        tokens = domTokens;
      }
    }
  }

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
  const events: NormalizedNoteEvent[] = [];

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (token === '△') {
      events.push({
        pitch: null,
        durationUnits: slotUnits,
        tie: false,
        subIndex: i,
        simultaneous: false,
        isRest: true,
        startTokenIndex: i,
        endTokenIndex: i,
      });
    } else if (token === '-') {
      events.push({
        pitch: null,
        durationUnits: slotUnits,
        tie: true,
        subIndex: i,
        simultaneous: false,
        isRest: false,
        startTokenIndex: i,
        endTokenIndex: i,
      });
    } else {
      events.push({
        pitch: token,
        durationUnits: slotUnits,
        tie: false,
        subIndex: i,
        simultaneous: Boolean(cell.simultaneous),
        isRest: false,
        startTokenIndex: i,
        endTokenIndex: i,
      });
    }
  }

  return events;
}

interface PositionedCellItem {
  cellIndex: number;
  cellId: string;
  cell: JeongganCell;
  domEl: Element | null;
  relX: number;
  relY: number;
  relHeight: number;
}

/**
 * y좌표 오름차순 정렬된 셀들을 threshold 이내 인접 거리 기준으로 행 군집화합니다.
 */
function clusterByY(
  items: PositionedCellItem[],
  threshold: number,
): Array<{ anchorY: number; cells: PositionedCellItem[] }> {
  if (items.length === 0) return [];
  const sortedByY = [...items].sort((a, b) => a.relY - b.relY);
  const rows: Array<{ anchorY: number; cells: PositionedCellItem[] }> = [];

  for (const item of sortedByY) {
    const currentRow = rows[rows.length - 1];
    if (currentRow && Math.abs(item.relY - currentRow.anchorY) <= threshold) {
      currentRow.cells.push(item);
      // 군집 중심 y 갱신
      const sumY = currentRow.cells.reduce((acc, c) => acc + c.relY, 0);
      currentRow.anchorY = sumY / currentRow.cells.length;
    } else {
      rows.push({ anchorY: item.relY, cells: [item] });
    }
  }

  rows.sort((a, b) => a.anchorY - b.anchorY);
  for (const row of rows) {
    row.cells.sort((a, b) => a.relX - b.relX || a.cellIndex - b.cellIndex);
  }
  return rows;
}

/**
 * ScoreViewer 컨테이너 내부의 정간 셀 위치(DOM 또는 rect 메타데이터)를 기반으로
 * 시각적 행 우선(왼쪽->오른쪽, 위->아래) 또는 데이터 순(dataDriven) 재생 시퀀스를 계산합니다.
 */
export function computePlaybackSequence(
  containerElement: HTMLElement | { getBoundingClientRect: () => CellRectMetadata } | null,
  cellsData: readonly JeongganCell[],
  options: ComputePlaybackSequenceOptions = {},
): PlaybackSequenceResult {
  const {
    mode = 'visualRowMajor',
    rowThresholdRatio = 0.6,
    subdivisionPolicy = 'data-first',
    bpm = 80,
    estimatedRows = 4,
  } = options;

  const containerRect =
    containerElement && typeof containerElement.getBoundingClientRect === 'function'
      ? containerElement.getBoundingClientRect()
      : null;

  // DOM 셀 매핑 (containerElement 가 실제 DOM Element 인 경우 .gangan-cell 수집)
  const domByCellIndex = new Map<number, Element>();
  if (
    containerElement &&
    'querySelectorAll' in containerElement &&
    typeof containerElement.querySelectorAll === 'function'
  ) {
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

  const hasValidContainer =
    containerRect !== null && containerRect.width > 0 && containerRect.height > 0;

  const positioned: PositionedCellItem[] = cellsData.map((cell, idx) => {
    const domEl = domByCellIndex.get(idx) ?? null;
    const rect = getValidRect(domEl) ?? cell.rect ?? null;

    let relX = idx;
    let relY = 0;
    let relHeight = 1 / Math.max(1, estimatedRows);

    if (rect) {
      const baseLeft = hasValidContainer ? containerRect.left : 0;
      const baseTop = hasValidContainer ? containerRect.top : 0;
      const baseWidth = hasValidContainer ? containerRect.width : 1000;
      const baseHeight = hasValidContainer ? containerRect.height : 1000;

      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      relX = (centerX - baseLeft) / Math.max(1, baseWidth);
      relY = (centerY - baseTop) / Math.max(1, baseHeight);
      relHeight = rect.height / Math.max(1, baseHeight);
    }

    return {
      cellIndex: idx,
      cellId: cell.id ?? `cell-${idx}`,
      cell,
      domEl,
      relX,
      relY,
      relHeight,
    };
  });

  const hasCoordinateData = positioned.some(
    (item) => getValidRect(item.domEl) !== null || Boolean(item.cell.rect),
  );

  let orderedItems: Array<PositionedCellItem & { rowIndex: number }>;

  if (mode === 'visualRowMajor' && hasCoordinateData) {
    const rowHeightEstimate =
      median(positioned.map((p) => p.relHeight).filter((h) => h > 0)) ||
      1 / Math.max(1, estimatedRows);
    const threshold = Math.max(0.005, rowHeightEstimate * rowThresholdRatio);
    const rows = clusterByY(positioned, threshold);

    orderedItems = [];
    rows.forEach((row, rIdx) => {
      for (const item of row.cells) {
        orderedItems.push({ ...item, rowIndex: rIdx });
      }
    });
  } else {
    orderedItems = positioned.map((item) => ({
      ...item,
      rowIndex: 0,
    }));
  }

  const msPerBeat = 60000 / Math.max(20, bpm);
  let cursorMs = 0;

  const sequence: PlaybackSequenceStep[] = orderedItems.map((item, seqIndex) => {
    const durationBeats = item.cell.duration > 0 ? item.cell.duration : 1;
    const durationMs = Math.round(durationBeats * msPerBeat);
    const startTimeMs = Math.round(cursorMs);
    cursorMs += durationMs;

    const notes = normalizeCellNotes(
      item.cell,
      item.domEl,
      subdivisionPolicy,
    );

    return {
      seqIndex,
      cellIndex: item.cellIndex,
      cellId: item.cellId,
      relX: Number(item.relX.toFixed(4)),
      relY: Number(item.relY.toFixed(4)),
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
