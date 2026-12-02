import { useCallback, useEffect, useRef, useState } from 'react';

export interface UseBreathDetectorOptions {
  /** 바람이 약해진 뒤 소리가 바로 끊기지 않도록 유지하는 시간 (100~200ms 권장) */
  releaseDelayMs?: number;
  /** 저주파 입바람 통과 필터 차단 주파수 (Hz) — 일반 대화·악기 음정 차단 */
  lowpassHz?: number;
  /** 초기 마이크 민감도 (1 ~ 100) */
  initialSensitivity?: number;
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
  setThreshold: (threshold: number) => void;
  /** 오디오 처리 엔진 모드 ('worklet' | 'script-processor') */
  processorMode: 'worklet' | 'script-processor' | null;
  error: string | null;
  startListening: () => Promise<void>;
  stopListening: () => void;
}

/** 민감도(1~100)를 저주파 RMS 임계값(0.11 ~ 0.008)으로 변환 */
export function sensitivityToThreshold(sensitivity: number): number {
  const clamped = Math.min(100, Math.max(1, sensitivity));
  const ratio = (clamped - 1) / 99;
  return Number((0.11 * Math.pow(0.075, ratio)).toFixed(4));
}

/** RMS 임계값을 민감도(1~100)로 역변환 */
export function thresholdToSensitivity(threshold: number): number {
  const clamped = Math.min(0.11, Math.max(0.00825, threshold));
  const ratio = Math.log(clamped / 0.11) / Math.log(0.075);
  return Math.round(Math.min(100, Math.max(1, 1 + ratio * 99)));
}

/** 바람 세기(0~1)를 Tone.js 마스터 Gain 다이내믹스 커브로 매핑 */
export function computeBreathDynamicGain(
  isBlowing: boolean,
  breathIntensity: number,
): number {
  if (!isBlowing) return 0.12;
  const clamped = Math.min(1, Math.max(0, breathIntensity));
  // 부드러운 비선형 커브로 약한 입바람과 강한 입바람(청성) 모두 표현
  return Number((0.28 + Math.pow(clamped, 0.85) * 0.92).toFixed(3));
}

const BREATH_WORKLET_CODE = `
class BreathRmsProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._sumSq = 0;
    this._samples = 0;
  }
  process(inputs) {
    const input = inputs[0]?.[0];
    if (input && input.length > 0) {
      for (let i = 0; i < input.length; i += 1) {
        const s = input[i];
        this._sumSq += s * s;
      }
      this._samples += input.length;
      if (this._samples >= 1024) {
        const rms = Math.sqrt(this._sumSq / this._samples);
        this.port.postMessage(rms);
        this._sumSq = 0;
        this._samples = 0;
      }
    }
    return true;
  }
}
registerProcessor('breath-rms-processor', BreathRmsProcessor);
`;

/**
 * Web Audio API(getUserMedia + Low-pass BiquadFilter + AudioWorklet/ScriptProcessor)로
 * MediaPipe rAF 루프와 분리된 오디오 스레드에서 입바람 저주파 RMS를 측정하는 훅.
 */
