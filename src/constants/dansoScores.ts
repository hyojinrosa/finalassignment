import rawSampleScores from '../data/sampleScores.json';
import { getDansoFrequencyHz } from './dansoNotes';
import type { DansoScoreYulmyeong } from '../types/danso';

export type JeongganToken = DansoScoreYulmyeong | '-' | '△';

export interface CellRectMetadata {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface CellNoteInput {
  pitch: DansoScoreYulmyeong | null;
  durationUnits?: number;
  tie?: boolean;
  subIndex?: number;
  simultaneous?: boolean;
  isRest?: boolean;
}

export interface JeongganCell {
  /** 선택적 고유 셀 식별자 */
  id?: string;
  /** 데이터 기반 2차원 격자 행 인덱스 (0-based) */
  row?: number;
  /** 데이터 기반 2차원 격자 열 인덱스 (0-based, 왼쪽->오른쪽) */
  col?: number;
  /** true이면 빈 칸으로 간주하여 재생 시퀀스에서 제외 */
  empty?: boolean;
  /** 해당 칸의 대표 연주 율명 (빈 붙임표·쉼표 칸은 null) */
  note: DansoScoreYulmyeong | null;
  /** 한 칸 안에 위아래로 들어가는 율명/붙임(-)/쉼표(△) 목록 */
  tokens?: JeongganToken[];
  /** 확장 음표 목록 (분할음·동시음·붙임표 메타데이터) */
  notes?: CellNoteInput[];
  /** true이면 칸 내 여러 음을 화음처럼 동시 발음 */
  simultaneous?: boolean;
  /** 테스트·헤드리스 계산용 상대 좌표 메타데이터 */
  rect?: CellRectMetadata;
  /** 정간 칸 성격: 'note'(연주 음), 'hold'(앞 음 이어 불기 -), 'rest'(△ 쉼표) */
  kind?: 'note' | 'hold' | 'rest';
  /** 박자 길이 (정간 1칸 = 1박) */
  duration: number;
  /** 가사 힌트 */
  label?: string;
}

export interface DansoScore {
  id: string;
  title: string;
  jangdan: string;
  beatsPerMeasure: number;
  bpm: number;
  /** 세로 한 줄(열)에 들어가는 정간 칸 수 (예: 새야새야 6, 아리랑 12, 도라지·너영나영 3) */
  columnRows?: number;
  /** 가로 한 단에 배치되는 열 수 (예: 4, 6, 8) */
  columnsPerRow?: number;
  /** 'column-rtl': 전통 세로열 우->좌 / 'grid-ltr': 나만의 악보 행 우선 좌->우 격자 */
  layoutMode?: 'column-rtl' | 'grid-ltr';
  /** 사용자 창작/가져오기 악보 여부 */
  isCustom?: boolean;
  updatedAt?: number;
  description: string;
  cells: JeongganCell[];
}

export const DANSO_SAMPLE_SCORES: DansoScore[] =
  rawSampleScores as DansoScore[];

export interface ScheduledSubNoteEvent {
  note: DansoScoreYulmyeong;
  frequencyHz: number;
  /** 칸 시작 대비 오프셋(초) */
  offsetSec: number;
  /** 붙임표(-) 연장이 반영된 실제 재생 길이(초) */
  durationSec: number;
  /** 시각적 하이라이트용 토큰 인덱스 */
  tokenIndex: number;
  /** 붙임표(-)로 연장된 총 토큰 범위(끝 인덱스, inclusive) */
  endTokenIndex: number;
}

export function getCellTokens(cell: JeongganCell): JeongganToken[] {
  if (cell.tokens && cell.tokens.length > 0) {
    return cell.tokens;
  }
  if (cell.note) {
    return [cell.note];
  }
  return cell.kind === 'rest' ? ['△'] : ['-'];
}

/**
 * 한 정간 칸 내부의 분할된 율명·붙임표(-)·쉼표(△)를 박자(cellDurationSec)에 맞춰 N등분 스케줄로 변환합니다.
 * - 음이 1개면 1박 전체 길이로 재생
 * - 음이 N개면 cellDurationSec / N 간격으로 순차 스케줄링
 * - 뒤에 붙임표(-)가 이어지면 앞 음의 durationSec을 연장
 */
export function buildCellSubEvents(
  cell: JeongganCell,
  cellDurationSec: number,
  isYeokchwi = false,
): ScheduledSubNoteEvent[] {
  const tokens = getCellTokens(cell);
  const count = tokens.length;
  if (count === 0) return [];

  const slotSec = cellDurationSec / count;
  const events: ScheduledSubNoteEvent[] = [];

  let i = 0;
  while (i < count) {
    const token = tokens[i];
    if (token === '-' || token === '△') {
      i += 1;
      continue;
    }

    // 뒤에 연속된 붙임표('-')가 있으면 앞 음의 길이를 연장
    let endIdx = i;
    while (endIdx + 1 < count && tokens[endIdx + 1] === '-') {
      endIdx += 1;
    }

    const spanSlots = endIdx - i + 1;
    events.push({
      note: token,
      frequencyHz: getDansoFrequencyHz(token, isYeokchwi),
      offsetSec: i * slotSec,
      durationSec: spanSlots * slotSec,
      tokenIndex: i,
      endTokenIndex: endIdx,
    });

    i = endIdx + 1;
  }

  return events;
}

/**
 * 현재 인덱스 이후 연주 가능한(쉼표·빈 붙임 칸이 아닌) 다음 정간 칸 인덱스를 반환합니다.
 */
export function findNextPlayableIndex(
  cells: JeongganCell[],
  afterIndex: number,
): number {
  for (let i = afterIndex + 1; i < cells.length; i += 1) {
    if (cells[i].note !== null) {
      return i;
    }
  }
  return -1;
}
