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
}

export const DEFAULT_VIRTUAL_DANSO_CONFIG: VirtualDansoConfig = {
  holeSpacingScale: 1.0,
  handSizeOption: 'default',
  airDansoEnabled: true,
  touchEnabled: false,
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
    // localStorage 접근 불가 환경에서는 무시
  }
}
