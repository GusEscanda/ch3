// A puzzle as text, to share it in a link: `<version>.<base64url of the puzzle packed in bits>` (see packPuzzle).
// Version 1 was the deflated JSON payload, about twice as long: it's still read, so the links from before still open.
// See docs/reglas-del-juego.md, section 7, "Formato para compartir y verificación".
// The board size is not in the code: it's always the game board (a different size would be a new version).
import { Settings, Tool } from './constants';
import { PUZZLE_TOOLS, isPuzzleTool, puzzleProblems, type Puzzle } from './puzzle';
import { ObjectKind, type Action, type Delta, type ObjectSpec, type Pos } from './types';

export const PUZZLE_FORMAT_VERSION = 2;

// The puzzle as JSON, the way the library stores it, drafts included (see library.ts), and inside a version 1 code.
// Objects are grouped by kind, 2 letters per object (row, col). See encodeActions.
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
const KINDS = Object.keys(KIND_KEYS) as KindKey[];

// One char per move or walk, by direction, laid out like the numeric keypad (5 = stay) and like QWE/ASD/ZXC.
// Index: (dr + 1) * 3 + (dc + 1).
const MOVE_CHARS = '789456123';
const WALK_CHARS = 'QWEASDZXC';
const TOOL_CHARS = { [Tool.SMALL_BOMB]: 'V', [Tool.BIG_BOMB]: 'B', [Tool.GUIDED_TELEPORT]: 'G' } as const;

// Every action's char. In version 2 an action is its index in here, in ACTION_BITS (21 actions: 5 bits).
const ACTION_CHARS = MOVE_CHARS + WALK_CHARS + Object.values(TOOL_CHARS).join('');
const ACTION_BITS = bitsFor(ACTION_CHARS.length);
// Version 2 counts the cells row by row: cell = row * BOARD_COLS + col
const CELLS = Settings.BOARD_ROWS * Settings.BOARD_COLS;
const CELL_BITS = bitsFor(CELLS);

// Async only so that the API stays as it was with version 1, which compressed with streams
export async function encodePuzzle(puzzle: Puzzle): Promise<string> {
  const problems = puzzleProblems(puzzle);
  if (problems.length > 0) throw new Error(`Invalid puzzle: ${problems.join('; ')}`);
  return `${PUZZLE_FORMAT_VERSION}.${packPuzzle(puzzle)}`;
}

// Throws if the code is damaged or the puzzle is not valid. It doesn't verify the solution: see verifySolution.
export async function decodePuzzle(code: string): Promise<Puzzle> {
  const dot = code.indexOf('.');
  if (dot < 0) throw new Error('Damaged puzzle code');
  const version = code.slice(0, dot);
  const data = code.slice(dot + 1);
  let puzzle: Puzzle;
  if (version === String(PUZZLE_FORMAT_VERSION)) puzzle = unpackPuzzle(data);
  else if (version === '1') puzzle = puzzleFromPayload(await inflatePayload(data)); // the links from before version 2
  else throw new Error(`Unknown puzzle format version '${version}'`);
  const problems = puzzleProblems(puzzle);
  if (problems.length > 0) throw new Error(`Invalid puzzle: ${problems.join('; ')}`);
  return puzzle;
}

export function encodeActions(actions: Action[]): string {
  return actions
    .map((action) => {
      const target = guidedTarget(action);
      return actionChar(action) + (target ? encodePos(target) : '');
    })
    .join('');
}

export function decodeActions(text: string): Action[] {
  const actions: Action[] = [];
  let next = 0;
  const take = (count: number) => {
    const part = text.slice(next, next + count);
    next += count;
    return part;
  };
  while (next < text.length) actions.push(actionOf(take(1), () => decodePos(take(2))));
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
  const toolStock = Object.fromEntries(PUZZLE_TOOLS.map((tool, i) => [tool, k[i]])) as Puzzle['toolStock'];
  const solution = s === undefined ? undefined : decodeActions(s);
  return boardPuzzle({ title: t, author: a, description: d, objects, toolStock }, solution);
}

// A puzzle on the game board. Without a solution it's a draft, with no `solution` key at all.
function boardPuzzle(
  { title, author, description, objects, toolStock }: Omit<Puzzle, 'rows' | 'cols' | 'solution'>,
  solution: Action[] | undefined,
): Puzzle {
  const rows = Settings.BOARD_ROWS;
  const cols = Settings.BOARD_COLS;
  const puzzle: Puzzle = { title, author, description, rows, cols, objects, toolStock };
  if (solution) puzzle.solution = solution;
  return puzzle;
}

