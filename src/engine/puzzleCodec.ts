// A puzzle as text, to share it in a link: `<version>.<base64url of the deflated JSON>`.
// See docs/reglas-del-juego.md, section 7, "Formato para compartir y verificación".
// The board size is not in the code: it's always the game board (a different size would be a new version).
import { Settings, Tool } from './constants';
import { PUZZLE_TOOLS, isPuzzleTool, puzzleProblems, type Puzzle } from './puzzle';
import { ObjectKind, type Action, type Delta, type ObjectSpec, type Pos } from './types';

export const PUZZLE_FORMAT_VERSION = 1;

// The JSON inside the code. Objects are grouped by kind, 2 letters per object (row, col). See encodeActions.
// The library stores puzzles in this format too, drafts included (see library.ts).
export type PuzzlePayload = {
  t: string; // title
  a: string; // author
  d: string; // description
  k: number[]; // tool stock, in the order of PUZZLE_TOOLS
  o: Record<string, string>; // objects: kind char (as in textBoard) -> positions
  s?: string; // the author's solution
};

const KIND_KEYS = {
  H: { kind: ObjectKind.HERO },
  F: { kind: ObjectKind.FOE },
  '#': { kind: ObjectKind.FIRE },
  v: { kind: ObjectKind.TOOL, tool: Tool.SMALL_BOMB },
  b: { kind: ObjectKind.TOOL, tool: Tool.BIG_BOMB },
  g: { kind: ObjectKind.TOOL, tool: Tool.GUIDED_TELEPORT },
} as const;
type KindKey = keyof typeof KIND_KEYS;

// One char per move or walk, by direction, laid out like the numeric keypad (5 = stay) and like QWE/ASD/ZXC.
// Index: (dr + 1) * 3 + (dc + 1).
const MOVE_CHARS = '789456123';
const WALK_CHARS = 'QWEASDZXC';
const TOOL_CHARS = { [Tool.SMALL_BOMB]: 'V', [Tool.BIG_BOMB]: 'B', [Tool.GUIDED_TELEPORT]: 'G' } as const;

export async function encodePuzzle(puzzle: Puzzle): Promise<string> {
  const problems = puzzleProblems(puzzle);
  if (problems.length > 0) throw new Error(`Invalid puzzle: ${problems.join('; ')}`);
  const payload = puzzleToPayload(puzzle);
  const bytes = await transform(new TextEncoder().encode(JSON.stringify(payload)), new CompressionStream('deflate-raw'));
  return `${PUZZLE_FORMAT_VERSION}.${toBase64Url(bytes)}`;
}

// Throws if the code is damaged or the puzzle is not valid. It doesn't verify the solution: see verifySolution.
export async function decodePuzzle(code: string): Promise<Puzzle> {
  const dot = code.indexOf('.');
  if (dot < 0) throw new Error('Damaged puzzle code');
  const version = code.slice(0, dot);
  if (version !== String(PUZZLE_FORMAT_VERSION)) throw new Error(`Unknown puzzle format version '${version}'`);
  let payload: unknown;
  try {
    const bytes = await transform(fromBase64Url(code.slice(dot + 1)), new DecompressionStream('deflate-raw'));
    payload = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw new Error('Damaged puzzle code');
  }
  const puzzle = puzzleFromPayload(payload);
  const problems = puzzleProblems(puzzle);
  if (problems.length > 0) throw new Error(`Invalid puzzle: ${problems.join('; ')}`);
  return puzzle;
}

export function encodeActions(actions: Action[]): string {
  return actions
    .map((action) => {
      switch (action.type) {
        case 'move':
        case 'walk': {
          const index = (action.dir.dr + 1) * 3 + (action.dir.dc + 1);
          return (action.type === 'move' ? MOVE_CHARS : WALK_CHARS)[index];
        }
        case 'useTool':
          if (action.tool === Tool.GUIDED_TELEPORT) return TOOL_CHARS[action.tool] + encodePos(action.target);
          if (!isPuzzleTool(action.tool)) throw new Error(`A puzzle cannot use a ${action.tool}`);
          return TOOL_CHARS[action.tool];
      }
    })
    .join('');
}

