import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Footprints,
  Mic,
  MicOff,
  Music,
  Pause,
  Play,
  RotateCcw,
  Square,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import {
  DANSO_NOTES,
  getDansoFrequencyHz,
  getScoreNoteMeta,
  matchNoteByHoles,
} from '../../constants/dansoNotes';
import {
  DANSO_SAMPLE_SCORES,
  findNextPlayableIndex,
  type DansoScore,
} from '../../constants/dansoScores';
import {
  useCellSequencePlayback,
  type ActiveSubHighlight,
} from '../../hooks/useCellSequencePlayback';
import { useJeongganAutoPlayer } from '../../hooks/useJeongganAutoPlayer';
import { useMultiTouchHoles } from '../../hooks/useMultiTouchHoles';
import type { UseAudioPitchReturn } from '../../hooks/useAudioPitch';
import type {
  DansoScoreYulmyeong,
  DansoYulmyeong,
  HoleStates,
} from '../../types/danso';
import { MetronomeAudio } from '../../utils/metronome';
import { ModelPerformancePlayer } from '../../utils/modelPerformancePlayer';
import { ToneDansoEngine } from '../../utils/toneDansoEngine';
import { DansoTube } from '../common/DansoTube';
import { FullscreenButton } from '../common/FullscreenButton';
import { ScaledDansoStage } from '../common/ScaledDansoStage';
import { JeongganboViewer } from '../score/JeongganboViewer';

interface SongPracticeTabProps {
  audioPitch: UseAudioPitchReturn;
  onSongComplete?: (songTitle: string) => void;
}

type SongPracticeMode = 'auto' | 'step';

/**
 * [정간보 선율 연습] 전용 메뉴 컴포넌트.
 * - 아리랑, 새야새야, 도라지타령 정간보를 화면 중앙에 크게 렌더링
 * - 자동 스크롤(메트로놈) 모드 & 진도 대기(Step-by-step: 마이크 피치 / 가상 단소 터치) 모드 지원
 * - 우측/하단에 보조 미니 가상 단소와 현재 운지법 표시
 */
