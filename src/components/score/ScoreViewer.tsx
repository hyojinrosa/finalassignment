import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Bug,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FolderHeart,
  Grid,
  HandMetal,
  ListOrdered,
  Music,
  Pause,
  PenTool,
  Play,
  RotateCcw,
  Ruler,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import {
  getBaseYulmyeong,
  getScoreNoteMeta,
} from '../../constants/dansoNotes';
import { getHandSizeScale } from '../../constants/handSize';
import {
  DANSO_SAMPLE_SCORES,
  type DansoScore,
  type JeongganCell,
} from '../../constants/dansoScores';
import {
  useCellSequencePlayback,
  type ActiveSubHighlight,
} from '../../hooks/useCellSequencePlayback';
import { useCustomScores } from '../../hooks/useCustomScores';
import { useJeongganAutoPlayer } from '../../hooks/useJeongganAutoPlayer';
import { useVisualPlaybackSequence } from '../../hooks/useVisualPlaybackSequence';
import type { DansoScoreYulmyeong } from '../../types/danso';
import { MetronomeAudio } from '../../utils/metronome';
import { ModelPerformancePlayer } from '../../utils/modelPerformancePlayer';
import {
  computePlaybackSequence,
  type PlaybackOrderMode,
  type PlaybackSequenceResult,
} from '../../utils/playbackSequence';
import type { VirtualDansoConfig } from '../../utils/virtualDansoSettings';
import { BreathGauge } from '../common/BreathGauge';
import { HandSizeToggle } from '../common/HandSizeToggle';
import { CustomScoreLibrary } from './CustomScoreLibrary';
import { JeongganboViewer } from './JeongganboViewer';
import { StaffScoreView } from './StaffScoreView';

export { computePlaybackSequence };

export type ScoreFormat = 'jeongganbo' | 'staff';
type ScoreViewerTab = 'practice' | 'library';

export interface PracticePulse {
  note: DansoScoreYulmyeong;
  seq: number;
  source: 'fingering' | 'pitch' | 'virtual';
}

export interface ScoreBreathStatus {
  isActive: boolean;
  isBlowing: boolean;
  breathIntensity: number;
  threshold: number;
  onToggleMic?: () => void;
}

interface ScoreViewerProps {
  inputMode: 'real' | 'virtual';
  /** 실시간 연속 입력 (실물 악기 모드: 웹캠 운지 또는 마이크 음정) */
  liveMatchedNote?: DansoScoreYulmyeong | null;
  /** 일회성 트리거 입력 (가상 악기 모드: 구멍 터치/연주 시 seq 증가) */
  virtualPulse?: PracticePulse | null;
  /** 선율 연습 통합 가상 단소 설정 */
  virtualDansoConfig?: VirtualDansoConfig;
  /** 가상 단소 설정 변경 콜백 */
  onDansoSettingsChange?: (settings: VirtualDansoConfig) => void;
  /** 손 크기 캘리브레이션 트리거 */
  calibrateDanso?: () => void;
  /** 악보 한 켠에 표시할 실시간 호흡 상태 */
  breathStatus?: ScoreBreathStatus;
  /** 재생 순서 모드 (기본 visualRowMajor: 왼쪽->오른쪽, 위->아래) */
  playbackOrderMode?: PlaybackOrderMode;
  onPlaybackOrderModeChange?: (mode: PlaybackOrderMode) => void;
  /** QA/디버그용: computePlaybackSequence 결과 노출 콜백 */
  onPlaybackSequenceComputed?: (result: PlaybackSequenceResult) => void;
  /** 현재 목표 음이 바뀔 때 상위 컴포넌트에 알림 */
  onTargetNoteChange?: (note: DansoScoreYulmyeong) => void;
  /** 악보 칸 클릭/재생 시 단일 율명 미리듣기 콜백 */
  onPreviewNote?: (note: DansoScoreYulmyeong) => void;
  /** 정간 칸 전체(분할 음 포함) 순차 미리듣기 콜백 */
  onPreviewCell?: (cell: JeongganCell, cellDurationSec: number) => void;
  /** 한 곡을 끝까지 완주했을 때 호출되는 콜백 */
  onSongComplete?: (songTitle: string) => void;
}

