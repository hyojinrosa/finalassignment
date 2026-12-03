import { useCallback, useEffect, useRef, useState } from 'react';
import * as Tone from 'tone';
import { Camera, Ruler, ShieldCheck, Sparkles } from 'lucide-react';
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
import { useStabilizedHoleCombination } from '../../hooks/useStabilizedHoleCombination';
import type {
  DansoScoreYulmyeong,
  DansoYulmyeong,
  HoleStates,
} from '../../types/danso';
import { ToneDansoEngine } from '../../utils/toneDansoEngine';
import type { VirtualDansoConfig } from '../../utils/virtualDansoSettings';
import { HandSizeToggle } from '../common/HandSizeToggle';
import { RealtimeFingeringRecognizer } from './RealtimeFingeringRecognizer';

interface VisualVirtualDansoProps {
  config: VirtualDansoConfig;
  onConfigChange: (next: VirtualDansoConfig) => void;
  yeokchwi: boolean;
  onYeokchwiChange: (val: boolean) => void;
  dansoScale?: number;
  onDansoScaleChange?: (scale: number) => void;
  guideHoles?: HoleStates;
  /** 웹캠 손 운지 조합으로 유효 발음(NoteOn) 전환 시 호출 */
  onNoteSounded?: (noteId: DansoYulmyeong, isYeokchwi: boolean) => void;
  /** 실시간 발성 중인 율명 상태 전달 (정간보 악보 하이라이트 연동용) */
  onLiveNoteChange?: (note: DansoScoreYulmyeong | null) => void;
  /** 외부 버튼(예: ScoreViewer 캘리브레이션)에서 캘리브레이션 패널 열기 트리거 */
  externalCalibrateSignal?: number;
}

/**
 * 선율 연습(SongPracticeTab / ScoreViewer) 전용 웹캠 가상 단소(MediaPipe Hands) 컴포넌트.
 * - 터치/버튼 연주 및 다중 터치 중복 발성 문제를 제거하고 웹캠 기반 손 운지 트래킹만 사용
 * - 기존 지공 조합 -> 율명/음정 매핑(DANSO_NOTES) 100% 보존
 * - 40ms Debounce + 최근 3프레임 Modal 필터 + activeNoteRef 상태 게이팅으로 운지 전환 시에만 1회 발성(NoteOn/NoteOff)
 * - [작은 손 / 기본 / 큰 손] 비율(%) 기반 가상 지공 간격 & 카메라 손 크기 캘리브레이션 지원
 */
