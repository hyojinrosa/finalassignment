import type { DansoHolePosition } from '../components/common/DansoTube';
import type { VirtualHoleZone } from '../utils/fingeringDetection';

export type HandSizeOption = 'small' | 'default' | 'large';

export interface HandSizeConfig {
  id: HandSizeOption;
  icon: string;
  label: string;
  scale: number;
  description: string;
}

export const HAND_SIZE_OPTIONS: readonly HandSizeConfig[] = [
  {
    id: 'small',
    icon: '🖐️',
    label: '작은 손',
    scale: 0.7,
    description: '지공이 촘촘하게 모임 (0.7배)',
  },
  {
    id: 'default',
    icon: '✋',
    label: '기본',
    scale: 1.0,
    description: '실제 단소 표준 비율 (1.0배)',
  },
  {
    id: 'large',
    icon: '🤚',
    label: '큰 손',
    scale: 1.15,
    description: '지공이 넓게 퍼짐 (1.15배)',
  },
] as const;

export function isValidHandSizeOption(value: unknown): value is HandSizeOption {
  return value === 'small' || value === 'default' || value === 'large';
}

export function getHandSizeConfig(option: HandSizeOption): HandSizeConfig {
  return (
    HAND_SIZE_OPTIONS.find((item) => item.id === option) ?? HAND_SIZE_OPTIONS[1]
  );
}

export function getHandSizeScale(option: HandSizeOption): number {
  return getHandSizeConfig(option).scale;
}

/**
 * 기준 중심값(anchor)을 기준으로 좌표를 scale 배율로 확대/축소하고 [min, max] 범위로 안전하게 제한합니다.
 */
function scaleAroundAnchor(
  value: number,
  anchor: number,
  scale: number,
  min: number,
  max: number,
): number {
  const scaled = anchor + (value - anchor) * scale;
  return Math.min(max, Math.max(min, Number(scaled.toFixed(4))));
}

/**
 * 가상 단소 그래픽/터치 Hitbox용 지공 위치(%)를 손 크기 스케일에 맞춰 재계산합니다.
 * 제3공(중앙 구멍)을 축으로 간격을 0.7x / 1.0x / 1.15x 비율로 조절합니다.
 */
export function scaleHolePositions(
  basePositions: readonly DansoHolePosition[],
  scale: number,
): DansoHolePosition[] {
  if (Math.abs(scale - 1) < 0.001 || basePositions.length === 0) {
    return [...basePositions];
  }
  const anchorHole =
    basePositions[Math.floor(basePositions.length / 2)] ?? basePositions[0];
  const anchorTop = anchorHole.topPercent;

  return basePositions.map((hole) => ({
    ...hole,
    topPercent: scaleAroundAnchor(hole.topPercent, anchorTop, scale, 18, 88),
  }));
}

/**
 * MediaPipe Hands 카메라 허공 운지 판정용 가상 지공 좌표와 반경을 손 크기 스케일에 맞춰 동기화합니다.
 */
export function scaleVirtualHoles(
  baseHoles: readonly VirtualHoleZone[],
  scale: number,
): VirtualHoleZone[] {
  if (Math.abs(scale - 1) < 0.001 || baseHoles.length === 0) {
    return [...baseHoles];
  }
  const anchorHole =
    baseHoles[Math.floor(baseHoles.length / 2)] ?? baseHoles[0];
  const anchorY = anchorHole.y;
  // 지공이 촘촘해질 때 인접 판정 원이 과하게 겹치지 않도록 반경도 완만히 보정
  const radiusFactor = Math.min(1.08, Math.max(0.84, scale));

  return baseHoles.map((hole) => ({
    ...hole,
    x:
      hole.index === 0
        ? scaleAroundAnchor(hole.x, 0.5, scale, 0.34, 0.48)
        : hole.x,
    y: scaleAroundAnchor(hole.y, anchorY, scale, 0.16, 0.84),
    radius: Number((hole.radius * radiusFactor).toFixed(4)),
  }));
}
