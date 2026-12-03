import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  HandMetal,
  Mic,
  MicOff,
  ShieldCheck,
  Volume2,
  Wind,
} from 'lucide-react';
import {
  DANSO_HOLE_LABELS,
  DANSO_NOTES,
  getDansoFrequencyHz,
  getDansoWesternLabel,
} from '../../constants/dansoNotes';
import {
  buildCellSubEvents,
  type JeongganCell,
} from '../../constants/dansoScores';
import {
  getHandSizeScale,
  type HandSizeOption,
} from '../../constants/handSize';
import {
  computeBreathDynamicGain,
  useBreathDetector,
} from '../../hooks/useBreathDetector';
import { useMultiTouchHoles } from '../../hooks/useMultiTouchHoles';
import { useStabilizedHoleCombination } from '../../hooks/useStabilizedHoleCombination';
import type {
  DansoScoreYulmyeong,
  DansoYulmyeong,
  HoleStates,
} from '../../types/danso';
import { ToneDansoEngine } from '../../utils/toneDansoEngine';
import type { PlaybackOrderMode } from '../../utils/playbackSequence';
import { loadUserProgress } from '../../utils/userProgressStorage';
import {
  loadVirtualDansoSettings,
  saveVirtualDansoSettings,
  type VirtualDansoConfig,
} from '../../utils/virtualDansoSettings';
import { BreathGauge } from '../common/BreathGauge';
import { DansoTube, type DansoHolePosition } from '../common/DansoTube';
import { FullscreenButton } from '../common/FullscreenButton';
import { HandSizeSelector } from '../common/HandSizeSelector';
import { ScaledDansoStage } from '../common/ScaledDansoStage';
import { TigerCheerMascot } from '../common/TigerCheerMascot';
import { RealtimeFingeringRecognizer } from '../practice/RealtimeFingeringRecognizer';
import { ScoreViewer, type PracticePulse } from '../score/ScoreViewer';

/**
 * 실제 단소(총 길이 약 40cm, 내경 13mm/외경 20mm, 지공 지름 약 7.5mm)의
 * 비율에 맞춘 지공 상대 위치(%) 정보.
 */
const DANSO_REAL_PROPORTIONS: readonly DansoHolePosition[] = [
  { index: 0, label: '제1공 (뒤·엄지)', topPercent: 45, isBack: true },
  { index: 1, label: '제2공 (왼손 검지)', topPercent: 51.2, isBack: false },
  { index: 2, label: '제3공 (왼손 중지)', topPercent: 61.2, isBack: false },
  { index: 3, label: '제4공 (오른손 중지)', topPercent: 71.2, isBack: false },
  { index: 4, label: '제5공 (아래 구멍)', topPercent: 81.2, isBack: false },
];

type VirtualInputMode = 'air-danso' | 'multi-touch';

/** 손가락 이동 중 찰나의 오음(중간 잡음)을 거르는 과도기 디바운스 시간 (30~50ms 권장 범위) */
const TRANSITION_DEBOUNCE_MS = 40;

interface VirtualInstrumentTabProps {
  studentId?: string;
  handSize?: HandSizeOption;
  playbackOrderMode?: PlaybackOrderMode;
  onPlaybackOrderModeChange?: (mode: PlaybackOrderMode) => void;
  onHandSizeChange?: (next: HandSizeOption) => void;
  onSongComplete?: (songTitle: string) => void;
}

