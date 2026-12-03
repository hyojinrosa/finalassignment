import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Eraser,
  Minus,
  Play,
  Plus,
  RotateCcw,
  Save,
  Scissors,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  getDansoFrequencyHz,
  getScoreNoteMeta,
} from '../../constants/dansoNotes';
import type { DansoScore, JeongganToken } from '../../constants/dansoScores';
import type { DansoScoreYulmyeong } from '../../types/danso';
import {
  CUSTOM_JANGDAN_PRESETS,
  createEmptyEditorGrid,
  dansoScoreToEditorGrid,
  encodeScoreShareCode,
  isYulmyeongToken,
  normalizeEditorCellDivisions,
  parseEditorGridToDansoScore,
  resizeEditorGrid,
  saveCustomScore,
  type CellDivisionCount,
  type EditorGridCell,
} from '../../utils/customScoresStorage';
import { MetronomeAudio } from '../../utils/metronome';
import { ModelPerformancePlayer } from '../../utils/modelPerformancePlayer';
import { computePlaybackSequence } from '../../utils/playbackSequence';
import { ToneDansoEngine } from '../../utils/toneDansoEngine';

type PaletteTool = JeongganToken | 'ERASER';

const PALETTE_PYEONG: DansoScoreYulmyeong[] = ['중', '임', '무', '황', '태'];
const PALETTE_CHEONG: DansoScoreYulmyeong[] = [
  '청중',
  '청임',
  '청무',
  '청황',
  '청태',
];

interface CustomScoreBuilderProps {
  /** 기존 보관함 악보를 불러와 수정할 때 전달 */
  initialScore?: DansoScore | null;
  /** 저장 완료 시 호출 (보관함 반영 및 연습 바로 이동용) */
  onSaveComplete?: (savedScore: DansoScore) => void;
  /** 저장 직후 바로 연습 모드로 이동하기 */
  onPlayScore?: (score: DansoScore) => void;
}

/**
 * 초등학생을 위한 직관적 스탬프 방식의 '나만의 악보 만들기(Visual Score Editor)'.
 * - 기본 4행 × 8열 정간보 격자 (행·열 동적 추가/삭제)
 * - 노트 팔레트(중·임·무·황·태 / 청중~청태 / 쉼표 △ / 붙임표 — / 지우개)
 * - 한 정간 1칸 / 2등분(이분박) / 3등분(삼분박: 세마치·굿거리 등) 분할 지원
 * - 실시간 표준 DansoScore JSON 파싱, 미리 들어보기(Tone.js + 장단 배경 비트), 저장 및 공유 코드 생성
 */
