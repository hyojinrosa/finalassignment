import type {
  DansoNote,
  DansoScoreYulmyeong,
  DansoYulmyeong,
  HoleStates,
} from '../types/danso';

export const DANSO_HOLE_LABELS = [
  '제1공 (뒤 · 왼손 엄지)',
  '제2공 (앞 · 왼손 검지)',
  '제3공 (앞 · 왼손 중지)',
  '제4공 (앞 · 오른손 중지)',
  '제5공 (앞 · 아래 구멍)',
] as const;

/**
 * 초등학교·산조 단소 표준 기본 5음 하드코딩 매핑:
 * - 중(仲): Ab4 (415.30 Hz) / 청중(氵仲·역취) Ab5 (830.60 Hz)
 * - 임(林): Bb4 (466.16 Hz) / 청임(氵林·역취) Bb5 (932.32 Hz)
 * - 무(無): Db5 (554.37 Hz) / 청무(氵無·역취) Db6 (1108.74 Hz)
 * - 황(潢): Eb5 (622.25 Hz) / 청황(氵潢·역취) Eb6 (1244.50 Hz)
 * - 태(汰): F5  (698.46 Hz) / 청태(氵汰·역취) F6  (1396.92 Hz)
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

export function isCheongseongYulmyeong(
  yulmyeong: DansoScoreYulmyeong,
): boolean {
  return yulmyeong.startsWith('청');
}

export function getBaseYulmyeong(
  yulmyeong: DansoScoreYulmyeong,
): DansoYulmyeong {
  return (
    isCheongseongYulmyeong(yulmyeong) ? yulmyeong.slice(1) : yulmyeong
  ) as DansoYulmyeong;
}

export function getDansoFrequencyHz(
  yulmyeong: DansoScoreYulmyeong,
  isYeokchwi = false,
): number {
  const baseId = getBaseYulmyeong(yulmyeong);
  const highOctave = isCheongseongYulmyeong(yulmyeong) || isYeokchwi;
  const base = DANSO_EXACT_PITCHES[baseId].baseHz;
  // 청성 또는 역취: 정확히 1옥타브(12반음, 2배 주파수) 상승
  return highOctave ? Number((base * Math.pow(2, 12 / 12)).toFixed(2)) : base;
}

export function getDansoWesternLabel(
  yulmyeong: DansoScoreYulmyeong,
  isYeokchwi = false,
): string {
  const baseId = getBaseYulmyeong(yulmyeong);
  const highOctave = isCheongseongYulmyeong(yulmyeong) || isYeokchwi;
  return highOctave
    ? DANSO_EXACT_PITCHES[baseId].yeokNote
    : DANSO_EXACT_PITCHES[baseId].pyeongNote;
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
    description:
      '제1공부터 제4공까지 모두 막고 부드럽게 부는 가장 낮은 기본음(A♭4 · 솔#)입니다.',
  },
  {
    id: '임',
    hanja: '林',
    koreanName: '임종',
    westernNote: DANSO_EXACT_PITCHES['임'].pyeongNote,
    solfege: '라#',
    frequencyHz: DANSO_EXACT_PITCHES['임'].baseHz,
    holes: [true, true, true, false, false],
    description:
      '제4공(오른손 중지)만 열고 제1·2·3공을 막아 B♭4(라#)음을 냅니다.',
  },
  {
    id: '무',
    hanja: '無',
    koreanName: '무역',
    westernNote: DANSO_EXACT_PITCHES['무'].pyeongNote,
    solfege: '도#',
    frequencyHz: DANSO_EXACT_PITCHES['무'].baseHz,
    holes: [true, true, false, false, false],
    description:
      '제1공(왼손 엄지)과 제2공(왼손 검지)만 막고 D♭5(도#)음을 냅니다.',
  },
  {
    id: '황',
    hanja: '潢',
    koreanName: '황종',
    westernNote: DANSO_EXACT_PITCHES['황'].pyeongNote,
    solfege: '레#',
    frequencyHz: DANSO_EXACT_PITCHES['황'].baseHz,
    holes: [true, false, false, false, false],
    description:
      '뒤쪽 제1공(왼손 엄지)만 막고 앞 구멍을 모두 열어 E♭5(레#)음을 냅니다.',
  },
  {
    id: '태',
    hanja: '汰',
    koreanName: '태주',
    westernNote: DANSO_EXACT_PITCHES['태'].pyeongNote,
    solfege: '파',
    frequencyHz: DANSO_EXACT_PITCHES['태'].baseHz,
    holes: [false, false, false, false, false],
    description:
      '모든 지공을 연 상태에서 안정적으로 파지해 F5(파)음을 냅니다.',
  },
];

export const DANSO_NOTE_MAP: Record<DansoYulmyeong, DansoNote> =
  Object.fromEntries(DANSO_NOTES.map((note) => [note.id, note])) as Record<
    DansoYulmyeong,
    DansoNote
  >;

export interface ScoreNoteMeta {
  id: DansoScoreYulmyeong;
  baseId: DansoYulmyeong;
  isCheongseong: boolean;
  hanja: string;
  koreanName: string;
  westernNote: string;
  solfege: string;
  frequencyHz: number;
  holes: HoleStates;
  breathTip: string;
}

/**
 * 기본 율명(중·임·무·황·태)과 청성(청중·청임·청무·청황·청태)의 메타 정보를 반환합니다.
 */
