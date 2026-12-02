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

export function handSizeFromScale(scale: number): HandSizeOption {
  if (scale <= 0.85) return 'small';
  if (scale >= 1.08) return 'large';
  return 'default';
}

/**
 * Hitbox radius = min(availableSpacing * 0.45, baseHoleRadius * 1.2)
 * 인접 지공 간 최소 간격의 45% 이하로 판정 반경을 제한해 Hitbox 겹침을 방지합니다.
 */
export function computeSyncedHitboxRadius(
  availableSpacing: number,
  baseHoleRadius: number,
): number {
  return Number(
    Math.min(availableSpacing * 0.45, baseHoleRadius * 1.2).toFixed(4),
  );
}

/**
 * 정렬된 좌표 배열에서 각 항목과 가장 가까운 이웃 사이의 최소 거리를 계산합니다.
 */
function computeAvailableSpacings(sortedCoords: number[]): number[] {
  return sortedCoords.map((coord, idx) => {
    const prevGap =
      idx > 0 ? Math.abs(coord - sortedCoords[idx - 1]) : Number.POSITIVE_INFINITY;
    const nextGap =
      idx < sortedCoords.length - 1
        ? Math.abs(sortedCoords[idx + 1] - coord)
        : Number.POSITIVE_INFINITY;
    return Math.min(prevGap, nextGap);
  });
}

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
 * 가상 단소 그래픽/터치 Hitbox용 지공 위치(단소 전체 길이 대비 %)를 손 크기 스케일에 맞춰 재계산합니다.
 */
export function scaleHolePositions(
  basePositions: readonly DansoHolePosition[],
  scale: number,
): DansoHolePosition[] {
  if (basePositions.length === 0) return [];
  const anchorHole =
    basePositions[Math.floor(basePositions.length / 2)] ?? basePositions[0];
  const anchorTop = anchorHole.topPercent;

  const scaled = basePositions.map((hole) => ({
    ...hole,
    topPercent:
      Math.abs(scale - 1) < 0.001
        ? hole.topPercent
        : scaleAroundAnchor(hole.topPercent, anchorTop, scale, 18, 88),
  }));

  const spacings = computeAvailableSpacings(scaled.map((h) => h.topPercent));
  const baseRadiusPercent = 3.2;

  return scaled.map((hole, idx) => ({
    ...hole,
    hitboxRadiusPercent: computeSyncedHitboxRadius(
      spacings[idx] ?? 8,
      baseRadiusPercent,
    ),
  }));
}

/**
 * MediaPipe Hands 카메라 허공 운지 판정용 가상 지공 좌표와 Hitbox 반경을 동기화합니다.
 * Hitbox radius = min(availableSpacing * 0.45, baseHoleRadius * 1.2)
 */
export function scaleVirtualHoles(
  baseHoles: readonly VirtualHoleZone[],
  scale: number,
): VirtualHoleZone[] {
  if (baseHoles.length === 0) return [];
  const anchorHole =
    baseHoles[Math.floor(baseHoles.length / 2)] ?? baseHoles[0];
  const anchorY = anchorHole.y;

  const positioned = baseHoles.map((hole) => ({
    ...hole,
    x:
      hole.index === 0 && Math.abs(scale - 1) >= 0.001
        ? scaleAroundAnchor(hole.x, 0.5, scale, 0.34, 0.48)
        : hole.x,
    y:
      Math.abs(scale - 1) < 0.001
        ? hole.y
        : scaleAroundAnchor(hole.y, anchorY, scale, 0.16, 0.84),
  }));

  // 2D 유클리드 최소 인접 간격 계산 (제1공 x 오프셋 반영)
  return positioned.map((hole, idx) => {
    let minSpacing = Number.POSITIVE_INFINITY;
    for (let j = 0; j < positioned.length; j += 1) {
      if (j === idx) continue;
      const other = positioned[j];
      const dist = Math.hypot(
        (hole.x - other.x) * (4 / 3),
        hole.y - other.y,
      );
      if (dist < minSpacing) minSpacing = dist;
    }
    return {
      ...hole,
      radius: computeSyncedHitboxRadius(minSpacing, hole.radius),
    };
  });
}

/**
 * 캘리브레이션에서 측정된 손가락 벌림(정규화 지간 비율 또는 터치 px 비율)으로
 * 학생에게 권장할 손 크기 옵션을 산출합니다.
 */
export function recommendHandSizeFromSpan(
  normalizedFingerSpan: number,
): { option: HandSizeOption; scale: number; reason: string } {
  if (normalizedFingerSpan < 0.24) {
    return {
      option: 'small',
      scale: 0.7,
      reason: '손가락 간 폭이 아담해 0.7배(작은 손) 간격이 가장 편안합니다.',
    };
  }
  if (normalizedFingerSpan > 0.35) {
    return {
      option: 'large',
      scale: 1.15,
      reason: '손가락 간 폭이 넓어 1.15배(큰 손) 간격을 권장합니다.',
    };
  }
  return {
    option: 'default',
    scale: 1.0,
    reason: '표준 손 크기 범위로 1.0배(기본) 간격이 잘 맞습니다.',
  };
}
