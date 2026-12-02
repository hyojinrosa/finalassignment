import type { NormalizedLandmark } from '@mediapipe/hands';
import { matchNoteByHoles } from '../constants/dansoNotes';
import type { HoleStates } from '../types/danso';

export { matchNoteByHoles };

export interface VirtualHoleZone {
  index: number;
  label: string;
  shortLabel: string;
  /** 정규화된 X 좌표 (0 ~ 1, 거울 모드 기준 화면 좌->우) */
  x: number;
  /** 정규화된 Y 좌표 (0 ~ 1, 화면 상->하) */
  y: number;
  /** 충돌 판정 반경 (정규화 Y 기준 비율) */
  radius: number;
}

/** MediaPipe Hands 엄지 끝(4) 및 검지 밑마디(5) 랜드마크 인덱스 */
export const THUMB_TIP_INDEX = 4;
export const INDEX_FINGER_MCP_INDEX = 5;

/**
 * 카메라 사각지대(뒷구멍) 보정을 위해 앞 지공 반경(0.052)보다
 * 관대하게 설정한 엄지손가락 전용 3D 거리 임계값 기본치.
 */
export const DEFAULT_THUMB_THRESHOLD = 0.165;

/**
 * 웹캠 화면 중앙 세로축에 배치되는 가상 단소 5지공 좌표.
 * 제1공(뒤·엄지)은 3D 엄지 굽힘 거리(4번-5번 랜드마크)로 판정하고,
 * 제2공~제5공(앞 지공)은 중앙 세로선의 가상 지공 터치로 판정합니다.
 */
export const DEFAULT_VIRTUAL_HOLES: VirtualHoleZone[] = [
  { index: 0, label: '제1공 (뒤·엄지)', shortLabel: '1공', x: 0.41, y: 0.25, radius: 0.052 },
  { index: 1, label: '제2공 (왼손 검지)', shortLabel: '2공', x: 0.5, y: 0.35, radius: 0.052 },
  { index: 2, label: '제3공 (왼손 중지)', shortLabel: '3공', x: 0.5, y: 0.49, radius: 0.052 },
  { index: 3, label: '제4공 (오른손 중지)', shortLabel: '4공', x: 0.5, y: 0.63, radius: 0.052 },
  { index: 4, label: '제5공 (아래 구멍)', shortLabel: '5공', x: 0.5, y: 0.77, radius: 0.052 },
];

/**
 * 앞 지공(2~5공) 판정에 사용하는 손가락 끝(Tip) 및 끝마디(DIP) 랜드마크 인덱스.
 * 검지(8,7), 중지(12,11), 약지(16,15), 소지(20)를 사용합니다.
 */
const FRONT_FINGER_LANDMARKS = [8, 12, 16, 20, 7, 11, 15] as const;

export interface HoleDetectionMetrics {
  holes: HoleStates;
  /** THUMB_TIP(4) ↔ INDEX_FINGER_MCP(5) 사이의 3D 유클리디안 거리 */
  thumbDistance3D: number | null;
  /** 적용된 엄지 전용 임계값 */
  thumbThresholdUsed: number;
}

export interface DetectHolesOptions {
  holes?: VirtualHoleZone[];
  aspectRatio?: number;
  radiusScale?: number;
  /** 엄지손가락 전용 3D 거리 임계값 (미지정 시 DEFAULT_THUMB_THRESHOLD 적용) */
  thumbThreshold?: number;
  /** 허공 운지(Air-Danso) 모드에서 가상 제1공 원 위 손가락 겹침도 함께 허용할지 여부 */
  allowVirtualHole0Touch?: boolean;
  /** 인접 지공 경계에서 거리가 더 가까운 지공 1개에 우선순위를 부여하는 soft-overlap 보정 */
  useDistancePriority?: boolean;
}

/**
 * 거울 모드(Webcam mirrored) 영상과 일치하도록 랜드마크 X 좌표를 반전합니다.
 */
export function mirrorLandmarks(
  landmarks: NormalizedLandmark[],
): NormalizedLandmark[] {
  return landmarks.map((lm) => ({
    ...lm,
    x: 1 - lm.x,
  }));
}

/**
 * 두 랜드마크 사이의 3D 유클리디안 거리(X, Y, Z축 모두 포함)를 계산합니다.
 * 종횡비(aspectRatio)에 맞춰 X와 MediaPipe 깊이(Z) 스케일을 Y축 기준으로 정규화합니다.
 */
