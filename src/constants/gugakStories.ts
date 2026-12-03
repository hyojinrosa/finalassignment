import type { PreviewJangdanKind } from '../utils/samulnoriAudio';

export type LegacyStoryVisualType =
  | 'bamboo-harvest'
  | 'bamboo-carving'
  | 'joseon-court'
  | 'danso-sparkle'
  | 'posture-45'
  | 'lip-embouchure'
  | 'belly-breath'
  | 'pyeong-yeok'
  | 'sejong-create'
  | 'jeong-grid'
  | 'read-order'
  | 'yulmyeong-5';

export type NewStoryVisualType =
  | 'yulmyeong-12'
  | 'yulmyeong-meaning'
  | 'danso-5-notes'
  | 'yulmyeong-octaves'
  | 'jeongganbo-problem'
  | 'jeong-well-grid'
  | 'west-vs-jeongganbo'
  | 'jeongganbo-pride'
  | 'jangdan-what'
  | 'jangdan-semachi'
  | 'jangdan-gutgeori'
  | 'jangdan-jajinmori'
  | 'gugak-3-families'
  | 'wind-instruments'
  | 'string-instruments'
  | 'percussion-instruments'
  | 'arirang-meaning'
  | 'arirang-regions'
  | 'arirang-unesco'
  | 'arirang-danso'
  | 'samul-four-nature'
  | 'samul-sangsoe-janggu'
  | 'samul-buk-jing'
  | 'samul-ensemble';

export type StoryVisualType = LegacyStoryVisualType | NewStoryVisualType;

export interface StoryScene {
  id: string;
  heading: string;
  visualType: StoryVisualType;
  caption: string;
  docentLine: string;
  soundCue?: {
    kind: 'jangdan' | 'samulnori-pair' | 'samulnori-ensemble';
    jangdan?: PreviewJangdanKind;
    label: string;
  };
}

export interface GugakStoryData {
  id: string;
  title: string;
  subtitle: string;
  durationLabel: string;
  tag: string;
  gradientClass: string;
  accentBadgeClass: string;
  docentName: '꼬마 세종대왕' | '단소 요정';
  docentAvatar: '/sejong.png' | '/fairy.png';
  stickerLabel: string;
  xpReward: number;
  scenes: StoryScene[];
}