export function useBreathDetector({
  releaseDelayMs = 160,
  lowpassHz = 260,
  initialSensitivity = 62,
}: UseBreathDetectorOptions = {}): UseBreathDetectorReturn {
  const [isListening, setIsListening] = useState(false);
  const [isBlowing, setIsBlowing] = useState(false);
  const [rmsLevel, setRmsLevel] = useState(0);
  const [breathIntensity, setBreathIntensity] = useState(0);
  const [sensitivity, setSensitivity] = useState(initialSensitivity);
  const [processorMode, setProcessorMode] = useState<
    'worklet' | 'script-processor' | null
  >(null);
  const [error, setError] = useState<string | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const scriptNodeRef = useRef<ScriptProcessorNode | null>(null);
  const sensitivityRef = useRef(sensitivity);
  const smoothedRmsRef = useRef(0);
  const lastBlowTimestampRef = useRef(0);
  const isBlowingRef = useRef(false);

  sensitivityRef.current = sensitivity;
  const threshold = sensitivityToThreshold(sensitivity);

  const setThreshold = useCallback((nextThreshold: number) => {
    setSensitivity(thresholdToSensitivity(nextThreshold));
  }, []);

  const handleRmsSample = useCallback(
    (instantRms: number) => {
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

      const fullScaleRms = Math.max(0.05, currentThreshold * 4.2);
      const normalized = Math.min(1, Math.max(0, smoothedRms / fullScaleRms));

      setRmsLevel(smoothedRms);
      setBreathIntensity(normalized);
    },
    [releaseDelayMs],
  );

  const stopListening = useCallback(() => {
    if (workletNodeRef.current) {
      workletNodeRef.current.port.onmessage = null;
      workletNodeRef.current.disconnect();
      workletNodeRef.current = null;
    }
    if (scriptNodeRef.current) {
      scriptNodeRef.current.onaudioprocess = null;
      scriptNodeRef.current.disconnect();
      scriptNodeRef.current = null;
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
    setProcessorMode(null);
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

      // 저주파 통과 필터: 입바람 저주파 파열음 통과, 고주파 말소리·악기음 감쇠
      const lowpass = audioCtx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = lowpassHz;
      lowpass.Q.value = 0.7;

      // 무음 sink 노드에 연결해 스피커 피드백 없이 오디오 파이프라인 활성화
      const silentGain = audioCtx.createGain();
      silentGain.gain.value = 0;
      silentGain.connect(audioCtx.destination);

      source.connect(lowpass);

      let attachedWorklet = false;
      if (
        typeof AudioWorkletNode !== 'undefined' &&
        audioCtx.audioWorklet &&
        typeof Blob !== 'undefined' &&
        typeof URL.createObjectURL === 'function'
      ) {
        let blobUrl: string | null = null;
        try {
          const blob = new Blob([BREATH_WORKLET_CODE], {
            type: 'application/javascript',
          });
          blobUrl = URL.createObjectURL(blob);
          await audioCtx.audioWorklet.addModule(blobUrl);
          const workletNode = new AudioWorkletNode(
            audioCtx,
            'breath-rms-processor',
          );
          workletNode.port.onmessage = (event: MessageEvent<number>) => {
            if (typeof event.data === 'number') {
              handleRmsSample(event.data);
            }
          };
          lowpass.connect(workletNode);
          workletNode.connect(silentGain);
          workletNodeRef.current = workletNode;
          setProcessorMode('worklet');
          attachedWorklet = true;
        } catch {
          attachedWorklet = false;
        } finally {
          if (blobUrl) {
            URL.revokeObjectURL(blobUrl);
          }
        }
      }

      if (!attachedWorklet) {
        // AudioWorklet 미지원 환경용 ScriptProcessorNode 폴백
        const scriptNode = audioCtx.createScriptProcessor(1024, 1, 1);
        scriptNode.onaudioprocess = (event: AudioProcessingEvent) => {
          const input = event.inputBuffer.getChannelData(0);
          let sumSq = 0;
          for (let i = 0; i < input.length; i += 1) {
            const s = input[i];
            sumSq += s * s;
          }
          handleRmsSample(Math.sqrt(sumSq / Math.max(1, input.length)));
        };
        lowpass.connect(scriptNode);
        scriptNode.connect(silentGain);
        scriptNodeRef.current = scriptNode;
        setProcessorMode('script-processor');
      }

      streamRef.current = stream;
      audioCtxRef.current = audioCtx;
      setError(null);
      setIsListening(true);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : '마이크 권한을 가져올 수 없습니다.';
      setError(message);
      setIsListening(false);
    }
  }, [handleRmsSample, lowpassHz]);

  useEffect(() => stopListening, [stopListening]);

  return {
    isListening,
    isBlowing,
    rmsLevel,
    breathIntensity,
    sensitivity,
    setSensitivity,
    threshold,
    setThreshold,
    processorMode,
    error,
    startListening,
    stopListening,
  };
}
