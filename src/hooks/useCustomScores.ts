import { useEffect, useState } from 'react';
import type { DansoScore } from '../constants/dansoScores';
import {
  CUSTOM_SCORES_UPDATED_EVENT,
  loadCustomScores,
} from '../utils/customScoresStorage';

/**
 * localStorage('myCustomScores')의 창작 악보 목록을 불러오고
 * 에디터/보관함 변경 이벤트를 실시간으로 구독하는 공용 훅.
 */
export function useCustomScores() {
  const [customScores, setCustomScores] = useState<DansoScore[]>(() =>
    loadCustomScores(),
  );

  useEffect(() => {
    const sync = () => setCustomScores(loadCustomScores());
    window.addEventListener(CUSTOM_SCORES_UPDATED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(CUSTOM_SCORES_UPDATED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return {
    customScores,
    setCustomScores,
  };
}