export const NEW_GUGAK_STORIES: GugakStoryData[] = [
  {
    id: 'origin-of-yulmyeong',
    title: '율명은 어떻게 만들어졌을까?',
    subtitle: '12율명의 비밀과 단소 5음(중·임·무·황·태)',
    durationLabel: '0:28',
    tag: '율명 이야기',
    gradientClass: 'from-indigo-500 via-violet-600 to-purple-700',
    accentBadgeClass: 'bg-indigo-300 text-stone-950',
    docentName: '꼬마 세종대왕',
    docentAvatar: '/sejong.png',
    stickerLabel: '율명 마스터',
    xpReward: 40,
    scenes: [
      {
        id: 'yul-1',
        heading: '하늘과 자연을 담은 12개의 이름',
        visualType: 'yulmyeong-12',
        caption:
          "우리 음악의 음이름 '율명'은 일 년 열두 달처럼 12개의 한자로 이루어져 있어요.",
        docentLine:
          '안녕! 우리 음악의 음이름인 율명은 자연의 열두 달과 우주의 조화를 담아 12가지 이름으로 만들었단다.',
      },
      {
        id: 'yul-2',
        heading: '황종에서 무역까지, 계절이 담긴 뜻',
        visualType: 'yulmyeong-meaning',
        caption:
          '황종(씨앗), 태주(새싹), 중려(성장), 임종(숲), 무역(결실)처럼 계절의 흐름이 담겨 있어요.',
        docentLine:
          '가장 기본인 황종은 황금빛 씨앗, 태주는 봄의 새싹처럼 율명 하나하나마다 아름다운 자연의 뜻이 숨어 있지!',
      },
      {
        id: 'yul-3',
        heading: '왜 단소는 중·임·무·황·태 5음일까?',
        visualType: 'danso-5-notes',
        caption:
          '단소는 다섯 손가락 구멍으로 맑고 서로 잘 어울리는 5음(중·임·무·황·태)을 연주해요.',
        docentLine:
          '단소는 다섯 손가락에 딱 맞춰 중, 임, 무, 황, 태 다섯 음을 주로 연주하는데, 서로 부딪히지 않고 맑게 어울린단다.',
      },
      {
        id: 'yul-4',
        heading: '물방울 무늬로 높아지는 청성과 중청성',
        visualType: 'yulmyeong-octaves',
        caption:
          "한 옥타브 높은 음에는 물수변(氵)을 붙여 '청황(潢)', '청중(氵+仲)'처럼 구분해요.",
        docentLine:
          '악보 한자 왼쪽에 물방울 무늬가 보이면 한 옥타브 높고 맑게 부는 청성이라는 걸 기억해 두렴!',
      },
    ],
  },
  {
    id: 'birth-of-jeongganbo',
    title: '정간보의 탄생 이야기',
    subtitle: '동양 최초의 유량악보, 사각 칸의 마법',
    durationLabel: '0:28',
    tag: '정간보 창제',
    gradientClass: 'from-amber-500 via-orange-600 to-rose-700',
    accentBadgeClass: 'bg-amber-300 text-stone-950',
    docentName: '꼬마 세종대왕',
    docentAvatar: '/sejong.png',
    stickerLabel: '정간보 탐험가',
    xpReward: 40,
    scenes: [
      {
        id: 'jg-1',
        heading: '음악의 길이를 기록할 방법이 없을까?',
        visualType: 'jeongganbo-problem',
        caption:
          "옛날 악보는 음의 높이는 적었지만 '음의 길이(박자)'를 적는 법이 없었어요.",
        docentLine:
          '옛날 악보는 음의 높이는 알 수 있었지만, 얼마나 길게 연주해야 하는지 적을 수가 없어 멋진 곡들이 사라지곤 했어.',
      },
      {
        id: 'jg-2',
        heading: '우물 정(井) 모양 칸에 박자를 담다!',
        visualType: 'jeong-well-grid',
        caption:
          '세종대왕님은 우물 정(井) 자처럼 반듯한 네모 칸을 그려 한 칸에 한 박자를 담았어요.',
        docentLine:
          '그래서 내가 동양 최초로 박자를 적는 네모 칸 악보, 정간보를 만들었지! 네모 한 칸이 똑같은 한 박자란다.',
      },
      {
        id: 'jg-3',
        heading: '서양 오선보 vs 우리 정간보',
        visualType: 'west-vs-jeongganbo',
        caption:
          '가로로 읽는 오선보와 달리, 정간보는 오른쪽에서 왼쪽으로, 위에서 아래로 읽어요.',
        docentLine:
          '서양 오선보는 음표 꼬리로 길이를 그리지만, 정간보는 네모 칸을 둘이나 셋으로 나누기만 해도 박자가 한눈에 보이지!',
      },
      {
        id: 'jg-4',
        heading: '600년을 이어온 디지털 정간보',
        visualType: 'jeongganbo-pride',
        caption:
          '조선의 과학적인 발명이 오늘날 나만의 악보 창작소까지 이어지고 있어요.',
        docentLine:
          '여러분도 지금 화면에서 정간보를 읽고 직접 작곡까지 할 수 있으니 정말 자랑스러워해도 좋아!',
      },
    ],
  },
  {
    id: 'types-of-jangdan',
    title: '장단의 종류와 흥',
    subtitle: '세마치·굿거리·자진모리 리듬의 차이',
    durationLabel: '0:30',
    tag: '국악 장단 · 리듬',
    gradientClass: 'from-rose-500 via-pink-600 to-fuchsia-700',
    accentBadgeClass: 'bg-rose-300 text-stone-950',
    docentName: '단소 요정',
    docentAvatar: '/fairy.png',
    stickerLabel: '장단 흥부자',
    xpReward: 45,
    scenes: [
      {
        id: 'jd-1',
        heading: '국악의 심장 소리, 장단이란?',
        visualType: 'jangdan-what',
        caption:
          '장단(長短)은 장구와 북이 만들어 내는 일정하고 신명 나는 리듬의 약속이에요.',
        docentLine:
          '안녕! 국악에서 장단은 노래하고 춤출 때 우리 심장처럼 함께 뛰는 신명 나는 리듬 약속이야.',
      },
      {
        id: 'jd-2',
        heading: '경쾌한 3박자의 산들바람, 세마치장단',
        visualType: 'jangdan-semachi',
        caption:
          "'덩-덩-쿵따쿵' 3박자 리듬으로 아리랑, 도라지타령처럼 밝고 경쾌해요.",
        docentLine:
          '첫 번째는 세마치장단! 덩, 덩, 쿵따쿵 하고 경쾌하게 흘러가서 아리랑이나 도라지타령에 딱 어울려.',
        soundCue: {
          kind: 'jangdan',
          jangdan: 'semachi',
          label: '세마치 장구 소리 듣기',
        },
      },
      {
        id: 'jd-3',
        heading: '어깨가 들썩이는 춤 장단, 굿거리장단',
        visualType: 'jangdan-gutgeori',
        caption:
          "'덩 기덕 쿵 더러러러' 여유롭고 둥글게 흔들리며 흥겨운 춤을 부르는 장단이에요.",
        docentLine:
          '두 번째는 굿거리장단! 덩 기덕 쿵 더러러러 하며 어깨가 절로 들썩이는 멋스럽고 여유로운 장단이야.',
        soundCue: {
          kind: 'jangdan',
          jangdan: 'gutgeori',
          label: '굿거리 장구 소리 듣기',
        },
      },
      {
        id: 'jd-4',
        heading: '신나게 달리는 열정, 자진모리장단',
        visualType: 'jangdan-jajinmori',
        caption:
          '빠르고 힘차게 몰아쳐서 군밤타령이나 잔치 마당에서 신명을 터뜨려요.',
        docentLine:
          '마지막은 자진모리장단! 빠르고 힘찬 리듬으로 듣기만 해도 손뼉 치고 싶어지는 흥의 절정이지!',
        soundCue: {
          kind: 'jangdan',
          jangdan: 'jajinmori',
          label: '자진모리 장구 소리 듣기',
        },
      },
    ],
  },
  {
    id: 'danso-and-friends',
    title: '단소와 국악기 친구들',
    subtitle: '바람·줄·두드림으로 나누는 우리 악기',
    durationLabel: '0:28',
    tag: '국악기 도감',
    gradientClass: 'from-teal-500 via-emerald-600 to-green-700',
    accentBadgeClass: 'bg-teal-300 text-stone-950',
    docentName: '단소 요정',
    docentAvatar: '/fairy.png',
    stickerLabel: '국악기 박사',
    xpReward: 40,
    scenes: [
      {
        id: 'inst-1',
        heading: '바람·줄·두드림! 국악기 삼총사',
        visualType: 'gugak-3-families',
        caption:
          '국악기는 소리를 내는 방법에 따라 관악기, 현악기, 타악기로 나뉘어요.',
        docentLine:
          '단소 곁에는 멋진 국악기 친구들이 아주 많아! 부는 악기, 줄을 연주하는 악기, 두드리는 악기로 만나 볼까?',
      },
      {
        id: 'inst-2',
        heading: '맑은 바람의 주인공, 관악기 친구들',
        visualType: 'wind-instruments',
        caption:
          '숨결을 불어 연주하는 단소(맑고 영롱), 대금(시원한 대나무), 피리(씩씩하고 구슬픈 소리)!',
        docentLine:
          '먼저 관악기 친구들! 작고 맑은 단소, 길고 호탕한 대금, 씩씩하고 힘찬 피리가 모두 바람으로 노래해.',
      },
      {
        id: 'inst-3',
        heading: '아름다운 줄의 노래, 현악기 친구들',
        visualType: 'string-instruments',
        caption:
          '12줄 가야금(우아함), 술대로 짚는 거문고(묵직함), 활로 켜는 해금(사람 목소리)이 있어요.',
        docentLine:
          '이번엔 현악기! 열두 줄을 뜯는 우아한 가야금, 묵직한 거문고, 사람 목소리처럼 구슬픈 해금이 있단다.',
      },
      {
        id: 'inst-4',
        heading: '흥을 깨우는 심장, 타악기 친구들',
        visualType: 'percussion-instruments',
        caption:
          '모래시계 모양 장구, 둥근 북, 힘찬 꽹과리가 합주의 장단을 든든히 받쳐줘요.',
        docentLine:
          '마지막은 타악기! 장구와 북, 꽹과리가 두둥실 울려 퍼지면 모두가 함께 즐기는 국악 한마당이 완성돼!',
      },
    ],
  },
  {
    id: 'origin-of-arirang',
    title: '아리랑의 유래 이야기',
    subtitle: '우리 민족을 하나로 모은 세계의 노래',
    durationLabel: '0:28',
    tag: '민요 이야기',
    gradientClass: 'from-sky-500 via-blue-600 to-indigo-700',
    accentBadgeClass: 'bg-sky-300 text-stone-950',
    docentName: '꼬마 세종대왕',
    docentAvatar: '/sejong.png',
    stickerLabel: '아리랑 지킴이',
    xpReward: 40,
    scenes: [
      {
        id: 'ari-1',
        heading: "'아리랑'은 무슨 뜻일까?",
        visualType: 'arirang-meaning',
        caption:
          "고개를 넘으며 부르던 노래, '아리고 그리움', 또는 '참된 나를 깨닫는 즐거움(알이랑)'이라는 유래가 있어요.",
        docentLine:
          '우리나라를 대표하는 노래 아리랑은, 험한 고개를 넘으며 부르던 노래이자 참된 나를 찾는 즐거움에서 유래했다는 이야기가 전해져.',
      },
      {
        id: 'ari-2',
        heading: '고장마다 색다른 팔도 아리랑',
        visualType: 'arirang-regions',
        caption:
          '강원도의 정선아리랑(애잔함), 경상도의 밀양아리랑(경쾌함), 전라도의 진도아리랑(흥겨움)이 유명해요.',
        docentLine:
          '구슬픈 정선아리랑, 날 좀 보소 하며 힘찬 밀양아리랑, 흥겨운 춤사위의 진도아리랑까지 고장마다 매력이 무궁무진하지!',
      },
      {
        id: 'ari-3',
        heading: '세계가 인정한 유네스코 인류무형문화유산',
        visualType: 'arirang-unesco',
        caption:
          '기쁠 때도 힘들 때도 하나 되게 해준 아리랑은 2012년 유네스코 인류무형문화유산에 등재되었어요.',
        docentLine:
          '오랜 세월 우리 민족의 기쁨과 슬픔을 함께 나누어 온 보물이라, 2012년에 유네스코 인류무형문화유산이 되었단다.',
      },
      {
        id: 'ari-4',
        heading: '단소로 이어 부르는 아리랑',
        visualType: 'arirang-danso',
        caption:
          '단소의 중·임·무·황·태 5음으로 세마치장단 아리랑을 직접 연주해 볼 수 있어요.',
        docentLine:
          '지금 배운 단소 운지법만 익히면 너도 아름다운 아리랑 한 곡을 멋지게 연주할 수 있을 거야!',
      },
    ],
  },
  {
    id: 'intro-to-samulnori',
    title: '사물놀이 소개',
    subtitle: '자연의 소리를 닮은 네 악기의 어울림',
    durationLabel: '0:32',
    tag: '사물놀이 · 타악 합주',
    gradientClass: 'from-red-500 via-orange-600 to-amber-700',
    accentBadgeClass: 'bg-amber-300 text-stone-950',
    docentName: '단소 요정',
    docentAvatar: '/fairy.png',
    stickerLabel: '사물놀이 단원',
    xpReward: 45,
    scenes: [
      {
        id: 'sm-1',
        heading: '번개·바람·비·구름, 네 악기의 탄생',
        visualType: 'samul-four-nature',
        caption:
          '사물놀이는 꽹과리(번개)·징(바람)·장구(비)·북(구름) 네 타악기가 자연의 소리를 빚어내요.',
        docentLine:
          '사물놀이는 네 개의 타악기가 모여 연주하는 신나는 우리 음악이야! 각각 번개, 바람, 비, 구름의 자연 소리를 닮았대.',
      },
      {
        id: 'sm-2',
        heading: '리더 꽹과리(상쇠)와 변화무쌍한 장구',
        visualType: 'samul-sangsoe-janggu',
        caption:
          "꽹과리를 치는 '상쇠'가 시작과 빠르기를 지휘하고, 장구는 빗줄기처럼 다채로운 리듬을 만들어요.",
        docentLine:
          '짜랑짜랑 번개 같은 꽹과리는 전체를 이끄는 상쇠 대장이고, 빗방울처럼 다채로운 장구는 춤추듯 리듬을 채워 줘!',
        soundCue: {
          kind: 'samulnori-pair',
          label: '꽹과리 · 장구 소리 듣기',
        },
      },
      {
        id: 'sm-3',
        heading: '든든한 북과 감싸 안는 징의 울림',
        visualType: 'samul-buk-jing',
        caption:
          '북은 구름처럼 묵직하게 중심을 잡아주고, 징은 바람처럼 깊은 울림으로 모든 악기를 하나로 묶어줘요.',
        docentLine:
          '둥둥 울리는 북은 구름처럼 든든히 중심을 잡고, 웅 하고 울리는 징은 따뜻한 바람처럼 네 악기를 포근히 감싸 준단다.',
        soundCue: {
          kind: 'samulnori-pair',
          label: '북 · 징 소리 듣기',
        },
      },
      {
        id: 'sm-4',
        heading: '심장이 뛰는 사물놀이 합주 체험!',
        visualType: 'samul-ensemble',
        caption:
          '네 악기가 서로 양보하고 어우러질 때 폭발적인 신명의 사물놀이 합주가 완성돼요.',
        docentLine:
          '네 친구가 각자의 개성을 살려 어울릴 때 엄청난 에너지가 터져 나오지! 아래 버튼으로 사물놀이 합주를 직접 들어 봐!',
        soundCue: {
          kind: 'samulnori-ensemble',
          label: '사물놀이 합주 소리 듣기',
        },
      },
    ],
  },
];
