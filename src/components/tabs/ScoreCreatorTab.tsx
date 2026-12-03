import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2, Music, PenTool, Play, X } from 'lucide-react';
import type { DansoScore } from '../../constants/dansoScores';
import { FullscreenButton } from '../common/FullscreenButton';
import { CustomScoreBuilder } from '../score/CustomScoreBuilder';

interface ScoreCreatorTabProps {
  /** 저장 후 '연주하기' 선택 시 선율 연습(/song-practice)으로 악보 전달 */
  onLaunchScorePractice: (score: DansoScore) => void;
}

interface ScoreCreatorLocationState {
  editScore?: DansoScore;
}

/**
 * [나만의 악보 창작소 (Score Creator)] 전용 메뉴 화면.
 * - 창작 전용 에디터 UI 제공
 * - [저장하기] 클릭 시 localStorage('myCustomScores') 저장 + "지금 바로 연주해볼까요?" 모달 안내
 * - [연주하기] 선택 시 방금 만든 악보 데이터를 들고 /song-practice (선율 연습)로 바로 이동
 */
export function ScoreCreatorTab({
  onLaunchScorePractice,
}: ScoreCreatorTabProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const routeState = (location.state ?? null) as ScoreCreatorLocationState | null;

  const [savedPromptScore, setSavedPromptScore] = useState<DansoScore | null>(
    null,
  );

  const handlePlayNow = (score: DansoScore) => {
    setSavedPromptScore(null);
    onLaunchScorePractice(score);
    navigate('/song-practice', {
      state: { customScoreId: score.id, customScore: score },
    });
  };

  return (
    <div className="space-y-6">
      <section className="mx-auto max-w-6xl rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
              <PenTool className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-extrabold text-stone-900">
                나만의 악보 창작소 (Score Creator)
              </h2>
              <p className="text-xs text-stone-500">
                내가 좋아하는 노래나 창작 선율을 정간보 칸에 도장처럼 찍어 나만의 악보를 만들어 보세요!
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/song-practice')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-bold text-teal-800 hover:bg-teal-100"
            >
              <Music className="h-3.5 w-3.5" />
              선율 연습(보관함) 가기
            </button>
            <FullscreenButton compact />
          </div>
        </div>

        <div className="mt-5">
          <CustomScoreBuilder
            initialScore={routeState?.editScore ?? null}
            onSaveComplete={(saved) => setSavedPromptScore(saved)}
            onPlayScore={(saved) => handlePlayNow(saved)}
          />
        </div>
      </section>

      {/* 저장 완료 후 바로 연주하기 안내 모달 */}
      {savedPromptScore && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="악보 저장 완료 안내"
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md overflow-hidden rounded-3xl border-2 border-emerald-200 bg-white shadow-2xl animate-fade-in-up">
            <div className="flex items-center justify-between bg-gradient-to-r from-emerald-100 to-teal-100 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
                  <CheckCircle2 className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-base font-extrabold text-stone-900">
                    악보가 저장되었습니다!
                  </h3>
                  <p className="text-xs text-stone-600">
                    내 보관함에 안전하게 기록되었어요.
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="닫기"
                onClick={() => setSavedPromptScore(null)}
                className="rounded-lg p-1.5 text-stone-600 hover:bg-white/70"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs">
                <p className="text-sm font-black text-stone-900">
                  “{savedPromptScore.title}”
                </p>
                <p className="mt-1 text-stone-600">
                  {savedPromptScore.jangdan} · {savedPromptScore.bpm} BPM ·{' '}
                  {savedPromptScore.cells.length}정간
                </p>
              </div>

              <p className="text-center text-sm font-bold text-stone-800">
                악보가 저장되었습니다! 지금 바로 연주해볼까요?
              </p>

              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() => setSavedPromptScore(null)}
                  className="flex-1 rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-xs font-bold text-stone-700 hover:bg-stone-50"
                >
                  계속 만들기
                </button>
                <button
                  type="button"
                  onClick={() => handlePlayNow(savedPromptScore)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700"
                >
                  <Play className="h-4 w-4 fill-current" />
                  연주하기
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
