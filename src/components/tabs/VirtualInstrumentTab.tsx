import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type TouchEvent,
} from 'react';
import { Volume2, Wind, ZoomIn, ZoomOut } from 'lucide-react';
import {
  DANSO_HOLE_LABELS,
  getDansoFrequencyHz,
  getDansoWesternLabel,
  matchNoteByHoles,
} from '../../constants/dansoNotes';
import type {
  DansoScoreYulmyeong,
  DansoYulmyeong,
  HoleStates,
} from '../../types/danso';
import { ToneDansoEngine } from '../../utils/toneDansoEngine';
import { DansoTube, type DansoHolePosition } from '../common/DansoTube';
import { FullscreenButton } from '../common/FullscreenButton';
import { TigerCheerMascot } from '../common/TigerCheerMascot';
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

interface VirtualInstrumentTabProps {
  onSongComplete?: (songTitle: string) => void;
}

export function VirtualInstrumentTab({
  onSongComplete,
}: VirtualInstrumentTabProps) {
  const [holes, setHoles] = useState<HoleStates>([
    true,
    true,
    true,
    true,
    false,
  ]);
  const [isBlowing, setIsBlowing] = useState(false);
  const [isYeokchwi, setIsYeokchwi] = useState(false);
  const [isZoomed, setIsZoomed] = useState(true);
  const [breathBrightness, setBreathBrightness] = useState(0.55);
  const [vibratoDepth, setVibratoDepth] = useState(0.16);
  const [playOnHoleTouch, setPlayOnHoleTouch] = useState(true);
  const [virtualPulse, setVirtualPulse] = useState<PracticePulse | null>(null);

  const engineRef = useRef<ToneDansoEngine | null>(null);
  const pulseSeqRef = useRef(0);
  const holesRef = useRef<HoleStates>(holes);
  // 멀티터치 시 여러 손가락 ID를 각 지공별로 독립 추적 (동시 다중 지공 막기 지원)
  const activeTouchesByHoleRef = useRef<Array<Set<number>>>([
    new Set(),
    new Set(),
    new Set(),
    new Set(),
    new Set(),
  ]);
  const lastTouchAtRef = useRef(0);

  holesRef.current = holes;

  const matchedNote = matchNoteByHoles(holes);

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

  useEffect(() => {
    const engine = new ToneDansoEngine();
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (isBlowing) {
      void engineRef.current?.updateHoldFrequency({
        frequencyHz: activeFreq,
        breathAmount: breathBrightness,
        vibratoDepth,
      });
    }
  }, [activeFreq, isBlowing, breathBrightness, vibratoDepth]);

  const emitVirtualPulse = useCallback((noteId: DansoYulmyeong | undefined) => {
    if (!noteId) return;
    pulseSeqRef.current += 1;
    setVirtualPulse({
      note: noteId,
      seq: pulseSeqRef.current,
      source: 'virtual',
    });
  }, []);

  const applyHoleUpdates = useCallback(
    (nextHoles: HoleStates) => {
      holesRef.current = nextHoles;
      setHoles(nextHoles);

      const nextMatched = matchNoteByHoles(nextHoles);
      const nextFreq = nextMatched
        ? getDansoFrequencyHz(nextMatched.id, isYeokchwi)
        : isYeokchwi
          ? 880
          : 440;

      if (nextMatched) {
        emitVirtualPulse(nextMatched.id);
      }

      if (playOnHoleTouch && !isBlowing) {
        void engineRef.current?.playSample({
          frequencyHz: nextFreq,
          breathAmount: breathBrightness,
          vibratoDepth,
          durationSec: 0.75,
        });
      }
    },
    [
      breathBrightness,
      emitVirtualPulse,
      isBlowing,
      isYeokchwi,
      playOnHoleTouch,
      vibratoDepth,
    ],
  );

  // 마우스 클릭 토글 (터치 직후 합성 클릭 중복 방지)
  const toggleHole = useCallback(
    (index: number) => {
      if (performance.now() - lastTouchAtRef.current < 450) {
        return;
      }
      const nextHoles = [...holesRef.current] as HoleStates;
      nextHoles[index] = !nextHoles[index];
      applyHoleUpdates(nextHoles);
    },
    [applyHoleUpdates],
  );

  // 태블릿 멀티터치 시작: 손가락이 닿은 지공들을 즉시 막음(true)으로 전환
  const handleHoleTouchStart = useCallback(
    (index: number, e: TouchEvent<HTMLButtonElement>) => {
      e.preventDefault();
      lastTouchAtRef.current = performance.now();

      const set = activeTouchesByHoleRef.current[index];
      for (let i = 0; i < e.changedTouches.length; i += 1) {
        set.add(e.changedTouches[i].identifier);
      }

      if (!holesRef.current[index]) {
        const nextHoles = [...holesRef.current] as HoleStates;
        nextHoles[index] = true;
        applyHoleUpdates(nextHoles);
      }
    },
    [applyHoleUpdates],
  );

  // 태블릿 멀티터치 해제: 해당 지공의 손가락이 모두 떼어지면 열림(false)으로 전환
  const handleHoleTouchEnd = useCallback(
    (index: number, e: TouchEvent<HTMLButtonElement>) => {
      e.preventDefault();
      lastTouchAtRef.current = performance.now();

      const set = activeTouchesByHoleRef.current[index];
      for (let i = 0; i < e.changedTouches.length; i += 1) {
        set.delete(e.changedTouches[i].identifier);
      }

      if (set.size === 0 && holesRef.current[index]) {
        const nextHoles = [...holesRef.current] as HoleStates;
        nextHoles[index] = false;
        applyHoleUpdates(nextHoles);
      }
    },
    [applyHoleUpdates],
  );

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
  }, [activeFreq, breathBrightness, emitVirtualPulse, matchedNote?.id, vibratoDepth]);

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

  return (
    <div className="space-y-6">
      <section className="mx-auto flex max-w-6xl flex-col rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-4">
          <div>
            <h2 className="text-base font-bold text-stone-900">
              가상 단소 연주 (Tone.js 샘플 엔진 · 실물 지공 비율)
            </h2>
            <p className="text-xs text-stone-500">
              화면 높이에 맞춰 크게 확대해 두고, 태블릿에서는 여러 손가락으로 동시에 지공을 짚어 연주할 수 있습니다.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              style={{ touchAction: 'none' }}
              onTouchStart={(e) => {
                e.preventDefault();
                lastTouchAtRef.current = performance.now();
                handleStartBlow();
              }}
              onTouchEnd={(e) => {
                e.preventDefault();
                lastTouchAtRef.current = performance.now();
                handleStopBlow();
              }}
              onTouchCancel={(e) => {
                e.preventDefault();
                handleStopBlow();
              }}
              onMouseDown={() => {
                if (performance.now() - lastTouchAtRef.current >= 450) {
                  handleStartBlow();
                }
              }}
              onMouseUp={handleStopBlow}
              onMouseLeave={() => {
                if (isBlowing) handleStopBlow();
              }}
              className={`inline-flex touch-none select-none items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white transition-colors ${
                isBlowing
                  ? 'bg-emerald-600 shadow-inner'
                  : 'bg-sky-600 hover:bg-sky-700'
              }`}
            >
              <Wind className="h-4 w-4" />
              {isBlowing ? '부는 중...' : '누르고 불기'}
            </button>

            <button
              type="button"
              onClick={handlePlayOnce}
              className="inline-flex items-center gap-2 rounded-xl bg-bamboo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-bamboo-700"
            >
              <Volume2 className="h-4 w-4" />
              한 번 불기
            </button>

            <button
              type="button"
              onClick={() => setIsZoomed((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                isZoomed
                  ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                  : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
              }`}
            >
              {isZoomed ? (
                <>
                  <ZoomOut className="h-3.5 w-3.5" />
                  기본 크기
                </>
              ) : (
                <>
                  <ZoomIn className="h-3.5 w-3.5" />
                  단소 확대
                </>
              )}
            </button>

            <FullscreenButton compact />
          </div>
        </div>

        <div className="mt-5 grid flex-grow grid-cols-1 items-stretch gap-6 md:grid-cols-12">
          {/* 실물 비율 확대 가상 단소 몸체 (vh 반응형 높이 + 멀티터치 영역) */}
          <div
            className={`relative flex flex-grow flex-col items-center justify-between gap-4 rounded-2xl bg-hanji p-6 touch-none select-none ${
              isZoomed
                ? 'min-h-[70vh] md:col-span-7'
                : 'min-h-[52vh] md:col-span-5'
            }`}
            style={{ touchAction: 'none' }}
          >
            {/* 단소 구멍 옆 단소 요정 */}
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
                {matchedNote ? `${matchedNote.id} 완성!` : '멀티터치 연주'}
              </span>
            </div>

            {/* 실제 대나무 단소 3D 입체 그래픽 (확대/다중 터치) */}
            <div className="flex flex-grow items-center justify-center py-2">
              <DansoTube
                holes={holes}
                size={isZoomed ? 'zoom' : 'lg'}
                isBlowing={isBlowing}
                showBackLabel
                showFrontLabels
                holePositions={DANSO_REAL_PROPORTIONS}
                onToggleHole={toggleHole}
                onHoleTouchStart={handleHoleTouchStart}
                onHoleTouchEnd={handleHoleTouchEnd}
              />
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setIsYeokchwi(false)}
                className={`rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                  !isYeokchwi
                    ? 'bg-bamboo-600 text-white'
                    : 'bg-white text-stone-600'
                }`}
              >
                평취 (1옥타브)
              </button>
              <button
                type="button"
                onClick={() => setIsYeokchwi(true)}
                className={`rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                  isYeokchwi
                    ? 'bg-bamboo-600 text-white'
                    : 'bg-white text-stone-600'
                }`}
              >
                역취 (2옥타브)
              </button>
            </div>
          </div>

          {/* 율명 표시 + 지공 토글 + Tone.js 음색 조절 */}
          <div
            className={`space-y-4 ${
              isZoomed ? 'md:col-span-5' : 'md:col-span-7'
            }`}
          >
            <div className="rounded-xl bg-stone-50 p-4">
              <p className="text-xs text-stone-500">현재 운지에 해당하는 율명</p>
              <p className="mt-1 text-3xl font-extrabold text-bamboo-700">
                {matchedNote
                  ? `${matchedNote.id} (${matchedNote.hanja})`
                  : '사용자 지정 운지'}
              </p>
              <p className="mt-1 text-xs text-stone-500">
                {matchedNote
                  ? `${matchedNote.koreanName} · ${activeWesternNote}(${matchedNote.solfege}, ${activeFreq.toFixed(2)} Hz) · ${isYeokchwi ? '역취 2옥타브' : '평취 1옥타브'}`
                  : `기본 5음 외의 조합입니다. ${activeFreq.toFixed(2)} Hz로 재생됩니다.`}
              </p>
            </div>

            <ul className="space-y-2">
              {DANSO_HOLE_LABELS.map((label, idx) => (
                <li key={label}>
                  <button
                    type="button"
                    style={{ touchAction: 'none' }}
                    onTouchStart={(e) => handleHoleTouchStart(idx, e)}
                    onTouchEnd={(e) => handleHoleTouchEnd(idx, e)}
                    onTouchCancel={(e) => handleHoleTouchEnd(idx, e)}
                    onClick={() => toggleHole(idx)}
                    className="flex w-full touch-none select-none items-center justify-between rounded-lg border border-stone-200 px-3 py-2.5 text-xs hover:bg-stone-50"
                  >
                    <span className="font-medium text-stone-700">{label}</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-semibold ${
                        holes[idx]
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {holes[idx] ? '막음' : '열림'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>

            <div className="space-y-3 rounded-xl border border-stone-200 bg-stone-50/70 p-4 text-xs">
              <p className="font-bold text-stone-800">Tone.js 샘플 음색 설정</p>

              <label className="flex cursor-pointer items-center justify-between">
                <span className="text-stone-600">구멍 터치 시 즉시 소리 재생</span>
                <input
                  type="checkbox"
                  checked={playOnHoleTouch}
                  onChange={(e) => setPlayOnHoleTouch(e.target.checked)}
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
                  className="w-36 accent-bamboo-600"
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
                  className="w-36 accent-bamboo-600"
                />
              </label>
            </div>
          </div>
        </div>
      </section>

      {/* 하단: 가상 악기(터치) 연동 악보 뷰어 */}
      <section className="mx-auto max-w-6xl">
        <ScoreViewer
          inputMode="virtual"
          virtualPulse={virtualPulse}
          onPreviewNote={handlePreviewNote}
          onSongComplete={onSongComplete}
        />
      </section>

      <TigerCheerMascot
        message={
          matchedNote
            ? `${matchedNote.id} 소리 정말 맑다! 🐯`
            : '구멍을 눌러 소리를 내보자!'
        }
      />
    </div>
  );
}
