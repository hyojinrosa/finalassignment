import { useState } from 'react';
import { Volume2, Sparkles } from 'lucide-react';
import type { StoryScene, NewStoryVisualType } from '../../constants/gugakStories';
import type {
  PreviewJangdanKind,
  SamulnoriAudioEngine,
  SamulnoriInstrument,
} from '../../utils/samulnoriAudio';

interface NewStorySceneVisualsProps {
  scene: StoryScene;
  audioEngine: SamulnoriAudioEngine;
  voiceEnabled: boolean;
}

const TWELVE_YULMYEONG = [
  { name: '황', full: '황종', highlight: true },
  { name: '대', full: '대려', highlight: false },
  { name: '태', full: '태주', highlight: true },
  { name: '협', full: '협종', highlight: false },
  { name: '고', full: '고선', highlight: false },
  { name: '중', full: '중려', highlight: true },
  { name: '유', full: '유빈', highlight: false },
  { name: '임', full: '임종', highlight: true },
  { name: '이', full: '이칙', highlight: false },
  { name: '남', full: '남려', highlight: false },
  { name: '무', full: '무역', highlight: true },
  { name: '응', full: '응종', highlight: false },
];

export function isNewStoryVisualType(
  visualType: string,
): visualType is NewStoryVisualType {
  return (
    visualType.startsWith('yulmyeong-') ||
    visualType === 'danso-5-notes' ||
    visualType.startsWith('jeongganbo-') ||
    visualType === 'jeong-well-grid' ||
    visualType === 'west-vs-jeongganbo' ||
    visualType.startsWith('jangdan-') ||
    visualType === 'gugak-3-families' ||
    visualType === 'wind-instruments' ||
    visualType === 'string-instruments' ||
    visualType === 'percussion-instruments' ||
    visualType.startsWith('arirang-') ||
    visualType.startsWith('samul-')
  );
}

