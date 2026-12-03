import { useCallback, useState } from 'react';
import { getHandSizeScale, type HandSizeOption } from '../constants/handSize';
import { loadUserProgress } from '../utils/userProgressStorage';
import {
  loadVirtualDansoSettings,
  saveVirtualDansoSettings,
  type VirtualDansoConfig,
} from '../utils/virtualDansoSettings';

interface UseVirtualDansoConfigOptions {
  studentId?: string;
  handSize?: HandSizeOption;
  onHandSizeChange?: (next: HandSizeOption) => void;
}

/**
 * 가상 단소 설정(손 크기 비율, 입력 모드)을 studentId별로 로드·동기화·저장하는 공용 훅.
 */
export function useVirtualDansoConfig({
  studentId,
  handSize,
  onHandSizeChange,
}: UseVirtualDansoConfigOptions) {
  const initialHandSize = handSize ?? loadUserProgress().handSize;
  const [storedConfig, setStoredConfig] = useState<VirtualDansoConfig>(() =>
    loadVirtualDansoSettings(studentId, initialHandSize),
  );

  const config: VirtualDansoConfig =
    handSize && handSize !== storedConfig.handSizeOption
      ? {
          ...storedConfig,
          handSizeOption: handSize,
          holeSpacingScale: getHandSizeScale(handSize),
        }
      : storedConfig;

  const updateConfig = useCallback(
    (next: VirtualDansoConfig) => {
      setStoredConfig(next);
      saveVirtualDansoSettings(studentId, next);
      if (next.handSizeOption !== handSize) {
        onHandSizeChange?.(next.handSizeOption);
      }
    },
    [studentId, handSize, onHandSizeChange],
  );

  const selectHandSize = useCallback(
    (nextHandSize: HandSizeOption) => {
      updateConfig({
        ...config,
        handSizeOption: nextHandSize,
        holeSpacingScale: getHandSizeScale(nextHandSize),
      });
    },
    [config, updateConfig],
  );

  return { config, updateConfig, selectHandSize };
}
