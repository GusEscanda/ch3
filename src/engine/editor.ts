// Puzzle editor: pure functions that take a puzzle and return a new one (they never modify the one they get).
// They only build valid boards: one hero at most, one object per cell, only puzzle tools and a stock between 0 and
// MAX_TOOL_STOCK. Anything else throws (the UI only offers valid brushes). See docs/reglas-del-juego.md, section 7.
// Any change to the board or the stock drops the solution (back to a draft); changing the texts doesn't.
// An edit that changes nothing returns the same puzzle, with its solution.
import { Settings, type Tool } from './constants';
import { isPuzzleTool, PUZZLE_TOOLS, verifySolution, type Puzzle, type PuzzleTool } from './puzzle';
import { Rng } from './random';
import { ObjectKind, type Action, type ObjectSpec, type Pos } from './types';

// What the editor puts on a cell: an object without its position
export type Brush = { kind: Exclude<ObjectKind, typeof ObjectKind.TOOL> } | { kind: typeof ObjectKind.TOOL; tool: Tool };

export type PuzzleTexts = Pick<Puzzle, 'title' | 'author' | 'description'>;

// An empty board of the game's size, with no tools and no texts
export function newPuzzle(): Puzzle {
  const toolStock = Object.fromEntries(PUZZLE_TOOLS.map((tool) => [tool, 0])) as Record<PuzzleTool, number>;
  return {
    title: '',
    author: '',
    description: '',
    rows: Settings.BOARD_ROWS,
    cols: Settings.BOARD_COLS,
    objects: [],
    toolStock,
  };
}

// Replaces what was on the cell. The hero is unique: placing it removes it from where it was.
export function placeObject(puzzle: Puzzle, brush: Brush, pos: Pos): Puzzle {
  checkBrush(brush);
  checkPos(puzzle, pos);
  const current = objectAt(puzzle, pos);
  if (current && sameBrush(current, brush)) return puzzle;
  const objects = puzzle.objects.filter(
    (obj) => !samePos(obj.pos, pos) && !(brush.kind === ObjectKind.HERO && obj.kind === ObjectKind.HERO),
  );
  return withBoard(puzzle, [...objects, toSpec(brush, pos)]);
}

// The eraser
export function removeObject(puzzle: Puzzle, pos: Pos): Puzzle {
  checkPos(puzzle, pos);
  if (!objectAt(puzzle, pos)) return puzzle;
  return withBoard(
    puzzle,
    puzzle.objects.filter((obj) => !samePos(obj.pos, pos)),
  );
}

// Puts `count` objects on random empty cells, or as many as fit. Not the hero: there is only one.
export function fillRandom(puzzle: Puzzle, brush: Brush, count: number, seed: number): Puzzle {
  checkBrush(brush);
  if (brush.kind === ObjectKind.HERO) throw new Error('The hero is unique: place it instead');
  if (!(Number.isInteger(count) && count >= 0)) throw new Error(`Invalid count: ${count}`);
  const used = new Set(puzzle.objects.map((obj) => posKey(obj.pos)));
  const empty: Pos[] = [];
  for (let row = 0; row < puzzle.rows; row++) {
    for (let col = 0; col < puzzle.cols; col++) {
      if (!used.has(posKey({ row, col }))) empty.push({ row, col });
    }
  }
  const cells = new Rng(seed).sample(empty, Math.min(count, empty.length));
  if (cells.length === 0) return puzzle;
  return withBoard(puzzle, [...puzzle.objects, ...cells.map((pos) => toSpec(brush, pos))]);
}

export function setToolStock(puzzle: Puzzle, tool: PuzzleTool, count: number): Puzzle {
  if (!isPuzzleTool(tool)) throw new Error(`A ${tool} can't be in a puzzle`);
  if (!(Number.isInteger(count) && count >= 0 && count <= Settings.MAX_TOOL_STOCK)) {
    throw new Error(`The stock must be between 0 and ${Settings.MAX_TOOL_STOCK}, got ${count}`);
  }
  if (puzzle.toolStock[tool] === count) return puzzle;
  return { ...withoutSolution(puzzle), toolStock: { ...puzzle.toolStock, [tool]: count } };
}

// Keeps the solution
export function setTexts(puzzle: Puzzle, texts: Partial<PuzzleTexts>): Puzzle {
  return { ...puzzle, ...texts };
}

// Keeps the solution only if it solves the puzzle in fewer steps than the one it had (on a tie, the old one stays).
// Otherwise returns the same puzzle.
export function recordSolution(puzzle: Puzzle, actions: Action[]): Puzzle {
  const verification = verifySolution(puzzle, actions);
  if (!verification.ok) return puzzle;
  if (puzzle.solution && puzzle.solution.length <= verification.steps) return puzzle;
  return { ...puzzle, solution: [...actions] };
}

// An own copy of a received puzzle or a preset: a draft with no solution and no author (the UI proposes one),
// whose description starts with where it came from
export function editCopy(puzzle: Puzzle): Puzzle {
  const { title, author, description } = puzzle;
  const basedOn = `Based on "${title}"${author ? ` by ${author}` : ''}`;
  return {
    ...withoutSolution(puzzle),
    author: '',
    description: description ? `${basedOn}\n${description}` : basedOn,
    objects: puzzle.objects.map((obj) => ({ ...obj, pos: { ...obj.pos } })),
    toolStock: { ...puzzle.toolStock },
  };
}

function withBoard(puzzle: Puzzle, objects: ObjectSpec[]): Puzzle {
  return { ...withoutSolution(puzzle), objects };
}

function withoutSolution(puzzle: Puzzle): Puzzle {
  const { solution: _solution, ...rest } = puzzle;
  return rest;
}

function checkBrush(brush: Brush): void {
  if (brush.kind === ObjectKind.DEAD_HERO) throw new Error("A dead hero can't be in a puzzle");
  if (brush.kind === ObjectKind.TOOL && !isPuzzleTool(brush.tool)) throw new Error(`A ${brush.tool} can't be in a puzzle`);
}

function checkPos(puzzle: Puzzle, { row, col }: Pos): void {
  if (!(Number.isInteger(row) && Number.isInteger(col) && row >= 0 && row < puzzle.rows && col >= 0 && col < puzzle.cols)) {
    throw new Error(`Out of the board: ${row},${col}`);
  }
}

function toSpec(brush: Brush, pos: Pos): ObjectSpec {
  return { ...brush, pos: { ...pos } };
}

function objectAt(puzzle: Puzzle, pos: Pos): ObjectSpec | undefined {
  return puzzle.objects.find((obj) => samePos(obj.pos, pos));
}

function sameBrush(obj: ObjectSpec, brush: Brush): boolean {
  if (obj.kind !== brush.kind) return false;
  return obj.kind !== ObjectKind.TOOL || (brush.kind === ObjectKind.TOOL && obj.tool === brush.tool);
}

function samePos(a: Pos, b: Pos): boolean {
  return a.row === b.row && a.col === b.col;
}

function posKey({ row, col }: Pos): string {
  return `${row},${col}`;
}
