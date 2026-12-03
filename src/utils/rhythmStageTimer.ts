export const LONG_AUDIO_THRESHOLD_SEC = 300;
export const FORCED_TIME_LIMIT_SEC = 120;
export const DEFAULT_FALLBACK_DURATION_SEC = 90;
export const BEAT_ONLY_DURATION_SEC = 45;
export const FADE_OUT_DURATION_MS = 3000;
export const NOTE_SPAWN_CUTOFF_MS = 2600;

export interface StageDurationResolution {
  /** 실제 스테이지 플레이 제한 시간 (초) */
  stageDurationSec: number;
  /** 5분(300초) 초과로 2분(120초) 강제 제한 적용 여부 */
  isTimeLimited: boolean;
  /** YouTube getDuration()으로 감지된 원본 음원 전체 길이 (초) */
  rawDurationSec: number;
}

/**
 * YouTube 음원 전체 길이(초)를 바탕으로 리듬 게임 플레이 타임을 결정합니다.
 * - 5분(300초) 초과 시 2분(120초)으로 강제 제한
 * - 5분(300초) 이하 유효 음원 길이는 음원 길이 그대로 사용
 */
export function computeStagePlayDurationSec(
  rawDurationSec: number | null | undefined,
  fallbackSec = DEFAULT_FALLBACK_DURATION_SEC,
): StageDurationResolution {
  if (
    typeof rawDurationSec !== 'number' ||
    !Number.isFinite(rawDurationSec) ||
    rawDurationSec <= 0
  ) {
    return {
      stageDurationSec: fallbackSec,
      isTimeLimited: false,
      rawDurationSec: 0,
    };
  }

  if (rawDurationSec > LONG_AUDIO_THRESHOLD_SEC) {
    return {
      stageDurationSec: FORCED_TIME_LIMIT_SEC,
      isTimeLimited: true,
      rawDurationSec,
    };
  }

  return {
    stageDurationSec: Math.round(rawDurationSec),
    isTimeLimited: false,
    rawDurationSec,
  };
}

export function formatTimeMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