export function NewStorySceneVisuals({
  scene,
  audioEngine,
  voiceEnabled,
}: NewStorySceneVisualsProps) {
  const [activeBeatLabel, setActiveBeatLabel] = useState<string | null>(null);
  const [activeInst, setActiveInst] = useState<SamulnoriInstrument | null>(null);
  const [isPlayingDemo, setIsPlayingDemo] = useState(false);

  const handlePlayJangdan = (kind: PreviewJangdanKind) => {
    setIsPlayingDemo(true);
    audioEngine.playJangdanPreview(kind, {
      onStep: (label) => setActiveBeatLabel(label),
      onDone: () => {
        setIsPlayingDemo(false);
        setActiveBeatLabel(null);
      },
    });
  };

  const handlePlaySingle = (inst: SamulnoriInstrument) => {
    setActiveInst(inst);
    audioEngine.playSingleInstrument(inst);
    window.setTimeout(() => {
      setActiveInst((curr) => (curr === inst ? null : curr));
    }, 550);
  };

  const handlePlayEnsemble = () => {
    setIsPlayingDemo(true);
    audioEngine.playSamulnoriEnsemble({
      onInstrument: (inst) => setActiveInst(inst),
      onDone: () => {
        setIsPlayingDemo(false);
        setActiveInst(null);
      },
    });
  };

  switch (scene.visualType) {
    /* ───────── EP 4: 율명은 어떻게 만들어졌을까? ───────── */
    case 'yulmyeong-12':
      return (
        <div className="flex w-full max-w-md flex-col items-center gap-3 px-4">
          <div className="flex items-center gap-1.5 rounded-full bg-indigo-500/30 px-3 py-1 text-[11px] font-bold text-indigo-100">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            <span>열두 달을 닮은 12율명 (단소 주요 5음 강조)</span>
          </div>
          <div className="grid w-full grid-cols-6 gap-2">
            {TWELVE_YULMYEONG.map((item, idx) => (
              <div
                key={item.name}
                style={{ animationDelay: `${idx * 90}ms` }}
                className={`flex flex-col items-center rounded-xl border py-2 transition-transform ${
                  item.highlight
                    ? 'animate-pulse border-amber-300 bg-amber-400/25 text-amber-100 shadow-sm'
                    : 'border-white/20 bg-white/10 text-white/75'
                }`}
              >
                <span className="text-base font-black">{item.name}</span>
                <span className="text-[10px] font-medium">{item.full}</span>
              </div>
            ))}
          </div>
        </div>
      );

    case 'yulmyeong-meaning':
      return (
        <div className="flex w-full max-w-md flex-col items-center gap-2.5 px-4">
          <div className="grid w-full grid-cols-2 gap-2.5">
            {[
              { hanja: '黃鐘 황종', desc: '겨울 땅속 황금빛 씨앗', color: 'border-amber-300/60 bg-amber-500/20' },
              { hanja: '太簇 태주', desc: '봄을 여는 힘찬 새싹', color: 'border-emerald-300/60 bg-emerald-500/20' },
              { hanja: '仲呂 중려', desc: '한낮처럼 자라나는 기운', color: 'border-sky-300/60 bg-sky-500/20' },
              { hanja: '林鐘 임종', desc: '여름 숲이 우거진 모습', color: 'border-teal-300/60 bg-teal-500/20' },
            ].map((card, i) => (
              <div
                key={card.hanja}
                style={{ animationDelay: `${i * 150}ms` }}
                className={`animate-float-slow rounded-xl border p-2.5 text-left ${card.color}`}
              >
                <p className="text-sm font-black text-white">{card.hanja}</p>
                <p className="mt-0.5 text-[11px] text-white/85">{card.desc}</p>
              </div>
            ))}
          </div>
          <div className="w-full rounded-xl border border-orange-300/50 bg-orange-500/20 px-3 py-1.5 text-center text-xs font-semibold text-orange-100">
            無射 무역 — 가을의 풍요로운 결실까지 자연을 노래해요!
          </div>
        </div>
      );

    case 'danso-5-notes':
      return (
        <div className="flex flex-col items-center gap-3 px-4">
          <div className="flex items-center gap-2">
            {[
              { n: '중', pitch: '낮음' },
              { n: '임', pitch: '중저' },
              { n: '무', pitch: '중간' },
              { n: '황', pitch: '중고' },
              { n: '태', pitch: '높음' },
            ].map((item, i) => (
              <div
                key={item.n}
                style={{ transform: `translateY(${(4 - i) * -4}px)` }}
                className="flex h-16 w-12 flex-col items-center justify-center rounded-2xl border-2 border-amber-300 bg-gradient-to-b from-amber-400/40 to-indigo-500/30 shadow-lg"
              >
                <span className="text-lg font-black text-white">{item.n}</span>
                <span className="text-[10px] text-amber-200">{item.pitch}</span>
              </div>
            ))}
          </div>
          <div className="rounded-full bg-white/15 px-3.5 py-1 text-xs font-bold text-amber-100">
            5개의 손가락 구멍 ↔ 맑은 오음음계 (중·임·무·황·태)
          </div>
        </div>
      );

    case 'yulmyeong-octaves':
      return (
        <div className="flex w-full max-w-sm flex-col items-center gap-3 px-4">
          <div className="flex w-full items-center justify-around rounded-2xl border border-white/20 bg-white/10 p-4">
            <div className="flex flex-col items-center">
              <span className="text-[11px] text-white/70">평취 (기본음)</span>
              <span className="mt-1 flex h-14 w-14 items-center justify-center rounded-xl border border-amber-200 bg-amber-500/25 text-xl font-black">
                黃
              </span>
              <span className="mt-1 text-xs font-bold text-amber-200">황</span>
            </div>
            <span className="animate-pulse text-xl font-black text-sky-300">
              + 氵(물수변) →
            </span>
            <div className="flex flex-col items-center">
              <span className="text-[11px] text-sky-200">청성 (1옥타브↑)</span>
              <span className="mt-1 flex h-14 w-14 animate-bounce items-center justify-center rounded-xl border-2 border-sky-300 bg-sky-500/35 text-xl font-black text-sky-100">
                潢
              </span>
              <span className="mt-1 text-xs font-bold text-sky-200">청황</span>
            </div>
          </div>
          <p className="text-xs font-semibold text-white/85">
            더 맑고 높은 소리일수록 한자에 물방울(氵)이나 두 줄(淋)을 더해요!
          </p>
        </div>
      );

    /* ───────── EP 5: 정간보의 탄생 이야기 ───────── */
    case 'jeongganbo-problem':
      return (
        <div className="flex flex-col items-center gap-3 px-4">
          <div className="flex items-center gap-4">
            <div className="rounded-xl border border-white/25 bg-white/10 px-4 py-3 text-center">
              <p className="text-xs text-white/70">옛날 악보</p>
              <p className="mt-1 font-serif text-lg font-bold tracking-widest text-amber-200/80">
                黃 仲 林 ?
              </p>
              <p className="mt-1 text-[11px] text-rose-300">박자(길이) 표시 없음</p>
            </div>
            <span className="text-2xl animate-pulse">💡</span>
            <img
              src="/sejong.png"
              alt="꼬마 세종대왕"
              className="h-24 w-24 animate-float-slow object-contain drop-shadow-md"
            />
          </div>
          <p className="rounded-full bg-amber-400/20 px-3 py-1 text-xs font-semibold text-amber-100">
            “음의 높이와 길이를 한 번에 적을 수 없을까?”
          </p>
        </div>
      );

    case 'jeong-well-grid':
      return (
        <div className="flex items-center gap-5 px-4">
          <div className="flex flex-col items-center rounded-2xl border border-amber-300/60 bg-amber-500/20 px-4 py-3">
            <span className="font-serif text-4xl font-black text-amber-200">
              井
            </span>
            <span className="mt-1 text-[11px] font-bold text-amber-100">
              우물 정(井)
            </span>
          </div>
          <span className="text-xl font-bold text-white/75">→</span>
          <div className="grid grid-cols-3 border-2 border-amber-300 bg-amber-50/95 text-stone-900 shadow-lg">
            {['황', '태', '중', '임', '무', '황'].map((note, idx) => (
              <div
                key={`${note}-${idx}`}
                className="flex h-10 w-10 items-center justify-center border border-amber-800/35 text-sm font-extrabold"
              >
                {note}
              </div>
            ))}
          </div>
        </div>
      );

    case 'west-vs-jeongganbo':
      return (
        <div className="grid w-full max-w-md grid-cols-2 gap-3 px-4">
          <div className="flex flex-col items-center rounded-2xl border border-white/20 bg-white/10 p-3">
            <span className="text-xs font-bold text-sky-200">서양 오선보</span>
            <div className="my-2.5 flex w-full flex-col gap-1.5">
              {[0, 1, 2, 3, 4].map((line) => (
                <div key={line} className="h-px w-full bg-white/45" />
              ))}
            </div>
            <span className="text-xs text-white/80">← 가로 읽기 (음표 꼬리) →</span>
          </div>
          <div className="flex flex-col items-center rounded-2xl border-2 border-amber-300/70 bg-amber-500/20 p-3">
            <span className="text-xs font-bold text-amber-100">우리 정간보</span>
            <div className="my-1.5 grid grid-cols-2 gap-0.5 bg-amber-50/95 p-1 text-stone-900">
              <div className="flex h-7 w-7 items-center justify-center border border-stone-400 text-xs font-bold">
                태
              </div>
              <div className="flex h-7 w-7 items-center justify-center border border-stone-400 text-xs font-bold">
                황
              </div>
              <div className="flex h-7 w-7 items-center justify-center border border-stone-400 text-xs font-bold">
                황
              </div>
              <div className="flex h-7 w-7 flex-col items-center justify-center border border-stone-400 text-[9px] font-bold leading-none">
                <span>중</span>
                <span className="border-t border-stone-300">임</span>
              </div>
            </div>
            <span className="text-xs font-semibold text-amber-100">
              ↓ 위에서 아래 · 2~3분할!
            </span>
          </div>
        </div>
      );

    case 'jeongganbo-pride':
      return (
        <div className="flex flex-col items-center gap-3 px-4">
          <div className="flex items-center gap-3 rounded-2xl border border-amber-200/60 bg-gradient-to-r from-amber-500/25 to-emerald-500/25 px-5 py-4 shadow-lg">
            <span className="text-3xl">📜</span>
            <span className="text-lg font-bold text-amber-200">1447년</span>
            <span className="animate-pulse text-xl">✨</span>
            <span className="text-lg font-bold text-emerald-200">오늘날 앱</span>
            <span className="text-3xl">🎶</span>
          </div>
          <p className="text-xs font-semibold text-white/85">
            세계가 감탄한 과학적 리듬 기록법, 지금 직접 연주하고 작곡해요!
          </p>
        </div>
      );

    /* ───────── EP 6: 장단의 종류와 흥 ───────── */
    case 'jangdan-what':
      return (
        <div className="flex flex-col items-center gap-3 px-4">
          <div className="relative flex items-center gap-3">
            <img
              src="/janggu_girl.png"
              alt="장구 소녀"
              className="h-24 w-24 animate-bounce object-contain"
            />
            <div className="flex flex-col gap-1.5">
              <span className="rounded-full bg-rose-500/40 px-3 py-1 text-sm font-black text-white">
                덩 · 쿵 · 따!
              </span>
              <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-amber-100">
                길 장(長) · 짧을 단(短)
              </span>
            </div>
          </div>
          <p className="text-xs text-white/80">
            노래와 춤을 이끄는 심장 박동, 우리 리듬 장단!
          </p>
        </div>
      );

    case 'jangdan-semachi':
    case 'jangdan-gutgeori':
    case 'jangdan-jajinmori': {
      const config: Record<
        'jangdan-semachi' | 'jangdan-gutgeori' | 'jangdan-jajinmori',
        {
          kind: PreviewJangdanKind;
          badge: string;
          pattern: string[];
          songs: string;
          buttonLabel: string;
        }
      > = {
        'jangdan-semachi': {
          kind: 'semachi',
          badge: '세마치장단 · 경쾌한 3박자 (9/8)',
          pattern: ['덩', '덩', '쿵 따 쿵'],
          songs: '대표곡: 아리랑 · 도라지타령',
          buttonLabel: '세마치 장구 소리 듣기',
        },
        'jangdan-gutgeori': {
          kind: 'gutgeori',
          badge: '굿거리장단 · 둥실 춤 장단 (12/8)',
          pattern: ['덩', '기덕 쿵', '더러러러', '쿵 기덕'],
          songs: '대표곡: 천안삼거리 · 늴리리야',
          buttonLabel: '굿거리 장구 소리 듣기',
        },
        'jangdan-jajinmori': {
          kind: 'jajinmori',
          badge: '자진모리장단 · 빠른 4박 (12/8)',
          pattern: ['덩', '쿵 쿵', '따', '쿵'],
          songs: '대표곡: 군밤타령 · 진도아리랑',
          buttonLabel: '자진모리 장구 소리 듣기',
        },
      };
      const current = config[scene.visualType];
      return (
        <div className="flex w-full max-w-md flex-col items-center gap-3 px-4">
          <span className="rounded-full bg-rose-500/35 px-3 py-1 text-xs font-bold text-rose-100">
            {current.badge}
          </span>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {current.pattern.map((beat, idx) => {
              const highlighted =
                activeBeatLabel !== null && beat.includes(activeBeatLabel.replace('!', ''));
              return (
                <div
                  key={`${beat}-${idx}`}
                  className={`rounded-xl border px-3.5 py-2 text-sm font-black transition-all ${
                    highlighted
                      ? 'scale-110 border-amber-300 bg-amber-400 text-stone-900 shadow-lg'
                      : 'border-white/25 bg-white/10 text-white'
                  }`}
                >
                  {beat}
                </div>
              );
            })}
          </div>
          <p className="text-xs font-medium text-white/80">{current.songs}</p>
          <button
            type="button"
            onClick={() => handlePlayJangdan(current.kind)}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold transition-all ${
              isPlayingDemo
                ? 'bg-amber-400 text-stone-900'
                : 'bg-white/20 text-white hover:bg-white/30'
            }`}
          >
            <Volume2 className="h-3.5 w-3.5" />
            {isPlayingDemo
              ? '장단 연주 중...'
              : voiceEnabled
                ? current.buttonLabel
                : `${current.buttonLabel} (장구 효과음)`}
          </button>
        </div>
      );
    }

    /* ───────── EP 7: 단소와 국악기 친구들 ───────── */
    case 'gugak-3-families':
      return (
        <div className="grid w-full max-w-md grid-cols-3 gap-2.5 px-4">
          {[
            { icon: '🎋', title: '관악기', desc: '바람으로 불어요', bg: 'bg-emerald-500/25 border-emerald-300/60' },
            { icon: '🎻', title: '현악기', desc: '줄을 뜯고 켜요', bg: 'bg-amber-500/25 border-amber-300/60' },
            { icon: '🥁', title: '타악기', desc: '두드려 울려요', bg: 'bg-rose-500/25 border-rose-300/60' },
          ].map((fam, idx) => (
            <div
              key={fam.title}
              style={{ animationDelay: `${idx * 140}ms` }}
              className={`animate-float-slow flex flex-col items-center rounded-2xl border p-3 text-center ${fam.bg}`}
            >
              <span className="text-3xl">{fam.icon}</span>
              <p className="mt-1.5 text-sm font-black text-white">{fam.title}</p>
              <p className="mt-0.5 text-[11px] text-white/85">{fam.desc}</p>
            </div>
          ))}
        </div>
      );

    case 'wind-instruments':
      return (
        <div className="grid w-full max-w-md grid-cols-3 gap-2.5 px-4">
          {[
            { name: '단소', trait: '맑고 청아한 고음 · 5지공' },
            { name: '대금', trait: '가로로 부는 크고 호탕한 소리' },
            { name: '피리', trait: '겹서(혀)로 내는 씩씩한 소리' },
          ].map((inst) => (
            <div
              key={inst.name}
              className="flex flex-col items-center rounded-2xl border border-emerald-300/50 bg-emerald-500/20 p-3 text-center"
            >
              <div className="mb-1.5 flex h-10 w-10 items-center justify-center rounded-full bg-emerald-400/30 text-xl">
                🌬️
              </div>
              <p className="text-sm font-black text-white">{inst.name}</p>
              <p className="mt-1 text-[11px] leading-snug text-emerald-100">
                {inst.trait}
              </p>
            </div>
          ))}
        </div>
      );

    case 'string-instruments':
      return (
        <div className="flex w-full max-w-md items-center gap-3 px-4">
          <img
            src="/gayageum.png"
            alt="가야금 친구"
            className="h-24 w-24 shrink-0 animate-float-slow object-contain"
          />
          <div className="grid flex-1 gap-1.5">
            {[
              { name: '가야금', desc: '12줄 · 손가락으로 우아하게 뜯어요' },
              { name: '거문고', desc: '6줄 · 대나무 술대로 묵직하게 쳐요' },
              { name: '해금', desc: '2줄 · 말총 활로 문질러 노래해요' },
            ].map((inst) => (
              <div
                key={inst.name}
                className="rounded-xl border border-amber-300/40 bg-amber-500/15 px-3 py-1.5 text-left"
              >
                <span className="text-xs font-black text-amber-200">
                  {inst.name}
                </span>
                <span className="ml-1.5 text-[11px] text-white/85">
                  {inst.desc}
                </span>
              </div>
            ))}
          </div>
        </div>
      );

    case 'percussion-instruments':
      return (
        <div className="flex items-center gap-3 px-4">
          <img
            src="/janggu_girl.png"
            alt="장구 친구"
            className="h-24 w-24 animate-wiggle object-contain"
          />
          <div className="space-y-1.5 text-left">
            <div className="rounded-xl border border-rose-300/45 bg-rose-500/20 px-3 py-1.5 text-xs">
              <strong className="text-rose-200">장구</strong> · 궁편과 채편의 어우러짐
            </div>
            <div className="rounded-xl border border-amber-300/45 bg-amber-500/20 px-3 py-1.5 text-xs">
              <strong className="text-amber-200">북</strong> · 심장을 울리는 묵직한 저음
            </div>
            <div className="rounded-xl border border-yellow-300/45 bg-yellow-500/20 px-3 py-1.5 text-xs">
              <strong className="text-yellow-200">꽹과리</strong> · 짜랑짜랑 시원한 쇳소리
            </div>
          </div>
          <img
            src="/sogo_boy.png"
            alt="타악기 친구"
            className="h-20 w-20 animate-bounce object-contain"
          />
        </div>
      );

    /* ───────── EP 8: 아리랑의 유래 이야기 ───────── */
    case 'arirang-meaning':
      return (
        <div className="flex flex-col items-center gap-3 px-4">
          <div className="relative flex w-72 flex-col items-center overflow-hidden rounded-2xl border border-sky-300/40 bg-gradient-to-b from-sky-900/60 to-indigo-900/60 p-4">
            <span className="text-3xl font-black tracking-widest text-amber-200">
              아리랑
            </span>
            <svg viewBox="0 0 220 56" className="mt-2 h-14 w-full">
              <path
                d="M10 50 Q65 10 110 34 T210 48"
                fill="none"
                stroke="#7dd3fc"
                strokeWidth="3"
              />
              <circle cx="178" cy="14" r="9" fill="#fde68a" />
            </svg>
            <div className="mt-1 flex gap-2 text-[11px] font-semibold text-sky-100">
              <span className="rounded-full bg-white/15 px-2.5 py-0.5">
                아리고개 설
              </span>
              <span className="rounded-full bg-white/15 px-2.5 py-0.5">
                참된 나(알이랑)
              </span>
            </div>
          </div>
        </div>
      );

    case 'arirang-regions':
      return (
        <div className="grid w-full max-w-md grid-cols-3 gap-2.5 px-4">
          {[
            { region: '정선 아리랑', area: '강원도', mood: '애잔하고 서정적' },
            { region: '밀양 아리랑', area: '경상도', mood: '날 좀 보소! 경쾌함' },
            { region: '진도 아리랑', area: '전라도', mood: '어깨 춤추는 흥겨움' },
          ].map((item) => (
            <div
              key={item.region}
              className="flex flex-col items-center rounded-2xl border border-sky-300/45 bg-sky-500/20 p-3 text-center"
            >
              <span className="rounded-full bg-sky-400/30 px-2 py-0.5 text-[10px] font-bold text-sky-100">
                📍 {item.area}
              </span>
              <p className="mt-1.5 text-sm font-black text-white">
                {item.region}
              </p>
              <p className="mt-1 text-[11px] text-white/85">{item.mood}</p>
            </div>
          ))}
        </div>
      );

    case 'arirang-unesco':
      return (
        <div className="flex flex-col items-center gap-3 px-4">
          <div className="flex items-center gap-3 rounded-2xl border-2 border-amber-300/60 bg-gradient-to-r from-sky-500/30 to-indigo-500/30 px-6 py-4 shadow-lg">
            <span className="animate-spin text-3xl" style={{ animationDuration: '9s' }}>
              🌏
            </span>
            <div className="text-left">
              <p className="text-xs font-bold text-amber-200">
                2012년 등재 · 세계의 보물
              </p>
              <p className="text-base font-black text-white">
                유네스코 인류무형문화유산
              </p>
            </div>
          </div>
          <p className="text-xs font-semibold text-sky-100">
            우리 민족 모두의 마음을 이어주는 노래, 아리랑!
          </p>
        </div>
      );

    case 'arirang-danso':
      return (
        <div className="flex flex-col items-center gap-3 px-4">
          <div className="flex items-center gap-2 rounded-2xl border border-amber-300/50 bg-amber-50/95 px-4 py-2.5 text-stone-900 shadow-lg">
            {['중', '임', '중', '임', '황', '태', '황', '임'].map((note, idx) => (
              <div
                key={`${note}-${idx}`}
                style={{ animationDelay: `${idx * 110}ms` }}
                className="flex h-10 w-8 items-center justify-center rounded-lg border border-amber-800/30 bg-white text-sm font-extrabold text-stone-800"
              >
                {note}
              </div>
            ))}
          </div>
          <p className="text-xs font-bold text-amber-200">
            아~리랑 아~리랑 아라리요~ ♪ 단소 5음으로 연주해 보아요!
          </p>
        </div>
      );

    /* ───────── EP 9: 사물놀이 소개 ───────── */
    case 'samul-four-nature':
      return (
        <div className="grid w-full max-w-md grid-cols-2 gap-2.5 px-4">
          {[
            { name: '꽹과리', nature: '⚡ 번개', color: 'border-yellow-300/60 bg-yellow-500/20' },
            { name: '징', nature: '💨 바람', color: 'border-sky-300/60 bg-sky-500/20' },
            { name: '장구', nature: '🌧️ 비', color: 'border-rose-300/60 bg-rose-500/20' },
            { name: '북', nature: '☁️ 구름', color: 'border-indigo-300/60 bg-indigo-500/20' },
          ].map((item) => (
            <div
              key={item.name}
              className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 ${item.color}`}
            >
              <span className="text-sm font-black text-white">{item.name}</span>
              <span className="rounded-full bg-black/25 px-2.5 py-0.5 text-xs font-bold text-white">
                {item.nature}
              </span>
            </div>
          ))}
        </div>
      );

    case 'samul-sangsoe-janggu':
      return (
        <div className="flex w-full max-w-md flex-col items-center gap-3 px-4">
          <div className="grid w-full grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handlePlaySingle('kkwaenggwari')}
              className={`flex flex-col items-center rounded-2xl border p-3 text-center transition-all ${
                activeInst === 'kkwaenggwari'
                  ? 'scale-105 border-yellow-300 bg-yellow-400 text-stone-900 shadow-lg'
                  : 'border-yellow-300/50 bg-yellow-500/20 text-white hover:bg-yellow-500/30'
              }`}
            >
              <span className="text-2xl">⚡</span>
              <span className="mt-1 text-sm font-black">꽹과리 (상쇠)</span>
              <span className="mt-0.5 text-[11px] opacity-90">
                연주를 지휘하는 리더!
              </span>
              <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-black/20 px-2.5 py-0.5 text-[10px] font-bold">
                <Volume2 className="h-3 w-3" /> 눌러서 듣기
              </span>
            </button>

            <button
              type="button"
              onClick={() => handlePlaySingle('janggu')}
              className={`flex flex-col items-center rounded-2xl border p-3 text-center transition-all ${
                activeInst === 'janggu'
                  ? 'scale-105 border-rose-300 bg-rose-400 text-stone-900 shadow-lg'
                  : 'border-rose-300/50 bg-rose-500/20 text-white hover:bg-rose-500/30'
              }`}
            >
              <span className="text-2xl">🌧️</span>
              <span className="mt-1 text-sm font-black">장구</span>
              <span className="mt-0.5 text-[11px] opacity-90">
                화려한 빗줄기 리듬!
              </span>
              <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-black/20 px-2.5 py-0.5 text-[10px] font-bold">
                <Volume2 className="h-3 w-3" /> 눌러서 듣기
              </span>
            </button>
          </div>
        </div>
      );

    case 'samul-buk-jing':
      return (
        <div className="flex w-full max-w-md flex-col items-center gap-3 px-4">
          <div className="grid w-full grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handlePlaySingle('buk')}
              className={`flex flex-col items-center rounded-2xl border p-3 text-center transition-all ${
                activeInst === 'buk'
                  ? 'scale-105 border-indigo-300 bg-indigo-400 text-stone-900 shadow-lg'
                  : 'border-indigo-300/50 bg-indigo-500/20 text-white hover:bg-indigo-500/30'
              }`}
            >
              <span className="text-2xl">☁️</span>
              <span className="mt-1 text-sm font-black">북</span>
              <span className="mt-0.5 text-[11px] opacity-90">
                든든한 중심 저음!
              </span>
              <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-black/20 px-2.5 py-0.5 text-[10px] font-bold">
                <Volume2 className="h-3 w-3" /> 눌러서 듣기
              </span>
            </button>

            <button
              type="button"
              onClick={() => handlePlaySingle('jing')}
              className={`flex flex-col items-center rounded-2xl border p-3 text-center transition-all ${
                activeInst === 'jing'
                  ? 'scale-105 border-sky-300 bg-sky-400 text-stone-900 shadow-lg'
                  : 'border-sky-300/50 bg-sky-500/20 text-white hover:bg-sky-500/30'
              }`}
            >
              <span className="text-2xl">💨</span>
              <span className="mt-1 text-sm font-black">징</span>
              <span className="mt-0.5 text-[11px] opacity-90">
                모두를 감싸는 깊은 여운!
              </span>
              <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-black/20 px-2.5 py-0.5 text-[10px] font-bold">
                <Volume2 className="h-3 w-3" /> 눌러서 듣기
              </span>
            </button>
          </div>
        </div>
      );

    case 'samul-ensemble':
      return (
        <div className="flex w-full max-w-md flex-col items-center gap-3 px-4">
          <div className="grid w-full grid-cols-4 gap-2">
            {(
              [
                { id: 'kkwaenggwari', name: '꽹과리', emoji: '⚡' },
                { id: 'janggu', name: '장구', emoji: '🥁' },
                { id: 'buk', name: '북', emoji: '☁️' },
                { id: 'jing', name: '징', emoji: '🔔' },
              ] as const
            ).map((inst) => (
              <button
                key={inst.id}
                type="button"
                onClick={() => handlePlaySingle(inst.id)}
                className={`flex flex-col items-center rounded-xl border py-2.5 transition-all ${
                  activeInst === inst.id
                    ? 'scale-110 border-amber-300 bg-amber-400 text-stone-900 shadow-lg'
                    : 'border-white/25 bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                <span className="text-xl">{inst.emoji}</span>
                <span className="mt-1 text-xs font-extrabold">{inst.name}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handlePlayEnsemble}
            className={`inline-flex items-center gap-2 rounded-full px-5 py-2 text-xs font-extrabold shadow-lg transition-all ${
              isPlayingDemo
                ? 'bg-amber-400 text-stone-900'
                : 'bg-gradient-to-r from-amber-500 to-rose-500 text-white hover:brightness-110'
            }`}
          >
            <Volume2 className="h-4 w-4" />
            {isPlayingDemo ? '네 악기 사물놀이 합주 중!' : '사물놀이 합주 소리 듣기'}
          </button>
        </div>
      );

    default:
      return null;
  }
}