export function decodeActions(text: string): Action[] {
  const actions: Action[] = [];
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    const move = MOVE_CHARS.indexOf(char);
    const walk = WALK_CHARS.indexOf(char);
    if (move >= 0) actions.push({ type: 'move', dir: directionAt(move) });
    else if (walk >= 0) actions.push({ type: 'walk', dir: directionAt(walk) });
    else if (char === TOOL_CHARS[Tool.SMALL_BOMB]) actions.push({ type: 'useTool', tool: Tool.SMALL_BOMB });
    else if (char === TOOL_CHARS[Tool.BIG_BOMB]) actions.push({ type: 'useTool', tool: Tool.BIG_BOMB });
    else if (char === TOOL_CHARS[Tool.GUIDED_TELEPORT]) {
      actions.push({ type: 'useTool', tool: Tool.GUIDED_TELEPORT, target: decodePos(text.slice(i + 1, i + 3)) });
      i += 2;
    } else throw new Error(`Unknown action '${char}'`);
  }
  return actions;
}

// Doesn't check the puzzle: see puzzleProblems
export function puzzleToPayload(puzzle: Puzzle): PuzzlePayload {
  const objects: Record<string, string> = {};
  for (const obj of puzzle.objects) {
    const key = kindKey(obj);
    objects[key] = (objects[key] ?? '') + encodePos(obj.pos);
  }
  const payload: PuzzlePayload = {
    t: puzzle.title,
    a: puzzle.author,
    d: puzzle.description,
    k: PUZZLE_TOOLS.map((tool) => puzzle.toolStock[tool]),
    o: objects,
  };
  if (puzzle.solution) payload.s = encodeActions(puzzle.solution);
  return payload;
}

// Throws if the payload is damaged. Doesn't check the puzzle: see puzzleProblems and draftProblems.
export function puzzleFromPayload(payload: unknown): Puzzle {
  if (typeof payload !== 'object' || payload === null) throw new Error('Damaged puzzle code');
  const { t, a, d, k, o, s } = payload as Partial<PuzzlePayload>;
  if (typeof t !== 'string' || typeof a !== 'string' || typeof d !== 'string') throw new Error('Damaged puzzle texts');
  if (!Array.isArray(k) || k.length !== PUZZLE_TOOLS.length || !k.every((n) => typeof n === 'number')) {
    throw new Error('Damaged puzzle tool stock');
  }
  if (typeof o !== 'object' || o === null) throw new Error('Damaged puzzle objects');
  const objects: ObjectSpec[] = [];
  for (const [key, positions] of Object.entries(o)) {
    if (!(key in KIND_KEYS) || typeof positions !== 'string' || positions.length % 2 !== 0) {
      throw new Error('Damaged puzzle objects');
    }
    for (let i = 0; i < positions.length; i += 2) {
      objects.push({ ...KIND_KEYS[key as KindKey], pos: decodePos(positions.slice(i, i + 2)) });
    }
  }
  if (s !== undefined && typeof s !== 'string') throw new Error('Damaged puzzle solution');
  const puzzle: Puzzle = {
    title: t,
    author: a,
    description: d,
    rows: Settings.BOARD_ROWS,
    cols: Settings.BOARD_COLS,
    objects,
    toolStock: Object.fromEntries(PUZZLE_TOOLS.map((tool, i) => [tool, k[i]])) as Puzzle['toolStock'],
  };
  if (s !== undefined) puzzle.solution = decodeActions(s);
  return puzzle;
}

function kindKey(obj: ObjectSpec): KindKey {
  const entry = Object.entries(KIND_KEYS).find(
    ([, spec]) => spec.kind === obj.kind && (obj.kind !== ObjectKind.TOOL || ('tool' in spec && spec.tool === obj.tool)),
  );
  if (!entry) throw new Error(`A puzzle cannot have a ${obj.kind === ObjectKind.TOOL ? obj.tool : obj.kind}`);
  return entry[0] as KindKey;
}

function directionAt(index: number): { dr: Delta; dc: Delta } {
  return { dr: (Math.floor(index / 3) - 1) as Delta, dc: ((index % 3) - 1) as Delta };
}

// One letter per coordinate: a = 0 ... z = 25
function encodePos(pos: Pos): string {
  return String.fromCharCode(97 + pos.row, 97 + pos.col);
}

function decodePos(text: string): Pos {
  if (!/^[a-z]{2}$/.test(text)) throw new Error(`Damaged position '${text}'`);
  return { row: text.charCodeAt(0) - 97, col: text.charCodeAt(1) - 97 };
}

async function transform(bytes: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream) {
  const output = new Blob([bytes]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(output).arrayBuffer());
}

function toBase64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}
