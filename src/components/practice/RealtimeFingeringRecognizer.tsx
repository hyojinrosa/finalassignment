import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Webcam from 'react-webcam';
import {
  Hands,
  HAND_CONNECTIONS,
  drawConnectors,
  drawLandmarks,
  type Results,
} from '../../utils/mediapipe';
import { Bug, Camera, CameraOff, CircleCheck, CircleDot } from 'lucide-react';
import { scaleVirtualHoles } from '../../constants/handSize';
import type { HoleStates } from '../../types/danso';
import {
  DEFAULT_THUMB_THRESHOLD,
  DEFAULT_VIRTUAL_HOLES,
  FingeringSmoother,
  INDEX_FINGER_MCP_INDEX,
  THUMB_TIP_INDEX,
  compute3DEuclideanDistance,
  detectCoveredHolesWithMetrics,
  matchNoteByHoles,
  mirrorLandmarks,
} from '../../utils/fingeringDetection';
import { VirtualDansoOverlay } from './VirtualDansoOverlay';

interface RealtimeFingeringRecognizerProps {
  onCameraActiveChange?: (isActive: boolean) => void;
  onCoveredHolesChange?: (holes: HoleStates) => void;
  onHandsCountChange?: (count: number) => void;
  /** 캘리브레이션용 정규화 손 폭(지간) 샘플 전달 */
  onHandSpanSample?: (spanRatio: number | null) => void;
  /** true이면 카메라 위에 반투명 가상 단소 실루엣과 손가락 가이드 라인을 겹쳐 표시 (Air-Danso 모드) */
  airDansoOverlay?: boolean;
  /** 손 크기 맞춤 지공 간격 배율 (작은 손 0.7 / 기본 1.0 / 큰 손 1.15) */
  handSizeScale?: number;
  /** 모바일/크롬북 성능 최적화를 위한 입력 해상도 및 분석 주기 (ms) */
  analysisIntervalMs?: number;
  compact?: boolean;
}

const DEFAULT_VIDEO_WIDTH = 480;
const DEFAULT_VIDEO_HEIGHT = 360;

/**
 * react-webcam + MediaPipe Hands 기반 실시간 단소 운지 인식 컴포넌트.
 * 제1공(뒷구멍·엄지)은 3D 랜드마크(4↔5) 거리 + EMA 스무딩으로 판정하고,
 * 제2~5공은 가상 지공 터치로 판정해 실시간 시각 피드백과 디버그 정보를 제공합니다.
 */