// Version 2, in this order:
// - The tool stock, in the order of PUZZLE_TOOLS (a gamma code each).
// - The objects of each kind, in the order of KIND_KEYS: how many (gamma) and their cells, sorted, each one as the gap
//   from the previous one (a Rice code, see riceParameter). About 5 bits per foe in a daily puzzle.
// - One bit: whether it has a solution. If it has: how many actions (gamma) and each action (its index in
//   ACTION_CHARS; a guided teleport adds its target cell, in CELL_BITS).
// - Title, author and description: their length in bytes (gamma) and their UTF-8 bytes.
// The last byte is padded with zeros. The order of PUZZLE_TOOLS, KIND_KEYS and ACTION_CHARS is part of the format:
// changing it breaks the links. Doesn't check the puzzle: see puzzleProblems.
function packPuzzle(puzzle: Puzzle): string {
  const bits = new BitWriter();
  for (const tool of PUZZLE_TOOLS) bits.gamma(puzzle.toolStock[tool]);
  for (const key of KINDS) {
    const cells = puzzle.objects.filter((obj) => kindKey(obj) === key).map((obj) => cellOf(obj.pos));
    cells.sort((a, b) => a - b);
    bits.gamma(cells.length);
    const k = riceParameter(cells.length);
    let next = 0;
    for (const cell of cells) {
      bits.rice(cell - next, k);
      next = cell + 1;
    }
  }
  bits.write(puzzle.solution ? 1 : 0, 1);
  if (puzzle.solution) {
    bits.gamma(puzzle.solution.length);
    for (const action of puzzle.solution) {
      bits.write(ACTION_CHARS.indexOf(actionChar(action)), ACTION_BITS);
      const target = guidedTarget(action);
      if (target) bits.write(cellOf(target), CELL_BITS);
    }
  }
  for (const text of [puzzle.title, puzzle.author, puzzle.description]) bits.text(text);
  return toBase64Url(bits.bytes());
}

// Throws if the code is damaged. Doesn't check the puzzle: see puzzleProblems.
function unpackPuzzle(data: string): Puzzle {
  try {
    const bits = new BitReader(fromBase64Url(data));
    const toolStock = Object.fromEntries(PUZZLE_TOOLS.map((tool) => [tool, bits.gamma()])) as Puzzle['toolStock'];
    const objects: ObjectSpec[] = [];
    for (const key of KINDS) {
      const count = bits.gamma();
      const k = riceParameter(count);
      let next = 0;
      for (let i = 0; i < count; i++) {
        const cell = next + bits.rice(k);
        objects.push({ ...KIND_KEYS[key], pos: posOf(cell) });
        next = cell + 1;
      }
    }
    let solution: Action[] | undefined;
    if (bits.read(1) === 1) {
      solution = [];
      for (let count = bits.gamma(); count > 0; count--) {
        solution.push(actionOf(ACTION_CHARS.charAt(bits.read(ACTION_BITS)), () => posOf(bits.read(CELL_BITS))));
      }
    }
    const [title, author, description] = [bits.text(), bits.text(), bits.text()];
    bits.end();
    return boardPuzzle({ title, author, description, objects, toolStock }, solution);
  } catch (error) {
    throw new Error('Damaged puzzle code', { cause: error });
  }
}

// Version 1: the JSON payload, deflated
async function inflatePayload(data: string): Promise<unknown> {
  try {
    const stream = new Blob([fromBase64Url(data)]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await new Response(stream).arrayBuffer()));
  } catch (error) {
    throw new Error('Damaged puzzle code', { cause: error });
  }
}

function cellOf(pos: Pos): number {
  return pos.row * Settings.BOARD_COLS + pos.col;
}

// Throws out of the board: a damaged code may give any number
function posOf(cell: number): Pos {
  if (cell >= CELLS) throw new Error(`Cell ${cell} out of the board`);
  return { row: Math.floor(cell / Settings.BOARD_COLS), col: cell % Settings.BOARD_COLS };
}

// The Rice parameter for the gaps between `count` cells: the largest k with count * 2^k <= CELLS (0 for no cells).
// Then the usual gap takes about k + 2 bits. With integers, not logarithms, so every browser gets the same k.
function riceParameter(count: number): number {
  let k = 0;
  while (count > 0 && count * 2 ** (k + 1) <= CELLS) k++;
  return k;
}

// The bits needed to write a number from 0 to count - 1
function bitsFor(count: number): number {
  return (count - 1).toString(2).length;
}

// Numbers written bit by bit, the most significant first
class BitWriter {
  private readonly bits: number[] = [];

  // The lowest `count` bits of value
  write(value: number, count: number): void {
    for (let i = count - 1; i >= 0; i--) this.bits.push((value >> i) & 1);
  }

