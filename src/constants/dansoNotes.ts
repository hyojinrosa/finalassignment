import type { DansoNote, DansoYulmyeong, HoleStates } from '../types/danso';

export const DANSO_HOLE_LABELS = [
  '제1공 (뒤 · 왼손 엄지)',
  '제2공 (앞 · 왼손 검지)',
  '제3공 (앞 · 왼손 중지)',
  '제4공 (앞 · 오른손 중지)',
  '제5공 (앞 · 아래 구멍)',
] as const;

/**
 * 초등학교·산조 단소 표준 기본 5음 하드코딩 매핑:
 * - 중(仲): Ab4 (415.30 Hz) / 역취 Ab5 (830.60 Hz)
 * - 임(林): Bb4 (466.16 Hz) / 역취 Bb5 (932.32 Hz)
 * - 무(無): Db5 (554.37 Hz) / 역취 Db6 (1108.74 Hz)
 * - 황(潢): Eb5 (622.25 Hz) / 역취 Eb6 (1244.50 Hz)
 * - 태(汰): F5  (698.46 Hz) / 역취 F6  (1396.92 Hz)
 */
export const DANSO_EXACT_PITCHES: Record<
  DansoYulmyeong,
  { pyeongNote: string; yeokNote: string; baseHz: number }
> = {
  중: { pyeongNote: 'A♭4', yeokNote: 'A♭5', baseHz: 415.3 },
  임: { pyeongNote: 'B♭4', yeokNote: 'B♭5', baseHz: 466.16 },
  무: { pyeongNote: 'D♭5', yeokNote: 'D♭6', baseHz: 554.37 },
  황: { pyeongNote: 'E♭5', yeokNote: 'E♭6', baseHz: 622.25 },
  태: { pyeongNote: 'F5', yeokNote: 'F6', baseHz: 698.46 },
};

export function getDansoFrequencyHz(
  yulmyeong: DansoYulmyeong,
  isYeokchwi = false,
): number {
  const base = DANSO_EXACT_PITCHES[yulmyeong].baseHz;
  // 역취: 정확히 1옥타브(12반음, 2배 주파수) 상승
  return isYeokchwi ? Number((base * Math.pow(2, 12 / 12)).toFixed(2)) : base;
}

export function getDansoWesternLabel(
  yulmyeong: DansoYulmyeong,
  isYeokchwi = false,
): string {
  return isYeokchwi
    ? DANSO_EXACT_PITCHES[yulmyeong].yeokNote
    : DANSO_EXACT_PITCHES[yulmyeong].pyeongNote;
}

export const DANSO_NOTES: DansoNote[] = [
  {
    id: '중',
    hanja: '仲',
    koreanName: '중려',
    westernNote: DANSO_EXACT_PITCHES['중'].pyeongNote,
    solfege: '솔#',
    frequencyHz: DANSO_EXACT_PITCHES['중'].baseHz,
    holes: [true, true, true, true, false],
    description: '제1공부터 제4공까지 모두 막고 부드럽게 부는 가장 낮은 기본음(A♭4 · 솔#)입니다.',
  },
  {
    id: '임',
    hanja: '林',
    koreanName: '임종',
    westernNote: DANSO_EXACT_PITCHES['임'].pyeongNote,
    solfege: '라#',
    frequencyHz: DANSO_EXACT_PITCHES['임'].baseHz,
    holes: [true, true, true, false, false],
    description: '제4공(오른손 중지)만 열고 제1·2·3공을 막아 B♭4(라#)음을 냅니다.',
  },
  {
    id: '무',
    hanja: '無',
    koreanName: '무역',
    westernNote: DANSO_EXACT_PITCHES['무'].pyeongNote,
    solfege: '도#',
    frequencyHz: DANSO_EXACT_PITCHES['무'].baseHz,
    holes: [true, true, false, false, false],
    description: '제1공(왼손 엄지)과 제2공(왼손 검지)만 막고 D♭5(도#)음을 냅니다.',
  },
  {
    id: '황',
    hanja: '潢',
    koreanName: '황종',
    westernNote: DANSO_EXACT_PITCHES['황'].pyeongNote,
    solfege: '레#',
    frequencyHz: DANSO_EXACT_PITCHES['황'].baseHz,
    holes: [true, false, false, false, false],
    description: '뒤쪽 제1공(왼손 엄지)만 막고 앞 구멍을 모두 열어 E♭5(레#)음을 냅니다.',
  },
  {
    id: '태',
    hanja: '汰',
    koreanName: '태주',
    westernNote: DANSO_EXACT_PITCHES['태'].pyeongNote,
    solfege: '파',
    frequencyHz: DANSO_EXACT_PITCHES['태'].baseHz,
    holes: [false, false, false, false, false],
    description: '모든 지공을 연 상태에서 안정적으로 파지해 F5(파)음을 냅니다.',
  },
];

export const DANSO_NOTE_MAP: Record<DansoYulmyeong, DansoNote> =
  Object.fromEntries(DANSO_NOTES.map((note) => [note.id, note])) as Record<
    DansoYulmyeong,
    DansoNote
  >;

/**
 * 현재 막힌 지공 상태 배열과 일치하는 단소 율명을 찾습니다.
 */
export function matchNoteByHoles(holes: HoleStates): DansoNote | null {
  return (
    DANSO_NOTES.find((note) =>
      note.holes.every((closed, idx) => closed === holes[idx]),
    ) ?? null
  );
}
