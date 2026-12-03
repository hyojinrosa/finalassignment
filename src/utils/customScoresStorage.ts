import {
  getCellTokens,
  type CellNoteInput,
  type DansoScore,
  type JeongganCell,
  type JeongganToken,
} from '../constants/dansoScores';
import type { DansoScoreYulmyeong } from '../types/danso';

export const CUSTOM_SCORES_STORAGE_KEY = 'myCustomScores';
export const CUSTOM_SCORES_UPDATED_EVENT = 'myCustomScoresUpdated';
const SHARE_CODE_PREFIX = 'score_v1_';

export const CUSTOM_JANGDAN_PRESETS = [
  { id: '세마치 장단 (3박)', label: '세마치 장단 (3박)', beatsPerMeasure: 3 },
  { id: '굿거리 장단 (4박)', label: '굿거리 장단 (4박)', beatsPerMeasure: 4 },
  { id: '자진모리 장단 (4박)', label: '자진모리 장단 (4박)', beatsPerMeasure: 4 },
  { id: '중모리 장단 (4박)', label: '중모리 장단 (4박)', beatsPerMeasure: 4 },
  { id: '기본 8정간 (8박)', label: '기본 8정간 (8박)', beatsPerMeasure: 8 },
] as const;

export interface EditorGridCell {
  split: boolean;
  top: JeongganToken | null;
  bottom: JeongganToken | null;
}

const VALID_TOKENS = new Set<string>([
  '중',
  '임',
  '무',
  '황',
  '태',
  '청중',
  '청임',
  '청무',
  '청황',
  '청태',
  '-',
  '△',
]);

export function isValidJeongganToken(token: unknown): token is JeongganToken {
  return typeof token === 'string' && VALID_TOKENS.has(token);
}

export function isYulmyeongToken(
  token: JeongganToken | null | undefined,
): token is DansoScoreYulmyeong {
  return Boolean(token && token !== '-' && token !== '△');
}

export function getBeatsForJangdan(jangdan: string): number {
  const found = CUSTOM_JANGDAN_PRESETS.find((p) => p.id === jangdan);
  if (found) return found.beatsPerMeasure;
  if (jangdan.includes('3')) return 3;
  if (jangdan.includes('8')) return 8;
  return 4;
}

export function createEmptyEditorGrid(rows = 4, cols = 8): EditorGridCell[] {
  return Array.from({ length: rows * cols }, () => ({
    split: false,
    top: null,
    bottom: null,
  }));
}

export function resizeEditorGrid(
  currentGrid: readonly EditorGridCell[],
  oldRows: number,
  oldCols: number,
  newRows: number,
  newCols: number,
): EditorGridCell[] {
  const next = createEmptyEditorGrid(newRows, newCols);
  const copyRows = Math.min(oldRows, newRows);
  const copyCols = Math.min(oldCols, newCols);

  for (let r = 0; r < copyRows; r += 1) {
    for (let c = 0; c < copyCols; c += 1) {
      const src = currentGrid[r * oldCols + c];
      if (src) {
        next[r * newCols + c] = { ...src };
      }
    }
  }
  return next;
}

/**
 * 시각적 에디터 그리드를 기존 ScoreViewer/JeongganboViewer/ModelPerformancePlayer가
 * 바로 읽을 수 있는 표준 DansoScore JSON 포맷으로 변환합니다.
 */
export function parseEditorGridToDansoScore(params: {
  id?: string;
  title: string;
  bpm: number;
  jangdan: string;
  rows: number;
  cols: number;
  grid: readonly EditorGridCell[];
}): DansoScore {
  const { id, title, bpm, jangdan, rows, cols, grid } = params;
  const cleanTitle = title.trim() || '나만의 단소 악보';

  const cells: JeongganCell[] = grid.map((cell, idx) => {
    if (cell.split) {
      const topTok: JeongganToken = cell.top ?? '△';
      const bottomTok: JeongganToken = cell.bottom ?? '△';
      const tokens: JeongganToken[] = [topTok, bottomTok];
      const firstNote = isYulmyeongToken(topTok)
        ? topTok
        : isYulmyeongToken(bottomTok)
          ? bottomTok
          : null;
      const notes: CellNoteInput[] = tokens.map((tok, subIdx) => ({
        pitch: isYulmyeongToken(tok) ? tok : null,
        durationUnits: 0.5,
        tie: tok === '-',
        subIndex: subIdx,
        simultaneous: false,
        isRest: tok === '△',
      }));

      return {
        id: `custom-cell-${idx}`,
        note: firstNote,
        tokens,
        notes,
        simultaneous: false,
        kind: firstNote ? 'note' : topTok === '-' ? 'hold' : 'rest',
        duration: 1,
      };
    }

    const tok: JeongganToken = cell.top ?? '△';
    const note = isYulmyeongToken(tok) ? tok : null;
    const notes: CellNoteInput[] = [
      {
        pitch: note,
        durationUnits: 1,
        tie: tok === '-',
        subIndex: 0,
        simultaneous: false,
        isRest: tok === '△',
      },
    ];

    return {
      id: `custom-cell-${idx}`,
      note,
      tokens: [tok],
      notes,
      simultaneous: false,
      kind: note ? 'note' : tok === '-' ? 'hold' : 'rest',
      duration: 1,
    };
  });

  return {
    id: id ?? `custom-${Date.now()}`,
    title: cleanTitle,
    jangdan,
    beatsPerMeasure: getBeatsForJangdan(jangdan),
    bpm: Math.min(140, Math.max(40, bpm)),
    columnRows: rows,
    columnsPerRow: cols,
    layoutMode: 'grid-ltr',
    isCustom: true,
    updatedAt: Date.now(),
    description: `${jangdan} · ${rows}행×${cols}열 직접 만든 악보`,
    cells,
  };
}

