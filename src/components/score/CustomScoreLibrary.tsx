import { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Edit3,
  FolderHeart,
  Play,
  PlusCircle,
  Trash2,
} from 'lucide-react';
import type { DansoScore } from '../../constants/dansoScores';
import {
  decodeScoreShareCode,
  deleteCustomScore,
  encodeScoreShareCode,
  saveCustomScore,
} from '../../utils/customScoresStorage';

interface CustomScoreLibraryProps {
  scores: DansoScore[];
  activeScoreId?: string;
  onSelectForPractice: (score: DansoScore) => void;
  onEditScore: (score: DansoScore) => void;
  onCreateNew: () => void;
  onScoresChange: (nextScores: DansoScore[]) => void;
}

/**
 * localStorage('myCustomScores')에 저장된 창작 악보 보관함 + 공유 코드(score_v1_...) 가져오기 뷰.
 */
export function CustomScoreLibrary({
  scores,
  activeScoreId,
  onSelectForPractice,
  onEditScore,
  onCreateNew,
  onScoresChange,
}: CustomScoreLibraryProps) {
  const [importCode, setImportCode] = useState('');
  const [importMessage, setImportMessage] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleImportCode = () => {
    try {
      const decoded = decodeScoreShareCode(importCode);
      const next = saveCustomScore(decoded);
      onScoresChange(next);
      setImportCode('');
      setImportMessage({
        type: 'ok',
        text: `‘${decoded.title}’ 악보를 보관함에 추가했어요!`,
      });
    } catch (err) {
      setImportMessage({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : '코드를 해석하는 중 문제가 발생했습니다.',
      });
    }
  };

  const handleCopyCode = async (score: DansoScore) => {
    const code = encodeScoreShareCode(score);
    setCopiedId(score.id);
    try {
      await navigator.clipboard.writeText(code);
      setImportMessage({
        type: 'ok',
        text: `‘${score.title}’ 공유 코드를 복사했습니다.`,
      });
    } catch {
      setImportMessage({
        type: 'ok',
        text: `공유 코드 생성 완료: ${code.slice(0, 28)}...`,
      });
    }
    window.setTimeout(() => {
      setCopiedId((curr) => (curr === score.id ? null : curr));
    }, 2000);
  };

  return (
    <div className="space-y-4">
      {/* 선생님·친구 공유 코드 붙여넣기 가져오기 영역 */}
      <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-extrabold text-sky-950">
              공유 코드로 악보 가져오기
            </h3>
            <p className="mt-0.5 text-[11px] text-sky-800/85">
              선생님이나 친구가 준 <code>score_v1_...</code> 코드를 붙여넣으면 내 보관함에 바로 저장됩니다.
            </p>
          </div>
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-1 rounded-xl bg-bamboo-600 px-3 py-1.5 font-bold text-white hover:bg-bamboo-700"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            새 악보 만들기
          </button>
        </div>

        <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={importCode}
            onChange={(e) => setImportCode(e.target.value)}
            placeholder="score_v1_ 로 시작하는 악보 코드를 붙여넣으세요"
            className="flex-1 rounded-xl border border-sky-200 bg-white px-3 py-2 font-mono text-xs text-stone-800 focus:border-sky-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleImportCode}
            disabled={!importCode.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 font-bold text-white transition-colors hover:bg-sky-700 disabled:opacity-45"
          >
            <Download className="h-3.5 w-3.5" />
            코드 불러오기
          </button>
        </div>

        {importMessage && (
          <p
            className={`mt-2 rounded-lg px-3 py-1.5 text-[11px] font-semibold ${
              importMessage.type === 'ok'
                ? 'bg-emerald-50 text-emerald-800'
                : 'bg-rose-50 text-rose-700'
            }`}
          >
            {importMessage.text}
          </p>
        )}
      </div>

      {/* 저장된 창작 악보 목록 */}
      {scores.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-stone-300 bg-stone-50/70 px-4 py-10 text-center">
          <FolderHeart className="h-10 w-10 text-stone-400" />
          <p className="mt-2 text-sm font-bold text-stone-700">
            아직 저장한 나만의 악보가 없어요.
          </p>
          <p className="mt-1 text-xs text-stone-500">
            ‘새 악보 만들기’를 누르거나 공유 코드를 붙여넣어 첫 악보를 만들어 보세요!
          </p>
          <button
            type="button"
            onClick={onCreateNew}
            className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-white hover:bg-amber-600"
          >
            <PlusCircle className="h-4 w-4" />
            나만의 악보 만들기 시작
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {scores.map((score) => {
            const isSelected = score.id === activeScoreId;
            return (
              <div
                key={score.id}
                className={`flex flex-col justify-between rounded-2xl border p-4 transition-all ${
                  isSelected
                    ? 'border-bamboo-500 bg-bamboo-50/50 shadow-xs'
                    : 'border-stone-200 bg-white hover:border-amber-300'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-sm font-extrabold text-stone-900">
                      {score.title}
                    </h4>
                    <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                      {score.bpm} BPM
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-stone-500">
                    {score.jangdan} · {score.cells.length}정간
                  </p>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-stone-100 pt-3 text-xs">
                  <button
                    type="button"
                    onClick={() => onSelectForPractice(score)}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-700"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    연습하기
                  </button>

                  <button
                    type="button"
                    onClick={() => onEditScore(score)}
                    className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 font-semibold text-stone-700 hover:bg-stone-50"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    편집
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCopyCode(score)}
                    className="inline-flex items-center gap-1 rounded-xl border border-sky-200 bg-sky-50 px-2.5 py-1.5 font-semibold text-sky-800 hover:bg-sky-100"
                  >
                    {copiedId === score.id ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    공유
                  </button>

                  <button
                    type="button"
                    aria-label={`${score.title} 삭제`}
                    onClick={() => {
                      onScoresChange(deleteCustomScore(score.id));
                    }}
                    className="rounded-xl border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
