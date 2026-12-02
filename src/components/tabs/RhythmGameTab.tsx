import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Drum,
  Gamepad2,
  Music,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
} from 'lucide-react';
import {
  JANGDAN_PRESETS,
  type JangdanId,
  type JangdanPreset,
  type JangguStroke,
  type RhythmGameMode,
} from '../../constants/jangdanPresets';
import { FolkTransportEngine } from '../../utils/folkBgmPlayer';
import { JangdanAudioEngine } from '../../utils/jangdanEngine';
import {
  RhythmReportModal,
  type NoteOutcome,
} from '../rhythm/RhythmReportModal';

interface RhythmGameTabProps {
  onGameComplete?: (jangdanName: string, score: number) => void;
}

type ActiveStroke = Exclude<JangguStroke, null>;

interface FallingBeatNote {
  id: number;
  stroke: ActiveStroke;
  trackIndex: number; // 0: 덩, 1: 쿵, 2: 따
  measureIndex: number;
  spawnTimeMs: number;
  targetTimeMs: number;
  groupIndex: number;
  status: 'pending' | 'hit' | 'missed';
}

interface BurstParticle {
  id: number;
  xPercent: number;
  yPercent: number;
  tx: number;
  ty: number;
  variant: 'star' | 'spark' | 'dot';
  colorClass: string;
}

const STROKE_TRACKS: Array<{
  stroke: ActiveStroke;
  role: string;
  keyHint: string;
  noteClass: string;
  ringClass: string;
}> = [
  {
    stroke: '덩',
    role: '합장단 (양손)',
    keyHint: '1 / A',
    noteClass: 'border-amber-300 bg-amber-500 text-white',
    ringClass: 'border-amber-400 hover:bg-amber-500/20',
  },
  {
    stroke: '쿵',
    role: '궁편 (왼손)',
    keyHint: '2 / S',
    noteClass: 'border-sky-300 bg-sky-500 text-white',
    ringClass: 'border-sky-400 hover:bg-sky-500/20',
  },
  {
    stroke: '따',
    role: '채편 (오른손)',
    keyHint: '3 / D',
    noteClass: 'border-emerald-300 bg-emerald-500 text-white',
    ringClass: 'border-emerald-400 hover:bg-emerald-500/20',
  },
];

const CHUIMSAE_PHRASES = [
  '얼쑤!',
  '잘한다!',
  '좋다!',
  '지화자!',
  '으쓱으쓱!',
] as const;

const TRAVEL_TIME_MS = 2200;
const LEAD_IN_SEC = TRAVEL_TIME_MS / 1000;
const PERFECT_WINDOW_MS = 155;
const GOOD_WINDOW_MS = 330;

interface JangdanMascotProps {
  src: string;
  alt: string;
  positionClass: string;
  glowClass: string;
  chuimsaeText: string | null;
  chuimsaeBubbleClass: string;
  chuimsaePointerClass: string;
  chuimsaeLabel: string;
  perfectLabel: string;
  perfectBadgeClass: string;
  missLabel: string;
  missBadgeClass: string;
  mood: 'idle' | 'perfect' | 'good' | 'miss';
}

function JangdanMascot({
  src,
  alt,
  positionClass,
  glowClass,
  chuimsaeText,
  chuimsaeBubbleClass,
  chuimsaePointerClass,
  chuimsaeLabel,
  perfectLabel,
  perfectBadgeClass,
  missLabel,
  missBadgeClass,
  mood,
}: JangdanMascotProps) {
  return (
    <div
      className={`pointer-events-none absolute bottom-25 z-20 flex flex-col items-center transition-all duration-200 ${positionClass} ${
        chuimsaeText || mood === 'perfect'
          ? `scale-115 -translate-y-2.5 ${glowClass}`
          : mood === 'good'
            ? 'scale-105 -translate-y-1'
            : mood === 'miss'
              ? 'scale-95 translate-y-1 grayscale-[35%] opacity-85 animate-wiggle'
              : 'scale-100'
      }`}
    >
      {chuimsaeText ? (
        <div
          className={`relative mb-1 rounded-2xl border-2 px-3 py-1 text-xs font-black shadow-lg animate-bounce ${chuimsaeBubbleClass}`}
        >
          {chuimsaeLabel}
          <span
            aria-hidden="true"
            className={`absolute -bottom-1.5 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rotate-45 border-r-2 border-b-2 ${chuimsaePointerClass}`}
          />
        </div>
      ) : mood === 'perfect' ? (
        <span
          className={`mb-0.5 rounded-full px-2 py-0.5 text-[10px] font-black shadow-sm ${perfectBadgeClass}`}
        >
          {perfectLabel}
        </span>
      ) : mood === 'miss' ? (
        <span
          className={`mb-0.5 rounded-full px-2 py-0.5 text-[10px] font-black shadow-sm ${missBadgeClass}`}
        >
          {missLabel}
        </span>
      ) : null}
      <img
        src={src}
        alt={alt}
        className="h-16 w-16 object-contain drop-shadow-md sm:h-20 sm:w-20"
      />
    </div>
  );
}

