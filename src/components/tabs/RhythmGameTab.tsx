import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Drum,
  Gamepad2,
  Music,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import {
  JANGDAN_PRESETS,
  extractYouTubeVideoId,
  formatJangdanGueumText,
  type JangdanId,
  type JangdanPreset,
  type JangguStroke,
  type RhythmGameMode,
} from '../../constants/jangdanPresets';
import { FolkTransportEngine } from '../../utils/folkBgmPlayer';
import {
  JangdanAudioEngine,
  ToneJangdanPreviewEngine,
} from '../../utils/jangdanEngine';
import {
  BEAT_ONLY_DURATION_SEC,
  DEFAULT_FALLBACK_DURATION_SEC,
  FADE_OUT_DURATION_MS,
  NOTE_SPAWN_CUTOFF_MS,
  computeStagePlayDurationSec,
  formatTimeMMSS,
} from '../../utils/rhythmStageTimer';
import { FullscreenButton } from '../common/FullscreenButton';
import {
  JangguDrumPad,
  type JangguRipple,
  type JangguSide,
} from '../rhythm/JangguDrumPad';
import {
  RhythmReportModal,
  type NoteOutcome,
} from '../rhythm/RhythmReportModal';
import {
  YouTubeAudioPlayer,
  type YouTubeAudioPlayerHandle,
} from '../rhythm/YouTubeAudioPlayer';

interface RhythmGameTabProps {
  onGameComplete?: (jangdanName: string, score: number) => void;
}

type ActiveStroke = Exclude<JangguStroke, null>;

interface FallingBeatNote {
  id: number;
  stroke: ActiveStroke;
  gueum: string;
  trackIndex: number; // 0: 쿵, 1: 덩, 2: 덕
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

const TRACK_INDEX_KUNG = 0;
const TRACK_INDEX_DEONG = 1;
const TRACK_INDEX_DEOK = 2;

const STROKE_TRACKS: Array<{
  stroke: ActiveStroke;
  role: string;
  keyHint: string;
  noteClass: string;
}> = [
  {
    stroke: '쿵',
    role: '궁편 (왼쪽)',
    keyHint: 'F',
    noteClass: 'border-sky-300 bg-sky-500 text-white',
  },
  {
    stroke: '덩',
    role: '합장단 (양손 동시)',
    keyHint: 'F + J 동시',
    noteClass: 'border-amber-300 bg-amber-500 text-white',
  },
  {
    stroke: '덕',
    role: '채편 (오른쪽)',
    keyHint: 'J',
    noteClass: 'border-emerald-300 bg-emerald-500 text-white',
  },
];

const CHORD_WINDOW_MS = 120;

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

