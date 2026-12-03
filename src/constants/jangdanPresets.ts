export type JangdanId =
  | 'semachi'
  | 'jajinmori'
  | 'hwimori'
  | 'gutgeori-cheonan'
  | 'jungmori'
  | 'jungjungmori'
  | 'gutgeori';

export type RhythmGameMode = 'folk-song' | 'beat-only';

export type FolkSongId =
  | 'miryang-arirang'
  | 'gunbam-taryeong'
  | 'heung-taryeong'
  | 'cheonan-samgeori';

export interface FolkSongMapping {
  id: FolkSongId;
  title: string;
  subtitle: string;
  /** 곡별 유튜브 오디오 스트리밍 URL */
  youtubeUrl?: string;
  /** 추출된 YouTube Video ID */
  youtubeVideoId?: string;
  /** 외부 정적 BGM URL (폴백용) */
  bgmUrl?: string;
}

export function extractYouTubeVideoId(url?: string): string | null {
  if (!url) return null;
  const match = url.match(
    /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([A-Za-z0-9_-]{6,})/,
  );
  return match?.[1] ?? null;
}

export type JangguStroke = '덩' | '쿵' | '따' | null;

export interface JangdanStep {
  stroke: JangguStroke;
  /** 화면에 표시할 전통 구음 (예: 기덕, 더러러러 등; 미지정 시 stroke 표시) */
  gueum?: string;
  /** 강약: strong(덩 합장단), medium(쿵), light(따/채편) */
  intensity: 'strong' | 'medium' | 'light' | null;
}

export interface JangdanGroup {
  /** 묶음 이름 (예: 첫 번째 박, 두 번째 박 ...) */
  groupLabel: string;
  steps: JangdanStep[];
}

export interface JangdanPreset {
  id: JangdanId;
  name: string;
  meter: string;
  tempoLabel: string;
  defaultBpm: number;
  minBpm: number;
  maxBpm: number;
  subdivisionsPerBeat: number;
  description: string;
  /** 대표 민요 BGM 매핑 (중모리/중중모리 등 리듬 집중 연습용은 null) */
  folkSong: FolkSongMapping | null;
  /** 장단을 박자 묶음 단위로 구조화 */
  groups: JangdanGroup[];
  /** 전체 스텝을 1차원 배열로 펼친 패턴 */
  pattern: JangdanStep[];
}

function createPreset(
  config: Omit<JangdanPreset, 'pattern'>,
): JangdanPreset {
  return {
    ...config,
    pattern: config.groups.flatMap((group) => group.steps),
  };
}

