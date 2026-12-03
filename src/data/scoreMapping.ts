export interface ScoreSequenceCoordinate {
  order: number;
  col: number;
  row: number;
}

/**
 * 0-based (col, row) 격자에서 우측 끝 열(maxCol)부터 좌측 끝 열(0) 방향으로,
 * 각 열 내부는 상단(0)부터 하단(rows - 1)까지 읽는 1-based playOrder 매핑을 생성합니다.
 */
function buildRightToLeftSequence(
  colCount: number,
  rowCount: number,
): ScoreSequenceCoordinate[] {
  const result: ScoreSequenceCoordinate[] = [];
  let order = 1;
  for (let col = colCount - 1; col >= 0; col -= 1) {
    for (let row = 0; row < rowCount; row += 1) {
      result.push({ order, col, row });
      order += 1;
    }
  }
  return result;
}

const FOUR_BY_TWELVE_RTL = buildRightToLeftSequence(4, 12);
const SIX_BY_TWELVE_RTL = buildRightToLeftSequence(6, 12);
const SEVEN_BY_TWELVE_RTL = buildRightToLeftSequence(7, 12);

/**
 * 정간보 전통 읽기 순서(가장 우측 열 위->아래, 이후 왼쪽 열로 이동)에 맞춘 곡별 수동 재생 시퀀스 매핑.
 * - 우측 끝 열이 가장 큰 col 인덱스, 좌측 끝 열이 col: 0 입니다.
 */
export const scorePlaySequence: Record<string, ScoreSequenceCoordinate[]> = {
  // 1. 새야새야 & 너영나영 & 아리랑 (4열 x 12행 = 48칸: Col 3 -> Col 2 -> Col 1 -> Col 0)
  새야새야: FOUR_BY_TWELVE_RTL,
  너영나영: FOUR_BY_TWELVE_RTL,
  아리랑: FOUR_BY_TWELVE_RTL,

  // 2. 도라지타령 (교과서 6열 x 12행 = 72칸 또는 7열 x 12행 = 84칸 지원)
  도라지타령: SIX_BY_TWELVE_RTL,
  도라지타령_84: SEVEN_BY_TWELVE_RTL,
};

const SCORE_KEY_ALIASES: Record<string, keyof typeof scorePlaySequence> = {
  'saeya-saeya': '새야새야',
  '새야 새야 파랑새야': '새야새야',
  새야새야: '새야새야',
  'neoyeong-nayeong': '너영나영',
  너영나영: '너영나영',
  arirang: '아리랑',
  아리랑: '아리랑',
  doraji: '도라지타령',
  도라지타령: '도라지타령',
};

/**
 * 곡 ID 또는 제목에 대응하는 수동 playSequence 매핑을 반환합니다.
 * 셀 수(예: 84칸 도라지타령)가 확장된 경우 7열 매핑을 자동 선택합니다.
 */
export function getOverridePlaySequence(
  scoreId?: string,
  scoreTitle?: string,
  cellCount?: number,
): ScoreSequenceCoordinate[] | null {
  const idKey = scoreId ? SCORE_KEY_ALIASES[scoreId.trim()] : undefined;
  const titleKey = scoreTitle ? SCORE_KEY_ALIASES[scoreTitle.trim()] : undefined;
  const matchedKey = idKey ?? titleKey;
  if (!matchedKey) return null;

  if (matchedKey === '도라지타령' && (cellCount ?? 0) > 72) {
    return scorePlaySequence['도라지타령_84'];
  }
  return scorePlaySequence[matchedKey] ?? null;
}
