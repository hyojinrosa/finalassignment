import { useState } from 'react';
import { Sparkles, Wind, X } from 'lucide-react';
import type { DansoNote } from '../../types/danso';
import { DansoTube } from '../common/DansoTube';

interface AnatomyHotspot {
  id: string;
  name: string;
  hanja: string;
  badge: string;
  topPercent: number;
  side: 'left' | 'right';
  description: string;
  holeIndex?: number;
}

const ANATOMY_HOTSPOTS: AnatomyHotspot[] = [
  {
    id: 'chwigoo',
    name: '취구',
    hanja: '吹口',
    badge: '입김 부는 곳',
    topPercent: 3.5,
    side: 'right',
    description:
      '이곳은 "취구"야! U자 형태로 파인 홈에 아랫입술을 가볍게 대고, 45° 아래 방향으로 가늘고 고른 입김을 불어넣어 소리를 만드는 곳이지.',
  },
  {
    id: 'madi',
    name: '대나무 마디',
    hanja: '竹節',
    badge: '울림과 견고함',
    topPercent: 26,
    side: 'left',
    description:
      '단소의 뼈대가 되는 "대나무 마디"야! 보통 마디가 3개 있는 오래된 황죽이나 쌍골죽으로 만들어 관 속 소리가 단단하고 맑게 울리게 해줘.',
  },
  {
    id: 'hole-1',
    name: '제1공 (뒷구멍)',
    hanja: '第一孔',
    badge: '왼손 엄지',
    topPercent: 43,
    side: 'left',
    holeIndex: 0,
    description:
      '단소 뒤쪽에 뚫린 "제1공"이야! 왼손 엄지손가락 끝 살로 빈틈없이 막아야 중·임·무·황 소리가 새지 않고 또렷하게 난단다.',
  },
  {
    id: 'hole-2',
    name: '제2공',
    hanja: '第二孔',
    badge: '왼손 검지',
    topPercent: 51,
    side: 'right',
    holeIndex: 1,
    description:
      '앞면 맨 위에 있는 "제2공"이야! 왼손 검지 첫째 마디로 막으며, 이 구멍까지 떼고 불면 가장 높은 기본음인 "태(汰)" 소리가 나지.',
  },
  {
    id: 'hole-3',
    name: '제3공',
    hanja: '第三孔',
    badge: '왼손 중지',
    topPercent: 60.5,
    side: 'left',
    holeIndex: 2,
    description:
      '앞면 두 번째 구멍인 "제3공"이야! 왼손 중지로 덮어 "중(仲)"과 "임(林)" 음을 낼 때 꼭 막아야 하는 핵심 지공이야.',
  },
  {
    id: 'hole-4',
    name: '제4공',
    hanja: '第四孔',
    badge: '오른손 중지',
    topPercent: 70,
    side: 'right',
    holeIndex: 3,
    description:
      '앞면 세 번째 구멍인 "제4공"이야! 오른손 중지로 막으며, 1~4공을 모두 덮으면 단소에서 가장 깊고 낮은 "중(仲)" 음이 울려 퍼져.',
  },
  {
    id: 'hole-5',
    name: '제5공 (아래 지공)',
    hanja: '第五孔',
    badge: '오른손 약지/열기',
    topPercent: 79.5,
    side: 'left',
    holeIndex: 4,
    description:
      '앞면 맨 아래에 위치한 "제5공"이야! 기본 5음(중·임·무·황·태)을 불 때는 열어두고, 반음이나 손의 균형을 맞출 때 활용해.',
  },
  {
    id: 'chilseong',
    name: '칠성공',
    hanja: '七星孔',
    badge: '공명·장식 구멍',
    topPercent: 91,
    side: 'right',
    description:
      '단소 맨 아래쪽의 작은 "칠성공"이야! 관 속 울림과 음정을 다듬어 주고, 전통적인 술(장식 끈)을 매달아 멋을 더하는 곳이란다.',
  },
];

interface DansoAnatomyViewerProps {
  selectedNote: DansoNote;
  breathMode: 'pyeong' | 'yeok';
}

/**
 * 현실적인 3D 질감 대나무 단소 + 반짝이는 부위별 해부도 핫스팟 + 클릭 툴팁 팝업 컴포넌트.
 */
export function DansoAnatomyViewer({
  selectedNote,
  breathMode,
}: DansoAnatomyViewerProps) {
  const [activeSpotId, setActiveSpotId] = useState<string | null>('chwigoo');

  const activeSpot =
    ANATOMY_HOTSPOTS.find((spot) => spot.id === activeSpotId) ?? null;

  return (
    <div className="flex flex-col items-center">
      {/* 상단 취구 호흡 가이드 칩 */}
      <div className="mb-3 flex items-center gap-2 rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700 ring-1 ring-sky-200">
        <Wind className="h-3.5 w-3.5 animate-breath-flow" />
        <span>
          {breathMode === 'pyeong'
            ? '부드러운 입김 (평취 · 45°)'
            : '빠르고 좁은 입김 (역취 · 45°)'}
        </span>
      </div>

      {/* 3D 대나무 단소 본체 + 반짝이는 핫스팟 레이어 */}
      <div className="relative flex w-full max-w-[270px] justify-center py-2">
        <DansoTube
          holes={selectedNote.holes}
          size="lg"
          showBreathFlow
          showBackLabel
          showChilseong
        >
          {/* 반짝이는 인터랙티브 핫스팟 마커 */}
          {ANATOMY_HOTSPOTS.map((spot) => {
            const isActive = spot.id === activeSpotId;
            return (
              <button
                key={spot.id}
                type="button"
                aria-label={`${spot.name} 설명 보기`}
                onClick={() =>
                  setActiveSpotId((prev) => (prev === spot.id ? null : spot.id))
                }
                style={{ top: `${spot.topPercent}%` }}
                className={`group absolute z-20 -translate-y-1/2 cursor-pointer transition-transform hover:scale-110 ${
                  spot.side === 'right' ? '-right-9' : '-left-9'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute inset-0 rounded-full ${
                    isActive
                      ? 'bg-amber-400/50 animate-ping'
                      : 'bg-sky-400/40 animate-ping'
                  }`}
                />
                <span
                  className={`relative flex h-6 w-6 items-center justify-center rounded-full border text-[10px] font-black shadow-md transition-colors ${
                    isActive
                      ? 'border-amber-600 bg-amber-400 text-stone-950'
                      : 'border-amber-300 bg-white/95 text-amber-600 hover:bg-amber-50'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                </span>
              </button>
            );
          })}
        </DansoTube>
      </div>

      {/* 클릭한 핫스팟 설명 툴팁 팝업 */}
      {activeSpot ? (
        <div
          role="status"
          className="mt-2 w-full rounded-2xl border-2 border-amber-300 bg-white/95 p-3.5 text-left shadow-md animate-fade-in-up"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-black text-stone-950">
                <Sparkles className="h-3 w-3" />
                {activeSpot.name} ({activeSpot.hanja})
              </span>
              <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-800">
                {activeSpot.badge}
              </span>
            </div>
            <button
              type="button"
              aria-label="부위 설명 닫기"
              onClick={() => setActiveSpotId(null)}
              className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-stone-700">
            “{activeSpot.description}”
          </p>
        </div>
      ) : (
        <p className="mt-2 text-center text-[11px] font-medium text-stone-500">
          반짝이는 아이콘(✨)을 누르면 부위별 이름과 역할을 알려줘요!
        </p>
      )}
    </div>
  );
}