export function SongPracticeTab({
  audioPitch,
  onSongComplete,
}: SongPracticeTabProps) {
  const [selectedScoreId, setSelectedScoreId] = useState(
    DANSO_SAMPLE_SCORES[0].id,
  );
  const [practiceMode, setPracticeMode] = useState<SongPracticeMode>('step');
  const [activeIndex, setActiveIndex] = useState(0);
  const [isCompleted, setIsCompleted] = useState(false);

  // 자동 스크롤(메트로놈) & 모범 연주 전체 듣기 상태
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const [isModelPlaying, setIsModelPlaying] = useState(false);
  const [modelSubHighlight, setModelSubHighlight] =
    useState<ActiveSubHighlight | null>(null);
  const [beatProgress, setBeatProgress] = useState(0);
  const [bpm, setBpm] = useState(DANSO_SAMPLE_SCORES[0].bpm);
  const [metronomeSoundOn, setMetronomeSoundOn] = useState(true);

  // 보조 가상 단소 운지 · 확대 비율 · 청성 호흡 상태
  const [dansoScale, setDansoScale] = useState(1.0);
  const [stepFeedback, setStepFeedback] = useState<string>(
    '강조된 정간 칸의 음을 마이크나 가상 단소로 연주해 보세요.',
  );

  const metronomeRef = useRef<MetronomeAudio | null>(null);
  const synthRef = useRef<ToneDansoEngine | null>(null);
  const modelPlayerRef = useRef<ModelPerformancePlayer | null>(null);
  const lastStepAdvanceAtRef = useRef<number>(0);
  const lastPitchNoteRef = useRef<DansoScoreYulmyeong | null>(null);
  const playVirtualRef = useRef<(noteId: DansoYulmyeong) => void>(() => {});
  const [miniYeokchwi, setMiniYeokchwi] = useState(false);

  const {
    subHighlight,
    playCellSequence,
    playSingleSubNote,
    stopCellSequence,
  } = useCellSequencePlayback();

  const {
    holes: miniHoles,
    setHoles: setMiniHoles,
    toggleHole: toggleMiniHole,
    handleHolePointerDown,
    handleHolePointerUp,
    handleHolePointerLeave,
  } = useMultiTouchHoles({
    initialHoles: [true, false, false, false, false],
    onHolesCommit: (nextHoles) => {
      const matched = matchNoteByHoles(nextHoles);
      if (matched) {
        playVirtualRef.current(matched.id);
      }
    },
  });

  const selectedScore: DansoScore = useMemo(
    () =>
      DANSO_SAMPLE_SCORES.find((s) => s.id === selectedScoreId) ??
      DANSO_SAMPLE_SCORES[0],
    [selectedScoreId],
  );

  const playableIndices = useMemo(
    () =>
      selectedScore.cells
        .map((c, idx) => (c.note ? idx : -1))
        .filter((idx) => idx !== -1),
    [selectedScore],
  );

  const currentCell = selectedScore.cells[activeIndex];
  const targetNoteId = currentCell?.note ?? null;
  const targetNoteMeta = useMemo(
    () => (targetNoteId ? getScoreNoteMeta(targetNoteId) : null),
    [targetNoteId],
  );

  useEffect(() => {
    const metro = new MetronomeAudio();
    const synth = new ToneDansoEngine();
    const modelPlayer = new ModelPerformancePlayer();
    metronomeRef.current = metro;
    synthRef.current = synth;
    modelPlayerRef.current = modelPlayer;
    return () => {
      metro.dispose();
      synth.dispose();
      modelPlayer.dispose();
      metronomeRef.current = null;
      synthRef.current = null;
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

    setIsAutoPlaying(false);
    stopCellSequence();
    setBeatProgress(0);
    setIsCompleted(false);
    setIsModelPlaying(true);

    await modelPlayerRef.current?.start({
      score: selectedScore,
      bpm,
      onHighlightStep: (cellIndex, startToken, endToken) => {
        setActiveIndex(cellIndex);
        setModelSubHighlight({ cellIndex, startToken, endToken });
      },
      onComplete: () => {
        setIsModelPlaying(false);
        setModelSubHighlight(null);
        const firstIdx = findNextPlayableIndex(selectedScore.cells, -1);
        setActiveIndex(firstIdx === -1 ? 0 : firstIdx);
      },
    });
  }, [bpm, isModelPlaying, selectedScore, stopCellSequence, stopModelPlayback]);

  // 목표 음이 바뀔 때 가상 단소 가이드 운지 & 청성(역취) 호흡 상태 동기화
  useEffect(() => {
    if (targetNoteMeta) {
      setMiniHoles([...targetNoteMeta.holes] as HoleStates);
      setMiniYeokchwi(targetNoteMeta.isCheongseong);
    }
  }, [targetNoteMeta, setMiniHoles]);

  const advanceToNextPlayable = useCallback(() => {
    setActiveIndex((prevIdx) => {
      const nextIdx = findNextPlayableIndex(selectedScore.cells, prevIdx);
      if (nextIdx === -1) {
        setIsCompleted(true);
        setIsAutoPlaying(false);
        onSongComplete?.(selectedScore.title);
        return prevIdx;
      }
      return nextIdx;
    });
  }, [selectedScore.cells, selectedScore.title, onSongComplete]);

  // 1) 자동 스크롤(메트로놈) 모드 실행 루프 (공용 훅 + 분할 음 N등분 순차 재생)
  useJeongganAutoPlayer({
    isPlaying: practiceMode === 'auto' && isAutoPlaying,
    isCompleted,
    bpm,
    cells: selectedScore.cells,
    activeIndex,
    onCellEnter: (idx) => {
      if (metronomeSoundOn) {
        metronomeRef.current?.playClick(
          idx % selectedScore.beatsPerMeasure === 0,
        );
      }
      const cell = selectedScore.cells[idx];
      if (cell && cell.note) {
        playCellSequence(cell, idx, bpm, {
          engine: synthRef.current,
          withAudio: true,
        });
      }
    },
    onProgressChange: setBeatProgress,
    onAdvanceCell: setActiveIndex,
    onComplete: () => {
      stopCellSequence();
      setIsAutoPlaying(false);
      setIsCompleted(true);
      onSongComplete?.(selectedScore.title);
    },
  });

  // 2) 진도 대기(Step-by-step) 모드 — 마이크 피치 인식 연동 (청성 역취 옥타브 구분 포함)
  useEffect(() => {
    if (
      practiceMode !== 'step' ||
      isCompleted ||
      !targetNoteMeta ||
      !audioPitch.isListening
    ) {
      return undefined;
    }

    const { matchedNote, gugakNote, centsOff } = audioPitch.analysis;
    const isOctaveMatched = targetNoteMeta.isCheongseong
      ? gugakNote?.octaveMode === '역취'
      : true;
    const isAccuratePitch =
      matchedNote?.id === targetNoteMeta.baseId &&
      isOctaveMatched &&
      centsOff !== null &&
      Math.abs(centsOff) <= 35;

    if (!isAccuratePitch) {
      if (!matchedNote) {
        lastPitchNoteRef.current = null;
      }
      return undefined;
    }

    const now = performance.now();
    const isRepeatedSamePitch = lastPitchNoteRef.current === targetNoteMeta.id;
    if (isRepeatedSamePitch && now - lastStepAdvanceAtRef.current < 700) {
      return undefined;
    }

    const dwellTimer = window.setTimeout(() => {
      lastStepAdvanceAtRef.current = performance.now();
      lastPitchNoteRef.current = targetNoteMeta.id;
      setStepFeedback(`정답! '${targetNoteMeta.id}' 음정을 정확히 냈어요.`);
      advanceToNextPlayable();
    }, 200);

    return () => {
      window.clearTimeout(dwellTimer);
    };
  }, [
    practiceMode,
    isCompleted,
    targetNoteMeta,
    audioPitch.isListening,
    audioPitch.analysis,
    advanceToNextPlayable,
  ]);

  const handlePlayVirtualNote = useCallback(
    (noteId: DansoYulmyeong) => {
      const playedId: DansoScoreYulmyeong = miniYeokchwi
        ? (`청${noteId}` as DansoScoreYulmyeong)
        : noteId;

      void synthRef.current?.playSample({
        frequencyHz: getDansoFrequencyHz(noteId, miniYeokchwi),
        durationSec: 0.7,
      });

      if (practiceMode === 'step' && !isCompleted && targetNoteMeta) {
        if (noteId === targetNoteMeta.baseId) {
          setStepFeedback(
            `정답! '${targetNoteMeta.id}' 운지로 다음 칸으로 이동합니다.`,
          );
          advanceToNextPlayable();
        } else {
          setStepFeedback(
            `방금 연주한 음은 '${playedId}'예요. 목표 음 '${targetNoteMeta.id}'를 눌러 보세요!`,
          );
        }
      }
    },
    [
      practiceMode,
      isCompleted,
      targetNoteMeta,
      miniYeokchwi,
      advanceToNextPlayable,
    ],
  );

  playVirtualRef.current = handlePlayVirtualNote;

  const handleSelectSong = (songId: string) => {
    stopModelPlayback();
    stopCellSequence();
    setIsAutoPlaying(false);
    setBeatProgress(0);
    setSelectedScoreId(songId);
    const song =
      DANSO_SAMPLE_SCORES.find((s) => s.id === songId) ??
      DANSO_SAMPLE_SCORES[0];
    setBpm(song.bpm);
    const first = findNextPlayableIndex(song.cells, -1);
    setActiveIndex(first === -1 ? 0 : first);
    setIsCompleted(false);
    setStepFeedback('강조된 정간 칸의 음을 연주해 보세요.');
  };

  const handleReset = () => {
    stopModelPlayback();
    stopCellSequence();
    setIsAutoPlaying(false);
    setBeatProgress(0);
    const first = findNextPlayableIndex(selectedScore.cells, -1);
    setActiveIndex(first === -1 ? 0 : first);
    setIsCompleted(false);
    setStepFeedback('처음부터 다시 시작합니다.');
  };

  const currentStepNumber = isCompleted
    ? playableIndices.length
    : Math.max(1, playableIndices.indexOf(activeIndex) + 1);

  return (
    <section className="grid grid-cols-1 gap-6 lg:grid-cols-[2fr_3fr]">
      {/* 왼쪽(40%): 연습곡 선택 + 모드 전환 + 정간보(井 형태) 악보 */}
      <div className="space-y-5">
        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          {/* 상단 제목 및 연주 모드 선택 */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                <Music className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-base font-bold text-stone-900">
                  정간보 선율 연습
                </h2>
                <p className="text-xs text-stone-500">
                  정간보 악보를 보며 단소 운지와 선율을 차근차근 익혀보세요.
                </p>
              </div>
            </div>

            {/* 자동 스크롤 vs 진도 대기 모드 + 전체 화면 */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl border border-stone-200 bg-stone-50 p-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setIsAutoPlaying(false);
                    setPracticeMode('step');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                    practiceMode === 'step'
                      ? 'bg-emerald-600 text-white'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  <Footprints className="h-3.5 w-3.5" />
                  진도 대기 (Step-by-step)
                </button>
                <button
                  type="button"
                  onClick={() => setPracticeMode('auto')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                    practiceMode === 'auto'
                      ? 'bg-sky-600 text-white'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  <Play className="h-3.5 w-3.5" />
                  자동 스크롤 (메트로놈)
                </button>
              </div>
              <FullscreenButton compact />
            </div>
          </div>

          {/* 연습곡 선택 + 모범 연주 전체 듣기 & BPM 바 */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5">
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
                  </button>
                );
              })}
            </div>

            {/* 모범 연주 전체 듣기 (▶ / ■) + BPM 슬라이더 */}
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-xs">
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

              <label className="flex items-center gap-1.5 font-bold text-stone-700">
                <span>
                  BPM {bpm}{' '}
                  <em className="not-italic text-[10px] font-medium text-stone-500">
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
                  className="w-20 accent-emerald-600"
                />
              </label>

              {isModelPlaying && (
                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-emerald-700 shadow-2xs">
                  합주 가능
                </span>
              )}
            </div>
          </div>

          {/* 모드별 컨트롤 바 */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 text-xs">
            {practiceMode === 'auto' ? (
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    stopModelPlayback();
                    if (isCompleted) handleReset();
                    setIsAutoPlaying((prev) => !prev);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-semibold text-white transition-colors ${
                    isAutoPlaying
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-sky-600 hover:bg-sky-700'
                  }`}
                >
                  {isAutoPlaying ? (
                    <>
                      <Pause className="h-3.5 w-3.5" />
                      일시정지
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" />
                      메트로놈 시작
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setMetronomeSoundOn((prev) => !prev)}
                  className={`inline-flex items-center gap-1 rounded-xl border px-3 py-2 font-semibold ${
                    metronomeSoundOn
                      ? 'border-amber-500 bg-amber-500 text-white'
                      : 'border-stone-300 bg-white text-stone-600'
                  }`}
                >
                  {metronomeSoundOn ? (
                    <Volume2 className="h-3.5 w-3.5" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5" />
                  )}
                  <span>메트로놈 소리</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={
                    audioPitch.isListening
                      ? audioPitch.stopListening
                      : () => void audioPitch.startListening()
                  }
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-semibold text-white transition-colors ${
                    audioPitch.isListening
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-amber-600 hover:bg-amber-700'
                  }`}
                >
                  {audioPitch.isListening ? (
                    <>
                      <MicOff className="h-3.5 w-3.5" />
                      마이크 끄기
                    </>
                  ) : (
                    <>
                      <Mic className="h-3.5 w-3.5" />
                      마이크로 연주
                    </>
                  )}
                </button>
                <span className="font-semibold text-emerald-700">
                  {stepFeedback}
                </span>
              </div>
            )}

            <div className="flex items-center gap-1.5">
              <span className="mr-1 font-semibold text-stone-500">
                {currentStepNumber} / {playableIndices.length}
              </span>
              <button
                type="button"
                aria-label="이전 칸"
                onClick={() => {
                  setIsAutoPlaying(false);
                  setIsCompleted(false);
                  for (let i = activeIndex - 1; i >= 0; i -= 1) {
                    if (selectedScore.cells[i].note) {
                      setActiveIndex(i);
                      return;
                    }
                  }
                }}
                className="rounded-lg border border-stone-200 bg-white p-1.5 text-stone-600 hover:bg-stone-100"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="다음 칸"
                onClick={() => {
                  setIsAutoPlaying(false);
                  advanceToNextPlayable();
                }}
                className="rounded-lg border border-stone-200 bg-white p-1.5 text-stone-600 hover:bg-stone-100"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 font-semibold text-stone-600 hover:bg-stone-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                처음부터
              </button>
            </div>
          </div>

          {/* 완주 축하 배너 */}
          {isCompleted && (
            <div className="mt-4 flex items-center gap-3 rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-emerald-800 animate-fade-in-up">
              <img
                src="/gayageum.png"
                alt="축하하는 가야금 여인"
                className="h-12 w-12 shrink-0 object-contain"
              />
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                <span className="text-sm font-bold">
                  ‘{selectedScore.title}’ 정간보 선율 연습을 완주했습니다!
                </span>
              </div>
            </div>
          )}

          {/* 화면 중앙 대형 정간보(井 형태) 격자 */}
          <div className="mt-4">
            <JeongganboViewer
              embedded
              score={selectedScore}
              activeCellIndex={isCompleted ? null : activeIndex}
              activeSubHighlight={
                isModelPlaying ? modelSubHighlight : subHighlight
              }
              beatProgress={beatProgress}
              isBeatPlaying={practiceMode === 'auto' && isAutoPlaying}
              isCompleted={isCompleted}
              onSelectCell={(cell, idx) => {
                stopModelPlayback();
                setIsAutoPlaying(false);
                setBeatProgress(0);
                setIsCompleted(false);
                setActiveIndex(idx);
                playCellSequence(cell, idx, bpm, {
                  engine: synthRef.current,
                  withAudio: true,
                });
              }}
              onSelectSubNote={(yulmyeong, idx, tokenIndex) => {
                stopModelPlayback();
                setIsAutoPlaying(false);
                setBeatProgress(0);
                setIsCompleted(false);
                setActiveIndex(idx);
                playSingleSubNote(yulmyeong, idx, tokenIndex, {
                  engine: synthRef.current,
                });
              }}
            />
          </div>
        </div>
      </div>

      {/* 오른쪽(60%): 확대/멀티터치 가상 단소 & 현재 운지법 패널 */}
      <aside className="flex flex-col space-y-4">
        <div className="flex flex-1 flex-col rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-stone-100 pb-3">
            <div>
              <h3 className="text-base font-bold text-stone-900">
                실물 확대 가상 단소 &amp; 운지 가이드
              </h3>
              <p className="text-xs text-stone-500">
                악기 크기 슬라이더(0.5~2.0x)와 멀티터치로 편하게 연주해 보세요.
              </p>
            </div>
            <img
              src="/fairy.png"
              alt="단소 요정"
              className="h-11 w-11 object-contain"
            />
          </div>

          {/* 현재 목표 음 표시 (청성 삼수변 氵 및 호흡 압력 피드백 포함) */}
          <div className="mt-4 rounded-xl bg-stone-50 p-3.5 text-center">
            <p className="text-[11px] font-medium text-stone-500">
              지금 연주할 음
            </p>
            <p
              className={`mt-0.5 text-3xl font-black ${
                targetNoteMeta?.isCheongseong
                  ? 'text-sky-700'
                  : 'text-bamboo-700'
              }`}
            >
              {targetNoteMeta ? (
                <>
                  {targetNoteMeta.id} (
                  {targetNoteMeta.isCheongseong && (
                    <span className="text-sky-600">氵</span>
                  )}
                  {targetNoteMeta.hanja})
                </>
              ) : (
                '—'
              )}
            </p>
            {targetNoteMeta && (
              <>
                <p className="mt-1 text-xs text-stone-600">
                  {targetNoteMeta.koreanName} · {targetNoteMeta.westernNote}(
                  {targetNoteMeta.solfege}) ·{' '}
                  {targetNoteMeta.holes
                    .map((c, i) => (c ? `${i + 1}공` : null))
                    .filter(Boolean)
                    .join('·') || '모두 열기'}{' '}
                  막기
                </p>

                {/* 높은음(청성)일 때 세찬 입김 호흡 가이드 */}
                <div
                  className={`mt-2.5 rounded-lg border px-2.5 py-2 text-left text-[11px] ${
                    targetNoteMeta.isCheongseong
                      ? 'border-sky-300 bg-sky-50 text-sky-900'
                      : 'border-stone-200 bg-white text-stone-600'
                  }`}
                >
                  <div className="flex items-center justify-between font-bold">
                    <span className="inline-flex items-center gap-1">
                      <Wind
                        className={`h-3.5 w-3.5 ${
                          targetNoteMeta.isCheongseong
                            ? 'text-sky-600 animate-breath-flow'
                            : 'text-stone-400'
                        }`}
                      />
                      {targetNoteMeta.isCheongseong
                        ? '청성 (높은음 · 입김 세게!)'
                        : '평취 (기본음 · 고른 입김)'}
                    </span>
                    <span>
                      {targetNoteMeta.isCheongseong ? '강함 90%' : '보통 50%'}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-stone-200">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        targetNoteMeta.isCheongseong
                          ? 'w-11/12 bg-gradient-to-r from-sky-500 to-rose-500'
                          : 'w-1/2 bg-emerald-500'
                      }`}
                    />
                  </div>
                </div>
              </>
            )}
          </div>

          {/* 60% 영역을 채우는 가상 단소(슬라이더 확대 + overflow: auto + touch-action: none) + 원터치 단축 바 */}
          <div className="mt-4 flex flex-1 flex-col gap-4 xl:flex-row">
            <ScaledDansoStage
              scale={dansoScale}
              onScaleChange={setDansoScale}
              containerClassName="min-h-[58vh]"
            >
              <DansoTube
                size="zoom"
                holes={miniHoles}
                isBlowing={miniYeokchwi}
                showBreathFlow={miniYeokchwi}
                showBackLabel
                showFrontLabels
                onToggleHole={toggleMiniHole}
                onHolePointerDown={handleHolePointerDown}
                onHolePointerUp={handleHolePointerUp}
                onHolePointerLeave={handleHolePointerLeave}
              />
            </ScaledDansoStage>

            {/* 빠른 5음 원터치 연주 & 평취/청성 전환 */}
            <div className="flex shrink-0 flex-col gap-2 xl:w-44">
              <div className="flex items-center justify-between gap-1">
                <p className="text-[11px] font-bold text-stone-600">
                  원터치 율명
                </p>
                <button
                  type="button"
                  onClick={() => setMiniYeokchwi((prev) => !prev)}
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold transition-colors ${
                    miniYeokchwi
                      ? 'bg-sky-600 text-white'
                      : 'bg-stone-200 text-stone-700'
                  }`}
                >
                  {miniYeokchwi ? '청성(입김 세게)' : '평취(기본음)'}
                </button>
              </div>
              <div className="grid grid-cols-5 gap-1.5 xl:grid-cols-1">
                {DANSO_NOTES.map((note) => {
                  const isTarget = note.id === targetNoteMeta?.baseId;
                  const freqHz = getDansoFrequencyHz(note.id, miniYeokchwi);
                  return (
                    <button
                      key={note.id}
                      type="button"
                      onClick={() => {
                        setMiniHoles([...note.holes] as HoleStates);
                        handlePlayVirtualNote(note.id);
                      }}
                      className={`flex flex-col items-center justify-between rounded-xl border px-2.5 py-2 text-xs font-bold transition-all active:scale-95 xl:flex-row ${
                        isTarget
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-800 ring-1 ring-emerald-400/40'
                          : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                      }`}
                    >
                      <span>
                        {miniYeokchwi ? `청${note.id}` : note.id} (
                        {miniYeokchwi ? `氵${note.hanja}` : note.hanja})
                      </span>
                      <span className="text-[10px] font-medium text-stone-500">
                        {Math.round(freqHz)}Hz
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </aside>
    </section>
  );
}
