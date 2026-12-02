import { DANSO_NOTES, getDansoFrequencyHz } from '../constants/dansoNotes';
import type {
  DansoNote,
  GugakNoteMatch,
  PitchAnalysisResult,
  WesternNoteMatch,
} from '../types/danso';

const MIN_VOLUME_RMS = 0.01;
const YIN_THRESHOLD = 0.15;
const YIN_FALLBACK_THRESHOLD = 0.3;
const MIN_CLARITY_FOR_MATCH = 0.72;
const MAX_DANSO_CENTS_WINDOW = 100;

const WESTERN_NOTE_NAMES = [
  'C',
  'D♭',
  'D',
  'E♭',
  'E',
  'F',
  'F#',
  'G',
  'A♭',
  'A',
  'B♭',
  'B',
] as const;

/**
 * YIN 알고리즘(de Cheveigné & Kawahara, 2002) 기반의 기본 주파수(Hz) 검출 함수.
 * 단소 평취(Ab4=415.3Hz) ~ 역취(F6=1396.92Hz) 음역을 포괄하도록 320~1650 Hz 범위를 기본 탐색합니다.
 */
export function detectPitchYIN(
  buffer: Float32Array,
  sampleRate: number,
  minFreq = 320,
  maxFreq = 1650,
): { frequencyHz: number | null; clarity: number; volumeRms: number } {
  const bufferSize = buffer.length;
  let rmsSum = 0;

  for (let i = 0; i < bufferSize; i += 1) {
    const sample = buffer[i];
    rmsSum += sample * sample;
  }

  const volumeRms = Math.sqrt(rmsSum / bufferSize);
  if (volumeRms < MIN_VOLUME_RMS) {
    return { frequencyHz: null, clarity: 0, volumeRms };
  }

  const halfSize = Math.floor(bufferSize / 2);
  const minTau = Math.max(2, Math.floor(sampleRate / maxFreq));
  const maxTau = Math.min(halfSize - 1, Math.floor(sampleRate / minFreq));

  if (maxTau <= minTau) {
    return { frequencyHz: null, clarity: 0, volumeRms };
  }

  const yinBuffer = new Float32Array(maxTau + 1);
  yinBuffer[0] = 1;

  // Step 1 & 2: 차이 함수 + 누적 평균 정규화 차이 함수 (CMNDF)
  let runningSum = 0;
  for (let tau = 1; tau <= maxTau; tau += 1) {
    let difference = 0;
    for (let j = 0; j < halfSize; j += 1) {
      const delta = buffer[j] - buffer[j + tau];
      difference += delta * delta;
    }
    runningSum += difference;
    yinBuffer[tau] = runningSum > 0 ? (difference * tau) / runningSum : 1;
  }

  // Step 3: 절대 임계값 이하의 첫 번째 극소값(valley) 탐색
  let tauEstimate = -1;
  for (let tau = minTau; tau <= maxTau; tau += 1) {
    if (yinBuffer[tau] < YIN_THRESHOLD) {
      while (tau + 1 <= maxTau && yinBuffer[tau + 1] < yinBuffer[tau]) {
        tau += 1;
      }
      tauEstimate = tau;
      break;
    }
  }

  // 임계값을 직접 통과하지 못한 경우 전역 최소값 확인
  if (tauEstimate === -1) {
    let bestTau = minTau;
    let bestVal = yinBuffer[minTau];
    for (let tau = minTau + 1; tau <= maxTau; tau += 1) {
      if (yinBuffer[tau] < bestVal) {
        bestVal = yinBuffer[tau];
        bestTau = tau;
      }
    }
    if (bestVal > YIN_FALLBACK_THRESHOLD) {
      return {
        frequencyHz: null,
        clarity: Math.max(0, 1 - bestVal),
        volumeRms,
      };
    }
    tauEstimate = bestTau;
  }

  // Step 4: 포물선 보간(Parabolic Interpolation)으로 서브샘플 지연 보정
  let refinedTau = tauEstimate;
  if (tauEstimate > 0 && tauEstimate < maxTau) {
    const s0 = yinBuffer[tauEstimate - 1];
    const s1 = yinBuffer[tauEstimate];
    const s2 = yinBuffer[tauEstimate + 1];
    const denom = 2 * s1 - s2 - s0;
    if (Math.abs(denom) > 1e-9) {
      refinedTau = tauEstimate + (s2 - s0) / (2 * denom);
    }
  }

  const clarity = Math.max(0, Math.min(1, 1 - yinBuffer[tauEstimate]));
  const frequencyHz = refinedTau > 0 ? sampleRate / refinedTau : null;

  return { frequencyHz, clarity, volumeRms };
}

