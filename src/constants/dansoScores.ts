import rawSampleScores from '../data/sampleScores.json';
import type { DansoScoreYulmyeong } from '../types/danso';

export type JeongganToken = DansoScoreYulmyeong | '-' | '△';

export interface JeongganCell {
  /** 해당 칸의 대표 연주 율명 (빈 붙임표·쉼표 칸은 null) */
  note: DansoScoreYulmyeong | null;
  /** 한 칸 안에 위아래로 들어가는 율명/붙임(-)/쉼표(△) 목록 */
  tokens?: JeongganToken[];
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
  /** 가로 한 단에 오른쪽->왼쪽으로 배치되는 열 수 (예: 4 또는 6) */
  columnsPerRow?: number;
  description: string;
  cells: JeongganCell[];
}

export const DANSO_SAMPLE_SCORES: DansoScore[] =
  rawSampleScores as DansoScore[];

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
