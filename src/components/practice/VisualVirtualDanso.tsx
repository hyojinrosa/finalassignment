import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import * as Tone from 'tone';
import {
  Camera,
  HandMetal,
  Ruler,
  ShieldCheck,
  Sparkles,
  Volume2,
  Wind,
} from 'lucide-react';
import {
  DANSO_HOLE_LABELS,
  getDansoFrequencyHz,
  getDansoWesternLabel,
} from '../../constants/dansoNotes';
import {
  getHandSizeConfig,
  getHandSizeScale,
  recommendHandSizeFromSpan,
  type HandSizeOption,
} from '../../constants/handSize';
import {
  computeBreathDynamicGain,
  useBreathDetector,
} from '../../hooks/useBreathDetector';
import { useMultiTouchHoles } from '../../hooks/useMultiTouchHoles';
import { useStabilizedHoleCombination } from '../../hooks/useStabilizedHoleCombination';
import type { DansoYulmyeong, HoleStates } from '../../types/danso';
import { ToneDansoEngine } from '../../utils/toneDansoEngine';
import type { VirtualDansoConfig } from '../../utils/virtualDansoSettings';
import { BreathGauge } from '../common/BreathGauge';
import { DansoTube, type DansoHolePosition } from '../common/DansoTube';
import { HandSizeToggle } from '../common/HandSizeToggle';
import { ScaledDansoStage } from '../common/ScaledDansoStage';
import { RealtimeFingeringRecognizer } from './RealtimeFingeringRecognizer';
import { clientPointToNormalized } from './VirtualDansoOverlay';

const DANSO_REAL_PROPORTIONS: readonly DansoHolePosition[] = [
  { index: 0, label: '제1공 (뒤·엄지)', topPercent: 45, isBack: true },
  { index: 1, label: '제2공 (왼손 검지)', topPercent: 51.2, isBack: false },
  { index: 2, label: '제3공 (왼손 중지)', topPercent: 61.2, isBack: false },
  { index: 3, label: '제4공 (오른손 중지)', topPercent: 71.2, isBack: false },
  { index: 4, label: '제5공 (아래 구멍)', topPercent: 81.2, isBack: false },
];

interface VisualVirtualDansoProps {
  config: VirtualDansoConfig;
  onConfigChange: (next: VirtualDansoConfig) => void;
  yeokchwi: boolean;
  onYeokchwiChange: (val: boolean) => void;
  dansoScale: number;
  onDansoScaleChange: (scale: number) => void;
  /** 악보 진도 이동 시 가이드 운지 동기화용 */
  guideHoles?: HoleStates;
  /** 유효 발음(지공 조합 + 호흡 조건 충족) 발생 시 호출 */
  onNoteSounded?: (noteId: DansoYulmyeong, isYeokchwi: boolean) => void;
  /** 외부 버튼(예: ScoreViewer 캘리브레이션)에서 캘리브레이션 패널 열기 트리거 */
  externalCalibrateSignal?: number;
}

/**
 * 선율 연습(SongPracticeTab / ScoreViewer) 전용 통합 가상 단소 컴포넌트.
 * - 기존 지공 조합 -> 율명/음정 매핑(DANSO_NOTES) 100% 보존
 * - [작은 손 / 기본 / 큰 손] 비율(%) 기반 지공 위치 + Hitbox 동기화 + 0.25s 애니메이션
 * - 40ms Debounce + 최근 3프레임 Modal 필터 + Pointer Map 멀티터치로 전환 잡음 방지
 * - Air-Danso 허공 운지 & AudioWorklet 저주파 입바람(RMS) 게이트 연동
 * - 손 크기 캘리브레이션(opt-in 추천) 지원
 */
