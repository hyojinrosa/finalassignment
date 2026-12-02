import { useCallback, useEffect, useRef, useState } from 'react';

export interface UseBreathDetectorOptions {
  /** 바람이 약해진 뒤 소리가 바로 끊기지 않도록 유지하는 시간 (ms) */
  releaseDelayMs?: number;
  /** 저주파 입바람 통과 필터 차단 주파수 (Hz) — 일반 대화·악기 음정 차단 */
  lowpassHz?: number;
}

export interface UseBreathDetectorReturn {
  isListening: boolean;
  isBlowing: boolean;
  /** 저주파 통과 필터를 거친 원시 RMS 값 */
  rmsLevel: number;
  /** UI 호흡 게이지 표시용 정규화 세기 (0 ~ 1) */
  breathIntensity: number;
  /** 마이크 민감도 (1 ~ 100, 높을수록 작은 바람에도 반응) */
  sensitivity: number;
  setSensitivity: (value: number) => void;
  /** 현재 민감도에 대응되는 RMS 임계값 */
  threshold: number;
  error: string | null;
  startListening: () => Promise<void>;
  stopListening: () => void;
}

/** 민감도(1~100)를 저주파 RMS 임계값(0.11 ~ 0.008)으로 변환 */
function sensitivityToThreshold(sensitivity: number): number {
  const clamped = Math.min(100, Math.max(1, sensitivity));
  const ratio = (clamped - 1) / 99;
  // 지수 스케일로 세밀하게 조절
  return Number((0.11 * Math.pow(0.075, ratio)).toFixed(4));
}

/**
 * Web Audio API(getUserMedia + Low-pass BiquadFilter + AnalyserNode)로
 * 마이크에 부는 입바람(저주파 파열음·공기 흐름)의 RMS를 측정하여
 * isBlowing 상태와 다이내믹스 세기(0~1)를 산출하는 훅.
 */
export function useBreathDetector({
  releaseDelayMs = 220,
  lowpassHz = 260,
}: UseBreathDetectorOptions = {}): UseBreathDetectorReturn {
  const [isListening, setIsListening] = useState(false);
  const [isBlowing, setIsBlowing] = useState(false);
  const [rmsLevel, setRmsLevel] = useState(0);
  const [breathIntensity, setBreathIntensity] = useState(0);
  const [sensitivity, setSensitivity] = useState(62);
  const [error, setError] = useState<string | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const sensitivityRef = useRef(sensitivity);
  const smoothedRmsRef = useRef(0);
  const lastBlowTimestampRef = useRef(0);
  const isBlowingRef = useRef(false);

  sensitivityRef.current = sensitivity;
  const threshold = sensitivityToThreshold(sensitivity);

  const stopListening = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;

    if (audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }

    smoothedRmsRef.current = 0;
    lastBlowTimestampRef.current = 0;
    isBlowingRef.current = false;
    setIsListening(false);
    setIsBlowing(false);
    setRmsLevel(0);
    setBreathIntensity(0);
  }, []);

  const startListening = useCallback(async () => {
    if (audioCtxRef.current) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: false,
          autoGainControl: false,
        },
        video: false,
      });

      const audioCtx = new AudioContext();
      const source = audioCtx.createMediaStreamSource(stream);

      // 저주파 통과 필터: 입바람 저주파 파열음은 통과시키고 고주파 말소리·악기 출력은 감쇠
      const lowpass = audioCtx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = lowpassHz;
      lowpass.Q.value = 0.7;

      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 1024;

      source.connect(lowpass);
      lowpass.connect(analyser);

      streamRef.current = stream;
      audioCtxRef.current = audioCtx;
      setError(null);
      setIsListening(true);

      const buffer = new Float32Array(analyser.fftSize);

      const tick = () => {
        analyser.getFloatTimeDomainData(buffer);

        let sumSq = 0;
        for (let i = 0; i < buffer.length; i += 1) {
          const sample = buffer[i];
          sumSq += sample * sample;
        }
        const instantRms = Math.sqrt(sumSq / buffer.length);

        // 빠른 Attack / 완만한 Decay EMA 스무딩
        const prev = smoothedRmsRef.current;
        const alpha = instantRms > prev ? 0.36 : 0.16;
        const smoothedRms = prev + alpha * (instantRms - prev);
        smoothedRmsRef.current = smoothedRms;

        const currentThreshold = sensitivityToThreshold(sensitivityRef.current);
        const now = performance.now();

        let nextBlowing = isBlowingRef.current;
        if (smoothedRms >= currentThreshold) {
          lastBlowTimestampRef.current = now;
          nextBlowing = true;
        } else if (
          isBlowingRef.current &&
          now - lastBlowTimestampRef.current > releaseDelayMs
        ) {
          nextBlowing = false;
        }

        if (nextBlowing !== isBlowingRef.current) {
          isBlowingRef.current = nextBlowing;
          setIsBlowing(nextBlowing);
        }

        // 게이지 및 음량 다이내믹스용 0~1 세기 정규화
        const fullScaleRms = Math.max(0.05, currentThreshold * 4.2);
        const normalized = Math.min(
          1,
          Math.max(0, smoothedRms / fullScaleRms),
        );

        setRmsLevel(smoothedRms);
        setBreathIntensity(normalized);

        rafRef.current = requestAnimationFrame(tick);
      };

      rafRef.current = requestAnimationFrame(tick);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : '마이크 권한을 가져올 수 없습니다.';
      setError(message);
      setIsListening(false);
    }
  }, [lowpassHz, releaseDelayMs]);

  useEffect(() => stopListening, [stopListening]);

  return {
    isListening,
    isBlowing,
    rmsLevel,
    breathIntensity,
    sensitivity,
    setSensitivity,
    threshold,
    error,
    startListening,
    stopListening,
  };
}
