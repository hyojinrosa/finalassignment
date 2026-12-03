import { useEffect, useRef, useState } from 'react';
import {
  Award,
  ChevronLeft,
  ChevronRight,
  Clock,
  Film,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';

import { Volume2, VolumeX } from 'lucide-react';
import {
  NEW_GUGAK_STORIES,
  type StoryScene,
  type StoryVisualType,
} from '../../constants/gugakStories';
import {
  NewStorySceneVisuals,
  isNewStoryVisualType,
} from './NewStorySceneVisuals';
import {
  isSpeechSupported,
  pauseSpeech,
  resumeSpeech,
  speakKorean,
  stopSpeech,
} from '../../utils/narrationTts';
import { SamulnoriAudioEngine } from '../../utils/samulnoriAudio';

export type { StoryScene, StoryVisualType };

export interface GugakStoryItem {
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

export const GUGAK_STORIES: GugakStoryItem[] = [
  {
    id: 'birth-of-danso',
    title: '단소의 탄생',
    subtitle: '대나무가 단소가 되기까지의 과정과 단소의 역사',
    durationLabel: '0:24',
    tag: '악기 역사 · 제작',
    gradientClass: 'from-emerald-600 via-teal-600 to-amber-700',
    accentBadgeClass: 'bg-emerald-400 text-stone-950',
    docentName: '꼬마 세종대왕',
    docentAvatar: '/sejong.png',
    stickerLabel: '🎋 대나무 명장 스티커',
    xpReward: 50,
    scenes: [
      {
        id: 'b1',
        heading: '1. 숲속 대나무 고르기',
        visualType: 'bamboo-harvest',
        caption: '바람 잘 통하는 곳에서 자란 튼튼한 황죽·쌍골죽을 고릅니다.',
        docentLine:
          '안녕! 단소는 마디가 3개인 단단한 대나무를 여러 해 말려야 소리가 맑아진단다!',
      },
      {
        id: 'b2',
        heading: '2. 취구와 5지공 뚫기',
        visualType: 'bamboo-carving',
        caption: 'U자형 취구와 뒤 1공·앞 4공·칠성공을 정밀한 비율로 깎습니다.',
        docentLine:
          '위쪽엔 입김을 불어넣는 U자 취구를 파고, 뒤쪽 1공과 앞쪽 4공으로 5개의 구멍을 뚫어!',
      },
      {
        id: 'b3',
        heading: '3. 조선 풍류방의 사랑',
        visualType: 'joseon-court',
        caption: '조선 후기 선비들의 방 안 풍류 음악에서 널리 연주되었습니다.',
        docentLine:
          '단소는 작고 휴대가 간편해서 선비들이 가야금·거문고와 함께 즐겨 불던 멋쟁이 악기였지.',
      },
      {
        id: 'b4',
        heading: '4. 오늘날 우리 곁으로',
        visualType: 'danso-sparkle',
        caption: '맑고 청아한 소리로 누구나 쉽게 배울 수 있는 우리 관악기입니다.',
        docentLine:
          '이제 그대도 단소의 역사를 알았으니, 맑은 대나무 소리를 직접 불어볼 차례야!',
      },
    ],
  },
  {
    id: 'sound-and-breathing',
    title: '소리 내는 법 & 호흡법',
    subtitle: '입술 모양과 복식 호흡의 원리',
    durationLabel: '0:24',
    tag: '기초 호흡 · 주법',
    gradientClass: 'from-sky-600 via-indigo-600 to-teal-600',
    accentBadgeClass: 'bg-sky-300 text-stone-950',
    docentName: '단소 요정',
    docentAvatar: '/fairy.png',
    stickerLabel: '🌬️ 맑은 숨결 스티커',
    xpReward: 50,
    scenes: [
      {
        id: 's1',
        heading: '1. 바른 자세와 45° 각도',
        visualType: 'posture-45',
        caption: '어깨 힘을 빼고 단소를 몸과 약 45도 각도로 기울여 잡습니다.',
        docentLine:
          '나와 함께 배워보자! 고개는 반듯하게 세우고 단소만 45도로 살짝 앞으로 기울여 줘~',
      },
      {
        id: 's2',
        heading: '2. 입술 모양 (미소 입술)',
        visualType: 'lip-embouchure',
        caption: '아랫입술을 취구 아래 대고 가운데 작은 틈으로 입김을 모읍니다.',
        docentLine:
          '볼에 바람을 빵빵하게 넣지 말고, 미소 짓듯 입꼬리를 살짝 당겨 가는 바람을 내보내야 해!',
      },
      {
        id: 's3',
        heading: '3. 복식 호흡의 원리',
        visualType: 'belly-breath',
        caption: '숨을 마실 때 배가 나오고, 불 때 아랫배 힘으로 길게 뿜어냅니다.',
        docentLine:
          '풍선처럼 아랫배에 숨을 가득 채웠다가, 천천히 밀어내면 흔들리지 않는 맑은 소리가 나!',
      },
      {
        id: 's4',
        heading: '4. 평취와 역취 조절하기',
        visualType: 'pyeong-yeok',
        caption: '부드러운 숨(평취)은 기본음, 집중된 빠른 숨(역취)은 한 옥타브 위!',
        docentLine:
          '운지는 그대로 두고 입김의 세기와 속도만 빠르게 바꾸면 시원한 고음 역취가 된단다!',
      },
    ],
  },
  {
    id: 'secret-of-jeongganbo',
    title: '정간보의 비밀',
    subtitle: '세종대왕의 우물 정(井) 악보와 율명(중·임·무·황·태)',
    durationLabel: '0:24',
    tag: '세종대왕 · 악보 읽기',
    gradientClass: 'from-amber-600 via-orange-600 to-rose-600',
    accentBadgeClass: 'bg-amber-300 text-stone-950',
    docentName: '꼬마 세종대왕',
    docentAvatar: '/sejong.png',
    stickerLabel: '📜 정간보 박사 스티커',
    xpReward: 50,
    scenes: [
      {
        id: 'j1',
        heading: '1. 세종대왕의 발명품',
        visualType: 'sejong-create',
        caption: '음의 높낮이뿐 아니라 길이(박자)까지 적기 위해 창제한 악보입니다.',
        docentLine:
          '백성들이 음악의 리듬까지 정확히 읽고 연주하길 바라며 내가 직접 정간보를 만들었노라!',
      },
      {
        id: 'j2',
        heading: '2. 우물 정(井) 한 칸 = 한 박',
        visualType: 'jeong-grid',
        caption: '네모난 정간 1칸은 1박을 뜻하며, 빈 칸은 앞 음을 이어 붑니다.',
        docentLine:
          '우물 정(井) 자 모양 칸 하나가 한 박자야! 글자 없이 비어 있으면 숨을 끊지 말고 길게 불어!',
      },
      {
        id: 'j3',
        heading: '3. 위에서 아래, 오른쪽에서 왼쪽!',
        visualType: 'read-order',
        caption: '오른쪽 첫 줄을 위에서 아래로 읽은 뒤 다음 왼쪽 줄로 이동합니다.',
        docentLine:
          '서양 악보와 다르게 오른쪽 줄 위에서 아래로 내려오며 읽는 게 정간보만의 비밀이지!',
      },
      {
        id: 'j4',
        heading: '4. 단소의 5가지 율명',
        visualType: 'yulmyeong-5',
        caption: '중(仲) · 임(林) · 무(無) · 황(潢) · 태(汰) 다섯 율명으로 연주합니다.',
        docentLine:
          '낮은 음부터 중·임·무·황·태! 이 다섯 율명만 익히면 아리랑도 멋지게 연주할 수 있어!',
      },
    ],
  },
];

GUGAK_STORIES.push(...NEW_GUGAK_STORIES);

const SCENE_DURATION_MS = 4500;

interface GugakStoryGalleryProps {
  earnedStickers: string[];
  learningXp: number;
  onStoryComplete?: (
    storyTitle: string,
    stickerLabel: string,
    xpReward: number,
  ) => void;
}

/**
 * 숏폼 애니메이션 씬 내부의 움직이는 SVG/CSS 일러스트 무대.
 */
function SceneAnimationStage({ visualType }: { visualType: StoryScene['visualType'] }) {
  switch (visualType) {
    case 'bamboo-harvest':
      return (
        <div className="relative flex h-44 w-full items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-b from-emerald-950/60 to-teal-950/80 p-4">
          <div className="flex items-end gap-5">
            {[72, 108, 86].map((h, idx) => (
              <div
                key={h}
                style={{ height: `${h}px` }}
                className={`w-5 rounded-full border border-emerald-300/40 bg-gradient-to-r from-emerald-600 via-lime-400 to-emerald-700 shadow-lg ${
                  idx === 1 ? 'animate-float-slow' : ''
                }`}
              >
                <div className="mt-6 h-1 w-full bg-emerald-950/50" />
                <div className="mt-7 h-1 w-full bg-emerald-950/50" />
              </div>
            ))}
          </div>
          <span className="absolute top-3 right-4 rounded-full bg-white/15 px-2.5 py-1 text-xs font-bold text-emerald-100">
            🎋 쌍골죽 · 황죽
          </span>
        </div>
      );

    case 'bamboo-carving':
      return (
        <div className="relative flex h-44 w-full items-center justify-center rounded-2xl bg-gradient-to-b from-amber-950/60 to-stone-900/90 p-4">
          <div className="flex items-center gap-2 rounded-full border border-amber-300/40 bg-gradient-to-b from-amber-300 via-amber-200 to-amber-500 px-6 py-3 shadow-xl animate-wiggle">
            <span className="h-4 w-5 rounded-b-full bg-stone-900" title="U자 취구" />
            <span className="mx-1 h-4 w-1 rounded bg-amber-900/50" />
            {[1, 2, 3, 4, 5].map((hole) => (
              <span
                key={hole}
                className="h-4 w-4 rounded-full border border-amber-900 bg-stone-900 shadow-inner"
              />
            ))}
          </div>
          <span className="absolute bottom-3 rounded-full bg-amber-400/20 px-3 py-1 text-xs font-bold text-amber-200">
            U자 취구 + 5지공 + 칠성공 조각
          </span>
        </div>
      );

    case 'joseon-court':
    case 'danso-sparkle':
      return (
        <div className="relative flex h-44 w-full flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-rose-950/70 via-amber-950/70 to-stone-900 p-4 text-center">
          <div className="text-4xl animate-bounce">
            {visualType === 'joseon-court' ? '🏯🎵' : '✨🎋🎶'}
          </div>
          <p className="mt-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-amber-100">
            {visualType === 'joseon-court'
              ? '조선 풍류방의 대표 관악기'
              : '작고 맑은 우리 전통 소리, 단소'}
          </p>
        </div>
      );

    case 'posture-45':
      return (
        <div className="relative flex h-44 w-full items-center justify-center rounded-2xl bg-gradient-to-b from-sky-950/70 to-indigo-950/85 p-4">
          <div className="flex items-center gap-6">
            <div className="flex h-24 w-2 rounded-full bg-white/30" />
            <div className="h-28 w-4 origin-top -rotate-45 rounded-full bg-gradient-to-r from-amber-400 to-amber-200 shadow-lg animate-float-slow" />
            <span className="rounded-xl bg-sky-400/25 px-3 py-1.5 text-sm font-black text-sky-200">
              45° 기울기!
            </span>
          </div>
        </div>
      );

    case 'lip-embouchure':
      return (
        <div className="relative flex h-44 w-full flex-col items-center justify-center rounded-2xl bg-gradient-to-b from-indigo-950/80 to-sky-900/70 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-20 items-center justify-center rounded-full border-2 border-rose-300 bg-rose-400/30">
              <span className="h-2.5 w-6 rounded-full bg-sky-300 animate-pulse" />
            </div>
            <span className="text-xl text-sky-300 animate-breath-flow">💨</span>
            <div className="h-14 w-6 rounded-t-lg bg-amber-300 p-1">
              <div className="h-3 w-full rounded-b-full bg-stone-900" />
            </div>
          </div>
          <p className="mt-3 text-xs font-bold text-sky-100">
            미소 입술 + 가운데 좁은 숨길!
          </p>
        </div>
      );

    case 'belly-breath':
      return (
        <div className="relative flex h-44 w-full flex-col items-center justify-center rounded-2xl bg-gradient-to-b from-teal-950/80 to-emerald-950/80 p-4">
          <div className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-emerald-300/70 bg-emerald-400/30 text-xs font-black text-white shadow-[0_0_24px_rgba(52,211,153,0.45)] animate-ping" />
          <span className="absolute text-sm font-black text-emerald-100">
            복식 호흡 (아랫배 팽창!)
          </span>
        </div>
      );

    case 'pyeong-yeok':
      return (
        <div className="relative grid h-44 w-full grid-cols-2 gap-3 rounded-2xl bg-stone-950/80 p-4">
          <div className="flex flex-col items-center justify-center rounded-xl border border-sky-400/40 bg-sky-500/15 p-3 text-center">
            <span className="text-xs font-extrabold text-sky-300">
              평취 (기본음)
            </span>
            <div className="mt-2 h-2.5 w-full rounded-full bg-white/15">
              <div className="h-full w-1/2 rounded-full bg-sky-400" />
            </div>
            <span className="mt-1.5 text-[11px] text-sky-100">
              편안하고 고른 숨
            </span>
          </div>
          <div className="flex flex-col items-center justify-center rounded-xl border border-rose-400/40 bg-rose-500/15 p-3 text-center">
            <span className="text-xs font-extrabold text-rose-300">
              역취 (+1옥타브)
            </span>
            <div className="mt-2 h-2.5 w-full rounded-full bg-white/15">
              <div className="h-full w-5/6 rounded-full bg-rose-400 animate-pulse" />
            </div>
            <span className="mt-1.5 text-[11px] text-rose-100">
              가늘고 빠른 숨
            </span>
          </div>
        </div>
      );

    case 'sejong-create':
      return (
        <div className="relative flex h-44 w-full flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-amber-950/80 via-orange-950/70 to-stone-900 p-4">
          <div className="rounded-xl border-2 border-amber-300/60 bg-hanji px-5 py-3 text-stone-900 shadow-lg animate-float-slow">
            <p className="text-sm font-black">동양 최초 유량악보 · 정간보</p>
            <p className="mt-0.5 text-[11px] text-stone-600">
              세종실록 악보 · 음의 길이(박자) 표기!
            </p>
          </div>
        </div>
      );

    case 'jeong-grid':
      return (
        <div className="relative flex h-44 w-full items-center justify-center rounded-2xl bg-amber-950/80 p-4">
          <div className="grid grid-cols-3 gap-1 rounded-xl border-2 border-amber-300/70 bg-hanji p-2 text-stone-900 shadow-xl">
            {['중', '임', '무', '—', '황', '태', '황', '—', '중'].map(
              (cell, i) => (
                <div
                  key={i}
                  className={`flex h-9 w-11 items-center justify-center rounded border border-amber-800/35 text-sm font-black ${
                    i === 1 ? 'bg-amber-300 ring-2 ring-amber-600 animate-pulse' : 'bg-white/80'
                  }`}
                >
                  {cell}
                </div>
              ),
            )}
          </div>
        </div>
      );

    case 'read-order':
      return (
        <div className="relative flex h-44 w-full items-center justify-center gap-6 rounded-2xl bg-stone-900/90 p-4 text-white">
          <div className="flex flex-col items-center gap-1 rounded-xl border border-amber-300/40 bg-amber-500/15 px-4 py-2">
            <span className="text-xs font-bold text-amber-300">2번째 줄</span>
            <span className="text-lg">↓</span>
          </div>
          <span className="text-xl font-black text-amber-400">←</span>
          <div className="flex flex-col items-center gap-1 rounded-xl border-2 border-emerald-400 bg-emerald-500/20 px-4 py-2">
            <span className="text-xs font-bold text-emerald-300">1번째 줄 (시작)</span>
            <span className="text-lg animate-bounce">↓</span>
          </div>
        </div>
      );

    case 'yulmyeong-5':
      return (
        <div className="relative flex h-44 w-full flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-rose-950/80 to-amber-950/80 p-4">
          <div className="flex flex-wrap justify-center gap-2">
            {[
              { id: '중', hanja: '仲' },
              { id: '임', hanja: '林' },
              { id: '무', hanja: '無' },
              { id: '황', hanja: '潢' },
              { id: '태', hanja: '汰' },
            ].map((item, idx) => (
              <div
                key={item.id}
                style={{ animationDelay: `${idx * 0.12}s` }}
                className="flex h-14 w-12 flex-col items-center justify-center rounded-xl border border-amber-300 bg-white/95 text-stone-900 shadow-md animate-bounce"
              >
                <span className="text-base font-black">{item.id}</span>
                <span className="text-[10px] text-stone-500">{item.hanja}</span>
              </div>
            ))}
          </div>
        </div>
      );
  }
}

/**
 * 넷플릭스 스타일 가로 스크롤 [국악 이야기 갤러리] & 캐릭터 도슨트 숏폼 플레이어 모달.
 */
export function GugakStoryGallery({
  earnedStickers,
  learningXp,
  onStoryComplete,
}: GugakStoryGalleryProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [activeStory, setActiveStory] = useState<GugakStoryItem | null>(null);
  const [sceneIndex, setSceneIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [hasCompletedModal, setHasCompletedModal] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const speechSupported = isSpeechSupported();
  const audioEngineRef = useRef<SamulnoriAudioEngine | null>(null);
  const lastSpokenKeyRef = useRef<string | null>(null);
  const speechDoneKeyRef = useRef<string | null>(null);

  const getAudioEngine = () => {
    if (!audioEngineRef.current) {
      audioEngineRef.current = new SamulnoriAudioEngine();
    }
    return audioEngineRef.current;
  };

  const toggleVoice = () => {
    setVoiceEnabled((prev) => {
      const next = !prev;
      if (!next) {
        stopSpeech();
        audioEngineRef.current?.stop();
        lastSpokenKeyRef.current = null;
        setIsSpeaking(false);
      }
      return next;
    });
  };

  useEffect(() => {
    return () => {
      stopSpeech();
      audioEngineRef.current?.dispose();
      audioEngineRef.current = null;
    };
  }, []);

  const openStory = (story: GugakStoryItem) => {
    setActiveStory(story);
    setSceneIndex(0);
    setIsPlaying(true);
    setHasCompletedModal(false);
  };

  const closeStory = () => {
    stopSpeech();
    audioEngineRef.current?.stop();
    setIsSpeaking(false);
    setActiveStory(null);
    setIsPlaying(false);
  };

  const handleCompleteNow = (story: GugakStoryItem) => {
    if (!hasCompletedModal) {
      setHasCompletedModal(true);
      onStoryComplete?.(story.title, story.stickerLabel, story.xpReward);
    }
  };

  // 숏폼 애니메이션 + Web Speech 내레이션 동기화 타이머
  useEffect(() => {
    if (!activeStory || hasCompletedModal) {
      stopSpeech();
      audioEngineRef.current?.stop();
      lastSpokenKeyRef.current = null;
      speechDoneKeyRef.current = null;
      setIsSpeaking(false);
      return undefined;
    }

    if (!isPlaying) {
      if (voiceEnabled && speechSupported) {
        pauseSpeech();
      }
      audioEngineRef.current?.stop();
      setIsSpeaking(false);
      return undefined;
    }

    const scene = activeStory.scenes[sceneIndex];
    if (!scene) return undefined;

    const sceneKey = `${activeStory.id}:${sceneIndex}`;
    let advanceTimer: number | undefined;
    let safetyTimer: number | undefined;

    const advanceToNextScene = () => {
      if (sceneIndex < activeStory.scenes.length - 1) {
        setSceneIndex((prev) => prev + 1);
      } else {
        setIsPlaying(false);
        handleCompleteNow(activeStory);
      }
    };

    if (!voiceEnabled || !speechSupported) {
      stopSpeech();
      lastSpokenKeyRef.current = null;
      speechDoneKeyRef.current = null;
      setIsSpeaking(false);
      advanceTimer = window.setTimeout(advanceToNextScene, SCENE_DURATION_MS);
      return () => {
        if (advanceTimer) window.clearTimeout(advanceTimer);
      };
    }

    if (speechDoneKeyRef.current === sceneKey) {
      setIsSpeaking(false);
      advanceTimer = window.setTimeout(advanceToNextScene, 750);
      return () => {
        if (advanceTimer) window.clearTimeout(advanceTimer);
      };
    }

    const estimatedMaxMs = Math.max(8500, scene.docentLine.length * 165);
    safetyTimer = window.setTimeout(() => {
      speechDoneKeyRef.current = sceneKey;
      setIsSpeaking(false);
      advanceToNextScene();
    }, estimatedMaxMs);

    if (lastSpokenKeyRef.current === sceneKey && resumeSpeech()) {
      setIsSpeaking(true);
      return () => {
        if (advanceTimer) window.clearTimeout(advanceTimer);
        if (safetyTimer) window.clearTimeout(safetyTimer);
      };
    }

    lastSpokenKeyRef.current = sceneKey;
    speechDoneKeyRef.current = null;
    audioEngineRef.current?.stop();

    speakKorean(scene.docentLine, {
      rate: 0.98,
      pitch: activeStory.docentName === '꼬마 세종대왕' ? 1.12 : 1.04,
      onStart: () => setIsSpeaking(true),
      onEnd: () => {
        speechDoneKeyRef.current = sceneKey;
        setIsSpeaking(false);
        if (safetyTimer) window.clearTimeout(safetyTimer);
        advanceTimer = window.setTimeout(advanceToNextScene, 750);
      },
      onError: () => {
        speechDoneKeyRef.current = sceneKey;
        setIsSpeaking(false);
        if (safetyTimer) window.clearTimeout(safetyTimer);
        advanceTimer = window.setTimeout(advanceToNextScene, SCENE_DURATION_MS);
      },
    });

    return () => {
      if (advanceTimer) window.clearTimeout(advanceTimer);
      if (safetyTimer) window.clearTimeout(safetyTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStory, sceneIndex, isPlaying, hasCompletedModal, voiceEnabled, speechSupported]);

  const scrollGallery = (dir: 'left' | 'right') => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollBy({
      left: dir === 'left' ? -300 : 300,
      behavior: 'smooth',
    });
  };

  const currentScene = activeStory?.scenes[sceneIndex] ?? null;

  return (
    <>
      <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500 text-white shadow-xs">
              <Film className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-stone-900">
                국악 이야기 갤러리 (숏폼 애니메이션)
              </h2>
              <p className="text-xs text-stone-500">
                카드를 눌러 꼬마 세종대왕·단소 요정 도슨트와 함께 짧은 애니메이션을 시청해 보세요!
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleVoice}
              aria-pressed={voiceEnabled}
              title={voiceEnabled ? '음성 내레이션 끄기 (자막만 보기)' : '음성 내레이션 켜기'}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
                voiceEnabled
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  : 'border-stone-300 bg-stone-100 text-stone-600 hover:bg-stone-200'
              }`}
            >
              {voiceEnabled ? (
                <>
                  <Volume2 className="h-3.5 w-3.5" />
                  음성 ON
                </>
              ) : (
                <>
                  <VolumeX className="h-3.5 w-3.5" />
                  음성 OFF (음소거)
                </>
              )}
            </button>

            <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-extrabold text-amber-900">
              <Award className="h-3.5 w-3.5 text-amber-600" />
              스티커 {earnedStickers.length}/{GUGAK_STORIES.length} · {learningXp} EXP
            </span>

            <div className="hidden items-center gap-1 sm:flex">
              <button
                type="button"
                aria-label="왼쪽으로 스크롤"
                onClick={() => scrollGallery('left')}
                className="rounded-lg border border-stone-200 p-1.5 text-stone-600 hover:bg-stone-50"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="오른쪽으로 스크롤"
                onClick={() => scrollGallery('right')}
                className="rounded-lg border border-stone-200 p-1.5 text-stone-600 hover:bg-stone-50"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* 넷플릭스 스타일 가로 스크롤 카드 트랙 */}
        <div
          ref={scrollContainerRef}
          className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2"
        >
          {GUGAK_STORIES.map((story, idx) => {
            const hasSticker = earnedStickers.includes(story.stickerLabel);

            return (
              <button
                key={story.id}
                type="button"
                onClick={() => openStory(story)}
                className="group relative flex w-72 shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-stone-200 bg-stone-900 text-left shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-xl sm:w-80"
              >
                {/* 썸네일 비주얼 영역 */}
                <div
                  className={`relative flex h-44 w-full flex-col justify-between bg-gradient-to-br p-4 text-white ${story.gradientClass}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${story.accentBadgeClass}`}
                    >
                      EP {idx + 1} · {story.tag}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-xs">
                      <Clock className="h-3 w-3" />
                      {story.durationLabel}
                    </span>
                  </div>

                  {/* 중앙 재생 버튼 오버레이 + 도슨트 미니 캐릭터 */}
                  <div className="flex items-end justify-between">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/95 text-stone-900 shadow-lg transition-transform group-hover:scale-110">
                      <Play className="ml-0.5 h-5 w-5 fill-current" />
                    </div>
                    <img
                      src={story.docentAvatar}
                      alt={story.docentName}
                      className="h-16 w-16 object-contain drop-shadow-md transition-transform group-hover:scale-105"
                    />
                  </div>
                </div>

                {/* 하단 텍스트 영역 */}
                <div className="flex flex-1 flex-col justify-between bg-white p-4">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-base font-extrabold text-stone-900">
                        {story.title}
                      </h3>
                      {hasSticker && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          시청 완료 ✓
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-stone-600">
                      {story.subtitle}
                    </p>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-stone-100 pt-2.5 text-[11px] font-semibold">
                    <span className="text-amber-700">
                      도슨트: {story.docentName}
                    </span>
                    <span className="text-stone-500">+{story.xpReward} EXP</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 숏폼 애니메이션 시청 모달 (캐릭터 도슨트 자막 + 완료 스티커/경험치 보상) */}
      {activeStory && currentScene && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${activeStory.title} 애니메이션 시청`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/75 p-4 backdrop-blur-sm"
        >
          <div className="relative w-full max-w-xl overflow-hidden rounded-3xl border border-white/15 bg-stone-900 text-white shadow-2xl">
            {/* 상단 숏폼 스토리 세그먼트 진행 바 */}
            <div
              className="grid gap-1.5 px-4 pt-4"
              style={{
                gridTemplateColumns: `repeat(${activeStory.scenes.length}, minmax(0, 1fr))`,
              }}
            >
              {activeStory.scenes.map((scene, idx) => (
                <button
                  key={scene.id}
                  type="button"
                  aria-label={`${idx + 1}번째 장면으로 이동`}
                  onClick={() => {
                    stopSpeech();
                    lastSpokenKeyRef.current = null;
                    speechDoneKeyRef.current = null;
                    setSceneIndex(idx);
                    setHasCompletedModal(false);
                    setIsPlaying(true);
                  }}
                  className="h-1.5 overflow-hidden rounded-full bg-white/20"
                >
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      idx < sceneIndex || hasCompletedModal
                        ? 'w-full bg-amber-400'
                        : idx === sceneIndex
                          ? 'w-full bg-emerald-400 animate-pulse'
                          : 'w-0'
                    }`}
                  />
                </button>
              ))}
            </div>

            {/* 헤더 */}
            <div className="flex items-center justify-between gap-2 px-5 pt-3 pb-2">
              <div className="min-w-0">
                <span className="text-[11px] font-bold text-amber-300">
                  {activeStory.tag} · {sceneIndex + 1}/{activeStory.scenes.length}
                </span>
                <h3 className="truncate text-lg font-extrabold">
                  {activeStory.title}
                </h3>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={toggleVoice}
                  aria-pressed={voiceEnabled}
                  aria-label={voiceEnabled ? '음성 끄기 (음소거)' : '음성 켜기'}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
                    voiceEnabled
                      ? 'bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/50 hover:bg-emerald-500/35'
                      : 'bg-white/10 text-stone-300 ring-1 ring-white/20 hover:bg-white/20'
                  }`}
                >
                  {voiceEnabled ? (
                    <>
                      <Volume2 className="h-3.5 w-3.5" />
                      음성 ON
                    </>
                  ) : (
                    <>
                      <VolumeX className="h-3.5 w-3.5" />
                      음소거
                    </>
                  )}
                </button>
                <button
                  type="button"
                  aria-label="영상 닫기"
                  onClick={closeStory}
                  className="rounded-xl bg-white/10 p-2 text-stone-300 hover:bg-white/20 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* 메인 애니메이션 스테이지 + 도슨트 캐릭터 */}
            <div className="space-y-4 px-5 pb-5">
              <div className="rounded-2xl border border-white/10 bg-stone-950/60 p-3">
                <p className="mb-2 text-sm font-extrabold text-amber-200">
                  {currentScene.heading}
                </p>
                {isNewStoryVisualType(currentScene.visualType) ? (
                  <div className="relative flex min-h-[11rem] w-full items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-stone-900 via-slate-900 to-stone-800 py-3">
                    <NewStorySceneVisuals
                      scene={currentScene}
                      audioEngine={getAudioEngine()}
                      voiceEnabled={voiceEnabled}
                    />
                  </div>
                ) : (
                  <SceneAnimationStage visualType={currentScene.visualType} />
                )}
                <p className="mt-2.5 text-center text-xs font-medium text-stone-200">
                  {currentScene.caption}
                </p>
              </div>

              {/* 캐릭터 도슨트 자막 말풍선 */}
              <div className="flex items-center gap-3 rounded-2xl border border-amber-300/35 bg-gradient-to-r from-amber-500/20 to-rose-500/15 p-3.5">
                <img
                  src={activeStory.docentAvatar}
                  alt={activeStory.docentName}
                  className="h-16 w-16 shrink-0 object-contain drop-shadow-md animate-bounce"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-stone-950">
                      <Sparkles className="h-3 w-3" />
                      {activeStory.docentName} 도슨트
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        !voiceEnabled
                          ? 'bg-stone-700/80 text-stone-300'
                          : isSpeaking
                            ? 'bg-emerald-500/30 text-emerald-200 animate-pulse'
                            : 'bg-white/10 text-stone-300'
                      }`}
                    >
                      {!voiceEnabled
                        ? '음소거 (자막 학습)'
                        : isSpeaking
                          ? '음성 내레이션 재생 중'
                          : speechSupported
                            ? '음성 자막 동기화'
                            : '자막 모드'}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed font-semibold text-amber-50 sm:text-sm">
                    “{currentScene.docentLine}”
                  </p>
                </div>
              </div>

              {/* 시청 완료 시 칭찬 스티커 & 경험치 보상 카드 */}
              {hasCompletedModal && (
                <div className="rounded-2xl border-2 border-emerald-400 bg-gradient-to-r from-emerald-500/25 via-amber-500/20 to-emerald-500/25 p-4 text-center shadow-lg animate-fade-in-up">
                  <p className="text-xs font-extrabold text-emerald-300">
                    🎉 시청 완료! 도슨트 칭찬 보상 획득
                  </p>
                  <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                    <span className="rounded-full bg-amber-400 px-3 py-1 text-xs font-black text-stone-950 shadow-sm">
                      {activeStory.stickerLabel}
                    </span>
                    <span className="rounded-full bg-emerald-400 px-3 py-1 text-xs font-black text-stone-950 shadow-sm">
                      +{activeStory.xpReward} EXP
                    </span>
                  </div>
                </div>
              )}

              {/* 재생 / 장면 이동 컨트롤 */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={sceneIndex === 0}
                    onClick={() => {
                      stopSpeech();
                      lastSpokenKeyRef.current = null;
                      speechDoneKeyRef.current = null;
                      setHasCompletedModal(false);
                      setSceneIndex((prev) => Math.max(0, prev - 1));
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-stone-200 hover:bg-white/15 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    이전
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (hasCompletedModal) {
                        stopSpeech();
                        lastSpokenKeyRef.current = null;
                        speechDoneKeyRef.current = null;
                        setSceneIndex(0);
                        setHasCompletedModal(false);
                        setIsPlaying(true);
                      } else {
                        setIsPlaying((prev) => !prev);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-stone-950 hover:bg-amber-300"
                  >
                    {hasCompletedModal ? (
                      <>
                        <RotateCcw className="h-3.5 w-3.5" />
                        다시 보기
                      </>
                    ) : isPlaying ? (
                      <>
                        <Pause className="h-3.5 w-3.5" />
                        일시정지
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" />
                        이어 보기
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (sceneIndex < activeStory.scenes.length - 1) {
                        setSceneIndex((prev) => prev + 1);
                      } else {
                        setIsPlaying(false);
                        handleCompleteNow(activeStory);
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-stone-200 hover:bg-white/15"
                  >
                    {sceneIndex < activeStory.scenes.length - 1 ? '다음' : '완료하기'}
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={closeStory}
                  className="rounded-xl bg-white/10 px-3.5 py-2 text-xs font-semibold text-stone-200 hover:bg-white/20"
                >
                  닫기
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