export function RealtimeFingeringRecognizer({
  onCameraActiveChange,
  onCoveredHolesChange,
  onHandsCountChange,
  onHandSpanSample,
  airDansoOverlay = false,
  handSizeScale = 1,
  analysisIntervalMs = 35,
  compact = false,
}: RealtimeFingeringRecognizerProps) {
  const scaledVirtualHoles = useMemo(
    () => scaleVirtualHoles(DEFAULT_VIRTUAL_HOLES, handSizeScale),
    [handSizeScale],
  );
  const scaledVirtualHolesRef = useRef(scaledVirtualHoles);
  const displayVirtualHolesRef = useRef(
    scaledVirtualHoles.map((hole) => ({ ...hole })),
  );
  scaledVirtualHolesRef.current = scaledVirtualHoles;

  const webcamRef = useRef<Webcam | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const handsRef = useRef<Hands | null>(null);
  const rafRef = useRef<number | null>(null);
  const isSendingRef = useRef(false);
  const radiusScaleRef = useRef(1);
  const thumbThresholdRef = useRef(DEFAULT_THUMB_THRESHOLD);
  const airDansoOverlayRef = useRef(airDansoOverlay);
  const smootherRef = useRef(
    new FingeringSmoother({ windowSize: 4, emaAlpha: 0.45 }),
  );

  const [isCameraOn, setIsCameraOn] = useState(false);
  const [isModelReady, setIsModelReady] = useState(false);
  const [detectedHandsCount, setDetectedHandsCount] = useState(0);
  const [coveredHoles, setCoveredHoles] = useState<HoleStates>([
    false,
    false,
    false,
    false,
    false,
  ]);
  const [thumbDistance3D, setThumbDistance3D] = useState<number | null>(null);
  const [radiusScale, setRadiusScale] = useState(1);
  const [thumbThreshold, setThumbThreshold] = useState(DEFAULT_THUMB_THRESHOLD);
  const [showDebugPanel, setShowDebugPanel] = useState(true);
  const [cameraError, setCameraError] = useState<string | null>(null);

  radiusScaleRef.current = radiusScale;
  thumbThresholdRef.current = thumbThreshold;
  airDansoOverlayRef.current = airDansoOverlay;

  const drawVirtualHolesOnCanvas = useCallback(
    (ctx: CanvasRenderingContext2D, holesState: HoleStates, scale: number) => {
      const { width, height } = ctx.canvas;
      const targetHoles = scaledVirtualHolesRef.current;
      const displayHoles = displayVirtualHolesRef.current;

      for (let i = 0; i < targetHoles.length; i++) {
        const target = targetHoles[i];
        const current = displayHoles[i] ?? { ...target };
        // 손 크기 변경 시 캔버스 가상 지공 원도 부드럽게 미끄러지듯 보간
        current.x += (target.x - current.x) * 0.28;
        current.y += (target.y - current.y) * 0.28;
        current.radius += (target.radius - current.radius) * 0.28;
        displayHoles[i] = current;

        const cx = current.x * width;
        const cy = current.y * height;
        const r = current.radius * height * scale;
        const isClosed = holesState[target.index];

        ctx.save();
        // 바깥쪽 반투명 광채
        ctx.beginPath();
        ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
        ctx.fillStyle = isClosed
          ? 'rgba(34, 197, 94, 0.24)'
          : 'rgba(239, 68, 68, 0.2)';
        ctx.fill();

        // 가상 구멍 본체 (열림: 빨간색, 막힘: 초록색)
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = isClosed
          ? 'rgba(34, 197, 94, 0.72)'
          : 'rgba(239, 68, 68, 0.45)';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = isClosed ? '#16a34a' : '#dc2626';
        ctx.stroke();

        // 구멍 번호 라벨
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(target.shortLabel, cx, cy);
        ctx.restore();
      }
    },
    [],
  );

  // MediaPipe Hands 초기화
  useEffect(() => {
    const hands = new Hands({
      locateFile: (file) =>
        `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
    });

    hands.setOptions({
      maxNumHands: 2,
      modelComplexity: 1,
      minDetectionConfidence: 0.65,
      minTrackingConfidence: 0.65,
    });

    hands.onResults((results: Results) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // 거울 모드(Webcam mirrored)에 맞춰 X 좌표 반전
      const mirroredHands = (results.multiHandLandmarks ?? []).map(
        mirrorLandmarks,
      );

      // 1공(3D 엄지 4↔5 거리 + 허공 운지 시 가상 1공) + 2~5공(2D 터치) 원시 판정
      const metrics = detectCoveredHolesWithMetrics(mirroredHands, {
        holes: scaledVirtualHolesRef.current,
        aspectRatio: canvas.width / canvas.height,
        radiusScale: radiusScaleRef.current,
        thumbThreshold: thumbThresholdRef.current,
        allowVirtualHole0Touch: airDansoOverlayRef.current,
      });

      // 최근 프레임 이동평균 + EMA + 디바운싱 스무딩 적용
      const smoothed = smootherRef.current.update(metrics.holes);
      const nextCovered = smoothed.holes;

      // 1) 가상 구멍 5개 오버레이 그리기 (빨강 <-> 초록)
      drawVirtualHolesOnCanvas(ctx, nextCovered, radiusScaleRef.current);

      // 2) 손가락 뼈대 및 관절 랜드마크 + 엄지(4)-검지밑마디(5) 거리선 그리기
      for (const landmarks of mirroredHands) {
        drawConnectors(ctx, landmarks, HAND_CONNECTIONS, {
          color: '#a3e635',
          lineWidth: 2.5,
        });
        drawLandmarks(ctx, landmarks, {
          color: '#f59e0b',
          lineWidth: 1,
          radius: 3.5,
        });

        const thumbTip = landmarks[THUMB_TIP_INDEX];
        const indexMcp = landmarks[INDEX_FINGER_MCP_INDEX];
        if (thumbTip && indexMcp) {
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(thumbTip.x * canvas.width, thumbTip.y * canvas.height);
          ctx.lineTo(indexMcp.x * canvas.width, indexMcp.y * canvas.height);
          ctx.setLineDash([4, 3]);
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = nextCovered[0] ? '#22c55e' : '#f97316';
          ctx.stroke();
          ctx.restore();
        }
      }

      setDetectedHandsCount(mirroredHands.length);
      setThumbDistance3D(metrics.thumbDistance3D);

      if (onHandSpanSample) {
        const hand0 = mirroredHands[0];
        if (hand0 && hand0[8] && hand0[20] && hand0[0] && hand0[12]) {
          const fingerWidth = compute3DEuclideanDistance(
            hand0[8],
            hand0[20],
            canvas.width / canvas.height,
          );
          const palmHeight = compute3DEuclideanDistance(
            hand0[0],
            hand0[12],
            canvas.width / canvas.height,
          );
          onHandSpanSample((fingerWidth + palmHeight) * 0.5);
        } else {
          onHandSpanSample(null);
        }
      }

      setCoveredHoles((prev) => {
        const changed = prev.some((val, idx) => val !== nextCovered[idx]);
        return changed ? nextCovered : prev;
      });
    });

    handsRef.current = hands;
    setIsModelReady(true);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
      void hands.close();
      handsRef.current = null;
    };
  }, [drawVirtualHolesOnCanvas, onHandSpanSample]);

  // 상위 컴포넌트에 지공 상태 및 카메라 활성 상태 전달
  useEffect(() => {
    onCoveredHolesChange?.(coveredHoles);
  }, [coveredHoles, onCoveredHolesChange]);

  useEffect(() => {
    onCameraActiveChange?.(isCameraOn);
  }, [isCameraOn, onCameraActiveChange]);

  useEffect(() => {
    onHandsCountChange?.(detectedHandsCount);
  }, [detectedHandsCount, onHandsCountChange]);

  // 카메라 활성화 시 프레임 루프 실행
  useEffect(() => {
    if (!isCameraOn) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
      smootherRef.current.reset();
      setDetectedHandsCount(0);
      setThumbDistance3D(null);
      setCoveredHoles([false, false, false, false, false]);
      return undefined;
    }

    let cancelled = false;
    let lastAnalyzedAt = 0;

    const processFrame = async () => {
      if (cancelled) return;

      const video = webcamRef.current?.video;
      const hands = handsRef.current;
      const now = performance.now();

      if (
        video &&
        hands &&
        video.readyState >= 2 &&
        !isSendingRef.current &&
        now - lastAnalyzedAt >= analysisIntervalMs
      ) {
        isSendingRef.current = true;
        lastAnalyzedAt = now;
        try {
          await hands.send({ image: video });
        } finally {
          isSendingRef.current = false;
        }
      }

      rafRef.current = requestAnimationFrame(() => {
        void processFrame();
      });
    };

    rafRef.current = requestAnimationFrame(() => {
      void processFrame();
    });

    return () => {
      cancelled = true;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isCameraOn, analysisIntervalMs]);

  const detectedNote = matchNoteByHoles(coveredHoles);

  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
        <div>
          <h2 className="text-base font-bold text-stone-900">
            실시간 운지 인식 (react-webcam + MediaPipe Hands)
          </h2>
          <p className="text-xs text-stone-500">
            제1공(뒷구멍)은 3D 엄지·검지 거리로, 2~5공은 가상 지공 터치로 판정합니다.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowDebugPanel((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
              showDebugPanel
                ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                : 'border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100'
            }`}
          >
            <Bug className="h-3.5 w-3.5" />
            디버그 {showDebugPanel ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            onClick={() => {
              setCameraError(null);
              setIsCameraOn((prev) => !prev);
            }}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white transition-colors ${
              isCameraOn
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-bamboo-600 hover:bg-bamboo-700'
            }`}
          >
            {isCameraOn ? (
              <>
                <CameraOff className="h-4 w-4" />
                웹캠 중지
              </>
            ) : (
              <>
                <Camera className="h-4 w-4" />
                웹캠 시작
              </>
            )}
          </button>
        </div>
      </div>

      {/* 웹캠 + 가상 지공 & 랜드마크 캔버스 오버레이 */}
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-stone-900">
        {isCameraOn && (
          <Webcam
            ref={webcamRef}
            audio={false}
            mirrored
            screenshotFormat="image/jpeg"
            videoConstraints={{
              width: DEFAULT_VIDEO_WIDTH,
              height: DEFAULT_VIDEO_HEIGHT,
              facingMode: 'user',
            }}
            onUserMediaError={(err) => {
              const message =
                typeof err === 'string'
                  ? err
                  : err.message || '카메라 접근 권한을 확인해 주세요.';
              setCameraError(message);
              setIsCameraOn(false);
            }}
            className="h-full w-full object-cover"
          />
        )}

        <canvas
          ref={canvasRef}
          width={DEFAULT_VIDEO_WIDTH}
          height={DEFAULT_VIDEO_HEIGHT}
          className="pointer-events-none absolute inset-0 h-full w-full"
        />

        {/* 중앙 단소 가이드: Air-Danso 모드에서는 반투명 3D 대나무 단소 + 손가락 가이드 라인 오버레이 */}
        {airDansoOverlay ? (
          <VirtualDansoOverlay
            virtualHoles={scaledVirtualHoles}
            coveredHoles={coveredHoles}
            handSizeScale={handSizeScale}
          />
        ) : (
          isCameraOn && (
            <div className="pointer-events-none absolute inset-y-[16%] left-1/2 w-10 -translate-x-1/2 rounded-full border border-amber-300/40 bg-amber-100/10" />
          )
        )}

        {/* 시각적 디버깅 패널 (화면 우측 상단 모서리 신호등 HUD) */}
        {showDebugPanel && (
          <aside
            aria-label="지공 인식 디버그 패널"
            className="pointer-events-none absolute top-3 right-3 z-20 w-44 rounded-xl border border-white/15 bg-stone-950/75 p-2.5 text-[11px] text-stone-100 shadow-lg backdrop-blur-sm"
          >
            <div className="mb-1.5 flex items-center justify-between border-b border-white/10 pb-1">
              <span className="font-bold tracking-tight text-amber-300">
                DEBUG · 지공 상태
              </span>
              <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] text-stone-300">
                EMA 4F
              </span>
            </div>

            <ul className="space-y-1">
              {DEFAULT_VIRTUAL_HOLES.map((hole) => {
                const isClosed = coveredHoles[hole.index];
                return (
                  <li
                    key={hole.index}
                    className="flex items-center justify-between"
                  >
                    <span className="flex items-center gap-1.5 text-stone-200">
                      <span
                        className={`inline-block h-2.5 w-2.5 rounded-full ${
                          isClosed
                            ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]'
                            : 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.85)]'
                        }`}
                      />
                      <span>
                        {hole.shortLabel}
                        {hole.index === 0 ? '(뒤)' : ''}
                      </span>
                    </span>
                    <span
                      className={`font-mono text-[10px] font-bold ${
                        isClosed ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {isClosed ? 'True' : 'False'}
                    </span>
                  </li>
                );
              })}
            </ul>

            <div className="mt-1.5 border-t border-white/10 pt-1.5 font-mono text-[10px] text-stone-300">
              <div className="flex justify-between">
                <span>4↔5 3D:</span>
                <span className="text-amber-200">
                  {thumbDistance3D !== null ? thumbDistance3D.toFixed(3) : '--'}
                </span>
              </div>
              <div className="flex justify-between text-stone-400">
                <span>임계값:</span>
                <span>≤ {thumbThreshold.toFixed(3)}</span>
              </div>
            </div>
          </aside>
        )}

        {/* 엄지손가락 15도 기울기 사용자 가이드 배너 (카메라 화면 하단 반투명 오버레이) */}
        {isCameraOn && (
          <div className="pointer-events-none absolute right-3 bottom-3 left-3 z-20 flex items-center gap-3 rounded-xl border border-amber-200/30 bg-stone-950/65 px-3 py-2 text-white backdrop-blur-sm">
            {/* 15도 앞쪽 기울기 & 엄지 위치 미니 일러스트 */}
            <svg
              viewBox="0 0 44 44"
              aria-hidden="true"
              className="h-9 w-9 shrink-0"
            >
              <g transform="rotate(-15 22 22)">
                <rect
                  x="19"
                  y="4"
                  width="6"
                  height="36"
                  rx="3"
                  fill="#fcd34d"
                  fillOpacity="0.88"
                />
                <circle cx="22" cy="14" r="1.5" fill="#78350f" />
                <circle cx="22" cy="22" r="1.5" fill="#78350f" />
              </g>
              {/* 카메라 방향에서 살짝 보이는 엄지 표현 */}
              <circle
                cx="14"
                cy="16"
                r="4"
                fill="#4ade80"
                fillOpacity="0.9"
                stroke="#ffffff"
                strokeWidth="1.2"
              />
              <path
                d="M27 9 C32 10 34 14 33 18"
                fill="none"
                stroke="#fde68a"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <polygon points="33,20 30,16 36,17" fill="#fde68a" />
            </svg>
            <p className="text-xs leading-snug font-medium text-amber-50">
              엄지손가락이 카메라에 살짝 보이도록 단소를{' '}
              <strong className="text-amber-300">15도 정도 앞쪽</strong>으로
              기울여 잡아보세요!
            </p>
          </div>
        )}

        {!isCameraOn && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 text-center text-stone-300">
            <Camera className="h-10 w-10 text-stone-500" />
            <p className="text-sm font-medium">
              &lsquo;웹캠 시작&rsquo;을 누르면 5개의 가상 지공과 손가락 추적이 시작됩니다.
            </p>
            <p className="max-w-xs text-xs text-stone-400">
              팁: 엄지손가락이 카메라에 살짝 보이도록 단소를 15도 정도 앞쪽으로 기울여 잡으면 뒷구멍 인식이 훨씬 정확해집니다.
            </p>
          </div>
        )}
      </div>

      {/* 5지공 실시간 상태 아이콘 바 (compact 모드에서는 상위 패널에 위임) */}
      {!compact && (
        <div className="mt-4 grid grid-cols-5 gap-2">
          {DEFAULT_VIRTUAL_HOLES.map((hole) => {
            const isClosed = coveredHoles[hole.index];
            return (
              <div
                key={hole.index}
                className={`flex flex-col items-center justify-center rounded-xl border px-2 py-2.5 text-center transition-all duration-150 ${
                  isClosed
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-800 shadow-xs'
                    : 'border-red-300 bg-red-50 text-red-700'
                }`}
              >
                {isClosed ? (
                  <CircleCheck className="h-5 w-5 text-emerald-600" />
                ) : (
                  <CircleDot className="h-5 w-5 text-red-500" />
                )}
                <span className="mt-1 text-xs font-bold">{hole.shortLabel}</span>
                <span className="text-[11px] font-medium">
                  {isClosed ? '막힘' : '열림'}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* 감지된 운지 율명 & 엄지/지공 임계값 개별 조절 */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-stone-50 px-3.5 py-2.5 text-xs text-stone-600">
        <div className="flex flex-wrap items-center gap-3">
          <span>
            감지된 손: <strong className="text-stone-900">{detectedHandsCount}개</strong>
          </span>
          <span>
            인식된 운지:{' '}
            <strong className="text-bamboo-700">
              {detectedNote
                ? `${detectedNote.id} (${detectedNote.koreanName})`
                : '일치 율명 없음'}
            </strong>
          </span>
          <span>모델: {isModelReady ? '준비 완료' : '로딩 중'}</span>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2">
            <span>엄지 임계값 ({thumbThreshold.toFixed(3)})</span>
            <input
              type="range"
              min={0.11}
              max={0.23}
              step={0.005}
              value={thumbThreshold}
              onChange={(e) => setThumbThreshold(Number(e.target.value))}
              className="w-24 accent-amber-600"
            />
          </label>

          <label className="flex items-center gap-2">
            <span>앞 지공 크기</span>
            <input
              type="range"
              min={0.75}
              max={1.45}
              step={0.05}
              value={radiusScale}
              onChange={(e) => setRadiusScale(Number(e.target.value))}
              className="w-24 accent-bamboo-600"
            />
          </label>
        </div>
      </div>

      {cameraError && (
        <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {cameraError}
        </p>
      )}
    </div>
  );
}