export const JANGDAN_PRESETS: JangdanPreset[] = [
  createPreset({
    id: 'semachi',
    name: '세마치',
    meter: '9/8박자 (3박 × 3묶음)',
    tempoLabel: '경쾌한 3소박 3박',
    defaultBpm: 96,
    minBpm: 66,
    maxBpm: 132,
    subdivisionsPerBeat: 3,
    description: '9박을 3박씩 3묶음으로 연주하는 경쾌한 장단입니다.',
    folkSong: {
      id: 'miryang-arirang',
      title: '밀양 아리랑',
      subtitle: '세마치 장단에 맞춰 부르는 경쾌한 경상도 민요',
      youtubeUrl: 'https://youtu.be/STYxBjgVFgA?si=FteMMIz29WFdW87A',
      youtubeVideoId: 'STYxBjgVFgA',
    },
    groups: [
      {
        groupLabel: '첫 번째 박 (1~3)',
        steps: [
          { stroke: '덩', intensity: 'strong' },
          { stroke: null, intensity: null },
          { stroke: null, intensity: null },
        ],
      },
      {
        groupLabel: '두 번째 박 (4~6)',
        steps: [
          { stroke: '덩', intensity: 'strong' },
          { stroke: null, intensity: null },
          { stroke: '따', intensity: 'light' },
        ],
      },
      {
        groupLabel: '세 번째 박 (7~9)',
        steps: [
          { stroke: '쿵', intensity: 'medium' },
          { stroke: '따', intensity: 'light' },
          { stroke: null, intensity: null },
        ],
      },
    ],
  }),
  createPreset({
    id: 'jajinmori',
    name: '자진모리',
    meter: '12/8박자 (3박 × 4묶음)',
    tempoLabel: '흥겹고 빠른 템포',
    defaultBpm: 112,
    minBpm: 80,
    maxBpm: 148,
    subdivisionsPerBeat: 3,
    description: '12박을 3박씩 4묶음으로 나누어 흥겹게 몰아치는 장단입니다.',
    folkSong: {
      id: 'gunbam-taryeong',
      title: '군밤 타령',
      subtitle: '자진모리 장단과 어우러지는 신나는 경기 민요',
      youtubeUrl: 'https://youtu.be/3zbAfCrOG8Y?si=C4rlTwB7ioy58J8k',
      youtubeVideoId: '3zbAfCrOG8Y',
    },
    groups: [
      {
        groupLabel: '첫 번째 박 (1~3)',
        steps: [
          { stroke: '덩', intensity: 'strong' },
          { stroke: null, intensity: null },
          { stroke: null, intensity: null },
        ],
      },
      {
        groupLabel: '두 번째 박 (4~6)',
        steps: [
          { stroke: '쿵', intensity: 'medium' },
          { stroke: null, intensity: null },
          { stroke: '따', intensity: 'light' },
        ],
      },
      {
        groupLabel: '세 번째 박 (7~9)',
        steps: [
          { stroke: '쿵', intensity: 'medium' },
          { stroke: null, intensity: null },
          { stroke: null, intensity: null },
        ],
      },
      {
        groupLabel: '네 번째 박 (10~12)',
        steps: [
          { stroke: '쿵', intensity: 'medium' },
          { stroke: null, intensity: null },
          { stroke: '따', intensity: 'light' },
        ],
      },
    ],
  }),
  createPreset({
    id: 'hwimori',
    name: '휘모리',
    meter: '4/4박자 (2박 × 4묶음)',
    tempoLabel: '가장 빠른 몰아치기',
    defaultBpm: 128,
    minBpm: 96,
    maxBpm: 164,
    subdivisionsPerBeat: 2,
    description: '흥을 최고조로 끌어올리며 매우 빠르게 몰아치는 휘모리 장단입니다.',
    folkSong: {
      id: 'heung-taryeong',
      title: '흥타령',
      subtitle: '빠른 휘모리 장단에 실어 부르는 신명나는 민요',
      youtubeUrl: 'https://youtu.be/gJhwxhDFcs0?si=jrlzD3uDfzleYs5r',
      youtubeVideoId: 'gJhwxhDFcs0',
    },
    groups: [
      {
        groupLabel: '첫 번째 박 (1~2)',
        steps: [
          { stroke: '덩', intensity: 'strong' },
          { stroke: '따', intensity: 'light' },
        ],
      },
      {
        groupLabel: '두 번째 박 (3~4)',
        steps: [
          { stroke: '쿵', intensity: 'medium' },
          { stroke: '따', intensity: 'light' },
        ],
      },
      {
        groupLabel: '세 번째 박 (5~6)',
        steps: [
          { stroke: '덩', intensity: 'strong' },
          { stroke: null, intensity: null },
        ],
      },
      {
        groupLabel: '네 번째 박 (7~8)',
        steps: [
          { stroke: '쿵', intensity: 'medium' },
          { stroke: '따', intensity: 'light' },
        ],
      },
    ],
  }),
  createPreset({
    id: 'gutgeori-cheonan',
    name: '굿거리 장단',
    meter: '12/8박자 (3박 × 4묶음)',
    tempoLabel: '어깨춤이 절로 나는 흥겨운 템포',
    defaultBpm: 76,
    minBpm: 54,
    maxBpm: 112,
    subdivisionsPerBeat: 3,
    description:
      '덩 기덕 쿵 더러러러 쿵 기덕 쿵 더러러러 기본 패턴에 맞춰 연주하는 굿거리 장단입니다.',
    folkSong: {
      id: 'cheonan-samgeori',
      title: '천안삼거리',
      subtitle: '굿거리 장단 - 천안삼거리 (흥겨운 경기 민요)',
      youtubeUrl: 'https://youtu.be/LLRIYCSLeCc?si=1eqasJd1usptJkI5',
      youtubeVideoId: 'LLRIYCSLeCc',
    },
    groups: [
      {
        groupLabel: '첫 번째 박 (덩 · 기덕)',
        steps: [
          { stroke: '덩', gueum: '덩', intensity: 'strong' },
          { stroke: null, intensity: null },
          { stroke: '따', gueum: '기덕', intensity: 'light' },
        ],
      },
      {
        groupLabel: '두 번째 박 (쿵 · 더러러러)',
        steps: [
          { stroke: '쿵', gueum: '쿵', intensity: 'medium' },
          { stroke: null, intensity: null },
          { stroke: '따', gueum: '더러러러', intensity: 'light' },
        ],
      },
      {
        groupLabel: '세 번째 박 (쿵 · 기덕)',
        steps: [
          { stroke: '쿵', gueum: '쿵', intensity: 'medium' },
          { stroke: null, intensity: null },
          { stroke: '따', gueum: '기덕', intensity: 'light' },
        ],
      },
      {
        groupLabel: '네 번째 박 (쿵 · 더러러러)',
        steps: [
          { stroke: '쿵', gueum: '쿵', intensity: 'medium' },
          { stroke: null, intensity: null },
          { stroke: '따', gueum: '더러러러', intensity: 'light' },
        ],
      },
    ],
  }),
  createPreset({
    id: 'jungmori',
    name: '중모리',
    meter: '12/4박자 (3박 × 4묶음)',
    tempoLabel: '보통 속도 · 리듬 집중',
    defaultBpm: 74,
    minBpm: 50,
    maxBpm: 110,
    subdivisionsPerBeat: 1,
    description: '특정 반주곡 없이 장구·꽹과리 기본 비트만 반복하며 박자 감각을 다집니다.',
    folkSong: null,
    groups: [
      {
        groupLabel: '첫 번째 박 (1~3)',
        steps: [
          { stroke: '덩', intensity: 'strong' },
          { stroke: null, intensity: null },
          { stroke: '쿵', intensity: 'medium' },
        ],
      },
      {
        groupLabel: '두 번째 박 (4~6)',
        steps: [
          { stroke: '쿵', intensity: 'medium' },
          { stroke: '따', intensity: 'light' },
          { stroke: null, intensity: null },
        ],
      },
      {
        groupLabel: '세 번째 박 (7~9)',
        steps: [
          { stroke: '쿵', intensity: 'medium' },
          { stroke: '쿵', intensity: 'medium' },
          { stroke: '따', intensity: 'light' },
        ],
      },
      {
        groupLabel: '네 번째 박 (10~12)',
        steps: [
          { stroke: '덩', intensity: 'strong' },
          { stroke: '따', intensity: 'light' },
          { stroke: '쿵', intensity: 'medium' },
        ],
      },
    ],
  }),
  createPreset({
    id: 'jungjungmori',
    name: '중중모리',
    meter: '12/8박자 (3박 × 4묶음)',
    tempoLabel: '중간 속도 · 리듬 집중',
    defaultBpm: 92,
    minBpm: 60,
    maxBpm: 130,
    subdivisionsPerBeat: 3,
    description: '장구·꽹과리 기본 비트만으로 중중모리 12박 구조를 집중 연습합니다.',
    folkSong: null,
    groups: [
      {
        groupLabel: '첫 번째 박 (1~3)',
        steps: [
          { stroke: '덩', intensity: 'strong' },
          { stroke: null, intensity: null },
          { stroke: null, intensity: null },
        ],
      },
      {
        groupLabel: '두 번째 박 (4~6)',
        steps: [
          { stroke: '쿵', intensity: 'medium' },
          { stroke: null, intensity: null },
          { stroke: '따', intensity: 'light' },
        ],
      },
      {
        groupLabel: '세 번째 박 (7~9)',
        steps: [
          { stroke: '덩', intensity: 'strong' },
          { stroke: null, intensity: null },
          { stroke: '따', intensity: 'light' },
        ],
      },
      {
        groupLabel: '네 번째 박 (10~12)',
        steps: [
          { stroke: '쿵', intensity: 'medium' },
          { stroke: '따', intensity: 'light' },
          { stroke: null, intensity: null },
        ],
      },
    ],
  }),
  createPreset({
    id: 'gutgeori',
    name: '굿거리',
    meter: '12/8박자 (3박 × 4묶음)',
    tempoLabel: '어깨춤 템포 · 리듬 집중',
    defaultBpm: 78,
    minBpm: 54,
    maxBpm: 112,
    subdivisionsPerBeat: 3,
    description: '어깨춤이 절로 나는 12/8박자의 흥겹고 둥글둥글한 리듬 집중 장단입니다.',
    folkSong: null,
    groups: [
      {
        groupLabel: '첫 번째 박 (1~3)',
        steps: [
          { stroke: '덩', intensity: 'strong' },
          { stroke: null, intensity: null },
          { stroke: '쿵', intensity: 'medium' },
        ],
      },
      {
        groupLabel: '두 번째 박 (4~6)',
        steps: [
          { stroke: '따', intensity: 'light' },
          { stroke: null, intensity: null },
          { stroke: '쿵', intensity: 'medium' },
        ],
      },
      {
        groupLabel: '세 번째 박 (7~9)',
        steps: [
          { stroke: '덩', intensity: 'strong' },
          { stroke: null, intensity: null },
          { stroke: '따', intensity: 'light' },
        ],
      },
      {
        groupLabel: '네 번째 박 (10~12)',
        steps: [
          { stroke: '쿵', intensity: 'medium' },
          { stroke: null, intensity: null },
          { stroke: null, intensity: null },
        ],
      },
    ],
  }),
];