export function CustomScoreBuilder({
  initialScore = null,
  onSaveComplete,
  onPlayScore,
}: CustomScoreBuilderProps) {
  const [editingId, setEditingId] = useState<string | undefined>(
    initialScore?.id,
  );
  const [title, setTitle] = useState(
    initialScore?.title ?? '나만의 단소 노래',
  );
  const [bpm, setBpm] = useState(initialScore?.bpm ?? 84);
  const [jangdan, setJangdan] = useState(
    initialScore?.jangdan ?? CUSTOM_JANGDAN_PRESETS[0].id,
  );
  const [rows, setRows] = useState(() =>
    initialScore ? dansoScoreToEditorGrid(initialScore).rows : 4,
  );
  const [cols, setCols] = useState(() =>
    initialScore ? dansoScoreToEditorGrid(initialScore).cols : 8,
  );
  const [grid, setGrid] = useState<EditorGridCell[]>(() =>
    initialScore
      ? dansoScoreToEditorGrid(initialScore).grid
      : createEmptyEditorGrid(4, 8),
  );

  // 편집용 도구 상태
  const [selectedTool, setSelectedTool] = useState<PaletteTool>('중');
  const [defaultDivisions, setDefaultDivisions] =
    useState<CellDivisionCount>(1);
  const [selectedCellIndex, setSelectedCellIndex] = useState<number | null>(
    null,
  );

  // 미리듣기 & 장단 배경 비트
  const [isPlaying, setIsPlaying] = useState(false);
  const [beatSoundOn, setBeatSoundOn] = useState(true);
  const [playingHighlight, setPlayingHighlight] = useState<{
    cellIndex: number;
    startToken: number;
    endToken: number;
  } | null>(null);

  // 저장·공유 상태 메시지
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [shareCodeCopied, setShareCodeCopied] = useState<string | null>(null);

  const playerRef = useRef<ModelPerformancePlayer | null>(null);
  const synthRef = useRef<ToneDansoEngine | null>(null);
  const beatAudioRef = useRef<MetronomeAudio | null>(null);
  const lastBeatCellRef = useRef(-1);
  const beatSoundOnRef = useRef(beatSoundOn);
  beatSoundOnRef.current = beatSoundOn;

  // initialScore prop이 바뀔 때 에디터 상태 초기화
  useEffect(() => {
    if (!initialScore) return;
    const converted = dansoScoreToEditorGrid(initialScore);
    setEditingId(initialScore.id);
    setTitle(initialScore.title);
    setBpm(initialScore.bpm);
    setJangdan(initialScore.jangdan);
    setRows(converted.rows);
    setCols(converted.cols);
    setGrid(converted.grid);
    setSaveNotice(null);
    setShareCodeCopied(null);
  }, [initialScore]);

  useEffect(() => {
    const player = new ModelPerformancePlayer();
    const synth = new ToneDansoEngine();
    const beatAudio = new MetronomeAudio();
    playerRef.current = player;
    synthRef.current = synth;
    beatAudioRef.current = beatAudio;
    return () => {
      player.dispose();
      synth.dispose();
      beatAudio.dispose();
      playerRef.current = null;
      synthRef.current = null;
      beatAudioRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (isPlaying) {
      playerRef.current?.setBpm(bpm);
    }
  }, [bpm, isPlaying]);

  // 에디터 그리드를 표준 DansoScore JSON으로 실시간 파싱
  const parsedScore = useMemo(
    () =>
      parseEditorGridToDansoScore({
        id: editingId,
        title,
        bpm,
        jangdan,
        rows,
        cols,
        grid,
      }),
    [editingId, title, bpm, jangdan, rows, cols, grid],
  );

  const stopPreview = useCallback(() => {
    playerRef.current?.stop();
    setIsPlaying(false);
    setPlayingHighlight(null);
    lastBeatCellRef.current = -1;
  }, []);

  const handleTogglePreview = useCallback(async () => {
    if (isPlaying) {
      stopPreview();
      return;
    }

    const seqRes = computePlaybackSequence(null, parsedScore.cells, {
      mode: 'dataDriven',
      bpm,
    });
    lastBeatCellRef.current = -1;
    setIsPlaying(true);

    await playerRef.current?.start({
      score: parsedScore,
      bpm,
      sequence: seqRes.sequence,
      onHighlightStep: (cellIndex, startToken, endToken) => {
        setPlayingHighlight({ cellIndex, startToken, endToken });
        if (
          beatSoundOnRef.current &&
          cellIndex !== lastBeatCellRef.current
        ) {
          lastBeatCellRef.current = cellIndex;
          beatAudioRef.current?.playClick(
            cellIndex % parsedScore.beatsPerMeasure === 0,
          );
        }
      },
      onComplete: () => {
        setIsPlaying(false);
        setPlayingHighlight(null);
        lastBeatCellRef.current = -1;
      },
    });
  }, [bpm, isPlaying, parsedScore, stopPreview]);

  const handleSelectPaletteTool = useCallback((tool: PaletteTool) => {
    setSelectedTool(tool);
    if (tool !== 'ERASER' && isYulmyeongToken(tool)) {
      void synthRef.current?.playSample({
        frequencyHz: getDansoFrequencyHz(tool),
        durationSec: 0.45,
      });
    }
  }, []);

  const handleStampCell = useCallback(
    (cellIndex: number, slotIndex = 0) => {
      setSelectedCellIndex(cellIndex);
      setGrid((prev) =>
        prev.map((cell, idx) => {
          if (idx !== cellIndex) return cell;

          const nextValue: JeongganToken | null =
            selectedTool === 'ERASER' ? null : selectedTool;

          // 1칸 셀을 분할 모드가 켜진 상태로 클릭하면 지정된 등분 수(2 또는 3)로 확장해 입력
          const targetCell =
            cell.divisions === 1 && defaultDivisions > 1
              ? normalizeEditorCellDivisions(cell, defaultDivisions)
              : cell;

          const safeSlot = Math.max(
            0,
            Math.min(targetCell.divisions - 1, slotIndex),
          );
          const nextNotes = [...targetCell.notes];
          nextNotes[safeSlot] = nextValue;

          return {
            divisions: targetCell.divisions,
            notes: nextNotes,
          };
        }),
      );

      // 입력 순간 청각적 피드백
      if (selectedTool !== 'ERASER' && isYulmyeongToken(selectedTool)) {
        void synthRef.current?.playSample({
          frequencyHz: getDansoFrequencyHz(selectedTool),
          durationSec: 0.35,
        });
      }
    },
    [defaultDivisions, selectedTool],
  );

  const handleSetCellDivisions = useCallback(
    (cellIndex: number, nextDivisions: CellDivisionCount) => {
      setSelectedCellIndex(cellIndex);
      setGrid((prev) =>
        prev.map((cell, idx) =>
          idx === cellIndex
            ? normalizeEditorCellDivisions(cell, nextDivisions)
            : cell,
        ),
      );
    },
    [],
  );

  const handleCycleCellDivisions = useCallback((cellIndex: number) => {
    setSelectedCellIndex(cellIndex);
    setGrid((prev) =>
      prev.map((cell, idx) => {
        if (idx !== cellIndex) return cell;
        const nextDiv: CellDivisionCount =
          cell.divisions === 1 ? 2 : cell.divisions === 2 ? 3 : 1;
        return normalizeEditorCellDivisions(cell, nextDiv);
      }),
    );
  }, []);

  const handleResize = useCallback(
    (nextRows: number, nextCols: number) => {
      const clampedR = Math.max(2, Math.min(8, nextRows));
      const clampedC = Math.max(4, Math.min(12, nextCols));
      if (clampedR === rows && clampedC === cols) return;
      stopPreview();
      setGrid((prev) => resizeEditorGrid(prev, rows, cols, clampedR, clampedC));
      setRows(clampedR);
      setCols(clampedC);
    },
    [cols, rows, stopPreview],
  );

  const handleSaveToStorage = useCallback(() => {
    const inputTitle = title.trim() || window.prompt('저장할 악보 제목을 입력하세요:', '나만의 단소 노래')?.trim();
    if (!inputTitle) return;

    const finalScore = parseEditorGridToDansoScore({
      id: editingId ?? `custom-${Date.now()}`,
      title: inputTitle,
      bpm,
      jangdan,
      rows,
      cols,
      grid,
    });
    setEditingId(finalScore.id);
    setTitle(finalScore.title);
    saveCustomScore(finalScore);
    setSaveNotice(`‘${finalScore.title}’ 악보를 내 보관함에 저장했어요!`);
    onSaveComplete?.(finalScore);
  }, [bpm, cols, editingId, grid, jangdan, onSaveComplete, rows, title]);

  const handleCopyShareCode = useCallback(async () => {
    const code = encodeScoreShareCode(parsedScore);
    setShareCodeCopied(code);
    try {
      await navigator.clipboard.writeText(code);
      setSaveNotice('공유 코드를 클립보드에 복사했어요! 친구·선생님께 붙여넣기로 공유하세요.');
    } catch {
      setSaveNotice('아래 생성된 공유 코드를 직접 복사해 주세요.');
    }
  }, [parsedScore]);

  const renderSlotToken = (
    token: JeongganToken | null,
    isActive: boolean,
    divisions: CellDivisionCount,
  ) => {
    if (!token) {
      return (
        <span
          className={`font-medium text-stone-300 ${
            divisions === 3
              ? 'text-[9px]'
              : divisions === 2
                ? 'text-[10px]'
                : 'text-[10px]'
          }`}
        >
          {divisions === 1 ? '터치' : divisions === 2 ? '빈 반칸' : '빈 칸'}
        </span>
      );
    }
    if (token === '△') {
      return (
        <span
          className={`font-black text-rose-500 leading-none ${
            divisions === 3 ? 'text-xs' : 'text-sm'
          }`}
        >
          △
        </span>
      );
    }
    if (token === '-') {
      return (
        <span
          className={`font-black text-stone-500 leading-none ${
            divisions === 3 ? 'text-xs' : 'text-sm'
          }`}
        >
          —
        </span>
      );
    }

    const meta = getScoreNoteMeta(token);
    const sizeCls =
      divisions === 3
        ? 'text-[9px]'
        : divisions === 2
          ? 'text-[10px]'
          : 'text-xs';

    return (
      <span className="inline-flex items-center gap-0.5 leading-none">
        <span
          className={`font-serif font-bold ${sizeCls} ${
            isActive ? 'text-emerald-950' : 'text-stone-700'
          }`}
        >
          {meta.isCheongseong && (
            <span className="text-sky-600 font-black">氵</span>
          )}
          {meta.hanja}
        </span>
        <span
          className={`font-extrabold ${sizeCls} ${
            meta.isCheongseong
              ? `rounded bg-sky-100 ${divisions === 3 ? 'px-0.5' : 'px-1'} text-sky-800`
              : 'text-amber-800'
          }`}
        >
          {meta.id}
        </span>
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {/* 1. 에디터 상단 컨트롤 바: 제목 · 장단 · 템포 · 미리듣기 · 저장 · 공유 */}
      <div className="rounded-2xl border border-amber-200/80 bg-amber-50/55 p-4 text-xs">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <label className="flex flex-col gap-1">
            <span className="font-bold text-stone-700">악보 제목</span>
            <input
              type="text"
              value={title}
              maxLength={40}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="예: 우리 반 아리랑 변주곡"
              className="rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs font-bold text-stone-900 focus:border-bamboo-500 focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-bold text-stone-700">배경 장단 (박자)</span>
            <select
              value={jangdan}
              onChange={(e) => setJangdan(e.target.value)}
              className="rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs font-bold text-stone-800 focus:border-bamboo-500 focus:outline-none"
            >
              {CUSTOM_JANGDAN_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col justify-center gap-1">
            <div className="flex items-center justify-between">
              <span className="font-bold text-stone-700">템포 (BPM)</span>
              <span className="rounded-full bg-white px-2 py-0.5 font-mono font-bold text-bamboo-700">
                {bpm} BPM
              </span>
            </div>
            <input
              type="range"
              min={50}
              max={130}
              step={2}
              value={bpm}
              onChange={(e) => setBpm(Number(e.target.value))}
              className="w-full accent-bamboo-600"
            />
          </label>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-amber-200/60 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleTogglePreview()}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-bold text-white transition-colors ${
                isPlaying
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {isPlaying ? (
                <>
                  <Square className="h-3.5 w-3.5 fill-current" />
                  미리듣기 정지
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  미리 들어보기 (재생)
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setBeatSoundOn((prev) => !prev)}
              className={`inline-flex items-center gap-1 rounded-xl border px-3 py-2 font-semibold transition-colors ${
                beatSoundOn
                  ? 'border-amber-400 bg-amber-100 text-amber-900'
                  : 'border-stone-200 bg-white text-stone-600'
              }`}
            >
              {beatSoundOn ? (
                <Volume2 className="h-3.5 w-3.5" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" />
              )}
              장단 비트 {beatSoundOn ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSaveToStorage}
              className="inline-flex items-center gap-1.5 rounded-xl bg-bamboo-600 px-3.5 py-2 font-bold text-white hover:bg-bamboo-700"
            >
              <Save className="h-3.5 w-3.5" />
              저장하기
            </button>

            {onPlayScore && (
              <button
                type="button"
                onClick={() => {
                  const saved = parseEditorGridToDansoScore({
                    id: editingId ?? `custom-${Date.now()}`,
                    title,
                    bpm,
                    jangdan,
                    rows,
                    cols,
                    grid,
                  });
                  saveCustomScore(saved);
                  setEditingId(saved.id);
                  onPlayScore(saved);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 font-bold text-emerald-800 hover:bg-emerald-100"
              >
                <Play className="h-3.5 w-3.5" />
                저장 후 연주하기
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleCopyShareCode()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-3 py-2 font-bold text-sky-800 hover:bg-sky-100"
            >
              {shareCodeCopied ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              공유 코드 복사
            </button>
          </div>
        </div>

        {saveNotice && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-900">
            <span>{saveNotice}</span>
            {shareCodeCopied && (
              <code className="max-w-xs truncate rounded bg-white px-2 py-0.5 font-mono text-[10px] text-sky-800 ring-1 ring-sky-200">
                {shareCodeCopied}
              </code>
            )}
          </div>
        )}
      </div>

      {/* 2. 그리드 크기 + 칸 분할(8분음표) 컨트롤 */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-stone-700">행({rows})</span>
            <button
              type="button"
              aria-label="행 줄이기"
              onClick={() => handleResize(rows - 1, cols)}
              disabled={rows <= 2}
              className="rounded-lg border border-stone-200 p-1 hover:bg-stone-100 disabled:opacity-40"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="행 추가"
              onClick={() => handleResize(rows + 1, cols)}
              disabled={rows >= 8}
              className="rounded-lg border border-stone-200 p-1 hover:bg-stone-100 disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="font-bold text-stone-700">열({cols})</span>
            <button
              type="button"
              aria-label="열 줄이기"
              onClick={() => handleResize(rows, cols - 1)}
              disabled={cols <= 4}
              className="rounded-lg border border-stone-200 p-1 hover:bg-stone-100 disabled:opacity-40"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="열 추가"
              onClick={() => handleResize(rows, cols + 1)}
              disabled={cols >= 12}
              className="rounded-lg border border-stone-200 p-1 hover:bg-stone-100 disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-stone-200 bg-stone-50 p-0.5">
            <span className="inline-flex items-center gap-1 px-2 text-[11px] font-bold text-stone-600">
              <Scissors className="h-3 w-3 text-violet-600" />
              입력 분할:
            </span>
            {([
              { count: 1 as CellDivisionCount, label: '1칸 (기본)' },
              { count: 2 as CellDivisionCount, label: '2칸 나누기' },
              { count: 3 as CellDivisionCount, label: '3칸 나누기 (삼분박)' },
            ]).map((opt) => (
              <button
                key={opt.count}
                type="button"
                aria-pressed={defaultDivisions === opt.count}
                onClick={() => setDefaultDivisions(opt.count)}
                className={`rounded-lg px-2.5 py-1 font-bold transition-colors ${
                  defaultDivisions === opt.count
                    ? 'bg-violet-600 text-white shadow-2xs'
                    : 'text-stone-600 hover:bg-stone-200/70'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              stopPreview();
              setGrid(createEmptyEditorGrid(rows, cols));
              setSelectedCellIndex(null);
              setSaveNotice(null);
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 font-semibold text-stone-600 hover:bg-stone-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            비우기
          </button>
        </div>
      </div>

      {/* 3. 시각적 정간보 에디터 격자 (좌->우, 위->아래, 1/2/3등분 균등 분할 지원) */}
      <div className="rounded-2xl border-2 border-amber-800/30 bg-hanji p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-amber-900">
          <span>
            → 아래 팔레트에서 율명을 고른 뒤 칸을 클릭해 도장처럼 찍어 보세요! (총 {rows * cols}정간)
          </span>
          <span className="text-[10px] text-stone-500">
            칸 우측 상단 버튼(1 / ½×2 / ⅓×3) 또는 선택 툴바로 분할 변경
          </span>
        </div>

        {/* 선택된 정간 전용 분할 툴바 */}
        {selectedCellIndex !== null && grid[selectedCellIndex] && (
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-200 bg-violet-50/90 px-3 py-2 text-xs">
            <span className="font-bold text-violet-950">
              #{selectedCellIndex + 1}번 정간 분할 설정 (현재{' '}
              {grid[selectedCellIndex].divisions}칸)
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {([
                { count: 1 as CellDivisionCount, label: '1칸' },
                { count: 2 as CellDivisionCount, label: '2칸 나누기' },
                { count: 3 as CellDivisionCount, label: '3칸 나누기 (삼분박)' },
              ]).map((opt) => {
                const isSelectedDiv =
                  grid[selectedCellIndex].divisions === opt.count;
                return (
                  <button
                    key={opt.count}
                    type="button"
                    onClick={() =>
                      handleSetCellDivisions(selectedCellIndex, opt.count)
                    }
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                      isSelectedDiv
                        ? 'bg-violet-600 text-white shadow-2xs'
                        : 'border border-violet-200 bg-white text-violet-800 hover:bg-violet-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="overflow-x-auto pb-1">
          <div
            className="grid gap-1.5"
            style={{
              gridTemplateColumns: `repeat(${cols}, minmax(74px, 1fr))`,
            }}
          >
            {grid.map((cell, idx) => {
              const isCellPlaying = playingHighlight?.cellIndex === idx;
              const isMeasureStart = idx % parsedScore.beatsPerMeasure === 0;
              const isSelectedCell = selectedCellIndex === idx;
              const divisionsBadge =
                cell.divisions === 3
                  ? '⅓×3'
                  : cell.divisions === 2
                    ? '½×2'
                    : '1';
              const gridRowsCls =
                cell.divisions === 3
                  ? 'grid-rows-3'
                  : cell.divisions === 2
                    ? 'grid-rows-2'
                    : 'grid-rows-1';

              return (
                <div
                  key={`editor-cell-${idx}`}
                  className={`relative flex min-h-[102px] flex-col overflow-hidden rounded-lg border transition-all ${
                    isCellPlaying
                      ? 'z-10 scale-[1.03] border-emerald-600 bg-emerald-50 ring-2 ring-emerald-500/45'
                      : isSelectedCell
                        ? 'border-violet-500 bg-white ring-2 ring-violet-300/70'
                        : isMeasureStart
                          ? 'border-amber-700/45 bg-white/95'
                          : 'border-amber-800/25 bg-white/90'
                  }`}
                >
                  {/* 상단 칸 번호 + 1/2/3 분할 전환 버튼 */}
                  <div className="flex items-center justify-between border-b border-amber-800/10 bg-amber-50/50 px-1.5 py-0.5 text-[9px] text-stone-400">
                    <span className="font-mono font-semibold">{idx + 1}</span>
                    <button
                      type="button"
                      title="클릭하여 1칸 ↔ 2등분 ↔ 3등분(삼분박) 전환"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCycleCellDivisions(idx);
                      }}
                      className={`rounded px-1 font-bold transition-colors ${
                        cell.divisions === 3
                          ? 'bg-sky-100 text-sky-800'
                          : cell.divisions === 2
                            ? 'bg-violet-100 text-violet-700'
                            : 'text-stone-400 hover:bg-stone-200 hover:text-stone-700'
                      }`}
                    >
                      {divisionsBadge}
                    </button>
                  </div>

                  <div
                    className={`grid flex-1 ${gridRowsCls} divide-y divide-dashed divide-amber-800/20`}
                  >
                    {Array.from({ length: cell.divisions }, (_, slotIdx) => {
                      const isSlotActive =
                        isCellPlaying &&
                        slotIdx >= playingHighlight.startToken &&
                        slotIdx <= playingHighlight.endToken;
                      const slotLabel =
                        cell.divisions === 3
                          ? ['상', '중', '하'][slotIdx]
                          : cell.divisions === 2
                            ? ['상', '하'][slotIdx]
                            : '전체';

                      return (
                        <button
                          key={`cell-${idx}-slot-${slotIdx}`}
                          type="button"
                          aria-label={`${idx + 1}번 정간 ${slotLabel} 칸`}
                          onClick={() => handleStampCell(idx, slotIdx)}
                          className={`flex h-full w-full items-center justify-center transition-colors hover:bg-amber-100/60 ${
                            cell.divisions === 3
                              ? 'px-0.5 py-[1px]'
                              : cell.divisions === 2
                                ? 'p-0.5'
                                : 'p-1'
                          } ${isSlotActive ? 'bg-emerald-400/25' : ''}`}
                        >
                          {renderSlotToken(
                            cell.notes[slotIdx] ?? null,
                            isSlotActive,
                            cell.divisions,
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 4. 노트 팔레트 툴바 (반응형 하단 Dock — 겹침 없이 율명·청성·기호 선택) */}
      <div className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xs">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-extrabold text-stone-800">
            노트 팔레트 (선택 후 정간보 칸 터치)
          </span>
          <span className="rounded-full bg-bamboo-50 px-2.5 py-0.5 text-[11px] font-bold text-bamboo-800">
            현재 도구:{' '}
            {selectedTool === 'ERASER'
              ? '지우개'
              : selectedTool === '-'
                ? '붙임표 (—)'
                : selectedTool === '△'
                  ? '쉼표 (△)'
                  : `${selectedTool} (${getScoreNoteMeta(selectedTool).koreanName})`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* 평취 기본 5음 */}
          {PALETTE_PYEONG.map((note) => {
            const meta = getScoreNoteMeta(note);
            const active = selectedTool === note;
            return (
              <button
                key={note}
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectPaletteTool(note)}
                className={`flex min-w-[54px] flex-col items-center rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-all ${
                  active
                    ? 'scale-105 border-amber-500 bg-amber-500 text-white shadow-sm'
                    : 'border-amber-200 bg-amber-50/70 text-amber-950 hover:bg-amber-100'
                }`}
              >
                <span className="text-sm font-black">{note}</span>
                <span className="font-serif text-[10px] opacity-85">
                  {meta.hanja}
                </span>
              </button>
            );
          })}

          {/* 청성(높은음) */}
          {PALETTE_CHEONG.map((note) => {
            const meta = getScoreNoteMeta(note);
            const active = selectedTool === note;
            return (
              <button
                key={note}
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectPaletteTool(note)}
                className={`flex min-w-[54px] flex-col items-center rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-all ${
                  active
                    ? 'scale-105 border-sky-600 bg-sky-600 text-white shadow-sm'
                    : 'border-sky-200 bg-sky-50/75 text-sky-900 hover:bg-sky-100'
                }`}
              >
                <span className="text-sm font-black">{note}</span>
                <span className="font-serif text-[10px] opacity-85">
                  氵{meta.hanja}
                </span>
              </button>
            );
          })}

          {/* 쉼표 / 붙임표 / 지우개 */}
          <button
            type="button"
            aria-pressed={selectedTool === '△'}
            onClick={() => handleSelectPaletteTool('△')}
            className={`flex min-w-[60px] flex-col items-center rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-all ${
              selectedTool === '△'
                ? 'scale-105 border-rose-600 bg-rose-600 text-white shadow-sm'
                : 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
            }`}
          >
            <span className="text-sm font-black">△</span>
            <span className="text-[10px]">쉼표</span>
          </button>

          <button
            type="button"
            aria-pressed={selectedTool === '-'}
            onClick={() => handleSelectPaletteTool('-')}
            className={`flex min-w-[60px] flex-col items-center rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-all ${
              selectedTool === '-'
                ? 'scale-105 border-stone-700 bg-stone-700 text-white shadow-sm'
                : 'border-stone-300 bg-stone-100 text-stone-800 hover:bg-stone-200'
            }`}
          >
            <span className="text-sm font-black">—</span>
            <span className="text-[10px]">붙임표</span>
          </button>

          <button
            type="button"
            aria-pressed={selectedTool === 'ERASER'}
            onClick={() => handleSelectPaletteTool('ERASER')}
            className={`inline-flex min-w-[68px] flex-col items-center justify-center rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-all ${
              selectedTool === 'ERASER'
                ? 'scale-105 border-stone-900 bg-stone-900 text-white shadow-sm'
                : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-100'
            }`}
          >
            <Eraser className="h-4 w-4" />
            <span className="mt-0.5 text-[10px]">지우개</span>
          </button>
        </div>
      </div>
    </div>
  );
}