export function getScoreNoteMeta(
  yulmyeong: DansoScoreYulmyeong,
): ScoreNoteMeta {
  const baseId = getBaseYulmyeong(yulmyeong);
  const baseNote = DANSO_NOTE_MAP[baseId];
  const isCheongseong = isCheongseongYulmyeong(yulmyeong);

  return {
    id: yulmyeong,
    baseId,
    isCheongseong,
    hanja: baseNote.hanja,
    koreanName: isCheongseong ? `청${baseNote.koreanName}` : baseNote.koreanName,
    westernNote: getDansoWesternLabel(yulmyeong),
    solfege: baseNote.solfege,
    frequencyHz: getDansoFrequencyHz(yulmyeong),
    holes: baseNote.holes,
    breathTip: isCheongseong
      ? '청성(氵·높은음): 운지는 같고 입김을 가늘고 세게 부세요!'
      : '평취(기본음): 입김을 편안하고 고르게 부세요.',
  };
}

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

/**
 * 전환기 과도기 상태(손가락 이동 중 중간 조합 또는 5공 지지)에서
 * 불필요한 오음 발생을 막고 가장 의도된 국악 율명(중·임·무·황·태)을 추론합니다.
 */
export function inferIntendedNoteFromHoles(
  holes: HoleStates,
  lastValidNote: DansoNote | null = null,
): { note: DansoNote | null; isExact: boolean } {
  const exact = matchNoteByHoles(holes);
  if (exact) {
    return { note: exact, isExact: true };
  }

  // 제5공(맨 아래 구멍)을 받침으로 막은 채 1~4공을 짚은 경우 정규 5음으로 보정
  const normalizedWithoutHole5: HoleStates = [
    holes[0],
    holes[1],
    holes[2],
    holes[3],
    false,
  ];
  const matchedIgnoreHole5 = matchNoteByHoles(normalizedWithoutHole5);
  if (matchedIgnoreHole5) {
    return { note: matchedIgnoreHole5, isExact: false };
  }

  // 1공~4공 차이(해밍 거리)가 1개 이하로 유일하게 가까우면 해당 율명 추론, 모호하면 직전 안정 음 유지
  let bestNote: DansoNote | null = null;
  let bestDist = Infinity;
  let tieCount = 0;

  for (const candidate of DANSO_NOTES) {
    let dist = 0;
    for (let i = 0; i < 4; i += 1) {
      if (candidate.holes[i] !== holes[i]) dist += 1;
    }
    if (dist < bestDist) {
      bestDist = dist;
      bestNote = candidate;
      tieCount = 1;
    } else if (dist === bestDist) {
      tieCount += 1;
    }
  }

  if (bestDist <= 1 && tieCount === 1 && bestNote) {
    return { note: bestNote, isExact: false };
  }

  return { note: lastValidNote, isExact: false };
}