export function VirtualInstrumentTab({
  studentId,
  handSize,
  playbackOrderMode,
  onPlaybackOrderModeChange,
  onHandSizeChange,
  onSongComplete,
}: VirtualInstrumentTabProps) {
  const initialHandSize = handSize ?? loadUserProgress().handSize;
  const [dansoSettings, setDansoSettings] = useState<VirtualDansoConfig>(() =>
    loadVirtualDansoSettings(studentId, initialHandSize),
  );
  const activeHandSize = handSize ?? dansoSettings.handSizeOption;
  const handSizeScale = getHandSizeScale(activeHandSize);

  const handleSelectHandSize = useCallback(
    (next: HandSizeOption) => {
      const updated: VirtualDansoConfig = {
        ...dansoSettings,
        handSizeOption: next,
        holeSpacingScale: getHandSizeScale(next),
      };
      setDansoSettings(updated);
      saveVirtualDansoSettings(studentId, updated);
      onHandSizeChange?.(next);
    },
    [dansoSettings, onHandSizeChange, studentId],
  );

  const [inputMode, setInputMode] = useState<VirtualInputMode>('air-danso');
  const [breathGateOn, setBreathGateOn] = useState(false);
  const [isBlowing, setIsBlowing] = useState(false);
  const [isYeokchwi, setIsYeokchwi] = useState(false);
  const [dansoScale, setDansoScale] = useState(1.0);
  const [breathBrightness, setBreathBrightness] = useState(0.55);
  const [vibratoDepth, setVibratoDepth] = useState(0.16);
  const [playOnCombinationSettle, setPlayOnCombinationSettle] = useState(true);
  const breathDetector = useBreathDetector();
  const [airAutoSound, setAirAutoSound] = useState(true);
  const [airHandsCount, setAirHandsCount] = useState(0);
  const [virtualPulse, setVirtualPulse] = useState<PracticePulse | null>(null);

  // 실시간 원시 지공 배열 (Air-Danso 카메라 또는 멀티터치 포인터 입력)
  const [airRawHoles, setAirRawHoles] = useState<HoleStates>([
    false,
    false,
    false,
    false,
    false,
  ]);

  const {
    holes: touchRawHoles,
    userInputSeq: touchInputSeq,
    lastTouchAtRef,
    handleHolePointerDown,
    handleHolePointerUp,
    handleHolePointerLeave,
  } = useMultiTouchHoles({
    initialHoles: [true, true, true, true, false],
  });

  const activeRawHoles =
    inputMode === 'air-danso' ? airRawHoles : touchRawHoles;

  // 40ms 과도기 필터링(Debounce) + 최근 3프레임 Modal 상태 추론
  const { settledHoles, matchedNote, isExactMatch } =
    useStabilizedHoleCombination(activeRawHoles, {
      debounceMs: TRANSITION_DEBOUNCE_MS,
      modalFrames: 3,
    });

  const engineRef = useRef<ToneDansoEngine | null>(null);
  const pulseSeqRef = useRef(0);
  const activeNoteRef = useRef<string | null>(null);
  const lastHandledTouchSeqRef = useRef(0);

  const activeFreq = matchedNote
    ? getDansoFrequencyHz(matchedNote.id, isYeokchwi)
    : isYeokchwi
      ? 880
      : 440;
  const activeWesternNote = matchedNote
    ? getDansoWesternLabel(matchedNote.id, isYeokchwi)
    : isYeokchwi
      ? 'A5'
      : 'A4';

  const isMicBreathActive = breathGateOn && breathDetector.isListening;
  const isAirSustaining =
    inputMode === 'air-danso' && airAutoSound && airHandsCount > 0;
  // 마이크 호흡 연동이 켜져 있을 때는 반드시 입바람이 감지될 때만 발음
  const isAudioSustaining = isMicBreathActive
    ? breathDetector.isBlowing
    : isBlowing || isAirSustaining;

  useEffect(() => {
    const engine = new ToneDansoEngine();
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const emitVirtualPulse = useCallback((noteId: DansoYulmyeong | undefined) => {
    if (!noteId) return;
    pulseSeqRef.current += 1;
    setVirtualPulse({
      note: noteId,
      seq: pulseSeqRef.current,
      source: 'virtual',
    });
  }, []);

  // 1) 확정된 조합 음(State-to-Note) + 입바람 게이트(Attack/Release) 연동 (중복 Attack 방지)
  useEffect(() => {
    const noteId = matchedNote?.id ?? null;
    const noteKey = noteId
      ? `${noteId}:${isYeokchwi ? 'yeok' : 'pyeong'}`
      : null;
    const isExplicitTouchEvent = touchInputSeq > lastHandledTouchSeqRef.current;

    if (inputMode === 'air-danso') {
      lastHandledTouchSeqRef.current = touchInputSeq;
    }

    if (isAudioSustaining && noteId && noteKey) {
      if (activeNoteRef.current === noteKey) {
        return;
      }
      if (activeNoteRef.current !== null) {
        engineRef.current?.stopHold();
      }
      activeNoteRef.current = noteKey;
      console.log('[VirtualInstrumentTab] triggerAttack(hold):', {
        mode: inputMode,
        noteKey,
        frequencyHz: activeFreq,
      });
      void engineRef.current?.startHold({
        frequencyHz: activeFreq,
        breathAmount: breathBrightness,
        vibratoDepth,
      });
      emitVirtualPulse(noteId);
      return;
    }

    if (!isAudioSustaining && activeNoteRef.current !== null) {
      engineRef.current?.stopHold();
      activeNoteRef.current = null;
    }

    // 멀티터치 모드: 사용자가 직접 터치한 경우에만 조합 안착 시 발음
    if (
      isExplicitTouchEvent &&
      !isMicBreathActive &&
      inputMode === 'multi-touch' &&
      playOnCombinationSettle &&
      !isBlowing
    ) {
      lastHandledTouchSeqRef.current = touchInputSeq;
      if (noteId && noteKey) {
        if (activeNoteRef.current === noteKey) return;
        if (activeNoteRef.current !== null) engineRef.current?.stopHold();
        activeNoteRef.current = noteKey;
        console.log('[VirtualInstrumentTab] triggerAttack(touch):', {
          mode: 'multi-touch',
          noteKey,
          frequencyHz: activeFreq,
        });
        void engineRef.current?.playSample({
          frequencyHz: activeFreq,
          breathAmount: breathBrightness,
          vibratoDepth,
          durationSec: 0.72,
        });
        emitVirtualPulse(noteId);
      } else {
        activeNoteRef.current = null;
      }
    } else if (!noteId) {
      activeNoteRef.current = null;
    }
  }, [
    activeFreq,
    breathBrightness,
    emitVirtualPulse,
    inputMode,
    isAudioSustaining,
    isBlowing,
    isMicBreathActive,
    isYeokchwi,
    matchedNote,
    playOnCombinationSettle,
    touchInputSeq,
    vibratoDepth,
  ]);

  // 2) 입바람 세기(RMS 정규화 값)를 Tone.js 마스터 게인(다이내믹스)에 실시간 연동
  useEffect(() => {
    if (isMicBreathActive) {
      engineRef.current?.setOutputGain(
        computeBreathDynamicGain(
          breathDetector.isBlowing,
          breathDetector.breathIntensity,
        ),
      );
    } else {
      engineRef.current?.setOutputGain(1);
    }
  }, [
    isMicBreathActive,
    breathDetector.isBlowing,
    breathDetector.breathIntensity,
  ]);

  // 4) 지속 불기 중 음색/주파수 실시간 반영
  useEffect(() => {
    if (isAudioSustaining && matchedNote) {
      void engineRef.current?.updateHoldFrequency({
        frequencyHz: activeFreq,
        breathAmount: breathBrightness,
        vibratoDepth,
      });
    }
  }, [
    activeFreq,
    breathBrightness,
    isAudioSustaining,
    matchedNote,
    vibratoDepth,
  ]);

  const handleToggleMicBreath = useCallback(async () => {
    if (breathGateOn && breathDetector.isListening) {
      breathDetector.stopListening();
      setBreathGateOn(false);
      engineRef.current?.stopHold();
    } else {
      setBreathGateOn(true);
      await breathDetector.startListening();
    }
  }, [breathDetector, breathGateOn]);

  const handleAirCoveredHolesChange = useCallback((holes: HoleStates) => {
    setAirRawHoles([...holes] as HoleStates);
  }, []);

  const handlePlayOnce = () => {
    setIsBlowing(false);
    emitVirtualPulse(matchedNote?.id);
    void engineRef.current?.playSample({
      frequencyHz: activeFreq,
      breathAmount: breathBrightness,
      vibratoDepth,
      durationSec: 0.95,
    });
  };

  const handleStartBlow = useCallback(() => {
    setIsBlowing(true);
    emitVirtualPulse(matchedNote?.id);
    void engineRef.current?.startHold({
      frequencyHz: activeFreq,
      breathAmount: breathBrightness,
      vibratoDepth,
    });
  }, [
    activeFreq,
    breathBrightness,
    emitVirtualPulse,
    matchedNote?.id,
    vibratoDepth,
  ]);

  const handleStopBlow = useCallback(() => {
    setIsBlowing(false);
    engineRef.current?.stopHold();
  }, []);

  const handlePreviewNote = useCallback(
    (noteId: DansoScoreYulmyeong) => {
      void engineRef.current?.playSample({
        frequencyHz: getDansoFrequencyHz(noteId, isYeokchwi),
        breathAmount: breathBrightness,
        vibratoDepth,
        durationSec: 0.7,
      });
    },
    [isYeokchwi, breathBrightness, vibratoDepth],
  );

  const handlePreviewCell = useCallback(
    (cell: JeongganCell, cellDurationSec: number) => {
      const events = buildCellSubEvents(cell, cellDurationSec, isYeokchwi);
      void engineRef.current?.playScheduledSequence(events, {
        breathAmount: breathBrightness,
        vibratoDepth,
      });
    },
    [isYeokchwi, breathBrightness, vibratoDepth],
  );

  const handleModeSwitch = (nextMode: VirtualInputMode) => {
    if (nextMode === inputMode) return;
    handleStopBlow();
    setInputMode(nextMode);
  };

  const binaryCombination = settledHoles.map((c) => (c ? 1 : 0));

  return (
    <div className="space-y-6">
      <section className="mx-auto flex max-w-6xl flex-col rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
        {/* 상단 헤더 + 모드 전환(메인: AI 허공 운지 / 보조: 멀티터치) + 컨트롤 */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-4">
          <div>
            <h2 className="text-base font-bold text-stone-900">
              가상 단소 연주 (지공 조합 상태 기반 · Air-Danso &amp; 멀티터치)
            </h2>
            <p className="text-xs text-stone-500">
              5개 지공 조합 상태와 40ms 과도기 필터링을 통해 실제 단소처럼 매끄럽게 율명(중·임·무·황·태)을 연주합니다.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* 메인 / 보조 연주 모드 전환 */}
            <div className="inline-flex rounded-xl border border-stone-200 bg-stone-100 p-1 text-xs">
              <button
                type="button"
                onClick={() => handleModeSwitch('air-danso')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-bold transition-all ${
                  inputMode === 'air-danso'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Camera className="h-3.5 w-3.5" />
                AI 허공 운지 (메인)
              </button>
              <button
                type="button"
                onClick={() => handleModeSwitch('multi-touch')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-bold transition-all ${
                  inputMode === 'multi-touch'
                    ? 'bg-amber-500 text-white shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <HandMetal className="h-3.5 w-3.5" />
                멀티터치 연주 (보조)
              </button>
            </div>

            <button
              type="button"
              onClick={() => void handleToggleMicBreath()}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                isMicBreathActive
                  ? breathDetector.isBlowing
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-sky-600 text-white shadow-sm hover:bg-sky-700'
                  : 'border border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100'
              }`}
            >
              {isMicBreathActive ? (
                <Mic className="h-4 w-4 animate-pulse" />
              ) : (
                <MicOff className="h-4 w-4" />
              )}
              {isMicBreathActive
                ? breathDetector.isBlowing
                  ? '바람 감지됨!'
                  : '마이크 호흡 대기 중'
                : '마이크 호흡 시작'}
            </button>

            <button
              type="button"
              style={{ touchAction: 'none' }}
              onPointerDown={(e) => {
                e.preventDefault();
                lastTouchAtRef.current = performance.now();
                handleStartBlow();
              }}
              onPointerUp={(e) => {
                e.preventDefault();
                lastTouchAtRef.current = performance.now();
                handleStopBlow();
              }}
              onPointerCancel={handleStopBlow}
              onPointerLeave={(e) => {
                if (e.pointerType !== 'mouse' && isBlowing) {
                  handleStopBlow();
                }
              }}
              className={`inline-flex touch-none select-none items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white transition-colors ${
                isAudioSustaining
                  ? 'bg-emerald-600 shadow-inner'
                  : 'bg-sky-600 hover:bg-sky-700'
              }`}
            >
              <Wind className="h-4 w-4" />
              {isAudioSustaining ? '소리 내는 중...' : '누르고 불기'}
            </button>

            <button
              type="button"
              onClick={handlePlayOnce}
              className="inline-flex items-center gap-2 rounded-xl bg-bamboo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-bamboo-700"
            >
              <Volume2 className="h-4 w-4" />
              한 번 불기
            </button>

            <FullscreenButton compact />
          </div>
        </div>

        {/* 60% 연주 무대 (AI 카메라 허공 운지 또는 멀티터치 가상 단소) / 40% 조합 상태 매핑 패널 */}
        <div className="mt-5 grid flex-grow grid-cols-1 items-stretch gap-6 lg:grid-cols-[3fr_2fr]">
          <div className="flex flex-col gap-3">
            {/* 손 크기별 지공 간격 맞춤 설정 (작은 손 0.7x / 기본 1.0x / 큰 손 1.15x) */}
            <HandSizeSelector
              value={activeHandSize}
              onChange={handleSelectHandSize}
            />

            {inputMode === 'air-danso' ? (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/75 px-3.5 py-2 text-xs">
                  <span className="font-bold text-emerald-900">
                    {isMicBreathActive
                      ? '마이크 호흡 연동 중: 손가락으로 지공을 막고 취구에 바람을 불면 소리가 납니다.'
                      : '허공에서 손가락을 반투명 단소 구멍에 올리면 조합에 맞춰 소리가 납니다.'}
                  </span>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 font-bold text-emerald-800">
                    <input
                      type="checkbox"
                      checked={airAutoSound}
                      disabled={isMicBreathActive}
                      onChange={(e) => setAirAutoSound(e.target.checked)}
                      className="accent-emerald-600"
                    />
                    <span>
                      {isMicBreathActive
                        ? '호흡 연동 우선 적용 중'
                        : '허공 운지 시 자동 소리 내기'}
                    </span>
                  </label>
                </div>

                <RealtimeFingeringRecognizer
                  airDansoOverlay
                  handSizeScale={handSizeScale}
                  onCoveredHolesChange={handleAirCoveredHolesChange}
                  onHandsCountChange={setAirHandsCount}
                />
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <ScaledDansoStage
                  scale={dansoScale}
                  onScaleChange={setDansoScale}
                  containerClassName="min-h-[62vh]"
                  topRightOverlay={
                    <div className="pointer-events-none absolute top-4 right-4 z-20 flex flex-col items-center">
                      {matchedNote && (
                        <span
                          aria-hidden="true"
                          className="-mb-1 text-sm animate-float-heart"
                        >
                          💖✨
                        </span>
                      )}
                      <img
                        src="/fairy.png"
                        alt="단소 요정"
                        className={`h-14 w-14 object-contain transition-transform duration-300 ${
                          matchedNote
                            ? 'scale-110 drop-shadow-[0_0_10px_rgba(244,114,182,0.75)]'
                            : 'opacity-85'
                        }`}
                      />
                      <span className="mt-0.5 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold text-pink-700 shadow-2xs">
                        {matchedNote
                          ? `${matchedNote.id} 조합!`
                          : 'Pointer 멀티터치'}
                      </span>
                    </div>
                  }
                >
                  <DansoTube
                    holes={settledHoles}
                    size="zoom"
                    isBlowing={isAudioSustaining}
                    showBreathFlow={isAudioSustaining}
                    showBackLabel
                    showFrontLabels
                    holePositions={DANSO_REAL_PROPORTIONS}
                    handSizeScale={handSizeScale}
                    onHolePointerDown={handleHolePointerDown}
                    onHolePointerUp={handleHolePointerUp}
                    onHolePointerLeave={handleHolePointerLeave}
                  />
                </ScaledDansoStage>
              </div>
            )}
          </div>

          {/* 오른쪽(40%): 지공 조합 State-to-Note 모니터 + 매핑 테이블 + 음색 설정 */}
          <div className="space-y-4">
            {/* 1. 실시간 지공 조합 상태 -> 결정된 율명 */}
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-stone-500">
                  지공 조합 매핑 (State-to-Note)
                </p>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                  <ShieldCheck className="h-3 w-3" />
                  {isExactMatch
                    ? `${TRANSITION_DEBOUNCE_MS}ms 안정화 일치`
                    : `${TRANSITION_DEBOUNCE_MS}ms 과도기 필터 추론`}
                </span>
              </div>

              <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-3xl font-black text-bamboo-700">
                  {matchedNote
                    ? `${matchedNote.id} (${matchedNote.hanja})`
                    : '대기 중'}
                </p>
                <span className="rounded-lg bg-white px-2.5 py-1 font-mono text-xs font-bold text-stone-700 shadow-2xs">
                  [{binaryCombination.join(', ')}]
                </span>
              </div>

              <p className="mt-1 text-xs text-stone-500">
                {matchedNote
                  ? `${matchedNote.koreanName} · ${activeWesternNote}(${matchedNote.solfege}, ${activeFreq.toFixed(2)} Hz) · ${isYeokchwi ? '역취 2옥타브' : '평취 1옥타브'}`
                  : '표준 운지 조합에 맞춰 지공을 막아 보세요.'}
              </p>

              {/* 평취 / 역취 전환 */}
              <div className="mt-3 flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setIsYeokchwi(false)}
                  className={`flex-1 rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                    !isYeokchwi
                      ? 'bg-bamboo-600 text-white'
                      : 'bg-white text-stone-600 hover:bg-stone-100'
                  }`}
                >
                  평취 (1옥타브)
                </button>
                <button
                  type="button"
                  onClick={() => setIsYeokchwi(true)}
                  className={`flex-1 rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                    isYeokchwi
                      ? 'bg-bamboo-600 text-white'
                      : 'bg-white text-stone-600 hover:bg-stone-100'
                  }`}
                >
                  역취 (2옥타브 · 청성)
                </button>
              </div>
            </div>

            {/* 1.5 마이크 입바람 호흡 인식 & 실시간 호흡 게이지 / 민감도 조절 */}
            <BreathGauge
              isActive={isMicBreathActive}
              isBlowing={breathDetector.isBlowing}
              breathIntensity={breathDetector.breathIntensity}
              threshold={breathDetector.threshold}
              sensitivity={breathDetector.sensitivity}
              onSensitivityChange={(val) => {
                breathDetector.setSensitivity(val);
                const updated = { ...dansoSettings, sensitivity: val };
                setDansoSettings(updated);
                saveVirtualDansoSettings(studentId, updated);
              }}
              onToggleMic={() => void handleToggleMicBreath()}
              error={breathDetector.error}
            />

            {/* 2. 국악 율명 5음 조합 매핑 테이블 */}
            <div className="rounded-xl border border-stone-200 bg-white p-3.5">
              <p className="mb-2 text-xs font-bold text-stone-700">
                율명별 표준 지공 조합표 (1=막음, 0=열림)
              </p>
              <div className="grid grid-cols-5 gap-1.5 text-center text-[11px]">
                {DANSO_NOTES.map((note) => {
                  const isActive = matchedNote?.id === note.id;
                  const code = note.holes.map((h) => (h ? '1' : '0')).join('');
                  return (
                    <div
                      key={note.id}
                      className={`rounded-lg border px-1 py-2 transition-all ${
                        isActive
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-400'
                          : 'border-stone-200 bg-stone-50 text-stone-600'
                      }`}
                    >
                      <span className="block text-sm font-black">
                        {note.id}
                      </span>
                      <span className="font-mono text-[10px] font-bold">
                        {code}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 3. 개별 지공 상태 & Pointer Events 제어 */}
            <ul className="space-y-1.5">
              {DANSO_HOLE_LABELS.map((label, idx) => (
                <li key={label}>
                  <button
                    type="button"
                    disabled={inputMode === 'air-danso'}
                    style={{ touchAction: 'none' }}
                    onPointerDown={(e) => handleHolePointerDown(idx, e)}
                    onPointerUp={(e) => handleHolePointerUp(idx, e)}
                    onPointerCancel={(e) => handleHolePointerUp(idx, e)}
                    onPointerLeave={(e) => handleHolePointerLeave(idx, e)}
                    className={`flex w-full touch-none select-none items-center justify-between rounded-lg border px-3 py-2 text-xs transition-colors ${
                      inputMode === 'air-danso'
                        ? 'cursor-default border-stone-200 bg-stone-50/70'
                        : 'border-stone-200 hover:bg-stone-50'
                    }`}
                  >
                    <span className="font-medium text-stone-700">{label}</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-semibold ${
                        settledHoles[idx]
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {settledHoles[idx] ? '1 · 막음' : '0 · 열림'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>

            {/* 4. Tone.js 음색 및 조합 발음 설정 */}
            <div className="space-y-2.5 rounded-xl border border-stone-200 bg-stone-50/70 p-3.5 text-xs">
              <p className="font-bold text-stone-800">Tone.js 음향 설정</p>

              <label className="flex cursor-pointer items-center justify-between">
                <span className="text-stone-600">
                  멀티터치 조합 완성 시 소리 자동 재생
                </span>
                <input
                  type="checkbox"
                  checked={playOnCombinationSettle}
                  onChange={(e) => setPlayOnCombinationSettle(e.target.checked)}
                  className="accent-bamboo-600"
                />
              </label>

              <label className="flex items-center justify-between gap-3">
                <span className="text-stone-600">관명 음색 밝기 (Filter)</span>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={breathBrightness}
                  onChange={(e) => setBreathBrightness(Number(e.target.value))}
                  className="w-32 accent-bamboo-600"
                />
              </label>

              <label className="flex items-center justify-between gap-3">
                <span className="text-stone-600">전통 요성 깊이 (Vibrato)</span>
                <input
                  type="range"
                  min={0}
                  max={0.4}
                  step={0.02}
                  value={vibratoDepth}
                  onChange={(e) => setVibratoDepth(Number(e.target.value))}
                  className="w-32 accent-bamboo-600"
                />
              </label>
            </div>
          </div>
        </div>
      </section>

      {/* 하단: 지공 조합 연동 악보 뷰어 */}
      <section className="mx-auto max-w-6xl">
        <ScoreViewer
          inputMode="virtual"
          virtualPulse={virtualPulse}
          playbackOrderMode={playbackOrderMode}
          onPlaybackOrderModeChange={onPlaybackOrderModeChange}
          breathStatus={{
            isActive: isMicBreathActive,
            isBlowing: breathDetector.isBlowing,
            breathIntensity: breathDetector.breathIntensity,
            threshold: breathDetector.threshold,
            onToggleMic: () => void handleToggleMicBreath(),
          }}
          onPreviewNote={handlePreviewNote}
          onPreviewCell={handlePreviewCell}
          onSongComplete={onSongComplete}
        />
      </section>

      <TigerCheerMascot
        message={
          matchedNote
            ? `${matchedNote.id} 조합 소리 정말 맑다! 🐯`
            : '지공 조합을 맞춰 소리를 내보자!'
        }
      />
    </div>
  );
}
