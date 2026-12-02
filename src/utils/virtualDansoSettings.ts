import {
  getHandSizeScale,
  isValidHandSizeOption,
  type HandSizeOption,
} from '../constants/handSize';

export interface VirtualDansoConfig {
  holeSpacingScale: number;
  handSizeOption: HandSizeOption;
  airDansoEnabled: boolean;
  touchEnabled: boolean;
  breathEnabled: boolean;
  breathThreshold: number;
  sensitivity: number;
}

export const DEFAULT_VIRTUAL_DANSO_CONFIG: VirtualDansoConfig = {
  holeSpacingScale: 1.0,
  handSizeOption: 'default',
  airDansoEnabled: false,
  touchEnabled: true,
  breathEnabled: false,
  breathThreshold: 0.025,
  sensitivity: 62,
};

export function getVirtualDansoStorageKey(studentId?: string): string {
  const cleanId = (studentId ?? '').trim() || 'guest';
  return `virtualDansoSettings_${cleanId}`;
}

export function loadVirtualDansoSettings(
  studentId?: string,
  fallbackHandSize?: HandSizeOption,
): VirtualDansoConfig {
  const baseHandSize = fallbackHandSize ?? 'default';
  const fallback: VirtualDansoConfig = {
    ...DEFAULT_VIRTUAL_DANSO_CONFIG,
    handSizeOption: baseHandSize,
    holeSpacingScale: getHandSizeScale(baseHandSize),
  };

  try {
    const key = getVirtualDansoStorageKey(studentId);
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;

    const parsed = JSON.parse(raw) as Partial<VirtualDansoConfig>;
    const handSizeOption = isValidHandSizeOption(parsed.handSizeOption)
      ? parsed.handSizeOption
      : baseHandSize;

    return {
      handSizeOption,
      holeSpacingScale:
        typeof parsed.holeSpacingScale === 'number' &&
        parsed.holeSpacingScale >= 0.5 &&
        parsed.holeSpacingScale <= 1.5
          ? parsed.holeSpacingScale
          : getHandSizeScale(handSizeOption),
      airDansoEnabled:
        typeof parsed.airDansoEnabled === 'boolean'
          ? parsed.airDansoEnabled
          : fallback.airDansoEnabled,
      touchEnabled:
        typeof parsed.touchEnabled === 'boolean'
          ? parsed.touchEnabled
          : fallback.touchEnabled,
      breathEnabled:
        typeof parsed.breathEnabled === 'boolean'
          ? parsed.breathEnabled
          : fallback.breathEnabled,
      breathThreshold:
        typeof parsed.breathThreshold === 'number' &&
        parsed.breathThreshold >= 0.005 &&
        parsed.breathThreshold <= 0.15
          ? parsed.breathThreshold
          : fallback.breathThreshold,
      sensitivity:
        typeof parsed.sensitivity === 'number' &&
        parsed.sensitivity >= 1 &&
        parsed.sensitivity <= 100
          ? parsed.sensitivity
          : fallback.sensitivity,
    };
  } catch {
    return fallback;
  }
}

export function saveVirtualDansoSettings(
  studentId: string | undefined,
  config: VirtualDansoConfig,
): void {
  try {
    const key = getVirtualDansoStorageKey(studentId);
    window.localStorage.setItem(key, JSON.stringify(config));
  } catch {
    // 브라우저 저장소 제한 시 메모리 상태만 유지
  }
}
