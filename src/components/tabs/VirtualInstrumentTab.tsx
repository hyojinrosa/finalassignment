import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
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
import { type HandSizeOption } from '../../constants/handSize';
import { useStabilizedHoleCombination } from '../../hooks/useStabilizedHoleCombination';
import { useVirtualDansoConfig } from '../../hooks/useVirtualDansoConfig';
import type { HoleStates } from '../../types/danso';
import { ToneDansoEngine } from '../../utils/toneDansoEngine';
import { FullscreenButton } from '../common/FullscreenButton';
import { HandSizeToggle } from '../common/HandSizeToggle';
import { TigerCheerMascot } from '../common/TigerCheerMascot';
import { RealtimeFingeringRecognizer } from '../practice/RealtimeFingeringRecognizer';

/** Air-Danso 웹캠 프레임 과도기 오음 제거용 디바운스 시간 (40ms) */
const AIR_TRANSITION_DEBOUNCE_MS = 40;

interface VirtualInstrumentTabProps {
  studentId?: string;
  handSize?: HandSizeOption;
  onHandSizeChange?: (next: HandSizeOption) => void;
}

export function VirtualInstrumentTab({
  studentId,
  handSize,
  onHandSizeChange,
}: VirtualInstrumentTabProps) {
  const { config: dansoSettings, selectHandSize: handleSelectHandSize } =
    useVirtualDansoConfig({
      studentId,
      handSize,
      onHandSizeChange,
    });
  const activeHandSize = dansoSettings.handSizeOption;
  const handSizeScale = dansoSettings.holeSpacingScale;

  const [isBlowing, setIsBlowing] = useState(false);
  const [isYeokchwi, setIsYeokchwi] = useState(false);
  const [breathBrightness, setBreathBrightness] = useState(0.55);
  const [vibratoDepth, setVibratoDepth] = useState(0.16);
  const [airAutoSound, setAirAutoSound] = useState(true);
  const [airHandsCount, setAirHandsCount] = useState(0);

  // AI 허공 운지(MediaPipe Hands) 실시간 원시 지공 상태
  const [airRawHoles, setAirRawHoles] = useState<HoleStates>([
    false,
    false,
    false,
    false,
    false,
  ]);

  // 웹캠 운지 프레임 40ms 과도기 필터링(Debounce) + 최근 3프레임 Modal 상태 추론
  const { settledHoles, matchedNote, isExactMatch } =
    useStabilizedHoleCombination(airRawHoles, {
      debounceMs: AIR_TRANSITION_DEBOUNCE_MS,
      modalFrames: 3,
    });

  const engineRef = useRef<ToneDansoEngine | null>(null);
  const activeNoteRef = useRef<string | null>(null);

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

  const isAirSustaining = airAutoSound && airHandsCount > 0;
  const isAudioSustaining = isBlowing || isAirSustaining;

  useEffect(() => {
    const engine = new ToneDansoEngine();
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
      activeNoteRef.current = null;
    };
  }, []);

  // 확정된 웹캠 운지 조합(State-to-Note) + 발음(NoteOn/NoteOff) 상태 게이팅
  useEffect(() => {
    const noteId = matchedNote?.id ?? null;
    const noteKey = noteId
      ? `${noteId}:${isYeokchwi ? 'yeok' : 'pyeong'}`
      : null;

    if (isAudioSustaining && noteId && noteKey) {
      if (activeNoteRef.current === noteKey) {
        return;
      }
      if (activeNoteRef.current !== null) {
        engineRef.current?.stopHold();
      }
      activeNoteRef.current = noteKey;
      void engineRef.current?.startHold({
        frequencyHz: activeFreq,
        breathAmount: breathBrightness,
        vibratoDepth,
      });
      return;
    }

    if (!isAudioSustaining && activeNoteRef.current !== null) {
      engineRef.current?.stopHold();
      activeNoteRef.current = null;
    } else if (!noteId) {
      activeNoteRef.current = null;
    }
  }, [
    activeFreq,
    breathBrightness,
    isAudioSustaining,
    isYeokchwi,
    matchedNote,
    vibratoDepth,
  ]);

  // 지속 발음 중 음색/주파수 실시간 반영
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

  const handleAirCoveredHolesChange = useCallback((holes: HoleStates) => {
    setAirRawHoles((prev) =>
      prev.every((v, idx) => v === holes[idx])
        ? prev
        : ([...holes] as HoleStates),
    );
  }, []);

  const handlePlayOnce = () => {
    setIsBlowing(false);
    void engineRef.current?.playSample({
      frequencyHz: activeFreq,
      breathAmount: breathBrightness,
      vibratoDepth,
      durationSec: 0.95,
    });
  };

  const handleStartBlow = useCallback(() => {
    setIsBlowing(true);
    void engineRef.current?.startHold({
      frequencyHz: activeFreq,
      breathAmount: breathBrightness,
      vibratoDepth,
    });
  }, [activeFreq, breathBrightness, vibratoDepth]);

  const handleStopBlow = useCallback(() => {
    setIsBlowing(false);
    engineRef.current?.stopHold();
  }, []);

  const binaryCombination = settledHoles.map((c) => (c ? 1 : 0));

  return (
    <div className="space-y-6 pb-4">
      <section className="mx-auto flex max-w-6xl flex-col rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
        {/* 상단 헤더 + 컨트롤 */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-stone-900">
                가상 단소 연주 (AI 허공 운지)
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                <Camera className="h-3 w-3" />
                MediaPipe Hands
              </span>
            </div>
            <p className="text-xs text-stone-500">
              웹캠 기반 손가락 운지 인식과 {AIR_TRANSITION_DEBOUNCE_MS}ms 안정화 필터링으로 실제 단소처럼 율명(중·임·무·황·태)을 연주합니다.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onMouseDown={handleStartBlow}
              onMouseUp={handleStopBlow}
              onMouseLeave={() => {
                if (isBlowing) handleStopBlow();
              }}
              className={`inline-flex select-none items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white transition-colors ${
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

        {/* 60% AI 허공 운지 무대 / 40% 조합 상태 매핑 패널 */}
        <div className="mt-5 grid flex-grow grid-cols-1 items-stretch gap-6 lg:grid-cols-[3fr_2fr]">
          <div className="flex flex-col gap-3">
            {/* 손 크기별 지공 간격 맞춤 설정 (작은 손 0.7x / 기본 1.0x / 큰 손 1.15x) */}
            <HandSizeToggle
              value={activeHandSize}
              onChange={handleSelectHandSize}
            />

            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/75 px-3.5 py-2 text-xs">
                <span className="font-bold text-emerald-900">
                  카메라 앞 반투명 단소 구멍에 손가락을 올리면 조합에 맞춰 소리가 납니다.
                </span>
                <label className="inline-flex cursor-pointer items-center gap-1.5 font-bold text-emerald-800">
                  <input
                    type="checkbox"
                    checked={airAutoSound}
                    onChange={(e) => setAirAutoSound(e.target.checked)}
                    className="accent-emerald-600"
                  />
                  <span>허공 운지 시 자동 소리 내기</span>
                </label>
              </div>

              <RealtimeFingeringRecognizer
                airDansoOverlay
                handSizeScale={handSizeScale}
                onCoveredHolesChange={handleAirCoveredHolesChange}
                onHandsCountChange={setAirHandsCount}
              />
            </div>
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
                    ? `${AIR_TRANSITION_DEBOUNCE_MS}ms 안정화 일치`
                    : `${AIR_TRANSITION_DEBOUNCE_MS}ms 과도기 필터 추론`}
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
                  : '카메라 앞에서 표준 운지 조합에 맞춰 지공을 막아 보세요.'}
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

            {/* 3. 개별 지공 인식 상태 표시 (AI 허공 운지 전용) */}
            <ul className="space-y-1.5">
              {DANSO_HOLE_LABELS.map((label, idx) => (
                <li
                  key={label}
                  className="flex w-full items-center justify-between rounded-lg border border-stone-200 bg-stone-50/70 px-3 py-2 text-xs"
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
                </li>
              ))}
            </ul>

            {/* 4. Tone.js 음색 설정 */}
            <div className="space-y-2.5 rounded-xl border border-stone-200 bg-stone-50/70 p-3.5 text-xs">
              <p className="font-bold text-stone-800">Tone.js 음향 설정</p>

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

      <TigerCheerMascot
        message={
          matchedNote
            ? `${matchedNote.id} 조합 소리 정말 맑다! 🐯`
            : '카메라 앞에서 지공 조합을 맞춰 소리를 내보자!'
        }
      />
    </div>
  );
}
