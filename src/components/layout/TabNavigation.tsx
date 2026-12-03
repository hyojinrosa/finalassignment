import { NavLink } from 'react-router-dom';
import {
  BookOpen,
  Gamepad2,
  HandMetal,
  Home,
  Music,
  PenTool,
  Radio,
} from 'lucide-react';
import type { AppTabId } from '../../types/danso';

export interface TabItem {
  id: AppTabId;
  path: string;
  label: string;
  description: string;
  icon: typeof BookOpen;
}

export const APP_TABS: TabItem[] = [
  {
    id: 'home',
    path: '/',
    label: '메인 홈',
    description: '메뉴 선택 & 나의 기록',
    icon: Home,
  },
  {
    id: 'learning',
    path: '/learning',
    label: '기초 학습',
    description: '단소 원리 & 호흡 애니메이션',
    icon: BookOpen,
  },
  {
    id: 'practice',
    path: '/practice',
    label: 'AI 실시간 연습',
    description: '웹캠 운지 + 마이크 교정',
    icon: Radio,
  },
  {
    id: 'virtual',
    path: '/virtual',
    label: '가상 단소 연주',
    description: '실물 비율 단소 터치',
    icon: HandMetal,
  },
  {
    id: 'song-practice',
    path: '/song-practice',
    label: '정간보 선율 연습',
    description: '아리랑·새야새야 악보 연습',
    icon: Music,
  },
  {
    id: 'score-creator',
    path: '/score-creator',
    label: '악보 창작소',
    description: '나만의 정간보 만들기',
    icon: PenTool,
  },
  {
    id: 'rhythm',
    path: '/rhythm',
    label: '장단 리듬 게임',
    description: '덩·쿵·덕 장단 박자 게임',
    icon: Gamepad2,
  },
];

export function TabNavigation() {
  return (
    <nav
      aria-label="소리마루 학습 모드"
      className="border-b border-amber-200/70 bg-white/80 backdrop-blur-sm"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 gap-2 py-2 sm:grid-cols-4 lg:grid-cols-7">
          {APP_TABS.map((tab) => {
            const Icon = tab.icon;

            return (
              <NavLink
                key={tab.id}
                to={tab.path}
                end={tab.path === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-2 rounded-2xl border px-2.5 py-2 text-left transition-all ${
                    isActive
                      ? 'border-emerald-400 bg-emerald-50/90 text-emerald-800 shadow-xs ring-1 ring-emerald-400/30'
                      : 'border-transparent bg-transparent text-stone-600 hover:border-amber-200 hover:bg-amber-50/50 hover:text-stone-900'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${
                        isActive
                          ? 'bg-emerald-500 text-white'
                          : 'bg-stone-100 text-stone-600'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-extrabold">
                        {tab.label}
                      </span>
                      <span className="block truncate text-[10px] text-stone-500">
                        {tab.description}
                      </span>
                    </span>
                  </>
                )}
              </NavLink>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