/**
 * 추출된 주파수(Hz)를 서양 음명(12평균율)과 센트 오차로 매핑합니다.
 */
export function mapFrequencyToWesternNote(
  frequencyHz: number | null,
): WesternNoteMatch | null {
  if (!frequencyHz || frequencyHz <= 0) {
    return null;
  }

  const midiFloat = 69 + 12 * Math.log2(frequencyHz / 440);
  const midiRounded = Math.round(midiFloat);
  const centsOff = Math.round((midiFloat - midiRounded) * 100);

  const noteIndex = ((midiRounded % 12) + 12) % 12;
  const noteName = WESTERN_NOTE_NAMES[noteIndex];
  const octave = Math.floor(midiRounded / 12) - 1;
  const idealFreq = 440 * Math.pow(2, (midiRounded - 69) / 12);

  return {
    noteName,
    octave,
    fullName: `${noteName}${octave}`,
    frequencyHz: idealFreq,
    centsOff,
  };
}

/**
 * 추출된 주파수(Hz)를 단소 기본 율명(중, 임, 무, 황, 태)의
 * 평취(Ab4~F5) 및 역취(Ab5~F6) 기준 주파수와 1:1 매핑합니다.
 */
export function mapFrequencyToGugakNote(
  frequencyHz: number | null,
): GugakNoteMatch | null {
  if (!frequencyHz || frequencyHz <= 0) {
    return null;
  }

  let closestNote: DansoNote = DANSO_NOTES[0];
  let closestOctaveMode: '평취' | '역취' = '평취';
  let smallestCents = Infinity;

  for (const note of DANSO_NOTES) {
    for (const isYeokchwi of [false, true]) {
      const targetFreq = getDansoFrequencyHz(note.id, isYeokchwi);
      const cents = 1200 * Math.log2(frequencyHz / targetFreq);
      if (Math.abs(cents) < Math.abs(smallestCents)) {
        smallestCents = cents;
        closestNote = note;
        closestOctaveMode = isYeokchwi ? '역취' : '평취';
      }
    }
  }

  if (Math.abs(smallestCents) > MAX_DANSO_CENTS_WINDOW) {
    return null;
  }

  return {
    yulmyeong: closestNote,
    octaveMode: closestOctaveMode,
    centsOff: Math.round(smallestCents),
  };
}

export function analyzeAudioBuffer(
  buffer: Float32Array,
  sampleRate: number,
): PitchAnalysisResult {
  const { frequencyHz, clarity, volumeRms } = detectPitchYIN(buffer, sampleRate);
  const reliableFreq =
    frequencyHz && clarity >= MIN_CLARITY_FOR_MATCH ? frequencyHz : null;

  const westernNote = mapFrequencyToWesternNote(reliableFreq);
  const gugakNote = mapFrequencyToGugakNote(reliableFreq);

  return {
    frequencyHz: reliableFreq,
    clarity,
    volumeRms,
    westernNote,
    gugakNote,
    matchedNote: gugakNote?.yulmyeong ?? null,
    centsOff: gugakNote?.centsOff ?? null,
  };
}
