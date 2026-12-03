/**
 * Web Speech API 기반 한국어 내레이션 컨트롤러
 * - 장면별 대사를 ko-KR 음성으로 재생하고, 일시정지/재개/음소거 시 안전하게 제어합니다.
 */

export interface SpeakOptions {
  rate?: number;
  pitch?: number;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (reason?: string) => void;
}

let currentRunId = 0;

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

function pickKoreanVoice(): SpeechSynthesisVoice | null {
  if (!isSpeechSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;

  const koVoices = voices.filter((v) =>
    v.lang.toLowerCase().startsWith('ko'),
  );
  if (koVoices.length === 0) return null;

  const preferredKeywords = ['sunhi', 'heami', 'google', 'yuna', 'natural'];
  for (const kw of preferredKeywords) {
    const matched = koVoices.find((v) =>
      v.name.toLowerCase().includes(kw),
    );
    if (matched) return matched;
  }
  return koVoices[0];
}

export function stopSpeech(): void {
  currentRunId += 1;
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // 브라우저 환경에 따라 cancel 예외 무시
  }
}

export function pauseSpeech(): void {
  if (!isSpeechSupported()) return;
  try {
    if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
      window.speechSynthesis.pause();
    }
  } catch {
    // 일부 브라우저 미지원 시 무시
  }
}

export function resumeSpeech(): boolean {
  if (!isSpeechSupported()) return false;
  try {
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function isSpeechActiveOrPaused(): boolean {
  if (!isSpeechSupported()) return false;
  try {
    return window.speechSynthesis.speaking || window.speechSynthesis.paused;
  } catch {
    return false;
  }
}

export function speakKorean(
  text: string,
  options: SpeakOptions = {},
): () => void {
  stopSpeech();
  const runId = currentRunId;

  if (!isSpeechSupported() || !text.trim()) {
    return () => {};
  }

  try {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ko-KR';
    utterance.rate = options.rate ?? 0.98;
    utterance.pitch = options.pitch ?? 1.05;

    const voice = pickKoreanVoice();
    if (voice) {
      utterance.voice = voice;
    }

    utterance.onstart = () => {
      if (runId !== currentRunId) return;
      options.onStart?.();
    };

    utterance.onend = () => {
      if (runId !== currentRunId) return;
      options.onEnd?.();
    };

    utterance.onerror = (event) => {
      if (runId !== currentRunId) return;
      if (event.error === 'canceled' || event.error === 'interrupted') {
        return;
      }
      options.onError?.(event.error);
    };

    window.speechSynthesis.speak(utterance);
  } catch {
    options.onError?.('speech-synthesis-failed');
  }

  return () => {
    if (runId === currentRunId) {
      stopSpeech();
    }
  };
}