/**
 * 학생들이 보고 연주할 수 있는 다기능 악보 뷰어.
 * - { note, duration } 기반 정간보 격자 & 일반 오선보 전환
 * - 박자(BPM + duration)에 맞춰 하이라이트가 부드럽게 이동하는 박자 재생
 * - 연습 모드(실물/가상 악기 입력 연동 자동 진행)
 * - Web Audio API 메트로놈("딱, 딱" 클릭음) ON/OFF 및 BPM 조절
 */
export function ScoreViewer({
  inputMode,
  liveMatchedNote = null,
  virtualPulse = null,
  virtualDansoConfig,
  onDansoSettingsChange,
  calibrateDanso,
  breathStatus,
  playbackOrderMode,
  onPlaybackOrderModeChange,
  onPlaybackSequenceComputed,
  onTargetNoteChange,
  onPreviewNote,
  onPreviewCell,
  onSongComplete,
}: ScoreViewerProps) {
  const navigate = useNavigate();
  const [viewerTab, setViewerTab] = useState<ScoreViewerTab>('practice');
  const { customScores, setCustomScores } = useCustomScores();

  const [selectedScoreId, setSelectedScoreId] = useState(
    DANSO_SAMPLE_SCORES[0].id,
  );
  const [scoreFormat, setScoreFormat] = useState<ScoreFormat>('jeongganbo');
  const [practiceMode, setPracticeMode] = useState(true);
  const [localOrderMode, setLocalOrderMode] =
    useState<PlaybackOrderMode>('visualRowMajor');
  const [debugSequenceOn, setDebugSequenceOn] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isCompleted, setIsCompleted] = useState(false);

  const effectiveOrderMode = playbackOrderMode ?? localOrderMode;
  const handleToggleOrderMode = useCallback(
    (nextMode: PlaybackOrderMode) => {
      setLocalOrderMode(nextMode);
      onPlaybackOrderModeChange?.(nextMode);
    },
    [onPlaybackOrderModeChange],
  );

  // 박자 재생 & 메트로놈 & 모범 연주 전체 듣기 상태
  const [isBeatPlaying, setIsBeatPlaying] = useState(false);
  const [isModelPlaying, setIsModelPlaying] = useState(false);
  const [modelSubHighlight, setModelSubHighlight] =
    useState<ActiveSubHighlight | null>(null);
  const [beatProgress, setBeatProgress] = useState(0);
  const [bpm, setBpm] = useState(DANSO_SAMPLE_SCORES[0].bpm);
  const [metronomeOn, setMetronomeOn] = useState(false);
  const [currentBeatPulse, setCurrentBeatPulse] = useState(0);

  const scoreContainerRef = useRef<HTMLDivElement | null>(null);
  const currentSeqCursorRef = useRef(0);
  const isModelPlayingRef = useRef(false);
  isModelPlayingRef.current = isModelPlaying;

  const metronomeRef = useRef<MetronomeAudio | null>(null);
  const modelPlayerRef = useRef<ModelPerformancePlayer | null>(null);
  const lastAdvanceAtRef = useRef<number>(0);
  const lastMatchedNoteRef = useRef<DansoScoreYulmyeong | null>(null);
  const lastPulseSeqRef = useRef<number>(0);

  const {
    subHighlight,
    playCellSequence,
    playSingleSubNote,
    stopCellSequence,
  } = useCellSequencePlayback();

  const allScores: DansoScore[] = useMemo(
    () => [...DANSO_SAMPLE_SCORES, ...customScores],
    [customScores],
  );

  const selectedScore: DansoScore = useMemo(
    () =>
      allScores.find((item) => item.id === selectedScoreId) ??
      DANSO_SAMPLE_SCORES[0],
    [allScores, selectedScoreId],
  );

  const handleModelComplete = useCallback(() => {
    setIsModelPlaying(false);
    setModelSubHighlight(null);
    currentSeqCursorRef.current = 0;
  }, []);

  const { sequenceResult, recomputeNow } = useVisualPlaybackSequence({
    containerRef: scoreContainerRef,
    score: selectedScore,
    mode: effectiveOrderMode,
    bpm,
    debugMode: debugSequenceOn,
    onComputed: onPlaybackSequenceComputed,
    onLayoutReschedule: (nextResult) => {
      if (isModelPlayingRef.current) {
        // 재생 중 레이아웃 변경 시 다음 재생 인덱스부터 재스케줄링
        modelPlayerRef.current?.rescheduleFromStep(
          currentSeqCursorRef.current + 1,
          nextResult.sequence,
          bpm,
          (cellIndex, startToken, endToken, seqIndex) => {
            currentSeqCursorRef.current = seqIndex;
            setActiveIndex(cellIndex);
            setModelSubHighlight({ cellIndex, startToken, endToken });
          },
          handleModelComplete,
        );
      }
    },
  });

  const playbackOrder = sequenceResult.playbackOrder;

  const playableIndices = useMemo(
    () =>
      playbackOrder.filter(
        (cellIdx) => selectedScore.cells[cellIdx]?.note !== null,
      ),
    [playbackOrder, selectedScore.cells],
  );

  const currentCell = selectedScore.cells[activeIndex];
  const currentTargetNote = currentCell?.note ?? null;
  const currentNoteMeta = currentTargetNote
    ? getScoreNoteMeta(currentTargetNote)
    : null;

  useEffect(() => {
    const metro = new MetronomeAudio();
    const modelPlayer = new ModelPerformancePlayer();
    metronomeRef.current = metro;
    modelPlayerRef.current = modelPlayer;
    return () => {
      metro.dispose();
      modelPlayer.dispose();
      metronomeRef.current = null;
      modelPlayerRef.current = null;
    };
  }, []);

  // 모범 연주 중 BPM 슬라이더 조절 시 실시간 반영
  useEffect(() => {
    if (isModelPlaying) {
      modelPlayerRef.current?.setBpm(bpm);
    }
  }, [bpm, isModelPlaying]);

  const stopModelPlayback = useCallback(() => {
    modelPlayerRef.current?.stop();
    setIsModelPlaying(false);
    setModelSubHighlight(null);
  }, []);

  const toggleModelPlayback = useCallback(async () => {
    if (isModelPlaying) {
      stopModelPlayback();
      return;
    }

    // 재생 시작 직전 현재 DOM 좌표 기준으로 재생 시퀀스 재계산
    const latest = recomputeNow(false);

    setIsBeatPlaying(false);
    stopCellSequence();
    setBeatProgress(0);
    setIsCompleted(false);
    setIsModelPlaying(true);
    currentSeqCursorRef.current = 0;

    await modelPlayerRef.current?.start({
      score: selectedScore,
      bpm,
      sequence: latest.sequence,
      onHighlightStep: (cellIndex, startToken, endToken, seqIndex) => {
        currentSeqCursorRef.current = seqIndex;
        setActiveIndex(cellIndex);
        setModelSubHighlight({ cellIndex, startToken, endToken });
      },
      onComplete: () => {
        handleModelComplete();
        const firstPlayable = latest.playbackOrder.find(
          (idx) => selectedScore.cells[idx]?.note !== null,
        );
        setActiveIndex(firstPlayable ?? 0);
      },
    });
  }, [
    bpm,
    handleModelComplete,
    isModelPlaying,
    recomputeNow,
    selectedScore,
    stopCellSequence,
    stopModelPlayback,
  ]);

  useEffect(() => {
    if (currentTargetNote && !isCompleted) {
      onTargetNoteChange?.(currentTargetNote);
    }
  }, [currentTargetNote, isCompleted, onTargetNoteChange]);

  const advanceToNextPlayable = useCallback(() => {
    setActiveIndex((prevIdx) => {
      const currentPlayPos = playableIndices.indexOf(prevIdx);
      const nextIdx =
        currentPlayPos >= 0
          ? playableIndices[currentPlayPos + 1]
          : playableIndices[0];
      if (nextIdx === undefined) {
        setIsCompleted(true);
        onSongComplete?.(selectedScore.title);
        return prevIdx;
      }
      return nextIdx;
    });
  }, [playableIndices, selectedScore.title, onSongComplete]);

  // 1) 독립 메트로놈 타이머 (연습 모드 중에도 켜고 끌 수 있음)
  useEffect(() => {
    if (!metronomeOn) {
      setCurrentBeatPulse(0);
      return undefined;
    }

    const beatIntervalMs = (60 / bpm) * 1000;
    let beatCount = 0;

    const triggerBeat = () => {
      const beatInMeasure = beatCount % selectedScore.beatsPerMeasure;
      metronomeRef.current?.playClick(beatInMeasure === 0);
      setCurrentBeatPulse(beatInMeasure + 1);
      beatCount += 1;
    };

    triggerBeat();
    const timer = window.setInterval(triggerBeat, beatIntervalMs);
    return () => {
      window.clearInterval(timer);
    };
  }, [metronomeOn, bpm, selectedScore.beatsPerMeasure]);

  // 2) 박자(duration)에 맞춘 부드러운 하이라이트 자동 이동 (시각적 정렬 playbackOrder 적용)
  useJeongganAutoPlayer({
    isPlaying: isBeatPlaying,
    isCompleted,
    bpm,
    cells: selectedScore.cells,
    activeIndex,
    playbackOrder,
    onCellEnter: (idx) => {
      const cell = selectedScore.cells[idx];
      if (!cell || !cell.note) return;
      const cellDurationSec = Math.max(0.28, (60 / bpm) * (cell.duration || 1));
      if (onPreviewCell) {
        onPreviewCell(cell, cellDurationSec);
      } else {
        onPreviewNote?.(cell.note);
      }
    },
    onProgressChange: setBeatProgress,
    onAdvanceCell: setActiveIndex,
    onComplete: () => {
      stopCellSequence();
      setIsBeatPlaying(false);
      setIsCompleted(true);
      onSongComplete?.(selectedScore.title);
    },
  });

  // 3) 실물 악기 모드(웹캠 운지 또는 마이크 음정) 연습 모드 자동 진행
  useEffect(() => {
    if (
      isBeatPlaying ||
      inputMode !== 'real' ||
      !practiceMode ||
      isCompleted ||
      !currentTargetNote
    ) {
      return undefined;
    }

    const isMatch =
      liveMatchedNote !== null &&
      getBaseYulmyeong(liveMatchedNote) === getBaseYulmyeong(currentTargetNote);

    if (!isMatch) {
      lastMatchedNoteRef.current = liveMatchedNote;
      return undefined;
    }

    const now = performance.now();
    const sameAsPrev = lastMatchedNoteRef.current === liveMatchedNote;
    const elapsedSinceAdvance = now - lastAdvanceAtRef.current;

    if (sameAsPrev && elapsedSinceAdvance < 700) {
      return undefined;
    }

    const dwellTimer = window.setTimeout(() => {
      lastAdvanceAtRef.current = performance.now();
      lastMatchedNoteRef.current = liveMatchedNote;
      advanceToNextPlayable();
    }, 220);

    return () => {
      window.clearTimeout(dwellTimer);
    };
  }, [
    isBeatPlaying,
    inputMode,
    practiceMode,
    isCompleted,
    currentTargetNote,
    liveMatchedNote,
    advanceToNextPlayable,
  ]);

  // 4) 가상 악기 모드(구멍 터치 / 소리 재생) 연습 모드 자동 진행
  useEffect(() => {
    if (
      isBeatPlaying ||
      inputMode !== 'virtual' ||
      !practiceMode ||
      isCompleted ||
      !currentTargetNote ||
      !virtualPulse
    ) {
      return;
    }

    if (virtualPulse.seq === lastPulseSeqRef.current) return;
    lastPulseSeqRef.current = virtualPulse.seq;

    if (
      getBaseYulmyeong(virtualPulse.note) ===
      getBaseYulmyeong(currentTargetNote)
    ) {
      advanceToNextPlayable();
    }
  }, [
    isBeatPlaying,
    inputMode,
    practiceMode,
    isCompleted,
    currentTargetNote,
    virtualPulse,
    advanceToNextPlayable,
  ]);

  const handleSelectSong = (songId: string) => {
    stopModelPlayback();
    stopCellSequence();
    setIsBeatPlaying(false);
    setBeatProgress(0);
    setSelectedScoreId(songId);
    const song =
      allScores.find((s) => s.id === songId) ??
      DANSO_SAMPLE_SCORES[0];
    setBpm(song.bpm);
    setActiveIndex(0);
    setIsCompleted(false);
    lastAdvanceAtRef.current = 0;
  };

  const handleReset = () => {
    stopModelPlayback();
    stopCellSequence();
    setIsBeatPlaying(false);
    setBeatProgress(0);
    const latest = recomputeNow(false);
    const firstPlayable = latest.playbackOrder.find(
      (idx) => selectedScore.cells[idx]?.note !== null,
    );
    setActiveIndex(firstPlayable ?? 0);
    setIsCompleted(false);
    lastAdvanceAtRef.current = 0;
  };

  const handleStepPrev = () => {
    setIsBeatPlaying(false);
    setIsCompleted(false);
    const pos = playableIndices.indexOf(activeIndex);
    if (pos > 0) {
      setActiveIndex(playableIndices[pos - 1]);
    }
  };

  const handleStepNext = () => {
    setIsBeatPlaying(false);
    advanceToNextPlayable();
  };

  const currentStepNumber = isCompleted
    ? playableIndices.length
    : Math.max(1, playableIndices.indexOf(activeIndex) + 1);

  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
      {/* 상단: 제목 + 입력 연동 + 악보 형식 + 연습 모드 */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
            <Music className="h-5 w-5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-stone-900">
                악보 뷰어 (Score Viewer)
              </h2>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  inputMode === 'real'
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-sky-100 text-sky-700'
                }`}
              >
                {inputMode === 'real'
                  ? '실물 악기 연동 (웹캠 · 마이크)'
                  : '가상 악기 연동 (지공 터치)'}
              </span>
            </div>
            <p className="text-xs text-stone-500">
              정간 칸의 박자(duration)에 맞춰 하이라이트가 이동하며, 메트로놈과 함께 연습할 수 있습니다.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-stone-200 bg-stone-50 p-1 text-xs">
            <button
              type="button"
              onClick={() => setScoreFormat('jeongganbo')}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold transition-colors ${
                scoreFormat === 'jeongganbo'
                  ? 'bg-bamboo-600 text-white'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <Grid className="h-3.5 w-3.5" />
              정간보
            </button>
            <button
              type="button"
              onClick={() => setScoreFormat('staff')}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold transition-colors ${
                scoreFormat === 'staff'
                  ? 'bg-bamboo-600 text-white'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <Music className="h-3.5 w-3.5" />
              오선보
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              handleToggleOrderMode(
                effectiveOrderMode === 'visualRowMajor'
                  ? 'dataDriven'
                  : 'visualRowMajor',
              )
            }
            title="재생 순서 기준 전환 (화면 행 우선 ↔ 악보 데이터 순)"
            className="inline-flex items-center gap-1 rounded-xl border border-sky-200 bg-sky-50 px-2.5 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-100"
          >
            <ListOrdered className="h-3.5 w-3.5" />
            {effectiveOrderMode === 'visualRowMajor'
              ? '화면 행 우선'
              : '악보 원순서'}
          </button>

          <button
            type="button"
            onClick={() => setDebugSequenceOn((prev) => !prev)}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-semibold transition-colors ${
              debugSequenceOn
                ? 'border-violet-400 bg-violet-50 text-violet-800'
                : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
            }`}
          >
            <Bug className="h-3.5 w-3.5" />
            순서 번호
          </button>

          <button
            type="button"
            onClick={() => setPracticeMode((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
              practiceMode
                ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                : 'border-stone-200 bg-white text-stone-500'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            연습 모드 {practiceMode ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>

      {/* 선율 연습 메뉴 서브 탭: 기본 연습곡 / 내 보관함 (창작은 나만의 악보 창작소 전용 메뉴로 분리) */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setViewerTab('practice')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-bold transition-colors ${
              viewerTab === 'practice'
                ? 'bg-bamboo-600 text-white shadow-2xs'
                : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            기본 연습곡 {selectedScore.isCustom ? '(연습 중: 내 악보)' : ''}
          </button>
          <button
            type="button"
            onClick={() => {
              stopModelPlayback();
              setIsBeatPlaying(false);
              setViewerTab('library');
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-bold transition-colors ${
              viewerTab === 'library'
                ? 'bg-amber-500 text-white shadow-2xs'
                : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            <FolderHeart className="h-3.5 w-3.5" />
            내 보관함 ({customScores.length})
          </button>
        </div>

        <button
          type="button"
          onClick={() => navigate('/score-creator')}
          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-bold text-rose-800 hover:bg-rose-100"
        >
          <PenTool className="h-3.5 w-3.5" />
          나만의 악보 창작소 가기
        </button>
      </div>

      {viewerTab === 'library' ? (
        <div className="mt-4">
          <CustomScoreLibrary
            scores={customScores}
            activeScoreId={selectedScore.id}
            onScoresChange={setCustomScores}
            onSelectForPractice={(score) => {
              handleSelectSong(score.id);
              setViewerTab('practice');
            }}
            onEditScore={(score) => {
              navigate('/score-creator', { state: { editScore: score } });
            }}
            onCreateNew={() => navigate('/score-creator')}
          />
        </div>
      ) : (
        <>
      {/* 샘플 곡 선택 + 박자 재생 & 메트로놈 컨트롤 바 */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {DANSO_SAMPLE_SCORES.map((song) => {
            const isSelected = song.id === selectedScore.id;
            return (
              <button
                key={song.id}
                type="button"
                onClick={() => handleSelectSong(song.id)}
                className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all ${
                  isSelected
                    ? 'border-bamboo-600 bg-bamboo-600 text-white shadow-xs'
                    : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
                }`}
              >
                {song.title}
                <span className="ml-1.5 opacity-75">({song.jangdan})</span>
              </button>
            );
          })}
          {selectedScore.isCustom && (
            <span className="inline-flex items-center gap-1 rounded-xl border border-amber-400 bg-amber-100 px-3 py-2 text-xs font-extrabold text-amber-950">
              <FolderHeart className="h-3.5 w-3.5" />
              내 악보: {selectedScore.title}
            </span>
          )}
        </div>

        {/* 모범 연주 전체 듣기 + 메트로놈 & 박자 따라가기 컨트롤 */}
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs">
          <button
            type="button"
            onClick={() => void toggleModelPlayback()}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-bold text-white transition-colors ${
              isModelPlaying
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-emerald-600 hover:bg-emerald-700'
            }`}
          >
            {isModelPlaying ? (
              <>
                <Square className="h-3.5 w-3.5 fill-current" />
                정지
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 fill-current" />
                전체 듣기
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              stopModelPlayback();
              if (isCompleted) {
                handleReset();
              } else if (!isBeatPlaying) {
                const latest = recomputeNow(false);
                if (!latest.playbackOrder.includes(activeIndex)) {
                  setActiveIndex(latest.playbackOrder[0] ?? 0);
                }
              }
              setIsBeatPlaying((prev) => !prev);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold text-white transition-colors ${
              isBeatPlaying
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-sky-600 hover:bg-sky-700'
            }`}
          >
            {isBeatPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                박자 정지
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                박자 재생
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setMetronomeOn((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-semibold transition-colors ${
              metronomeOn
                ? 'border-amber-500 bg-amber-500 text-white'
                : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-100'
            }`}
          >
            {metronomeOn ? (
              <>
                <Volume2 className="h-3.5 w-3.5" />
                메트로놈 ON
              </>
            ) : (
              <>
                <VolumeX className="h-3.5 w-3.5" />
                메트로놈 OFF
              </>
            )}
          </button>

          {/* 박자 점 시각화 */}
          <div
            className="flex items-center gap-1 px-1"
            aria-label="메트로놈 박자 표시"
          >
            {Array.from({ length: selectedScore.beatsPerMeasure }).map(
              (_, beatIdx) => {
                const isCurrentBeat =
                  metronomeOn && currentBeatPulse === beatIdx + 1;
                return (
                  <span
                    key={beatIdx}
                    className={`h-2.5 w-2.5 rounded-full transition-transform duration-100 ${
                      isCurrentBeat
                        ? beatIdx === 0
                          ? 'scale-125 bg-rose-500'
                          : 'scale-115 bg-amber-500'
                        : 'bg-stone-300'
                    }`}
                  />
                );
              },
            )}
          </div>

          <label className="flex items-center gap-1.5 pl-1 font-semibold text-stone-600">
            <span>
              BPM {bpm}{' '}
              <em className="not-italic text-[10px] font-medium text-stone-400">
                ({bpm < 72 ? '느리게' : bpm > 98 ? '빠르게' : '보통'})
              </em>
            </span>
            <input
              type="range"
              min={50}
              max={130}
              step={2}
              value={bpm}
              onChange={(e) => setBpm(Number(e.target.value))}
              className="w-20 accent-amber-600"
            />
          </label>
          {isModelPlaying && (
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
              합주 가능 · 모범 연주 중
            </span>
          )}
        </div>
      </div>

      {/* 현재 연주 목표 바 + 네비게이션 */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50 px-4 py-3">
        {isCompleted ? (
          <div className="flex items-center gap-3 text-emerald-700 animate-fade-in-up">
            <img
              src="/gayageum.png"
              alt="축하하는 가야금 여인"
              className="relative z-10 h-12 w-12 shrink-0 object-contain drop-shadow-xs"
            />
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <span className="text-sm font-bold">
                ‘{selectedScore.title}’ 한 곡을 우아하게 완주했습니다!
              </span>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span
              className={`rounded-lg px-2.5 py-1 text-sm font-black text-white ${
                currentNoteMeta?.isCheongseong ? 'bg-sky-600' : 'bg-emerald-600'
              }`}
            >
              현재 음: {currentNoteMeta?.id} (
              {currentNoteMeta?.isCheongseong ? '氵' : ''}
              {currentNoteMeta?.hanja})
            </span>
            <span className="font-semibold text-stone-700">
              {currentNoteMeta?.westernNote}({currentNoteMeta?.solfege}) ·{' '}
              {currentCell?.duration ?? 1}박 · 막을 구멍:{' '}
              {currentNoteMeta?.holes
                .map((closed, i) => (closed ? `${i + 1}공` : null))
                .filter(Boolean)
                .join('·') || '모두 열기'}
            </span>
            {currentNoteMeta?.isCheongseong && (
              <span className="inline-flex items-center gap-1 rounded-full border border-sky-300 bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-800">
                <Wind className="h-3.5 w-3.5 animate-breath-flow" />
                청성(높은음) · 입김을 가늘고 세게!
              </span>
            )}
          </div>
        )}

        <div className="flex items-center gap-1.5 text-xs">
          <span className="mr-1 font-semibold text-stone-500">
            {currentStepNumber} / {playableIndices.length}
          </span>
          <button
            type="button"
            onClick={handleStepPrev}
            aria-label="이전 음"
            className="rounded-lg border border-stone-200 bg-white p-1.5 text-stone-600 hover:bg-stone-100"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleStepNext}
            aria-label="다음 음"
            className="rounded-lg border border-stone-200 bg-white p-1.5 text-stone-600 hover:bg-stone-100"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleReset}
            aria-label="처음부터 다시"
            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 font-semibold text-stone-600 hover:bg-stone-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            처음부터
          </button>
        </div>
      </div>

      {/* 가상 단소 설정 연동 바 (손 크기 / 허공·터치 모드 / 호흡 민감도 / 캘리브레이션) */}
      {virtualDansoConfig && onDansoSettingsChange && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-amber-200/80 bg-amber-50/45 p-3 text-xs">
          <div className="min-w-[240px] flex-1">
            <HandSizeToggle
              compact
              value={virtualDansoConfig.handSizeOption}
              onChange={(option) =>
                onDansoSettingsChange({
                  ...virtualDansoConfig,
                  handSizeOption: option,
                  holeSpacingScale: getHandSizeScale(option),
                })
              }
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-stone-200 bg-white p-1">
              <button
                type="button"
                onClick={() =>
                  onDansoSettingsChange({
                    ...virtualDansoConfig,
                    airDansoEnabled: true,
                    touchEnabled: false,
                  })
                }
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold transition-colors ${
                  virtualDansoConfig.airDansoEnabled
                    ? 'bg-emerald-600 text-white'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Camera className="h-3.5 w-3.5" />
                허공 운지
              </button>
              <button
                type="button"
                onClick={() =>
                  onDansoSettingsChange({
                    ...virtualDansoConfig,
                    airDansoEnabled: false,
                    touchEnabled: true,
                  })
                }
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold transition-colors ${
                  !virtualDansoConfig.airDansoEnabled
                    ? 'bg-amber-500 text-white'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <HandMetal className="h-3.5 w-3.5" />
                터치
              </button>
            </div>

            <label className="flex items-center gap-1.5 rounded-xl border border-sky-200 bg-white px-2.5 py-1.5 font-semibold text-sky-900">
              <span>호흡 민감도</span>
              <input
                type="range"
                min={1}
                max={100}
                step={1}
                value={virtualDansoConfig.sensitivity}
                onChange={(e) =>
                  onDansoSettingsChange({
                    ...virtualDansoConfig,
                    sensitivity: Number(e.target.value),
                  })
                }
                className="w-20 accent-sky-600"
              />
            </label>

            {calibrateDanso && (
              <button
                type="button"
                onClick={calibrateDanso}
                className="inline-flex items-center gap-1 rounded-xl border border-violet-300 bg-white px-2.5 py-1.5 font-bold text-violet-800 hover:bg-violet-50"
              >
                <Ruler className="h-3.5 w-3.5" />
                캘리브레이션
              </button>
            )}
          </div>
        </div>
      )}

      {/* 악보 본문 (정간보 격자 또는 일반 오선보) + 세로 호흡 게이지 */}
      <div className="mt-4 flex items-start gap-3">
        <div className="min-w-0 flex-1">
          {scoreFormat === 'jeongganbo' ? (
            <JeongganboViewer
              embedded
              containerRef={scoreContainerRef}
              score={selectedScore}
              playbackOrder={playbackOrder}
              debugMode={debugSequenceOn}
              activeCellIndex={isCompleted ? null : activeIndex}
              activeSubHighlight={
                isModelPlaying ? modelSubHighlight : subHighlight
              }
              beatProgress={beatProgress}
              isBeatPlaying={isBeatPlaying}
              isCompleted={isCompleted}
              onSelectCell={(cell, idx) => {
                stopModelPlayback();
                setIsBeatPlaying(false);
                setBeatProgress(0);
                setIsCompleted(false);
                setActiveIndex(idx);
                const { cellDurationSec } = playCellSequence(cell, idx, bpm, {
                  withAudio: false,
                });
                if (onPreviewCell) {
                  onPreviewCell(cell, cellDurationSec);
                } else if (cell.note) {
                  onPreviewNote?.(cell.note);
                }
              }}
              onSelectSubNote={(yulmyeong, idx, tokenIndex) => {
                stopModelPlayback();
                setIsBeatPlaying(false);
                setBeatProgress(0);
                setIsCompleted(false);
                setActiveIndex(idx);
                playSingleSubNote(yulmyeong, idx, tokenIndex);
                onPreviewNote?.(yulmyeong);
              }}
            />
          ) : (
            <StaffScoreView
              score={selectedScore}
              activeCellIndex={isCompleted ? null : activeIndex}
              beatProgress={isBeatPlaying ? beatProgress : 1}
              completedUpTo={
                isCompleted ? selectedScore.cells.length : activeIndex - 1
              }
              onSelectNote={(yulmyeong, idx) => {
                setIsBeatPlaying(false);
                setBeatProgress(0);
                setIsCompleted(false);
                setActiveIndex(idx);
                onPreviewNote?.(yulmyeong);
              }}
            />
          )}
        </div>

        {breathStatus && (
          <div className="hidden shrink-0 sm:block">
            <BreathGauge
              orientation="vertical"
              isActive={breathStatus.isActive}
              isBlowing={breathStatus.isBlowing}
              breathIntensity={breathStatus.breathIntensity}
              threshold={breathStatus.threshold}
              sensitivity={virtualDansoConfig?.sensitivity ?? 62}
              onSensitivityChange={(val) => {
                if (virtualDansoConfig && onDansoSettingsChange) {
                  onDansoSettingsChange({
                    ...virtualDansoConfig,
                    sensitivity: val,
                  });
                }
              }}
              onToggleMic={breathStatus.onToggleMic ?? (() => {})}
            />
          </div>
        )}
      </div>
        </>
      )}
    </div>
  );
}