export function VisualVirtualDanso({
  config,
  onConfigChange,
  yeokchwi,
  onYeokchwiChange,
  onNoteSounded,
  onLiveNoteChange,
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
  const [isCameraActive, setIsCameraActive] = useState(false);

  // 카메라 손 크기 캘리브레이션 상태 (opt-in 추천)
  const [isCalibrating, setIsCalibrating] = useState(false);
  const [liveCameraSpan, setLiveCameraSpan] = useState<number | null>(null);
  const [calibrationSuggestion, setCalibrationSuggestion] = useState<{
    option: HandSizeOption;
    scale: number;
    reason: string;
  } | null>(null);

  const engineRef = useRef<ToneDansoEngine | null>(null);
  // 현재 발성 중인 음 추적: 운지 상태가 바뀔 때만 NoteOn/NoteOff 트리거 (중복 발성 차단)
  const activeNoteRef = useRef<string | null>(null);
  const onNoteSoundedRef = useRef(onNoteSounded);
  onNoteSoundedRef.current = onNoteSounded;
  const onLiveNoteChangeRef = useRef(onLiveNoteChange);
  onLiveNoteChangeRef.current = onLiveNoteChange;

  // 외부 calibrate 신호 수신 시 캘리브레이션 열기
  useEffect(() => {
    if (externalCalibrateSignal > 0) {
      setIsCalibrating(true);
      setCalibrationSuggestion(null);
    }
  }, [externalCalibrateSignal]);

  // 40ms Debounce + 최근 3프레임 Modal 상태 필터링으로 전환 잡음 방지
  const { settledHoles, matchedNote, isExactMatch } =
    useStabilizedHoleCombination(airRawHoles, {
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

  const isWebcamSounding =
    isCameraActive && airHandsCount > 0 && matchedNote !== null;

  useEffect(() => {
    const engine = new ToneDansoEngine();
    engineRef.current = engine;
    return () => {
      Tone.getTransport().stop();
      Tone.getTransport().cancel(0);
      engine.dispose();
      engineRef.current = null;
      activeNoteRef.current = null;
      onLiveNoteChangeRef.current?.(null);
    };
  }, []);

  // 웹캠 운지 상태 게이팅 (State Gating): 운지가 바뀔 때만 NoteOff -> NoteOn
  useEffect(() => {
    const noteId = matchedNote?.id ?? null;
    const nextNoteKey =
      isWebcamSounding && noteId
        ? `${noteId}:${yeokchwi ? 'yeok' : 'pyeong'}`
        : null;

    // 동일 운지가 유지되는 동안에는 중복 소리 재생을 원천 차단
    if (nextNoteKey === activeNoteRef.current) {
      return;
    }

    if (activeNoteRef.current !== null) {
      engineRef.current?.stopHold();
    }
    activeNoteRef.current = nextNoteKey;

    if (nextNoteKey !== null && noteId) {
      const liveScoreNote: DansoScoreYulmyeong = yeokchwi
        ? (`청${noteId}` as DansoScoreYulmyeong)
        : noteId;

      void engineRef.current?.startHold({
        frequencyHz: activeFreq,
        breathAmount: 0.58,
        vibratoDepth: 0.16,
      });
      onLiveNoteChangeRef.current?.(liveScoreNote);
      onNoteSoundedRef.current?.(noteId, yeokchwi);
    } else {
      onLiveNoteChangeRef.current?.(null);
    }
  }, [activeFreq, isWebcamSounding, matchedNote, yeokchwi]);

  const handleSelectHandSize = useCallback(
    (option: HandSizeOption) => {
      onConfigChange({
        ...config,
        handSizeOption: option,
        holeSpacingScale: getHandSizeScale(option),
        airDansoEnabled: true,
        touchEnabled: false,
      });
    },
    [config, onConfigChange],
  );

  const handleAirCoveredHolesChange = useCallback((holes: HoleStates) => {
    setAirRawHoles((prev) =>
      prev.every((v, idx) => v === holes[idx])
        ? prev
        : ([...holes] as HoleStates),
    );
  }, []);

  const handleMeasureFromCamera = useCallback(() => {
    if (liveCameraSpan === null) return;
    setCalibrationSuggestion(recommendHandSizeFromSpan(liveCameraSpan));
  }, [liveCameraSpan]);

  const handSizeScale = config.holeSpacingScale;
  const binaryCombo = settledHoles.map((c) => (c ? 1 : 0));

  return (
    <div className="flex flex-1 flex-col gap-3">
      {/* 1. 손 크기 맞춤 토글 + 웹캠 상태 + 캘리브레이션 버튼 */}
      <HandSizeToggle
        compact
        value={config.handSizeOption}
        onChange={handleSelectHandSize}
        recommendedOption={calibrationSuggestion?.option ?? null}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${
            isWebcamSounding
              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
              : isCameraActive
                ? 'border-sky-200 bg-sky-50 text-sky-800'
                : 'border-stone-200 bg-stone-50 text-stone-600'
          }`}
        >
          <Camera className="h-3.5 w-3.5" />
          <span>
            {isWebcamSounding && matchedNote
              ? `웹캠 연주 중: ${yeokchwi ? '청' : ''}${matchedNote.id}`
              : isCameraActive
                ? '카메라 인식 대기 (가상 지공에 손가락을 올려 보세요)'
                : 'MediaPipe Hands 웹캠 운지 모드'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            setIsCalibrating((prev) => !prev);
            setCalibrationSuggestion(null);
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
      </div>

      {/* 2. 카메라 손 크기 캘리브레이션 패널 */}
      {isCalibrating && (
        <div className="rounded-xl border border-violet-200 bg-violet-50/75 p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 font-bold text-violet-950">
              <Sparkles className="h-3.5 w-3.5 text-violet-600" />
              카메라 손 크기 캘리브레이션
            </span>
            <button
              type="button"
              onClick={() => setIsCalibrating(false)}
              className="text-[11px] font-semibold text-violet-700 hover:underline"
            >
              닫기
            </button>
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-violet-900">
              {liveCameraSpan !== null
                ? `카메라 손 폭 감지됨 (${(liveCameraSpan * 100).toFixed(0)}%) — 버튼을 눌러 추천 간격을 확인하세요.`
                : '웹캠을 켜고 카메라 앞에 손바닥을 펴서 올려 주세요.'}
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

      {/* 3. MediaPipe Hands 웹캠 가상 단소 운지 트래킹 무대 */}
      <RealtimeFingeringRecognizer
        compact
        airDansoOverlay
        handSizeScale={handSizeScale}
        onCameraActiveChange={setIsCameraActive}
        onCoveredHolesChange={handleAirCoveredHolesChange}
        onHandsCountChange={setAirHandsCount}
        onHandSpanSample={setLiveCameraSpan}
      />

      {/* 4. 실시간 인식 율명 상태 + 평취/역취 + 지공 칩 */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-lg font-black text-bamboo-700">
            <ShieldCheck
              className={`h-4 w-4 ${
                isWebcamSounding ? 'text-emerald-600' : 'text-stone-400'
              }`}
            />
            {matchedNote
              ? `${yeokchwi ? '청' : ''}${matchedNote.id} (${matchedNote.hanja})`
              : '—'}
          </span>
          <span className="text-[11px] text-stone-600">
            {matchedNote
              ? `${activeWesternNote} · ${activeFreq.toFixed(1)}Hz · [${binaryCombo.join('')}] ${isExactMatch ? '일치' : '추론'}`
              : '손가락으로 가상 지공을 가려 보세요'}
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
    </div>
  );
}