export function VisualVirtualDanso({
  config,
  onConfigChange,
  yeokchwi,
  onYeokchwiChange,
  dansoScale,
  onDansoScaleChange,
  guideHoles,
  onNoteSounded,
  externalCalibrateSignal = 0,
}: VisualVirtualDansoProps) {
  const [airRawHoles, setAirRawHoles] = useState<HoleStates>([
    false,
    false,
    false,
    false,
    false,
  ]);
  const [airHandsCount, setAirHandsCount] = useState(0);
  const [manualBlow, setManualBlow] = useState(false);

  // 캘리브레이션 상태 (opt-in 추천)
  const [isCalibrating, setIsCalibrating] = useState(false);
  const [liveCameraSpan, setLiveCameraSpan] = useState<number | null>(null);
  const [touchCalibrationFirstPt, setTouchCalibrationFirstPt] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [calibrationSuggestion, setCalibrationSuggestion] = useState<{
    option: HandSizeOption;
    scale: number;
    reason: string;
  } | null>(null);

  const engineRef = useRef<ToneDansoEngine | null>(null);
  // 현재 발성 중인 음 추적 (동일 음 중복 triggerAttack 방지 및 전환 시 이전 음 release 후 발성)
  const activeNoteRef = useRef<string | null>(null);
  const lastHandledTouchSeqRef = useRef(0);
  const onNoteSoundedRef = useRef(onNoteSounded);
  onNoteSoundedRef.current = onNoteSounded;

  const breathDetector = useBreathDetector({
    releaseDelayMs: 160,
    initialSensitivity: config.sensitivity,
  });

  // 외부 config.sensitivity 변경 시 훅 민감도 동기화
  useEffect(() => {
    if (breathDetector.sensitivity !== config.sensitivity) {
      breathDetector.setSensitivity(config.sensitivity);
    }
  }, [config.sensitivity, breathDetector]);

  // 외부 calibrate 신호 수신 시 캘리브레이션 열기
  useEffect(() => {
    if (externalCalibrateSignal > 0) {
      setIsCalibrating(true);
      setCalibrationSuggestion(null);
    }
  }, [externalCalibrateSignal]);

  const {
    holes: touchRawHoles,
    setHoles: setTouchRawHoles,
    userInputSeq: touchInputSeq,
    handleHolePointerDown,
    handleHolePointerUp,
    handleHolePointerLeave,
  } = useMultiTouchHoles({
    initialHoles: guideHoles ?? [true, false, false, false, false],
  });

  // 악보 목표 음이 바뀔 때 가이드 운지 반영 (프로그램적 동기화: 소리는 절대 발생하지 않음)
  useEffect(() => {
    if (guideHoles && !config.airDansoEnabled && !manualBlow) {
      setTouchRawHoles([...guideHoles] as HoleStates);
    }
  }, [guideHoles, config.airDansoEnabled, manualBlow, setTouchRawHoles]);

  const activeRawHoles = config.airDansoEnabled ? airRawHoles : touchRawHoles;

  // 40ms Debounce + 최근 3프레임 Modal 상태 필터링으로 전환 잡음 방지
  const { settledHoles, matchedNote, isExactMatch } =
    useStabilizedHoleCombination(activeRawHoles, {
      debounceMs: 40,
      modalFrames: 3,
    });

  const activeFreq = matchedNote
    ? getDansoFrequencyHz(matchedNote.id, yeokchwi)
    : yeokchwi
      ? 880
      : 440;
  const activeWesternNote = matchedNote
    ? getDansoWesternLabel(matchedNote.id, yeokchwi)
    : yeokchwi
      ? 'A5'
      : 'A4';

  const isMicBreathActive = config.breathEnabled && breathDetector.isListening;
  const isAirAutoSustaining =
    config.airDansoEnabled && !isMicBreathActive && airHandsCount > 0;
  const isAudioSustaining = isMicBreathActive
    ? breathDetector.isBlowing
    : manualBlow || isAirAutoSustaining;

  useEffect(() => {
    const engine = new ToneDansoEngine();
    engineRef.current = engine;
    return () => {
      Tone.getTransport().stop();
      Tone.getTransport().cancel(0);
      engine.dispose();
      engineRef.current = null;
      activeNoteRef.current = null;
    };
  }, []);

  // 확정 조합 + 호흡/터치/허공 게이트 연동 (마운트 자동재생 차단 + 동일 음 중복 Attack 방지)
  useEffect(() => {
    const noteId = matchedNote?.id ?? null;
    const noteKey = noteId ? `${noteId}:${yeokchwi ? 'yeok' : 'pyeong'}` : null;
    const isExplicitTouchEvent = touchInputSeq > lastHandledTouchSeqRef.current;

    // 입력 모드 분기 명확화: 허공 모드(Air) vs 터치 모드(Touch) 동시 트리거 차단
    if (config.airDansoEnabled) {
      lastHandledTouchSeqRef.current = touchInputSeq;
    }

    // 1) 지속 발성(마이크 호흡, 누르고 불기, 허공 자동 발성) — 명시적 발성 상태일 때만
    if (isAudioSustaining && noteId && noteKey) {
      if (activeNoteRef.current === noteKey) {
        // 동일 노트가 이미 발성 중이면 중복 triggerAttack 차단
        return;
      }

      if (activeNoteRef.current !== null) {
        // 다른 음으로 전환 시 이전 음을 먼저 릴리즈
        engineRef.current?.stopHold();
      }
      activeNoteRef.current = noteKey;
      const source = isMicBreathActive
        ? 'breath-mic'
        : config.airDansoEnabled
          ? 'air-danso'
          : 'manual-hold';
      console.log('[VisualVirtualDanso] triggerAttack(hold):', {
        source,
        noteKey,
        frequencyHz: activeFreq,
      });

      void engineRef.current?.startHold({
        frequencyHz: activeFreq,
        breathAmount: 0.58,
        vibratoDepth: 0.16,
      });
      onNoteSoundedRef.current?.(noteId, yeokchwi);
      return;
    }

    // 지속 발성이 중단된 경우 activeNote 초기화 및 릴리즈
    if (!isAudioSustaining && activeNoteRef.current !== null) {
      engineRef.current?.stopHold();
      activeNoteRef.current = null;
    }

    // 2) 터치 단음 발성: 사용자가 실제로 지공을 터치(touchInputSeq 증가)한 경우에만 1회 발성 (마운트/가이드 갱신 시 절대 무음)
    if (
      isExplicitTouchEvent &&
      !isMicBreathActive &&
      !config.airDansoEnabled &&
      config.touchEnabled &&
      !manualBlow
    ) {
      lastHandledTouchSeqRef.current = touchInputSeq;
      if (noteId && noteKey) {
        if (activeNoteRef.current === noteKey) {
          return;
        }
        if (activeNoteRef.current !== null) {
          engineRef.current?.stopHold();
        }
        activeNoteRef.current = noteKey;
        console.log('[VisualVirtualDanso] triggerAttack(touch):', {
          source: 'multi-touch',
          noteKey,
          frequencyHz: activeFreq,
        });
        void engineRef.current?.playSample({
          frequencyHz: activeFreq,
          breathAmount: 0.55,
          vibratoDepth: 0.16,
          durationSec: 0.65,
        });
        onNoteSoundedRef.current?.(noteId, yeokchwi);
      } else {
        activeNoteRef.current = null;
      }
    } else if (!noteId) {
      activeNoteRef.current = null;
    }
  }, [
    activeFreq,
    config.airDansoEnabled,
    config.touchEnabled,
    isAudioSustaining,
    isMicBreathActive,
    manualBlow,
    matchedNote,
    touchInputSeq,
    yeokchwi,
  ]);

  // 바람 세기(RMS) -> Tone.js 마스터 Gain 다이내믹스 반영
  useEffect(() => {
    if (isMicBreathActive) {
      const gain = computeBreathDynamicGain(
        breathDetector.isBlowing,
        breathDetector.breathIntensity,
      );
      engineRef.current?.setOutputGain(gain);
    } else {
      engineRef.current?.setOutputGain(1);
    }
  }, [
    isMicBreathActive,
    breathDetector.isBlowing,
    breathDetector.breathIntensity,
  ]);

  // 지속 발성 중 음정 변경 시 다음 Attack 기다리지 않고 주파수만 부드럽게 슬라이드
  useEffect(() => {
    if (isAudioSustaining && matchedNote) {
      void engineRef.current?.updateHoldFrequency({
        frequencyHz: activeFreq,
        breathAmount: 0.58,
        vibratoDepth: 0.16,
      });
    }
  }, [activeFreq, isAudioSustaining, matchedNote]);

  const handleSelectHandSize = useCallback(
    (option: HandSizeOption) => {
      onConfigChange({
        ...config,
        handSizeOption: option,
        holeSpacingScale: getHandSizeScale(option),
      });
    },
    [config, onConfigChange],
  );

  const handleToggleInputMode = useCallback(
    (mode: 'touch' | 'air') => {
      onConfigChange({
        ...config,
        airDansoEnabled: mode === 'air',
        touchEnabled: mode === 'touch',
      });
    },
    [config, onConfigChange],
  );

  const handleToggleMicBreath = useCallback(async () => {
    if (config.breathEnabled && breathDetector.isListening) {
      breathDetector.stopListening();
      onConfigChange({ ...config, breathEnabled: false });
      engineRef.current?.stopHold();
    } else {
      onConfigChange({ ...config, breathEnabled: true });
      await breathDetector.startListening();
    }
  }, [breathDetector, config, onConfigChange]);

  const handleSensitivityChange = useCallback(
    (nextSensitivity: number) => {
      breathDetector.setSensitivity(nextSensitivity);
      onConfigChange({
        ...config,
        sensitivity: nextSensitivity,
        breathThreshold: breathDetector.threshold,
      });
    },
    [breathDetector, config, onConfigChange],
  );

  const handleAirCoveredHolesChange = useCallback(
    (holes: HoleStates) => {
      if (!config.airDansoEnabled) return;
      setAirRawHoles([...holes] as HoleStates);
    },
    [config.airDansoEnabled],
  );

  const handleTouchCalibrationPointer = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      const pt = clientPointToNormalized(
        e.clientX,
        e.clientY,
        e.currentTarget,
      );
      if (!touchCalibrationFirstPt) {
        setTouchCalibrationFirstPt(pt);
        setCalibrationSuggestion(null);
      } else {
        const span = Math.hypot(
          pt.x - touchCalibrationFirstPt.x,
          pt.y - touchCalibrationFirstPt.y,
        );
        // 터치 패드 상 두 손가락 거리 비율로 권장 옵션 산출
        const normalizedSpan = Math.min(0.48, Math.max(0.14, span * 0.68));
        setCalibrationSuggestion(recommendHandSizeFromSpan(normalizedSpan));
        setTouchCalibrationFirstPt(null);
      }
    },
    [touchCalibrationFirstPt],
  );

  const handleMeasureFromCamera = useCallback(() => {
    if (liveCameraSpan === null) return;
    setCalibrationSuggestion(recommendHandSizeFromSpan(liveCameraSpan));
  }, [liveCameraSpan]);

  const handSizeScale = config.holeSpacingScale;
  const binaryCombo = settledHoles.map((c) => (c ? 1 : 0));

  return (
    <div className="flex flex-1 flex-col gap-3">
      {/* 1. 손 크기 맞춤 토글 + 허공/터치 모드 전환 + 캘리브레이션 버튼 */}
      <HandSizeToggle
        compact
        value={config.handSizeOption}
        onChange={handleSelectHandSize}
        recommendedOption={calibrationSuggestion?.option ?? null}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-stone-200 bg-stone-100 p-1 text-xs">
          <button
            type="button"
            onClick={() => handleToggleInputMode('touch')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-bold transition-colors ${
              !config.airDansoEnabled
                ? 'bg-amber-500 text-white shadow-2xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <HandMetal className="h-3.5 w-3.5" />
            터치 연주
          </button>
          <button
            type="button"
            onClick={() => handleToggleInputMode('air')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-bold transition-colors ${
              config.airDansoEnabled
                ? 'bg-emerald-600 text-white shadow-2xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <Camera className="h-3.5 w-3.5" />
            허공 운지 (Air)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setIsCalibrating((prev) => !prev);
              setCalibrationSuggestion(null);
              setTouchCalibrationFirstPt(null);
            }}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors ${
              isCalibrating
                ? 'border-violet-400 bg-violet-50 text-violet-800'
                : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
            }`}
          >
            <Ruler className="h-3.5 w-3.5" />
            캘리브레이션
          </button>

          <button
            type="button"
            style={{ touchAction: 'none' }}
            onPointerDown={(e) => {
              e.preventDefault();
              setManualBlow(true);
            }}
            onPointerUp={(e) => {
              e.preventDefault();
              setManualBlow(false);
            }}
            onPointerCancel={() => setManualBlow(false)}
            onPointerLeave={() => setManualBlow(false)}
            className={`inline-flex touch-none select-none items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold text-white transition-colors ${
              isAudioSustaining
                ? 'bg-emerald-600'
                : 'bg-sky-600 hover:bg-sky-700'
            }`}
          >
            <Wind className="h-3.5 w-3.5" />
            {isAudioSustaining ? '발성 중' : '누르고 불기'}
          </button>

          <button
            type="button"
            onClick={() => {
              if (!matchedNote) return;
              void engineRef.current?.playSample({
                frequencyHz: activeFreq,
                breathAmount: 0.58,
                vibratoDepth: 0.16,
                durationSec: 0.72,
              });
              onNoteSoundedRef.current?.(matchedNote.id, yeokchwi);
            }}
            className="inline-flex items-center gap-1 rounded-xl bg-bamboo-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-bamboo-700"
          >
            <Volume2 className="h-3.5 w-3.5" />
            한 번 불기
          </button>
        </div>
      </div>

      {/* 2. 캘리브레이션 패널 (opt-in 권장 손 크기 제안) */}
      {isCalibrating && (
        <div className="rounded-xl border border-violet-200 bg-violet-50/75 p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 font-bold text-violet-950">
              <Sparkles className="h-3.5 w-3.5 text-violet-600" />
              맞춤 손 크기 캘리브레이션
            </span>
            <button
              type="button"
              onClick={() => setIsCalibrating(false)}
              className="text-[11px] font-semibold text-violet-700 hover:underline"
            >
              닫기
            </button>
          </div>

          {config.airDansoEnabled ? (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-violet-900">
                {liveCameraSpan !== null
                  ? `카메라 손 폭 감지됨 (${(liveCameraSpan * 100).toFixed(0)}%) — 버튼을 눌러 추천 간격을 확인하세요.`
                  : '카메라 앞에 손바닥을 펴서 올려 주세요.'}
              </span>
              <button
                type="button"
                disabled={liveCameraSpan === null}
                onClick={handleMeasureFromCamera}
                className="rounded-lg bg-violet-600 px-3 py-1 text-[11px] font-bold text-white disabled:opacity-45"
              >
                손 크기 측정하기
              </button>
            </div>
          ) : (
            <div className="mt-2">
              <div
                onPointerDown={handleTouchCalibrationPointer}
                className="flex cursor-crosshair flex-col items-center justify-center rounded-lg border-2 border-dashed border-violet-300 bg-white/90 px-3 py-3 text-center touch-none select-none"
              >
                <p className="font-bold text-violet-900">
                  {touchCalibrationFirstPt
                    ? '두 번째 손가락(약지) 위치를 한 번 더 터치하세요'
                    : '검지 위치와 약지 위치 2곳을 차례로 터치해 보세요'}
                </p>
                <p className="mt-0.5 text-[10px] text-violet-700">
                  손가락 간 실제 거리를 계산해 가장 편한 지공 간격을 추천해 드립니다.
                </p>
              </div>
            </div>
          )}

          {calibrationSuggestion && (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2">
              <div>
                <p className="font-bold text-emerald-900">
                  추천 옵션:{' '}
                  {getHandSizeConfig(calibrationSuggestion.option).icon}{' '}
                  {getHandSizeConfig(calibrationSuggestion.option).label} (
                  {calibrationSuggestion.scale}×)
                </p>
                <p className="text-[10px] text-emerald-800">
                  {calibrationSuggestion.reason}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    handleSelectHandSize(calibrationSuggestion.option);
                    setIsCalibrating(false);
                  }}
                  className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                >
                  적용하기
                </button>
                <button
                  type="button"
                  onClick={() => setCalibrationSuggestion(null)}
                  className="rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-600"
                >
                  유지
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. 메인 악기 무대 (터치 가상 단소 OR 허공 운지 카메라) */}
      {config.airDansoEnabled ? (
        <RealtimeFingeringRecognizer
          compact
          airDansoOverlay
          handSizeScale={handSizeScale}
          onCoveredHolesChange={handleAirCoveredHolesChange}
          onHandsCountChange={setAirHandsCount}
          onHandSpanSample={setLiveCameraSpan}
        />
      ) : (
        <ScaledDansoStage
          scale={dansoScale}
          onScaleChange={onDansoScaleChange}
          containerClassName="min-h-[48vh]"
          topRightOverlay={
            <div className="pointer-events-none absolute top-3 right-3 z-20 flex flex-col items-end gap-1">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-bamboo-800 shadow-xs">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                {matchedNote
                  ? `${matchedNote.id} · ${activeWesternNote}`
                  : '운지 대기'}
              </span>
              <span className="rounded-full bg-stone-900/75 px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                [{binaryCombo.join(', ')}] {isExactMatch ? '일치' : '추론'}
              </span>
            </div>
          }
        >
          <DansoTube
            size="zoom"
            holes={settledHoles}
            holePositions={DANSO_REAL_PROPORTIONS}
            handSizeScale={handSizeScale}
            isBlowing={isAudioSustaining || yeokchwi}
            showBreathFlow={isAudioSustaining || yeokchwi}
            showBackLabel
            showFrontLabels
            onHolePointerDown={handleHolePointerDown}
            onHolePointerUp={handleHolePointerUp}
            onHolePointerLeave={handleHolePointerLeave}
          />
        </ScaledDansoStage>
      )}

      {/* 4. 현재 조합 율명 상태 + 평취/역취 + 지공 칩 */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-lg font-black text-bamboo-700">
            {matchedNote
              ? `${matchedNote.id} (${yeokchwi ? '청' : ''}${matchedNote.hanja})`
              : '—'}
          </span>
          <span className="text-[11px] text-stone-600">
            {matchedNote
              ? `${activeWesternNote} · ${activeFreq.toFixed(1)}Hz`
              : '지공을 막아 보세요'}
          </span>
          <div className="flex items-center gap-1">
            {DANSO_HOLE_LABELS.map((label, idx) => (
              <span
                key={label}
                title={label}
                className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                  settledHoles[idx]
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white text-stone-500 ring-1 ring-stone-200'
                }`}
              >
                {idx + 1}공
              </span>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onYeokchwiChange(!yeokchwi)}
          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
            yeokchwi
              ? 'bg-sky-600 text-white'
              : 'bg-white text-stone-700 ring-1 ring-stone-200 hover:bg-stone-100'
          }`}
        >
          {yeokchwi ? '역취 (2옥타브·청성)' : '평취 (1옥타브)'}
        </button>
      </div>

      {/* 5. 입바람 호흡 인식 게이트 & 실시간 게이지 */}
      <BreathGauge
        compact
        isActive={isMicBreathActive}
        isBlowing={breathDetector.isBlowing}
        breathIntensity={breathDetector.breathIntensity}
        threshold={breathDetector.threshold}
        sensitivity={breathDetector.sensitivity}
        onSensitivityChange={handleSensitivityChange}
        onToggleMic={() => void handleToggleMicBreath()}
        error={breathDetector.error}
      />
    </div>
  );
}