  const [screen, setScreen] = useState<'select' | 'play'>('select');
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isStartingAudio, setIsStartingAudio] = useState(false);
  const [youtubeBgmStatus, setYoutubeBgmStatus] = useState<
    'idle' | 'loading' | 'playing' | 'paused' | 'error'
  >('idle');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [stageDurationSec, setStageDurationSec] = useState<number>(
    DEFAULT_FALLBACK_DURATION_SEC,
  );
  const [isTimeLimited, setIsTimeLimited] = useState(false);
  const [isFadingOut, setIsFadingOut] = useState(false);
  const [scorePoints, setScorePoints] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [leftPressed, setLeftPressed] = useState(false);
  const [rightPressed, setRightPressed] = useState(false);
  const [drumRipples, setDrumRipples] = useState<JangguRipple[]>([]);
  const [judgement, setJudgement] = useState<{
    text: string;
    tone: 'neutral' | 'perfect' | 'good' | 'miss';
  }>({ text: '준비됨', tone: 'neutral' });
  const [notes, setNotes] = useState<FallingBeatNote[]>([]);

  const [outcomes, setOutcomes] = useState<NoteOutcome[]>([]);
  const [isReportOpen, setIsReportOpen] = useState(false);

  const [activeStepIdx, setActiveStepIdx] = useState<number>(-1);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const [previewActiveStepIdx, setPreviewActiveStepIdx] = useState<number>(-1);
  const [previewRepeat, setPreviewRepeat] = useState<number>(1);
  const [shakeKey, setShakeKey] = useState(0);
  const [particles, setParticles] = useState<BurstParticle[]>([]);
  const [chuimsaeText, setChuimsaeText] = useState<string | null>(null);

  const jangdanAudioRef = useRef<JangdanAudioEngine | null>(null);
  const previewEngineRef = useRef<ToneJangdanPreviewEngine | null>(null);
  const transportEngineRef = useRef<FolkTransportEngine | null>(null);
  const youtubePlayerRef = useRef<YouTubeAudioPlayerHandle | null>(null);
  const rafRef = useRef<number | null>(null);
  const notesRef = useRef<FallingBeatNote[]>([]);
  const outcomesRef = useRef<NoteOutcome[]>([]);
  const particleIdRef = useRef(0);
  const rippleIdRef = useRef(0);
  const noteIdCounterRef = useRef(1);
  const nextSpawnMeasureRef = useRef(0);
  const stageDurationMsRef = useRef(DEFAULT_FALLBACK_DURATION_SEC * 1000);
  const durationResolvedRef = useRef(false);
  const fadeStartedRef = useRef(false);
  const pendingTapRef = useRef<{
    side: JangguSide;
    pressedAt: number;
    transportMs: number;
    timerId: number;
  } | null>(null);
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
  const activeYoutubeVideoId = useMemo(
    () =>
      selectedJangdan.folkSong?.youtubeVideoId ??
      extractYouTubeVideoId(selectedJangdan.folkSong?.youtubeUrl),
    [selectedJangdan.folkSong],
  );

  useEffect(() => {
    const jangdan = new JangdanAudioEngine();
    const previewEngine = new ToneJangdanPreviewEngine();
    const transportEngine = new FolkTransportEngine();
    jangdanAudioRef.current = jangdan;
    previewEngineRef.current = previewEngine;
    transportEngineRef.current = transportEngine;

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
      if (chuimsaeTimerRef.current !== null) {
        window.clearTimeout(chuimsaeTimerRef.current);
      }
      if (pendingTapRef.current !== null) {
        window.clearTimeout(pendingTapRef.current.timerId);
        pendingTapRef.current = null;
      }
      youtubePlayerRef.current?.stop();
      previewEngine.dispose();
      transportEngine.dispose();
      jangdan.dispose();
      previewEngineRef.current = null;
      transportEngineRef.current = null;
      jangdanAudioRef.current = null;
    };
  }, []);

  // BGM 볼륨 슬라이더 실시간 반영 (YouTube & 폴백 엔진 동시 반영)
  useEffect(() => {
    const vol = useBgmForRound ? bgmVolume : 0;
    youtubePlayerRef.current?.setVolume(vol);
    transportEngineRef.current?.setBgmVolume(vol);
  }, [bgmVolume, useBgmForRound]);

  // 장구 효과음 볼륨 변경 시 미리 듣기 출력 음량도 함께 반영
  useEffect(() => {
    previewEngineRef.current?.setVolume(sfxVolume);
  }, [sfxVolume]);

  const stopPreview = useCallback(() => {
    previewEngineRef.current?.stopPreview();
    setIsPreviewPlaying(false);
    setPreviewActiveStepIdx(-1);
    setPreviewRepeat(1);
  }, []);

  const togglePreview = useCallback(async () => {
    if (isPreviewPlaying) {
      stopPreview();
      return;
    }
    setIsPreviewPlaying(true);
    setPreviewActiveStepIdx(-1);
    setPreviewRepeat(1);
    await previewEngineRef.current?.startPreview(
      selectedJangdan,
      bpm,
      sfxVolume,
      (stepIdx, repeatNo) => {
        setPreviewActiveStepIdx(stepIdx);
        setPreviewRepeat(repeatNo);
      },
      () => {
        setIsPreviewPlaying(false);
        setPreviewActiveStepIdx(-1);
        setPreviewRepeat(1);
      },
      2,
    );
  }, [bpm, isPreviewPlaying, selectedJangdan, sfxVolume, stopPreview]);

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
   * 현재 음원 길이(또는 2분 제한)와 Tone.Transport 진행 시점에 맞춰
   * 선택한 장단의 구음(덩, 쿵, 덕) 노트를 끊임없이 반복 생성(Loop)합니다.
   * - 종료 직전(NOTE_SPAWN_CUTOFF_MS) 이후의 노트는 생성하지 않아 남은 노트를 깔끔히 처리하고 종료합니다.
   */
  const spawnMeasuresUpTo = useCallback(
    (currentTransportMs: number): boolean => {
      const stepMs =
        ((60 / bpm) * 1000) / selectedJangdan.subdivisionsPerBeat;
      const measureSteps = selectedJangdan.pattern.length;
      const measureDurationMs = measureSteps * stepMs;
      const firstBeatTimeMs = LEAD_IN_SEC * 1000;
      const cutoffMs = Math.max(
        firstBeatTimeMs + stepMs,
        stageDurationMsRef.current - NOTE_SPAWN_CUTOFF_MS,
      );
      const spawnHorizonMs = Math.min(
        currentTransportMs + TRAVEL_TIME_MS + 1800,
        cutoffMs,
      );

      let added = false;
      while (
        firstBeatTimeMs + nextSpawnMeasureRef.current * measureDurationMs <=
        spawnHorizonMs
      ) {
        const measureIdx = nextSpawnMeasureRef.current;
        let stepInMeasure = 0;

        selectedJangdan.groups.forEach((group, groupIdx) => {
          group.steps.forEach((step) => {
            if (step.stroke) {
              const targetTimeMs =
                firstBeatTimeMs +
                (measureIdx * measureSteps + stepInMeasure) * stepMs;
              if (targetTimeMs <= cutoffMs) {
                const trackIndex = STROKE_TRACKS.findIndex(
                  (t) => t.stroke === step.stroke,
                );
                notesRef.current.push({
                  id: noteIdCounterRef.current,
                  stroke: step.stroke,
                  gueum: step.gueum ?? step.stroke,
                  trackIndex,
                  measureIndex: measureIdx,
                  spawnTimeMs: targetTimeMs - TRAVEL_TIME_MS,
                  targetTimeMs,
                  groupIndex: groupIdx,
                  status: 'pending',
                });
                noteIdCounterRef.current += 1;
                added = true;
              }
            }
            stepInMeasure += 1;
          });
        });

        nextSpawnMeasureRef.current += 1;
      }

      return added;
    },
    [bpm, selectedJangdan],
  );

  const handleDurationDetected = useCallback((rawDurationSec: number) => {
    if (!useBgmForRound || rawDurationSec <= 0) return;
    const resolution = computeStagePlayDurationSec(rawDurationSec);
    durationResolvedRef.current = true;
    stageDurationMsRef.current = resolution.stageDurationSec * 1000;
    setStageDurationSec(resolution.stageDurationSec);
    setIsTimeLimited(resolution.isTimeLimited);

    // 음원 길이가 초기 추정보다 짧아진 경우, 아직 낙하 시작 전인 컷오프 이후 미래 노트 정리
    const currentMs =
      transportEngineRef.current?.getTransportElapsedMs() ?? 0;
    const cutoffMs = stageDurationMsRef.current - NOTE_SPAWN_CUTOFF_MS;
    const prevLen = notesRef.current.length;
    notesRef.current = notesRef.current.filter(
      (n) =>
        n.status !== 'pending' ||
        n.targetTimeMs <= cutoffMs ||
        n.spawnTimeMs <= currentMs,
    );
    if (notesRef.current.length !== prevLen) {
      setNotes([...notesRef.current]);
    }
  }, [useBgmForRound]);

  const stopGame = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (pendingTapRef.current !== null) {
      window.clearTimeout(pendingTapRef.current.timerId);
      pendingTapRef.current = null;
    }
    youtubePlayerRef.current?.stop();
    transportEngineRef.current?.stopSession();
    fadeStartedRef.current = false;
    durationResolvedRef.current = false;
    setIsPlaying(false);
    setIsPaused(false);
    setIsFadingOut(false);
    setIsStartingAudio(false);
    setActiveStepIdx(-1);
    setElapsedMs(0);
  }, []);

  const pauseGame = useCallback(() => {
    if (!isPlaying) return;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (pendingTapRef.current !== null) {
      window.clearTimeout(pendingTapRef.current.timerId);
      pendingTapRef.current = null;
    }
    transportEngineRef.current?.pauseSession();
    youtubePlayerRef.current?.pause();
    setIsPlaying(false);
    setIsPaused(true);
    setJudgement({ text: '일시정지됨', tone: 'neutral' });
  }, [isPlaying]);

  const resumeGame = useCallback(async () => {
    if (!isPaused) return;
    if (useBgmForRound && activeYoutubeVideoId) {
      youtubePlayerRef.current?.resume();
    }
    await transportEngineRef.current?.resumeSession();
    setIsPaused(false);
    setIsPlaying(true);
    setJudgement({ text: '연주 재개! 리듬에 맞추세요!', tone: 'neutral' });
  }, [activeYoutubeVideoId, isPaused, useBgmForRound]);

  const handleStepTick = useCallback(
    (stepCursor: number) => {
      const idx = stepCursor % selectedJangdan.pattern.length;
      const step = selectedJangdan.pattern[idx];

      // 빈칸('') 박자에서는 구음 하이라이트를 이동하지 않고 직전 발음 칸에 유지
      if (step.stroke) {
        setActiveStepIdx(idx);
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
          spawnParticles(16.67, 18, 'bg-sky-400', 5, 'spark');
        } else {
          spawnParticles(83.33, 18, 'bg-emerald-400', 5, 'spark');
        }
      }
    },
    [selectedJangdan.pattern, spawnParticles],
  );

  const startGame = useCallback(async () => {
    if (isStartingAudio) return;
    stopPreview();
    setIsStartingAudio(true);

    try {
      const initialDurationSec = useBgmForRound
        ? DEFAULT_FALLBACK_DURATION_SEC
        : BEAT_ONLY_DURATION_SEC;

      notesRef.current = [];
      outcomesRef.current = [];
      noteIdCounterRef.current = 1;
      nextSpawnMeasureRef.current = 0;
      durationResolvedRef.current = false;
      fadeStartedRef.current = false;
      stageDurationMsRef.current = initialDurationSec * 1000;

      setStageDurationSec(initialDurationSec);
      setIsTimeLimited(false);
      setIsFadingOut(false);

      // 초기 리드인 구간 노트 선행 생성
      spawnMeasuresUpTo(0);
      setNotes([...notesRef.current]);
      setOutcomes([]);
      setIsReportOpen(false);
      setScorePoints(0);
      setCombo(0);
      setMaxCombo(0);
      setElapsedMs(0);
      setIsPaused(false);
      setChuimsaeText(null);
      setScreen('play');
      setJudgement({
        text: useBgmForRound
          ? `${selectedJangdan.folkSong?.title} 박자에 맞춰 치세요!`
          : '장구·꽹과리 비트에 맞춰 치세요!',
        tone: 'neutral',
      });

      // 곡별 유튜브 BGM 스트리밍 재생 (로컬/동일 오디오 버그 제거)
      const useYouTubeStream = Boolean(useBgmForRound && activeYoutubeVideoId);
      if (useYouTubeStream && activeYoutubeVideoId) {
        void youtubePlayerRef.current?.play(activeYoutubeVideoId, bgmVolume);
      } else {
        youtubePlayerRef.current?.stop();
      }

      await transportEngineRef.current?.startSession({
        preset: selectedJangdan,
        bpm,
        useBgm: useBgmForRound && !useYouTubeStream,
        bgmVolume,
        leadInSec: LEAD_IN_SEC,
        onStepTick: handleStepTick,
      });

      // 재생 직후 이미 메타데이터가 캐시된 경우 getDuration() 즉시 반영
      if (useYouTubeStream) {
        const cachedDur = youtubePlayerRef.current?.getDuration() ?? 0;
        if (cachedDur > 0) {
          handleDurationDetected(cachedDur);
        }
      }

      setIsPlaying(true);
    } finally {
      setIsStartingAudio(false);
    }
  }, [
    activeYoutubeVideoId,
    bgmVolume,
    bpm,
    handleDurationDetected,
    handleStepTick,
    isStartingAudio,
    selectedJangdan,
    spawnMeasuresUpTo,
    stopPreview,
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

  const exitToMenu = useCallback(() => {
    resetGame();
    setScreen('select');
  }, [resetGame]);

  const emitDrumRipple = useCallback(
    (side: JangguSide, kind: 'kung' | 'deok' | 'deong') => {
      rippleIdRef.current += 1;
      const id = rippleIdRef.current;
      setDrumRipples((prev) => [...prev.slice(-8), { id, side, kind }]);
      window.setTimeout(() => {
        setDrumRipples((prev) => prev.filter((r) => r.id !== id));
      }, 460);
    },
    [],
  );

  const flashDrumSide = useCallback((side: JangguSide) => {
    if (side === 'left') {
      setLeftPressed(true);
      window.setTimeout(() => setLeftPressed(false), 120);
    } else {
      setRightPressed(true);
      window.setTimeout(() => setRightPressed(false), 120);
    }
  }, []);

  const triggerTrackHit = useCallback(
    (trackIndex: number, capturedTransportMs?: number) => {
      const trackInfo = STROKE_TRACKS[trackIndex];
      if (!trackInfo) return;

      if (sfxVolumeRef.current > 0.01) {
        jangdanAudioRef.current?.playStroke(
          trackInfo.stroke,
          0.95 * sfxVolumeRef.current,
        );
      }

      if (!isPlaying || isPaused) return;

      const currentTransportMs =
        capturedTransportMs ??
        transportEngineRef.current?.getTransportElapsedMs() ??
        0;

      const target = notesRef.current.find(
        (item) =>
          item.status === 'pending' &&
          item.trackIndex === trackIndex &&
          Math.abs(currentTransportMs - item.targetTimeMs) <= GOOD_WINDOW_MS,
      );

      if (!target) {
        setCombo(0);
        setJudgement({ text: `Miss (${trackInfo.stroke})`, tone: 'miss' });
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
          ? `Perfect! (${target.gueum})`
          : `Good! (${target.gueum})`,
        tone: isPerfect ? 'perfect' : 'good',
      });

      const trackX = trackIndex * 33.33 + 16.67;
      // 별 가루 & 불꽃 시각 효과
      spawnParticles(
        trackX,
        88,
        isPerfect ? 'text-amber-300' : 'text-sky-300',
        isPerfect ? 9 : 5,
        'star',
      );
      spawnParticles(
        trackX,
        88,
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
        spawnParticles(22, 65, 'text-yellow-300', 10, 'star');
        spawnParticles(78, 65, 'bg-amber-400', 10, 'spark');
      }
    },
    [isPaused, isPlaying, spawnParticles, triggerChuimsae],
  );

  /**
   * 멀티터치 및 120ms 동시 타격 허용 오차 판정:
   * - 왼쪽(Lane 0) 단독 = 쿵(TRACK_INDEX_KUNG = 0)
   * - 오른쪽(Lane 2) 단독 = 덕(TRACK_INDEX_DEOK = 2)
   * - 양쪽이 120ms 이내 간격으로 눌리면 가운데(Lane 1) '덩'(TRACK_INDEX_DEONG = 1)으로 합산 판정
   */
  const handleJangguSidePress = useCallback(
    (side: JangguSide) => {
      flashDrumSide(side);
      const nowMs = performance.now();
      const pressTransportMs =
        transportEngineRef.current?.getTransportElapsedMs() ?? 0;

      const prevPending = pendingTapRef.current;
      if (prevPending) {
        window.clearTimeout(prevPending.timerId);
        pendingTapRef.current = null;

        if (
          prevPending.side !== side &&
          nowMs - prevPending.pressedAt <= CHORD_WINDOW_MS
        ) {
          emitDrumRipple('left', 'deong');
          emitDrumRipple('right', 'deong');
          triggerTrackHit(
            TRACK_INDEX_DEONG,
            (prevPending.transportMs + pressTransportMs) / 2,
          );
          return;
        }

        // 같은 쪽을 연속 빠르게 누른 경우 직전 입력을 먼저 단독 타격으로 확정
        emitDrumRipple(
          prevPending.side,
          prevPending.side === 'left' ? 'kung' : 'deok',
        );
        triggerTrackHit(
          prevPending.side === 'left' ? TRACK_INDEX_KUNG : TRACK_INDEX_DEOK,
          prevPending.transportMs,
        );
      }

      emitDrumRipple(side, side === 'left' ? 'kung' : 'deok');
      const timerId = window.setTimeout(() => {
        if (pendingTapRef.current?.timerId !== timerId) return;
        pendingTapRef.current = null;
        triggerTrackHit(
          side === 'left' ? TRACK_INDEX_KUNG : TRACK_INDEX_DEOK,
          pressTransportMs,
        );
      }, CHORD_WINDOW_MS);

      pendingTapRef.current = {
        side,
        pressedAt: nowMs,
        transportMs: pressTransportMs,
        timerId,
      };
    },
    [emitDrumRipple, flashDrumSide, triggerTrackHit],
  );

  // Tone.Transport 기준 프레임 동기화 루프 (동적 노트 생성 · 페이드아웃 · Miss 판정 · 라운드 종료)
  useEffect(() => {
    if (!isPlaying) return undefined;

    const tick = () => {
      const currentTransportMs =
        transportEngineRef.current?.getTransportElapsedMs() ?? 0;
      setElapsedMs(currentTransportMs);

      // 1) YouTube getDuration() 미감지 시 백업 폴링 확인
      if (useBgmForRound && !durationResolvedRef.current) {
        const detected = youtubePlayerRef.current?.getDuration() ?? 0;
        if (detected > 0) {
          handleDurationDetected(detected);
        }
      }

      // 2) 플레이 타임(음원 길이 또는 2분) 종료 직전까지 BPM에 맞춰 장단 노트 반복 생성
      let changed = spawnMeasuresUpTo(currentTransportMs);

      // 3) 지나친 노트 Miss 처리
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
          setJudgement({ text: `Miss (${note.gueum})`, tone: 'miss' });
        }
      }

      if (changed) {
        setNotes([...notesRef.current]);
      }

      // 4) 종료/2분 제한 3초 전 음악 서서히 페이드아웃(Fade out)
      const stageLimitMs = stageDurationMsRef.current;
      if (
        !fadeStartedRef.current &&
        currentTransportMs >= Math.max(0, stageLimitMs - FADE_OUT_DURATION_MS)
      ) {
        fadeStartedRef.current = true;
        setIsFadingOut(true);
        youtubePlayerRef.current?.fadeOut(FADE_OUT_DURATION_MS);
        transportEngineRef.current?.setBgmVolume(0);
      }

      // 5) 플레이 타임에 도달하고 남은 노트가 모두 처리되었으면 자연스럽게 완주 종료
      const noPendingNotes = notesRef.current.every(
        (n) => n.status !== 'pending',
      );
      const reachedStageEnd = currentTransportMs >= stageLimitMs;

      if (reachedStageEnd && noPendingNotes) {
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
        youtubePlayerRef.current?.stop();
        transportEngineRef.current?.stopSession();
        fadeStartedRef.current = false;
        setIsPlaying(false);
        setIsPaused(false);
        setIsFadingOut(false);
        setActiveStepIdx(-1);
        setElapsedMs(stageLimitMs);
        setJudgement({
          text: isTimeLimited ? '2분 챌린지 완주! 얼쑤!' : '장단 완주! 얼쑤!',
          tone: 'perfect',
        });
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
    handleDurationDetected,
    isPlaying,
    isTimeLimited,
    onGameComplete,
    selectedJangdan.folkSong,
    selectedJangdan.name,
    spawnMeasuresUpTo,
    triggerChuimsae,
    useBgmForRound,
  ]);

  // 키보드 단축키: F = 궁편(쿵), J = 채편(덕), F+J 동시(120ms 이내) = 덩 (+ 보조 1/A, 2/S, 3/D)
  useEffect(() => {
    if (screen !== 'play') return undefined;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const key = e.key.toLowerCase();
      if (key === 'f') {
        handleJangguSidePress('left');
      } else if (key === 'j') {
        handleJangguSidePress('right');
      } else if (key === '1' || key === 'a') {
        flashDrumSide('left');
        flashDrumSide('right');
        emitDrumRipple('left', 'deong');
        emitDrumRipple('right', 'deong');
        triggerTrackHit(TRACK_INDEX_DEONG);
      } else if (key === '2' || key === 's') {
        flashDrumSide('left');
        emitDrumRipple('left', 'kung');
        triggerTrackHit(TRACK_INDEX_KUNG);
      } else if (key === '3' || key === 'd') {
        flashDrumSide('right');
        emitDrumRipple('right', 'deok');
        triggerTrackHit(TRACK_INDEX_DEOK);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    emitDrumRipple,
    flashDrumSide,
    handleJangguSidePress,
    screen,
    triggerTrackHit,
  ]);

  const handleModeChange = (nextMode: RhythmGameMode) => {
    if (nextMode === gameMode) return;
    stopPreview();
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
    stopPreview();
    resetGame();
    setSelectedJangdanId(preset.id);
    setBpm(preset.defaultBpm);
  };

  let groupStepOffset = 0;

  return (
    <>
      <YouTubeAudioPlayer
        ref={youtubePlayerRef}
        onStatusChange={setYoutubeBgmStatus}
        onDurationDetected={handleDurationDetected}
      />
      <section className="mx-auto max-w-5xl space-y-5">
        {/* 게임 선택 화면: 모드 전환 / 장단 선택 / 볼륨·BPM / 구음 미리보기 / [게임 시작] */}
        {screen === 'select' && (
        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                <Drum className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-base font-bold text-stone-900">
                  장단 리듬 게임 스테이지 선택
                </h2>
                <p className="text-xs text-stone-500">
                  대표 민요 유튜브 BGM과 함께하는 민요 연동형 또는 비트 집중 연습 스테이지를 선택하세요.
                </p>
              </div>
            </div>

            {/* 2가지 모드 세분화 탭 + 전체 화면 */}
            <div className="flex flex-wrap items-center gap-2">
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
                  민요 연동형 (유튜브 BGM)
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
              <FullscreenButton compact />
            </div>
          </div>

          {/* 모드별 장단 카드 목록 (4개 민요 스테이지 포함) */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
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
                  <div className="flex items-center justify-between gap-1.5">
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
                    onChange={(e) => {
                      stopPreview();
                      setBpm(Number(e.target.value));
                    }}
                    className="w-24 accent-bamboo-600"
                  />
                </label>

                <label
                  className={`flex items-center gap-2 font-semibold ${
                    useBgmForRound ? 'text-amber-800' : 'text-stone-400'
                  }`}
                  title={
                    useBgmForRound
                      ? '유튜브 배경음악 볼륨'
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

            {/* 구음 텍스트 중앙 표시 + 미리 듣기(2회 반복 후 자동 정지) 컨트롤 */}
            <div className="flex flex-col items-center gap-2.5 rounded-xl border border-amber-200/80 bg-white px-4 py-3 text-center">
              <div className="flex flex-wrap items-center justify-center gap-2">
                <span className="text-[11px] font-bold text-amber-800">
                  {selectedJangdan.name} 구음 패턴
                </span>
                {isPreviewPlaying && (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                    재생 중 ({previewRepeat}/2회)
                  </span>
                )}
              </div>

              <div
                aria-label={`장단 구음: ${formatJangdanGueumText(selectedJangdan)}`}
                className="flex flex-wrap items-center justify-center gap-1.5 font-mono text-base font-black sm:text-lg"
              >
                {selectedJangdan.pattern.map((step, idx) => {
                  const token = step.gueum ?? step.stroke ?? '-';
                  const isActive =
                    isPreviewPlaying && previewActiveStepIdx === idx;
                  return (
                    <span
                      key={`preview-text-${idx}`}
                      className={`inline-flex min-w-[1.6rem] items-center justify-center rounded-lg px-1.5 py-0.5 transition-all duration-150 ${
                        isActive
                          ? step.intensity === 'strong'
                            ? 'scale-125 bg-amber-500 text-white shadow-md ring-2 ring-amber-300'
                            : 'scale-125 bg-emerald-500 text-white shadow-md ring-2 ring-emerald-300'
                          : step.stroke
                            ? 'text-stone-800'
                            : 'text-stone-400'
                      }`}
                    >
                      {token}
                    </span>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => void togglePreview()}
                className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-bold shadow-xs transition-colors ${
                  isPreviewPlaying
                    ? 'bg-rose-600 text-white hover:bg-rose-700'
                    : 'bg-amber-500 text-white hover:bg-amber-600'
                }`}
              >
                {isPreviewPlaying ? (
                  <>
                    <Square className="h-3.5 w-3.5 fill-current" />
                    정지
                  </>
                ) : (
                  <>
                    <Volume2 className="h-3.5 w-3.5" />
                    미리 듣기
                  </>
                )}
              </button>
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
                        const label = step.gueum ?? step.stroke ?? '-';
                        const isActive =
                          isPreviewPlaying && previewActiveStepIdx === globalIdx;
                        return (
                          <div
                            key={globalIdx}
                            className={`flex h-7 items-center justify-center rounded-md border font-extrabold transition-all ${
                              label.length >= 4
                                ? 'text-[10px]'
                                : label.length >= 2
                                  ? 'text-[11px]'
                                  : 'text-xs'
                            } ${
                              isActive
                                ? step.intensity === 'strong'
                                  ? 'scale-105 border-amber-500 bg-amber-500 text-white shadow-sm'
                                  : 'scale-105 border-emerald-500 bg-emerald-500 text-white shadow-sm'
                                : step.stroke
                                  ? 'border-stone-200 bg-stone-50 text-stone-800'
                                  : 'border-dashed border-stone-200 bg-white text-stone-300'
                            }`}
                          >
                            {label}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 선택 화면 하단 [게임 시작] 바 */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-4">
            <div className="text-xs text-stone-500">
              {useBgmForRound && selectedJangdan.folkSong ? (
                <span>
                  🎵 선택된 BGM:{' '}
                  <strong className="text-stone-800">
                    {selectedJangdan.name} - {selectedJangdan.folkSong.title}
                  </strong>{' '}
                  (유튜브 오디오 스트리밍)
                </span>
              ) : (
                <span>🥁 장구·꽹과리 리듬 비트로 시작합니다.</span>
              )}
            </div>

            <button
              type="button"
              disabled={isStartingAudio}
              onClick={() => void startGame()}
              className="inline-flex items-center gap-2 rounded-xl bg-bamboo-600 px-6 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-bamboo-700 disabled:opacity-60"
            >
              <Play className="h-4 w-4 fill-current" />
              {isStartingAudio ? '음원 준비 중...' : '게임 시작'}
            </button>
          </div>
        </div>
        )}

        {/* 게임 플레이 화면: 상단 [일시정지/재개] + [종료(메뉴로)] + 3트랙 보드 */}
        {screen === 'play' && (
        <div
          key={shakeKey}
          className={`rounded-2xl border border-stone-200 bg-white p-5 shadow-sm ${
            shakeKey > 0 ? 'animate-beat-shake' : ''
          }`}
        >
          {/* 상단 현재 학습 장단 & 연습곡 정보 배지 + [일시정지/재개] + [종료(메뉴로)] */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-bamboo-600 text-white shadow-xs">
                <Gamepad2 className="h-5 w-5" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-extrabold text-amber-900">
                    {selectedJangdan.name}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-extrabold ${
                      useBgmForRound
                        ? 'border-rose-300 bg-rose-50 text-rose-800'
                        : 'border-stone-200 bg-stone-100 text-stone-600'
                    }`}
                  >
                    <Sparkles className="h-3 w-3" />
                    {useBgmForRound && selectedJangdan.folkSong
                      ? `${selectedJangdan.folkSong.title} (YouTube BGM${
                          youtubeBgmStatus === 'playing'
                            ? ' 재생 중'
                            : youtubeBgmStatus === 'paused'
                              ? ' 일시정지'
                              : youtubeBgmStatus === 'loading'
                                ? ' 로딩 중'
                                : ''
                        })`
                      : '장구·꽹과리 비트'}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-xs font-extrabold ${
                      isFadingOut
                        ? 'border-amber-400 bg-amber-100 text-amber-900'
                        : isTimeLimited
                          ? 'border-sky-300 bg-sky-50 text-sky-900'
                          : 'border-stone-200 bg-stone-50 text-stone-700'
                    }`}
                  >
                    ⏱ {formatTimeMMSS(elapsedMs / 1000)} /{' '}
                    {formatTimeMMSS(stageDurationSec)}
                    {isTimeLimited ? ' (2분 제한)' : ''}
                    {isFadingOut ? ' · 페이드아웃' : ''}
                  </span>
                </div>
                <p className="mt-1 text-xs text-stone-500">
                  판정선에 맞춰 장구의 궁편(F=쿵), 채편(J=덕), 양손 동시(F+J=덩)를 치세요!
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {outcomes.length > 0 && !isPlaying && !isPaused && (
                <button
                  type="button"
                  onClick={() => setIsReportOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-bamboo-500 bg-bamboo-50 px-3 py-2 text-xs font-semibold text-bamboo-700 hover:bg-bamboo-100"
                >
                  <BarChart3 className="h-3.5 w-3.5" />
                  결과 리포트
                </button>
              )}

              {isPlaying ? (
                <button
                  type="button"
                  onClick={pauseGame}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-amber-600"
                >
                  <Pause className="h-3.5 w-3.5" />
                  일시정지
                </button>
              ) : isPaused ? (
                <button
                  type="button"
                  onClick={() => void resumeGame()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-emerald-700"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  재개
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isStartingAudio}
                  onClick={() => void startGame()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-bamboo-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-bamboo-700 disabled:opacity-60"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  다시 시작
                </button>
              )}

              <button
                type="button"
                onClick={() => void startGame()}
                title="처음부터 다시 시작"
                aria-label="처음부터 다시 시작"
                className="rounded-xl border border-stone-200 p-2 text-stone-600 hover:bg-stone-50"
              >
                <RotateCcw className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={exitToMenu}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-100"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                종료 (메뉴로)
              </button>
            </div>
          </div>

          {/* 실시간 장단 구음 가이드 스트립 */}
          <div
            className={`mb-3 grid grid-cols-2 gap-1.5 rounded-xl bg-stone-50 p-2 ${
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
                  key={`play-${group.groupLabel}`}
                  className={`grid gap-1 ${
                    group.steps.length === 2 ? 'grid-cols-2' : 'grid-cols-3'
                  }`}
                >
                  {group.steps.map((step, sIdx) => {
                    const globalIdx = baseOffset + sIdx;
                    const isActive = activeStepIdx === globalIdx;
                    const label = step.gueum ?? step.stroke ?? '-';
                    return (
                      <div
                        key={`play-step-${globalIdx}`}
                        className={`flex h-7 items-center justify-center rounded-md border font-extrabold transition-all ${
                          label.length >= 4
                            ? 'text-[10px]'
                            : label.length >= 2
                              ? 'text-[11px]'
                              : 'text-xs'
                        } ${
                          isActive
                            ? step.intensity === 'strong'
                              ? 'scale-105 border-amber-500 bg-amber-500 text-white shadow-sm'
                              : step.stroke
                                ? 'scale-105 border-emerald-500 bg-emerald-500 text-white'
                                : 'border-stone-400 bg-stone-300 text-stone-700'
                            : step.stroke
                              ? 'border-stone-200 bg-white text-stone-700'
                              : 'border-dashed border-stone-200 bg-white/60 text-stone-300'
                        }`}
                      >
                        {label}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>

          {/* 점수 · 박자 판정 · 콤보 바 (시선 분산 요소 제거) */}
          <div className="mb-4 grid grid-cols-3 items-center gap-3 rounded-xl bg-stone-900 px-4 py-3 text-center text-white">
            <div>
              <p className="text-[10px] text-stone-400">점수</p>
              <p className="text-lg font-extrabold text-amber-400">
                {scorePoints}
              </p>
            </div>
            <div className="flex flex-col items-center justify-center">
              <p className="text-[10px] text-stone-400">박자 판정</p>
              <div className="mt-0.5 flex flex-wrap items-center justify-center gap-1.5">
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
                {chuimsaeText && (
                  <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-stone-950">
                    {chuimsaeText}
                  </span>
                )}
              </div>
            </div>
            <div>
              <p className="text-[10px] text-stone-400">콤보</p>
              <p className="text-lg font-extrabold text-sky-400">
                {combo} COMBO
              </p>
            </div>
          </div>

          {/* 3트랙(쿵 / 덩 / 덕) 노트 낙하 영역 + 하단 풀폭 실제 장구 타격 UI */}
          <div className="overflow-hidden rounded-xl border border-stone-800 bg-stone-950">
            <div className="relative h-72 overflow-hidden bg-gradient-to-b from-stone-950 via-stone-900 to-amber-950/55">
              <div className="grid h-full grid-cols-3">
                {STROKE_TRACKS.map((track) => (
                  <div
                    key={track.stroke}
                    className="flex flex-col items-center border-r border-white/10 pt-2 last:border-r-0"
                  >
                    <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold text-amber-200/90">
                      {track.stroke} · {track.keyHint}
                    </span>
                  </div>
                ))}
              </div>

              {/* 히트 판정선 */}
              <div className="pointer-events-none absolute inset-x-0 bottom-6 h-1.5 bg-emerald-400/90 shadow-[0_0_14px_rgba(52,211,153,0.95)]" />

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

              {/* 떨어지는 구음 노트 (덩, 쿵, 덕) — Tone.Transport 시간 동기화 */}
              {notes
                .filter((n) => n.status === 'pending')
                .map((note) => {
                  const progress =
                    (elapsedMs - note.spawnTimeMs) / TRAVEL_TIME_MS;
                  if (progress < -0.1 || progress > 1.15) return null;

                  const topPercent = Math.min(96, Math.max(-8, progress * 91.5));
                  const leftPercent = note.trackIndex * 33.333 + 16.667;

                  return (
                    <div
                      key={note.id}
                      style={{
                        top: `${topPercent}%`,
                        left: `${leftPercent}%`,
                      }}
                      className={`pointer-events-none absolute flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 font-black shadow-lg ${
                        note.gueum.length >= 4
                          ? 'text-[11px] tracking-tight'
                          : note.gueum.length >= 2
                            ? 'text-sm'
                            : 'text-xl'
                      } ${STROKE_TRACKS[note.trackIndex].noteClass}`}
                    >
                      {note.gueum}
                    </div>
                  );
                })}

              {/* 일시정지 오버레이 */}
              {isPaused && (
                <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-stone-950/75 backdrop-blur-[2px]">
                  <p className="text-lg font-black text-white">일시정지됨</p>
                  <p className="text-xs text-stone-300">
                    유튜브 배경음악과 리듬 노트가 멈춘 시점 그대로 대기 중입니다.
                  </p>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => void resumeGame()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      재개하기
                    </button>
                    <button
                      type="button"
                      onClick={exitToMenu}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/50 bg-rose-950/70 px-4 py-2 text-xs font-bold text-rose-200 hover:bg-rose-900/80"
                    >
                      <Square className="h-3.5 w-3.5" />
                      종료 (메뉴로)
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 하단 풀폭 실제 장구 타격 인터페이스 (왼쪽: 궁편=쿵 / 오른쪽: 채편=덕 / 동시=덩) */}
            <JangguDrumPad
              onSidePress={handleJangguSidePress}
              leftPressed={leftPressed}
              rightPressed={rightPressed}
              ripples={drumRipples}
              disabled={isPaused}
            />
          </div>
        </div>
        )}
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