/**
 * 표준 DansoScore를 에디터 편집용 그리드(rows, cols, EditorGridCell[])로 역변환합니다.
 */
export function dansoScoreToEditorGrid(score: DansoScore): {
  rows: number;
  cols: number;
  grid: EditorGridCell[];
} {
  const cols = Math.max(4, Math.min(12, score.columnsPerRow ?? 8));
  const rows = Math.max(
    2,
    Math.min(8, score.columnRows ?? Math.ceil(score.cells.length / cols)),
  );
  const total = rows * cols;
  const grid = createEmptyEditorGrid(rows, cols);

  for (let i = 0; i < Math.min(total, score.cells.length); i += 1) {
    const cell = score.cells[i];
    const tokens = getCellTokens(cell);
    if (tokens.length >= 2) {
      grid[i] = {
        split: true,
        top: tokens[0] ?? null,
        bottom: tokens[1] ?? null,
      };
    } else {
      const tok = tokens[0] ?? null;
      grid[i] = {
        split: false,
        top: tok === '△' && cell.note === null && cell.kind === 'rest' ? null : tok,
        bottom: null,
      };
    }
  }

  return { rows, cols, grid };
}

function notifyCustomScoresUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CUSTOM_SCORES_UPDATED_EVENT));
  }
}

export function loadCustomScores(): DansoScore[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_SCORES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is DansoScore =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        typeof item.title === 'string' &&
        Array.isArray(item.cells),
    );
  } catch {
    return [];
  }
}

export function saveCustomScore(score: DansoScore): DansoScore[] {
  const existing = loadCustomScores();
  const normalized: DansoScore = {
    ...score,
    layoutMode: score.layoutMode ?? 'grid-ltr',
    isCustom: true,
    updatedAt: Date.now(),
  };

  const idx = existing.findIndex((s) => s.id === normalized.id);
  const next =
    idx >= 0
      ? existing.map((s) => (s.id === normalized.id ? normalized : s))
      : [normalized, ...existing];

  try {
    window.localStorage.setItem(CUSTOM_SCORES_STORAGE_KEY, JSON.stringify(next));
    notifyCustomScoresUpdated();
  } catch {
    // 저장소 용량 초과 시 무시
  }
  return next;
}

export function deleteCustomScore(scoreId: string): DansoScore[] {
  const next = loadCustomScores().filter((s) => s.id !== scoreId);
  try {
    window.localStorage.setItem(CUSTOM_SCORES_STORAGE_KEY, JSON.stringify(next));
    notifyCustomScoresUpdated();
  } catch {
    // 무시
  }
  return next;
}

interface CompactSharePayload {
  t: string;
  b: number;
  j: string;
  r: number;
  c: number;
  cells: Array<[number, string | null, string | null]>;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * 악보를 짧은 공유 코드(score_v1_...)로 인코딩합니다.
 */
export function encodeScoreShareCode(score: DansoScore): string {
  const { rows, cols, grid } = dansoScoreToEditorGrid(score);
  const payload: CompactSharePayload = {
    t: score.title,
    b: score.bpm,
    j: score.jangdan,
    r: rows,
    c: cols,
    cells: grid.map((cell) => [cell.split ? 1 : 0, cell.top, cell.bottom]),
  };

  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  return `${SHARE_CODE_PREFIX}${bytesToBase64Url(bytes)}`;
}

/**
 * 공유 코드(score_v1_...)를 검증·디코딩해 표준 DansoScore로 복원합니다.
 */
export function decodeScoreShareCode(rawCode: string): DansoScore {
  const trimmed = rawCode.trim();
  if (!trimmed.startsWith(SHARE_CODE_PREFIX)) {
    throw new Error(
      '공유 코드는 score_v1_ 로 시작해야 합니다. 코드를 다시 확인해 주세요.',
    );
  }

  const encoded = trimmed.slice(SHARE_CODE_PREFIX.length);
  if (!encoded) {
    throw new Error('공유 코드 내용이 비어 있습니다.');
  }

  let parsed: CompactSharePayload;
  try {
    const bytes = base64UrlToBytes(encoded);
    const json = new TextDecoder().decode(bytes);
    parsed = JSON.parse(json) as CompactSharePayload;
  } catch {
    throw new Error('공유 코드 형식이 올바르지 않거나 손상되었습니다.');
  }

  const rows = Math.max(2, Math.min(8, Number(parsed.r) || 4));
  const cols = Math.max(4, Math.min(12, Number(parsed.c) || 8));
  const grid = createEmptyEditorGrid(rows, cols);

  if (!Array.isArray(parsed.cells)) {
    throw new Error('악보 셀 데이터가 누락되었습니다.');
  }

  for (let i = 0; i < Math.min(grid.length, parsed.cells.length); i += 1) {
    const tuple = parsed.cells[i];
    if (!Array.isArray(tuple)) continue;
    const split = tuple[0] === 1;
    const top = isValidJeongganToken(tuple[1]) ? tuple[1] : null;
    const bottom = isValidJeongganToken(tuple[2]) ? tuple[2] : null;
    grid[i] = { split, top, bottom };
  }

  return parseEditorGridToDansoScore({
    id: `shared-${Date.now()}`,
    title: typeof parsed.t === 'string' && parsed.t.trim() ? parsed.t : '공유받은 악보',
    bpm: typeof parsed.b === 'number' ? parsed.b : 80,
    jangdan:
      typeof parsed.j === 'string' && parsed.j.trim()
        ? parsed.j
        : CUSTOM_JANGDAN_PRESETS[0].id,
    rows,
    cols,
    grid,
  });
}