/**
 * [장단 리듬 게임] 전용 컴포넌트.
 * - 민요 연동형: 세마치(밀양 아리랑), 자진모리(군밤 타령), 휘모리(흥타령) BGM + 장단 노트 동기화
 * - 장단 전용 연습: 중모리, 중중모리, 굿거리 (특정 곡 없이 장구·꽹과리 비트만 반복)
 * - Tone.Player + Tone.Transport로 BGM 박자, 틱, 낙하 노트를 완벽 동기화
 */
export function RhythmGameTab({ onGameComplete }: RhythmGameTabProps) {
  const [gameMode, setGameMode] = useState<RhythmGameMode>('folk-song');
  const [selectedJangdanId, setSelectedJangdanId] =
    useState<JangdanId>('semachi');
  const [bpm, setBpm] = useState<number>(JANGDAN_PRESETS[0].defaultBpm);

  // 배경음악(BGM) & 장구 효과음(SFX) 개별 볼륨
  const [bgmVolume, setBgmVolume] = useState<number>(0.7);
  const [sfxVolume, setSfxVolume] = useState<number>(0.85);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isStartingAudio, setIsStartingAudio] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [scorePoints, setScorePoints] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [pressedTrack, setPressedTrack] = useState<number | null>(null);
  const [judgement, setJudgement] = useState<{
    text: string;
    tone: 'neutral' | 'perfect' | 'good' | 'miss';
  }>({ text: '준비됨', tone: 'neutral' });
  const [notes, setNotes] = useState<FallingBeatNote[]>([]);

  const [outcomes, setOutcomes] = useState<NoteOutcome[]>([]);
  const [isReportOpen, setIsReportOpen] = useState(false);

  const [activeStepIdx, setActiveStepIdx] = useState<number>(-1);
  const [shakeKey, setShakeKey] = useState(0);
  const [particles, setParticles] = useState<BurstParticle[]>([]);
  const [mascotMood, setMascotMood] = useState<
    'idle' | 'perfect' | 'good' | 'miss'
  >('idle');
  const [chuimsaeText, setChuimsaeText] = useState<string | null>(null);

  const jangdanAudioRef = useRef<JangdanAudioEngine | null>(null);
  const transportEngineRef = useRef<FolkTransportEngine | null>(null);
  const rafRef = useRef<number | null>(null);
  const notesRef = useRef<FallingBeatNote[]>([]);
  const outcomesRef = useRef<NoteOutcome[]>([]);
  const particleIdRef = useRef(0);
  const moodTimerRef = useRef<number | null>(null);
  const chuimsaeTimerRef = useRef<number | null>(null);
  const chuimsaeCountRef = useRef(0);
  const sfxVolumeRef = useRef(sfxVolume);

  sfxVolumeRef.current = sfxVolume;

  const availablePresets = useMemo(() => {
    if (gameMode === 'folk-song') {
      return JANGDAN_PRESETS.filter((p) => p.folkSong !== null);
    }
    return JANGDAN_PRESETS.filter((p) => p.folkSong === null);
  }, [gameMode]);

  const selectedJangdan: JangdanPreset = useMemo(
    () =>
      JANGDAN_PRESETS.find((j) => j.id === selectedJangdanId) ??
      availablePresets[0] ??
      JANGDAN_PRESETS[0],
    [availablePresets, selectedJangdanId],
  );

  const useBgmForRound =
    gameMode === 'folk-song' && selectedJangdan.folkSong !== null;
  const measuresPerRound = useBgmForRound ? 8 : 4;

  useEffect(() => {
    const jangdan = new JangdanAudioEngine();
    const transportEngine = new FolkTransportEngine();
    jangdanAudioRef.current = jangdan;
    transportEngineRef.current = transportEngine;

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
      if (moodTimerRef.current !== null) {
        window.clearTimeout(moodTimerRef.current);
      }
      if (chuimsaeTimerRef.current !== null) {
        window.clearTimeout(chuimsaeTimerRef.current);
      }
      transportEngine.dispose();
      jangdan.dispose();
      transportEngineRef.current = null;
      jangdanAudioRef.current = null;
    };
  }, []);

  // BGM 볼륨 슬라이더 실시간 반영
  useEffect(() => {
    transportEngineRef.current?.setBgmVolume(useBgmForRound ? bgmVolume : 0);
  }, [bgmVolume, useBgmForRound]);

  const triggerMascotMood = useCallback(
    (mood: 'perfect' | 'good' | 'miss') => {
      if (moodTimerRef.current !== null) {
        window.clearTimeout(moodTimerRef.current);
      }
      setMascotMood(mood);
      moodTimerRef.current = window.setTimeout(() => {
        setMascotMood('idle');
      }, 650);
    },
    [],
  );

  const triggerChuimsae = useCallback((phrase?: string) => {
    if (chuimsaeTimerRef.current !== null) {
      window.clearTimeout(chuimsaeTimerRef.current);
    }
    const chosen =
      phrase ??
      CHUIMSAE_PHRASES[chuimsaeCountRef.current % CHUIMSAE_PHRASES.length];
    chuimsaeCountRef.current += 1;
    setChuimsaeText(chosen);
    chuimsaeTimerRef.current = window.setTimeout(() => {
      setChuimsaeText(null);
    }, 1500);
  }, []);

  const spawnParticles = useCallback(
    (
      xPercent: number,
      yPercent: number,
      colorClass: string,
      count = 8,
      variant: 'star' | 'spark' | 'dot' = 'dot',
    ) => {
      const batch: BurstParticle[] = Array.from({ length: count }).map(
        (_, i) => {
          particleIdRef.current += 1;
          const angle = (Math.PI * 2 * i) / count + Math.random() * 0.45;
          const dist = 28 + Math.random() * 44;
          return {
            id: particleIdRef.current,
            xPercent,
            yPercent,
            tx: Math.round(Math.cos(angle) * dist),
            ty: Math.round(Math.sin(angle) * dist),
            variant,
            colorClass,
          };
        },
      );

      setParticles((prev) => [...prev.slice(-36), ...batch]);
      window.setTimeout(() => {
        const ids = new Set(batch.map((b) => b.id));
        setParticles((prev) => prev.filter((p) => !ids.has(p.id)));
      }, 650);
    },
    [],
  );

  /**
   * 선택한 장단의 구음(덩, 쿵, 따) 패턴을 Tone.Transport 시간축과 일치하는 3트랙 노트로 생성합니다.
   */
  const buildJangdanSchedule = useCallback(() => {
    const stepMs =
      ((60 / bpm) * 1000) / selectedJangdan.subdivisionsPerBeat;
    const firstBeatTimeMs = LEAD_IN_SEC * 1000;
    const scheduled: FallingBeatNote[] = [];
    let noteCounter = 1;
    let globalStep = 0;

    for (let measure = 0; measure < measuresPerRound; measure += 1) {
      selectedJangdan.groups.forEach((group, groupIdx) => {
        group.steps.forEach((step) => {
          if (step.stroke) {
            const trackIndex = STROKE_TRACKS.findIndex(
              (t) => t.stroke === step.stroke,
            );
            const targetTimeMs = firstBeatTimeMs + globalStep * stepMs;
            scheduled.push({
              id: noteCounter,
              stroke: step.stroke,
              trackIndex,
              measureIndex: measure,
              spawnTimeMs: targetTimeMs - TRAVEL_TIME_MS,
              targetTimeMs,
              groupIndex: groupIdx,
              status: 'pending',
            });
            noteCounter += 1;
          }
          globalStep += 1;
        });
      });
    }

    return scheduled;
  }, [bpm, measuresPerRound, selectedJangdan]);

  const stopGame = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    transportEngineRef.current?.stopSession();
    setIsPlaying(false);
    setIsStartingAudio(false);
    setActiveStepIdx(-1);
    setElapsedMs(0);
  }, []);

  const handleStepTick = useCallback(
    (stepCursor: number) => {
      const idx = stepCursor % selectedJangdan.pattern.length;
      const step = selectedJangdan.pattern[idx];
      setActiveStepIdx(idx);

      if (step.stroke) {
        const vol = sfxVolumeRef.current;
        if (vol > 0.01) {
          jangdanAudioRef.current?.playStroke(step.stroke, 0.58 * vol);
          if (idx === 0) {
            jangdanAudioRef.current?.playKkwaenggwariAccent(0.14 * vol);
          }
        }
        if (step.intensity === 'strong') {
          setShakeKey((prev) => prev + 1);
          spawnParticles(50, 18, 'text-amber-300', 8, 'star');
        } else if (step.intensity === 'medium') {
          spawnParticles(50, 18, 'bg-sky-400', 5, 'spark');
        } else {
          spawnParticles(83, 18, 'bg-emerald-400', 5, 'spark');
        }
      }
    },
    [selectedJangdan.pattern, spawnParticles],
  );

  const startGame = useCallback(async () => {
    if (isStartingAudio) return;
    setIsStartingAudio(true);

    try {
      const scheduled = buildJangdanSchedule();
      notesRef.current = scheduled;
      outcomesRef.current = [];
      setNotes(scheduled);
      setOutcomes([]);
      setIsReportOpen(false);
      setScorePoints(0);
      setCombo(0);
      setMaxCombo(0);
      setElapsedMs(0);
      setChuimsaeText(null);
      setJudgement({
        text: useBgmForRound
          ? `${selectedJangdan.folkSong?.title} 박자에 맞춰 치세요!`
          : '장구·꽹과리 비트에 맞춰 치세요!',
        tone: 'neutral',
      });

      await transportEngineRef.current?.startSession({
        preset: selectedJangdan,
        bpm,
        useBgm: useBgmForRound,
        bgmVolume,
        leadInSec: LEAD_IN_SEC,
        onStepTick: handleStepTick,
      });

      setIsPlaying(true);
    } finally {
      setIsStartingAudio(false);
    }
  }, [
    bgmVolume,
    bpm,
    buildJangdanSchedule,
    handleStepTick,
    isStartingAudio,
    selectedJangdan,
    useBgmForRound,
  ]);

  const resetGame = useCallback(() => {
    stopGame();
    notesRef.current = [];
    outcomesRef.current = [];
    setNotes([]);
    setOutcomes([]);
    setIsReportOpen(false);
    setScorePoints(0);
    setCombo(0);
    setMaxCombo(0);
    setChuimsaeText(null);
    setJudgement({ text: '준비됨', tone: 'neutral' });
  }, [stopGame]);

  const triggerTrackHit = useCallback(
    (trackIndex: number) => {
      const trackInfo = STROKE_TRACKS[trackIndex];
      if (!trackInfo) return;

      setPressedTrack(trackIndex);
      window.setTimeout(() => {
        setPressedTrack((curr) => (curr === trackIndex ? null : curr));
      }, 130);

      if (sfxVolumeRef.current > 0.01) {
        jangdanAudioRef.current?.playStroke(
          trackInfo.stroke,
          0.95 * sfxVolumeRef.current,
        );
      }

      if (!isPlaying) return;

      const currentTransportMs =
        transportEngineRef.current?.getTransportElapsedMs() ?? 0;

      const target = notesRef.current.find(
        (item) =>
          item.status === 'pending' &&
          item.trackIndex === trackIndex &&
          Math.abs(currentTransportMs - item.targetTimeMs) <= GOOD_WINDOW_MS,
      );

      if (!target) {
        setCombo(0);
        setJudgement({ text: `Miss (${trackInfo.stroke})`, tone: 'miss' });
        triggerMascotMood('miss');
        return;
      }

      const delta = Math.abs(currentTransportMs - target.targetTimeMs);
      target.status = 'hit';
      const isPerfect = delta <= PERFECT_WINDOW_MS;

      outcomesRef.current.push({
        groupIndex: target.groupIndex,
        stroke: target.stroke,
        result: isPerfect ? 'perfect' : 'good',
      });
      setOutcomes([...outcomesRef.current]);
      setNotes([...notesRef.current]);

      setScorePoints((prev) => prev + (isPerfect ? 100 : 60));
      setCombo((prev) => {
        const next = prev + 1;
        setMaxCombo((m) => Math.max(m, next));
        return next;
      });
      setJudgement({
        text: isPerfect
          ? `Perfect! (${trackInfo.stroke})`
          : `Good! (${trackInfo.stroke})`,
        tone: isPerfect ? 'perfect' : 'good',
      });
      triggerMascotMood(isPerfect ? 'perfect' : 'good');

      const trackX = trackIndex * 33.33 + 16.67;
      // 별 가루 & 불꽃 시각 효과
      spawnParticles(
        trackX,
        74,
        isPerfect ? 'text-amber-300' : 'text-sky-300',
        isPerfect ? 9 : 5,
        'star',
      );
      spawnParticles(
        trackX,
        74,
        isPerfect ? 'bg-rose-400' : 'bg-emerald-400',
        isPerfect ? 8 : 5,
        'spark',
      );

      // 한 장단(Measure) 내 모든 노트를 실수 없이 완벽히 성공하면 추임새 말풍선 + 축하 불꽃
      const measureNotes = notesRef.current.filter(
        (n) => n.measureIndex === target.measureIndex,
      );
      const isMeasureCleared =
        measureNotes.length > 0 &&
        measureNotes.every((n) => n.status === 'hit');

      if (isMeasureCleared) {
        triggerChuimsae();
        spawnParticles(22, 58, 'text-yellow-300', 10, 'star');
        spawnParticles(78, 58, 'bg-amber-400', 10, 'spark');
      }
    },
    [isPlaying, spawnParticles, triggerChuimsae, triggerMascotMood],
  );

  // Tone.Transport 기준 프레임 동기화 루프 (낙하 노트 위치 · Miss 판정 · 라운드 종료)
  useEffect(() => {
    if (!isPlaying) return undefined;

    const tick = () => {
      const currentTransportMs =
        transportEngineRef.current?.getTransportElapsedMs() ?? 0;
      setElapsedMs(currentTransportMs);

      let changed = false;

      for (const note of notesRef.current) {
        if (
          note.status === 'pending' &&
          currentTransportMs - note.targetTimeMs > GOOD_WINDOW_MS
        ) {
          note.status = 'missed';
          changed = true;
          outcomesRef.current.push({
            groupIndex: note.groupIndex,
            stroke: note.stroke,
            result: 'miss',
          });
          setOutcomes([...outcomesRef.current]);
          setCombo(0);
          setJudgement({ text: `Miss (${note.stroke})`, tone: 'miss' });
          triggerMascotMood('miss');
        }
      }

      if (changed) {
        setNotes([...notesRef.current]);
      }

      const allFinished =
        notesRef.current.length > 0 &&
        notesRef.current.every((n) => n.status !== 'pending');

      if (allFinished) {
        const finalScore = outcomesRef.current.reduce(
          (sum, item) =>
            sum +
            (item.result === 'perfect'
              ? 100
              : item.result === 'good'
                ? 60
                : 0),
          0,
        );
        transportEngineRef.current?.stopSession();
        setIsPlaying(false);
        setActiveStepIdx(-1);
        setElapsedMs(0);
        setJudgement({ text: '장단 완주! 얼쑤!', tone: 'perfect' });
        triggerChuimsae('얼쑤! 완주!');
        setIsReportOpen(true);
        const sessionLabel =
          useBgmForRound && selectedJangdan.folkSong
            ? `${selectedJangdan.name} (${selectedJangdan.folkSong.title})`
            : selectedJangdan.name;
        onGameComplete?.(sessionLabel, finalScore);
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, [
    isPlaying,
    onGameComplete,
    selectedJangdan.folkSong,
    selectedJangdan.name,
    triggerChuimsae,
    triggerMascotMood,
    useBgmForRound,
  ]);

  // 키보드 단축키 (1/A = 덩, 2/S = 쿵, 3/D = 따)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const key = e.key.toLowerCase();
      if (key === '1' || key === 'a') triggerTrackHit(0);
      else if (key === '2' || key === 's') triggerTrackHit(1);
      else if (key === '3' || key === 'd') triggerTrackHit(2);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [triggerTrackHit]);

  const handleModeChange = (nextMode: RhythmGameMode) => {
    if (nextMode === gameMode) return;
    resetGame();
    setGameMode(nextMode);
    const matchingPresets =
      nextMode === 'folk-song'
        ? JANGDAN_PRESETS.filter((p) => p.folkSong !== null)
        : JANGDAN_PRESETS.filter((p) => p.folkSong === null);
    if (matchingPresets[0]) {
      setSelectedJangdanId(matchingPresets[0].id);
      setBpm(matchingPresets[0].defaultBpm);
    }
  };

  const handleSelectJangdan = (preset: JangdanPreset) => {
    resetGame();
    setSelectedJangdanId(preset.id);
    setBpm(preset.defaultBpm);
  };

  let groupStepOffset = 0;

  return (
    <>
      <section className="mx-auto max-w-5xl space-y-5">
        {/* 상단: 모드 전환(민요 연동형 / 장단 전용 연습) & 장단 선택 & 볼륨/BPM 조절 */}
        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                <Drum className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-base font-bold text-stone-900">
                  장단 리듬 게임 모드 선택
                </h2>
                <p className="text-xs text-stone-500">
                  대표 민요 BGM에 맞추는 민요 연동형과 순수 비트 집중 연습 모드를 골라 보세요.
                </p>
              </div>
            </div>

            {/* 2가지 모드 세분화 탭 */}
            <div className="inline-flex rounded-xl border border-stone-200 bg-stone-100 p-1">
              <button
                type="button"
                onClick={() => handleModeChange('folk-song')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all ${
                  gameMode === 'folk-song'
                    ? 'bg-amber-500 text-white shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Music className="h-3.5 w-3.5" />
                민요 연동형 (BGM)
              </button>
              <button
                type="button"
                onClick={() => handleModeChange('beat-only')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all ${
                  gameMode === 'beat-only'
                    ? 'bg-bamboo-600 text-white shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Drum className="h-3.5 w-3.5" />
                장단 전용 연습
              </button>
            </div>
          </div>

          {/* 모드별 장단 카드 목록 */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {availablePresets.map((preset) => {
              const isSelected = preset.id === selectedJangdan.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectJangdan(preset)}
                  className={`rounded-xl border p-3 text-left transition-all ${
                    isSelected
                      ? 'border-bamboo-600 bg-bamboo-50 text-bamboo-900 ring-1 ring-bamboo-500/30'
                      : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-extrabold">{preset.name}</span>
                    {preset.folkSong ? (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                        ♪ {preset.folkSong.title}
                      </span>
                    ) : (
                      <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-bold text-stone-600">
                        비트 집중
                      </span>
                    )}
                  </div>
                  <span className="mt-1 block text-[11px] font-semibold text-amber-700">
                    {preset.meter}
                  </span>
                  <span className="block text-[10px] text-stone-500">
                    {preset.folkSong ? preset.folkSong.subtitle : preset.tempoLabel}
                  </span>
                </button>
              );
            })}
          </div>

          {/* 구음 패턴 + BPM + 배경음악/장구 효과음 개별 볼륨 슬라이더 */}
          <div className="mt-3 flex flex-col gap-3 rounded-xl bg-stone-50 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="font-semibold text-stone-700">
                {selectedJangdan.name} · {selectedJangdan.description}
              </span>

              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 font-bold text-bamboo-700">
                  <span>BPM {bpm}</span>
                  <input
                    type="range"
                    min={selectedJangdan.minBpm}
                    max={selectedJangdan.maxBpm}
                    step={2}
                    value={bpm}
                    disabled={isPlaying}
                    onChange={(e) => setBpm(Number(e.target.value))}
                    className="w-24 accent-bamboo-600 disabled:opacity-50"
                  />
                </label>

                <label
                  className={`flex items-center gap-2 font-semibold ${
                    useBgmForRound ? 'text-amber-800' : 'text-stone-400'
                  }`}
                  title={
                    useBgmForRound
                      ? '민요 배경음악 볼륨'
                      : '장단 전용 연습에서는 BGM이 재생되지 않습니다.'
                  }
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>BGM {Math.round(bgmVolume * 100)}%</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={bgmVolume}
                    disabled={!useBgmForRound}
                    onChange={(e) => setBgmVolume(Number(e.target.value))}
                    className="w-20 accent-amber-500 disabled:opacity-40"
                  />
                </label>

                <label className="flex items-center gap-2 font-semibold text-stone-700">
                  <Drum className="h-3.5 w-3.5 text-emerald-600" />
                  <span>장구 {Math.round(sfxVolume * 100)}%</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={sfxVolume}
                    onChange={(e) => setSfxVolume(Number(e.target.value))}
                    className="w-20 accent-emerald-600"
                  />
                </label>
              </div>
            </div>

            <div
              className={`grid grid-cols-1 gap-2 ${
                selectedJangdan.groups.length === 4
                  ? 'sm:grid-cols-4'
                  : 'sm:grid-cols-3'
              }`}
            >
              {selectedJangdan.groups.map((group) => {
                const baseOffset = groupStepOffset;
                groupStepOffset += group.steps.length;

                return (
                  <div
                    key={group.groupLabel}
                    className="rounded-lg border border-stone-200 bg-white p-2"
                  >
                    <p className="mb-1.5 text-[10px] font-semibold text-stone-500">
                      {group.groupLabel}
                    </p>
                    <div
                      className={`grid gap-1 ${
                        group.steps.length === 2 ? 'grid-cols-2' : 'grid-cols-3'
                      }`}
                    >
                      {group.steps.map((step, sIdx) => {
                        const globalIdx = baseOffset + sIdx;
                        const isActive = activeStepIdx === globalIdx;
                        return (
                          <div
                            key={globalIdx}
                            className={`flex h-7 items-center justify-center rounded-md border text-xs font-extrabold transition-all ${
                              isActive
                                ? step.intensity === 'strong'
                                  ? 'scale-110 border-amber-500 bg-amber-500 text-white shadow-sm'
                                  : step.stroke
                                    ? 'scale-105 border-emerald-500 bg-emerald-500 text-white'
                                    : 'border-stone-400 bg-stone-300 text-stone-700'
                                : step.stroke
                                  ? 'border-stone-200 bg-stone-50 text-stone-800'
                                  : 'border-dashed border-stone-200 bg-white text-stone-300'
                            }`}
                          >
                            {step.stroke ?? '·'}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* 하단: 3트랙 (덩 / 쿵 / 따) 리듬 게임 보드 */}
        <div
          key={shakeKey}
          className={`rounded-2xl border border-stone-200 bg-white p-5 shadow-sm ${
            shakeKey > 0 ? 'animate-beat-shake' : ''
          }`}
        >
          {/* 상단 현재 학습 장단 & 연습곡 정보 배지 + 컨트롤 */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-bamboo-600 text-white shadow-xs">
                <Gamepad2 className="h-5 w-5" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-extrabold text-amber-900">
                    현재 학습 장단: {selectedJangdan.name}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-extrabold ${
                      useBgmForRound
                        ? 'border-rose-300 bg-rose-50 text-rose-800'
                        : 'border-stone-200 bg-stone-100 text-stone-600'
                    }`}
                  >
                    <Sparkles className="h-3 w-3" />
                    연습곡:{' '}
                    {useBgmForRound && selectedJangdan.folkSong
                      ? selectedJangdan.folkSong.title
                      : '장구·꽹과리 비트 (곡 없음)'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-stone-500">
                  Tone.Transport 박자에 맞춰 하단 덩(1/A), 쿵(2/S), 따(3/D)를 치면 한 장단 성공 시 추임새가 터집니다!
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {outcomes.length > 0 && !isPlaying && (
                <button
                  type="button"
                  onClick={() => setIsReportOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-bamboo-500 bg-bamboo-50 px-3 py-2 text-xs font-semibold text-bamboo-700 hover:bg-bamboo-100"
                >
                  <BarChart3 className="h-3.5 w-3.5" />
                  결과 리포트
                </button>
              )}

              <button
                type="button"
                disabled={isStartingAudio}
                onClick={isPlaying ? stopGame : () => void startGame()}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-60 ${
                  isPlaying
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-bamboo-600 hover:bg-bamboo-700'
                }`}
              >
                {isPlaying ? (
                  <>
                    <Pause className="h-3.5 w-3.5" />
                    중지
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    {isStartingAudio ? '음원 로딩 중...' : '게임 시작'}
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={resetGame}
                aria-label="게임 초기화"
                className="rounded-xl border border-stone-200 p-2 text-stone-600 hover:bg-stone-50"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* 점수 · 판정(마스코트 리액션) · 콤보 바 */}
          <div className="mb-4 grid grid-cols-3 items-center gap-3 rounded-xl bg-stone-900 px-4 py-3 text-center text-white">
            <div>
              <p className="text-[10px] text-stone-400">점수</p>
              <p className="text-lg font-extrabold text-amber-400">
                {scorePoints}
              </p>
            </div>
            <div className="flex items-center justify-center gap-2">
              <img
                key={
                  mascotMood === 'perfect'
                    ? `pop-${scorePoints}`
                    : 'mascot-idle'
                }
                src="/mascot.svg"
                alt="판정 마스코트"
                className={`h-10 w-10 shrink-0 object-contain transition-transform ${
                  mascotMood === 'perfect'
                    ? 'animate-excellent-pop drop-shadow-[0_0_10px_rgba(52,211,153,0.9)]'
                    : mascotMood === 'miss'
                      ? 'scale-90 opacity-80 animate-wiggle'
                      : ''
                }`}
              />
              <div className="text-left">
                <p className="text-[10px] text-stone-400">박자 판정</p>
                <p
                  className={`text-sm font-extrabold ${
                    judgement.tone === 'perfect'
                      ? 'text-emerald-400'
                      : judgement.tone === 'good'
                        ? 'text-sky-400'
                        : judgement.tone === 'miss'
                          ? 'text-rose-400'
                          : 'text-stone-300'
                  }`}
                >
                  {judgement.text}
                </p>
              </div>
            </div>
            <div>
              <p className="text-[10px] text-stone-400">콤보</p>
              <p className="text-lg font-extrabold text-sky-400">
                {combo} COMBO
              </p>
            </div>
          </div>

          {/* 3트랙(덩 / 쿵 / 따) 노트 낙하 영역 */}
          <div className="relative h-96 overflow-hidden rounded-xl border border-stone-800 bg-gradient-to-b from-stone-950 via-stone-900 to-amber-950/60">
            <div className="grid h-full grid-cols-3">
              {STROKE_TRACKS.map((track) => (
                <div
                  key={track.stroke}
                  className="border-r border-white/10 last:border-r-0"
                />
              ))}
            </div>

            {/* 히트 판정선 */}
            <div className="pointer-events-none absolute inset-x-0 bottom-24 h-1 bg-emerald-400/85 shadow-[0_0_12px_rgba(52,211,153,0.95)]" />

            {/* 장단 도우미 캐릭터 (좌: 장구 치는 소녀, 우: 한복 토끼) */}
            <JangdanMascot
              src="/janggu_girl.png"
              alt="장구 치는 소녀"
              positionClass="left-3"
              glowClass="drop-shadow-[0_0_12px_rgba(52,211,153,0.8)]"
              chuimsaeText={chuimsaeText}
              chuimsaeBubbleClass="border-amber-300 bg-amber-400 text-stone-950"
              chuimsaePointerClass="border-amber-300 bg-amber-400"
              chuimsaeLabel={`${chuimsaeText ?? ''} 🎉`}
              perfectLabel="Perfect! ✨"
              perfectBadgeClass="bg-emerald-500 text-white"
              missLabel="💦 앗!"
              missBadgeClass="bg-rose-500 text-white"
              mood={mascotMood}
            />

            <JangdanMascot
              src="/rabbit.png"
              alt="한복 토끼"
              positionClass="right-3"
              glowClass="drop-shadow-[0_0_12px_rgba(251,191,36,0.85)]"
              chuimsaeText={chuimsaeText}
              chuimsaeBubbleClass="border-emerald-300 bg-emerald-400 text-stone-950"
              chuimsaePointerClass="border-emerald-300 bg-emerald-400"
              chuimsaeLabel="잘한다! ✨"
              perfectLabel="최고야! 🎉"
              perfectBadgeClass="bg-amber-400 text-stone-900"
              missLabel="💦 으앙"
              missBadgeClass="bg-stone-600 text-white"
              mood={mascotMood}
            />

            {/* 별 가루 & 불꽃 파티클 효과 */}
            {particles.map((pt) =>
              pt.variant === 'star' ? (
                <span
                  key={pt.id}
                  style={
                    {
                      left: `${pt.xPercent}%`,
                      top: `${pt.yPercent}%`,
                      '--tx': `${pt.tx}px`,
                      '--ty': `${pt.ty}px`,
                    } as React.CSSProperties
                  }
                  className={`pointer-events-none absolute text-base leading-none font-black animate-particle-burst drop-shadow-[0_0_6px_rgba(253,224,71,0.9)] ${pt.colorClass}`}
                >
                  ★
                </span>
              ) : (
                <span
                  key={pt.id}
                  style={
                    {
                      left: `${pt.xPercent}%`,
                      top: `${pt.yPercent}%`,
                      '--tx': `${pt.tx}px`,
                      '--ty': `${pt.ty}px`,
                    } as React.CSSProperties
                  }
                  className={`pointer-events-none absolute rounded-full animate-particle-burst ${
                    pt.variant === 'spark'
                      ? 'h-3 w-3 shadow-[0_0_8px_rgba(255,255,255,0.85)]'
                      : 'h-2.5 w-2.5'
                  } ${pt.colorClass}`}
                />
              ),
            )}

            {/* 떨어지는 구음 노트 (덩, 쿵, 따) — Tone.Transport 시간 동기화 */}
            {notes
              .filter((n) => n.status === 'pending')
              .map((note) => {
                const progress =
                  (elapsedMs - note.spawnTimeMs) / TRAVEL_TIME_MS;
                if (progress < -0.1 || progress > 1.15) return null;

                const topPercent = Math.min(82, Math.max(-8, progress * 75));
                const leftPercent = note.trackIndex * 33.333 + 16.667;

                return (
                  <div
                    key={note.id}
                    style={{
                      top: `${topPercent}%`,
                      left: `${leftPercent}%`,
                    }}
                    className={`pointer-events-none absolute flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-xl font-black shadow-lg ${
                      STROKE_TRACKS[note.trackIndex].noteClass
                    }`}
                  >
                    {note.stroke}
                  </div>
                );
              })}

            {/* 하단 3개 구음 타격 버튼 (덩, 쿵, 따 — 트랙과 1:1 정렬) */}
            <div className="absolute inset-x-0 bottom-0 grid h-24 grid-cols-3 items-center border-t border-amber-700/40 bg-gradient-to-b from-amber-900/50 to-stone-950/95">
              {STROKE_TRACKS.map((track, idx) => {
                const isPressed = pressedTrack === idx;
                return (
                  <div
                    key={track.stroke}
                    className="flex flex-col items-center justify-center gap-1"
                  >
                    <button
                      type="button"
                      aria-label={`${track.stroke} (${track.role})`}
                      onPointerDown={() => triggerTrackHit(idx)}
                      className={`flex h-13 w-20 items-center justify-center rounded-2xl border-[3px] transition-all duration-75 ${
                        track.ringClass
                      } ${
                        isPressed
                          ? 'scale-95 bg-emerald-500 text-white shadow-[0_0_16px_rgba(16,185,129,0.9)]'
                          : 'bg-stone-900/90 text-white shadow-inner'
                      }`}
                    >
                      <span className="text-xl font-black">{track.stroke}</span>
                    </button>
                    <span className="text-[10px] font-semibold text-amber-200">
                      {track.role} · {track.keyHint}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <RhythmReportModal
        isOpen={isReportOpen}
        jangdan={selectedJangdan}
        totalScore={scorePoints}
        maxCombo={maxCombo}
        outcomes={outcomes}
        onRetry={() => void startGame()}
        onClose={() => setIsReportOpen(false)}
      />
    </>
  );
}