export function compute3DEuclideanDistance(
  a: NormalizedLandmark,
  b: NormalizedLandmark,
  aspectRatio = 4 / 3,
): number {
  const dx = (a.x - b.x) * aspectRatio;
  const dy = a.y - b.y;
  const dz = ((a.z ?? 0) - (b.z ?? 0)) * aspectRatio;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/**
 * 양손이 인식된 경우, 단소 상단(제1공 뒷구멍)을 잡는 위쪽 손(Y 좌표가 작은 손)을 선택합니다.
 */
function selectUpperHandForThumb(
  handsLandmarks: NormalizedLandmark[][],
): NormalizedLandmark[] | null {
  if (handsLandmarks.length === 0) return null;
  if (handsLandmarks.length === 1) return handsLandmarks[0];

  return handsLandmarks.reduce((upper, current) => {
    const upperY =
      upper[INDEX_FINGER_MCP_INDEX]?.y ?? upper[0]?.y ?? Number.POSITIVE_INFINITY;
    const currentY =
      current[INDEX_FINGER_MCP_INDEX]?.y ??
      current[0]?.y ??
      Number.POSITIVE_INFINITY;
    return currentY < upperY ? current : upper;
  });
}

/**
 * 제1공(뒷구멍·엄지)은 THUMB_TIP(4)과 INDEX_FINGER_MCP(5) 간 3D 유클리디안 거리로 판정하고,
 * 제2~5공(앞 지공)은 가상 지공 원과의 2D 거리로 판정하여 상세 결과와 함께 반환합니다.
 */
export function detectCoveredHolesWithMetrics(
  handsLandmarks: NormalizedLandmark[][],
  options: DetectHolesOptions = {},
): HoleDetectionMetrics {
  const {
    holes = DEFAULT_VIRTUAL_HOLES,
    aspectRatio = 4 / 3,
    radiusScale = 1,
    thumbThreshold = DEFAULT_THUMB_THRESHOLD,
    allowVirtualHole0Touch = false,
    useDistancePriority = true,
  } = options;

  const result: HoleStates = [false, false, false, false, false];
  let thumbDistance3D: number | null = null;

  if (handsLandmarks.length === 0) {
    return {
      holes: result,
      thumbDistance3D,
      thumbThresholdUsed: thumbThreshold,
    };
  }

  // 1) 제1공 (뒷구멍·엄지): 3D 랜드마크(4번-5번) 거리 기반 판정 + (선택) 허공 가상 1공 터치
  const upperHand = selectUpperHandForThumb(handsLandmarks);
  const thumbTip = upperHand?.[THUMB_TIP_INDEX];
  const indexMcp = upperHand?.[INDEX_FINGER_MCP_INDEX];

  if (thumbTip && indexMcp) {
    thumbDistance3D = compute3DEuclideanDistance(
      thumbTip,
      indexMcp,
      aspectRatio,
    );
    result[0] = thumbDistance3D <= thumbThreshold;
  }

  if (!result[0] && allowVirtualHole0Touch) {
    const hole0 = holes.find((h) => h.index === 0);
    if (hole0) {
      const hole0Threshold = hole0.radius * radiusScale * 1.25;
      for (const hand of handsLandmarks) {
        for (const lmIndex of [THUMB_TIP_INDEX, 3, 8] as const) {
          const lm = hand[lmIndex];
          if (!lm) continue;
          const dx = (lm.x - hole0.x) * aspectRatio;
          const dy = lm.y - hole0.y;
          if (Math.hypot(dx, dy) <= hole0Threshold) {
            result[0] = true;
            break;
          }
        }
        if (result[0]) break;
      }
    }
  }

  // 2) 제2공~제5공 (앞 지공): 거리 기반 우선순위(soft-overlap 경계 보정) 포함 판정
  const frontHoles = holes.filter((h) => h.index !== 0);

  if (useDistancePriority) {
    for (const hand of handsLandmarks) {
      for (const lmIndex of FRONT_FINGER_LANDMARKS) {
        const lm = hand[lmIndex];
        if (!lm) continue;

        let nearestHoleIndex: number | null = null;
        let nearestRatio = Number.POSITIVE_INFINITY;

        for (const hole of frontHoles) {
          // soft-overlap 경계(1.06x) 내에서 가장 가까운 지공 1개에 우선순위 부여
          const strictRadius = hole.radius * radiusScale;
          const softRadius = strictRadius * 1.06;
          const dx = (lm.x - hole.x) * aspectRatio;
          const dy = lm.y - hole.y;
          const distance = Math.hypot(dx, dy);

          if (distance <= softRadius) {
            const normalizedRatio = distance / Math.max(strictRadius, 0.0001);
            if (normalizedRatio < nearestRatio) {
              nearestRatio = normalizedRatio;
              nearestHoleIndex = hole.index;
            }
          }
        }

        if (nearestHoleIndex !== null) {
          result[nearestHoleIndex] = true;
        }
      }
    }
  } else {
    for (const hole of frontHoles) {
      const fingerThreshold = hole.radius * radiusScale;
      let isCovered = false;

      for (const hand of handsLandmarks) {
        for (const lmIndex of FRONT_FINGER_LANDMARKS) {
          const lm = hand[lmIndex];
          if (!lm) continue;

          const dx = (lm.x - hole.x) * aspectRatio;
          const dy = lm.y - hole.y;
          const distance = Math.hypot(dx, dy);

          if (distance <= fingerThreshold) {
            isCovered = true;
            break;
          }
        }
        if (isCovered) break;
      }

      result[hole.index] = isCovered;
    }
  }

  return {
    holes: result,
    thumbDistance3D,
    thumbThresholdUsed: thumbThreshold,
  };
}

/**
 * 화면 종횡비(aspectRatio = width / height)를 보정해
 * 각 단소 지공(1공: 3D 엄지 거리, 2~5공: 2D 터치)이 막혔는지 판정합니다.
 */
export function detectCoveredHoles(
  handsLandmarks: NormalizedLandmark[][],
  holes: VirtualHoleZone[] = DEFAULT_VIRTUAL_HOLES,
  aspectRatio = 4 / 3,
  radiusScale = 1,
  thumbThreshold = DEFAULT_THUMB_THRESHOLD,
): HoleStates {
  return detectCoveredHolesWithMetrics(handsLandmarks, {
    holes,
    aspectRatio,
    radiusScale,
    thumbThreshold,
  }).holes;
}

export interface FingeringSmootherOptions {
  /** 이동평균에 사용할 최근 프레임 수 (3~5프레임 권장) */
  windowSize?: number;
  /** 지수이동평균(EMA) 가중치 (0 ~ 1) */
  emaAlpha?: number;
}

/**
 * 최근 3~5프레임 이동평균(Window Average) + EMA + 히스테리시스 디바운싱을 결합해
 * 손가락 인식 튐(Flickering) 및 엄지 순간 끊김을 방지하는 스무딩 필터.
 */
export class FingeringSmoother {
  private readonly windowSize: number;
  private readonly emaAlpha: number;
  private history: HoleStates[] = [];
  private ema: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  private stableState: HoleStates = [false, false, false, false, false];

  constructor(options: FingeringSmootherOptions = {}) {
    this.windowSize = Math.min(5, Math.max(3, options.windowSize ?? 4));
    this.emaAlpha = options.emaAlpha ?? 0.45;
  }

  reset(): void {
    this.history = [];
    this.ema = [0, 0, 0, 0, 0];
    this.stableState = [false, false, false, false, false];
  }

  update(raw: HoleStates): {
    holes: HoleStates;
    scores: [number, number, number, number, number];
  } {
    this.history.push([...raw] as HoleStates);
    if (this.history.length > this.windowSize) {
      this.history.shift();
    }

    const nextStable: HoleStates = [false, false, false, false, false];
    const blendedScores: [number, number, number, number, number] = [
      0, 0, 0, 0, 0,
    ];

    // 최근 N(최대 3) 프레임 중 최빈(modal) 지공 조합 계산
    const recentModalSlice = this.history.slice(-3);
    const comboCounts = new Map<string, { count: number; holes: HoleStates }>();
    let modalCombo: HoleStates | null = null;
    let modalMaxCount = 0;

    for (const frame of recentModalSlice) {
      const key = frame.map((v) => (v ? '1' : '0')).join('');
      const prevEntry = comboCounts.get(key);
      const count = (prevEntry?.count ?? 0) + 1;
      comboCounts.set(key, { count, holes: frame });
      if (count > modalMaxCount) {
        modalMaxCount = count;
        modalCombo = frame;
      }
    }

    for (let i = 0; i < 5; i += 1) {
      const sample = raw[i] ? 1 : 0;

      // EMA 갱신
      this.ema[i] = this.emaAlpha * sample + (1 - this.emaAlpha) * this.ema[i];

      // 최근 N프레임 단순 평균 + 최빈 조합(modal) 보정
      const windowAvg =
        this.history.reduce((sum, frame) => sum + (frame[i] ? 1 : 0), 0) /
        this.history.length;
      const modalVote = modalCombo && modalMaxCount >= 2 ? (modalCombo[i] ? 1 : 0) : windowAvg;

      const score = 0.35 * windowAvg + 0.4 * this.ema[i] + 0.25 * modalVote;
      blendedScores[i] = score;

      // 제1공(엄지 뒷구멍)은 사각지대 끊김 방지를 위해 더 관대한 디바운싱 임계값 사용
      const enterThreshold = i === 0 ? 0.44 : 0.52;
      const exitThreshold = i === 0 ? 0.28 : 0.36;

      if (this.stableState[i]) {
        nextStable[i] = score >= exitThreshold;
      } else {
        nextStable[i] = score >= enterThreshold;
      }
    }

    this.stableState = nextStable;
    return {
      holes: [...nextStable] as HoleStates,
      scores: blendedScores,
    };
  }
}