  // Elias gamma code of n + 1, so it takes 0: as many zeros as bits after the first, then n + 1 in binary.
  // 0 takes 1 bit, 1 and 2 take 3, from 3 to 6 take 5...
  gamma(n: number): void {
    const binary = (n + 1).toString(2);
    this.write(0, binary.length - 1);
    for (const digit of binary) this.bits.push(Number(digit));
  }

  // Rice code: n >> k in unary (that many ones and a zero), then the lowest k bits of n
  rice(n: number, k: number): void {
    for (let i = 0; i < n >> k; i++) this.bits.push(1);
    this.bits.push(0);
    this.write(n, k);
  }

  text(value: string): void {
    const bytes = new TextEncoder().encode(value);
    this.gamma(bytes.length);
    for (const byte of bytes) this.write(byte, 8);
  }

  // Padded with zeros
  bytes(): Uint8Array {
    const bytes = new Uint8Array(Math.ceil(this.bits.length / 8));
    this.bits.forEach((bit, i) => {
      if (bit) bytes[i >> 3] = bytes[i >> 3]! | (0x80 >> (i & 7));
    });
    return bytes;
  }
}

// Reads what BitWriter writes. Throws if it runs out of bits, so a cut link is a damaged code.
class BitReader {
  private readonly bytes: Uint8Array;
  private next = 0;

  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
  }

  // With * 2 and not <<, so a damaged code that gives more than 32 bits doesn't wrap around
  read(count: number): number {
    let value = 0;
    for (let i = 0; i < count; i++) value = value * 2 + this.bit();
    return value;
  }

  gamma(): number {
    let length = 0;
    while (this.bit() === 0) length++;
    return 2 ** length + this.read(length) - 1;
  }

  rice(k: number): number {
    let quotient = 0;
    while (this.bit() === 1) quotient++;
    return quotient * 2 ** k + this.read(k);
  }

  text(): string {
    const bytes: number[] = [];
    for (let count = this.gamma(); count > 0; count--) bytes.push(this.read(8));
    return new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes));
  }

  // Only the padding is left: less than a byte, all zeros
  end(): void {
    const left = this.bytes.length * 8 - this.next;
    if (left >= 8 || this.read(left) !== 0) throw new Error('Extra bits after the end');
  }

  private bit(): number {
    if (this.next >= this.bytes.length * 8) throw new Error('Too short');
    const bit = (this.bytes[this.next >> 3]! >> (7 - (this.next & 7))) & 1;
    this.next++;
    return bit;
  }
}

function kindKey(obj: ObjectSpec): KindKey {
  const entry = Object.entries(KIND_KEYS).find(
    ([, spec]) => spec.kind === obj.kind && (obj.kind !== ObjectKind.TOOL || ('tool' in spec && spec.tool === obj.tool)),
  );
  if (!entry) throw new Error(`A puzzle cannot have a ${obj.kind === ObjectKind.TOOL ? obj.tool : obj.kind}`);
  return entry[0] as KindKey;
}

// The char of an action. A guided teleport's target goes apart: see guidedTarget.
function actionChar(action: Action): string {
  switch (action.type) {
    case 'move':
    case 'walk':
      return (action.type === 'move' ? MOVE_CHARS : WALK_CHARS)[(action.dir.dr + 1) * 3 + (action.dir.dc + 1)]!;
    case 'useTool':
      if (!isPuzzleTool(action.tool)) throw new Error(`A puzzle cannot use a ${action.tool}`);
      return TOOL_CHARS[action.tool];
  }
}

// The action of a char. readTarget gives the target of a guided teleport.
function actionOf(char: string, readTarget: () => Pos): Action {
  if (char.length !== 1) throw new Error(`Unknown action '${char}'`); // indexOf('') would be 0, a move
  const move = MOVE_CHARS.indexOf(char);
  const walk = WALK_CHARS.indexOf(char);
  if (move >= 0) return { type: 'move', dir: directionAt(move) };
  if (walk >= 0) return { type: 'walk', dir: directionAt(walk) };
  if (char === TOOL_CHARS[Tool.SMALL_BOMB]) return { type: 'useTool', tool: Tool.SMALL_BOMB };
  if (char === TOOL_CHARS[Tool.BIG_BOMB]) return { type: 'useTool', tool: Tool.BIG_BOMB };
  if (char === TOOL_CHARS[Tool.GUIDED_TELEPORT]) {
    return { type: 'useTool', tool: Tool.GUIDED_TELEPORT, target: readTarget() };
  }
  throw new Error(`Unknown action '${char}'`);
}

// The target of a guided teleport, which goes after its char
function guidedTarget(action: Action): Pos | undefined {
  return action.type === 'useTool' && action.tool === Tool.GUIDED_TELEPORT ? action.target : undefined;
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
