// Puzzle mode: a fixed board with no randomness and its author's solution. See docs/reglas-del-juego.md, section 7.
import { Settings, Tool } from './constants';
import { applyAction, createGame } from './game';
import { GameStatus, ObjectKind, type Action, type GameState, type ObjectSpec, type Pos } from './types';

// The only tools in a puzzle, in the stock or on the floor: the others are random
export const PUZZLE_TOOLS = [Tool.SMALL_BOMB, Tool.BIG_BOMB, Tool.GUIDED_TELEPORT] as const;
export type PuzzleTool = (typeof PUZZLE_TOOLS)[number];

export type Puzzle = {
  title: string;
  author: string;
  description: string;
  rows: number; // always Settings.BOARD_ROWS x Settings.BOARD_COLS; kept here to check the positions
  cols: number;
  objects: ObjectSpec[];
  toolStock: Record<PuzzleTool, number>;
  solution?: Action[]; // the author's; missing = a draft. Every action is a step, so its length is the step count
};

export type Verification = { ok: true; steps: number } | { ok: false; reason: string };

// What keeps the puzzle from being played. Empty means it's a valid puzzle (it may still have no solution).
export function puzzleProblems(puzzle: Puzzle): string[] {
  const problems = draftProblems(puzzle);
  if (!puzzle.objects.some((obj) => obj.kind === ObjectKind.HERO)) problems.push('A puzzle needs exactly one hero, got 0');
  if (!puzzle.objects.some((obj) => obj.kind === ObjectKind.FOE)) problems.push('A puzzle needs at least one foe');
  return problems;
}

// What keeps the puzzle from being even a draft, as the editor builds them: a draft may have no hero or no foes
export function draftProblems(puzzle: Puzzle): string[] {
  const problems: string[] = [];
  const { rows, cols } = puzzle;
  if (rows !== Settings.BOARD_ROWS || cols !== Settings.BOARD_COLS) {
    problems.push(`The board must be ${Settings.BOARD_ROWS}x${Settings.BOARD_COLS}, got ${rows}x${cols}`);
  }

  const used = new Set<string>();
  for (const obj of puzzle.objects) {
    const { row, col } = obj.pos;
    if (!(Number.isInteger(row) && Number.isInteger(col) && row >= 0 && row < rows && col >= 0 && col < cols)) {
      problems.push(`Object out of the board at ${row},${col}`);
    } else if (used.has(`${row},${col}`)) {
      problems.push(`Two objects at ${row},${col}`);
    }
    used.add(`${row},${col}`);
    if (obj.kind === ObjectKind.DEAD_HERO) problems.push(`A dead hero at ${row},${col}`);
    if (obj.kind === ObjectKind.TOOL && !isPuzzleTool(obj.tool)) problems.push(`A ${obj.tool} at ${row},${col}`);
  }
  const heroes = puzzle.objects.filter((obj) => obj.kind === ObjectKind.HERO).length;
  if (heroes > 1) problems.push(`A puzzle needs exactly one hero, got ${heroes}`);

  for (const [tool, count] of Object.entries(puzzle.toolStock)) {
    if (!isPuzzleTool(tool)) problems.push(`A ${tool} in the stock`);
    else if (!(Number.isInteger(count) && count >= 0 && count <= Settings.MAX_TOOL_STOCK)) {
      problems.push(`The stock of ${tool} must be between 0 and ${Settings.MAX_TOOL_STOCK}, got ${count}`);
    }
  }
  return problems;
}

// A game with no seed: trying to use a random tool throws, so there is no randomness
export function startPuzzle(puzzle: Puzzle): GameState {
  const problems = puzzleProblems(puzzle);
  if (problems.length > 0) throw new Error(`Invalid puzzle: ${problems.join('; ')}`);
  const { rows, cols, objects, toolStock } = puzzle;
  return createGame({ rows, cols, objects, toolStock: { ...toolStock } });
}

// Replays the actions: they solve the puzzle if every one of them does something and the last one clears the board
export function verifySolution(puzzle: Puzzle, actions: Action[]): Verification {
  let state: GameState;
  try {
    state = startPuzzle(puzzle);
  } catch (error) {
    return { ok: false, reason: errorMessage(error) };
  }
  for (const [index, action] of actions.entries()) {
    const move = `Action ${index + 1}`;
    if (state.status !== GameStatus.PLAYING) return { ok: false, reason: `${move} comes after the game is ${state.status}` };
    try {
      const result = applyAction(state, action);
      if (result.turns.length === 0) return { ok: false, reason: `${move} does nothing` };
      state = result.state;
    } catch (error) {
      return { ok: false, reason: `${move}: ${errorMessage(error)}` };
    }
  }
  if (state.status === GameStatus.LOST) return { ok: false, reason: 'The hero dies' };
  if (state.status !== GameStatus.CLEARED) return { ok: false, reason: 'Some foes are left' };
  return { ok: true, steps: actions.length };
}

// The board and stock of a game (in any mode, at any moment) as a draft puzzle, without the random tools.
// A dead hero becomes the hero, and the stock is capped (an infinite tool gets the max).
export function puzzleFromState(state: GameState): Puzzle {
  const objects = state.objects.flatMap((obj): ObjectSpec[] => {
    const pos = { ...obj.pos };
    if (obj.kind === ObjectKind.TOOL) return isPuzzleTool(obj.tool) ? [{ kind: obj.kind, tool: obj.tool, pos }] : [];
    return [{ kind: obj.kind === ObjectKind.DEAD_HERO ? ObjectKind.HERO : obj.kind, pos }];
  });
  const toolStock = Object.fromEntries(
    PUZZLE_TOOLS.map((tool) => [tool, Math.min(state.toolStock[tool] ?? 0, Settings.MAX_TOOL_STOCK)]),
  ) as Record<PuzzleTool, number>;
  return { title: '', author: '', description: '', rows: state.rows, cols: state.cols, objects, toolStock };
}

// Rows and columns swapped, the solution too. The foes move the same way along both axes, so the transposed
// solution solves the transposed puzzle in the same steps. For the presets, if the board orientation changes (P6).
export function transposePuzzle(puzzle: Puzzle): Puzzle {
  const { solution, ...rest } = puzzle;
  const transposed: Puzzle = {
    ...rest,
    rows: puzzle.cols,
    cols: puzzle.rows,
    objects: puzzle.objects.map((obj) => ({ ...obj, pos: transposePos(obj.pos) })),
    toolStock: { ...puzzle.toolStock },
  };
  if (solution) transposed.solution = solution.map(transposeAction);
  return transposed;
}

function transposeAction(action: Action): Action {
  switch (action.type) {
    case 'move':
    case 'walk':
      return { type: action.type, dir: { dr: action.dir.dc, dc: action.dir.dr } };
    case 'useTool':
      return action.tool === Tool.GUIDED_TELEPORT ? { ...action, target: transposePos(action.target) } : { ...action };
  }
}

function transposePos(pos: Pos): Pos {
  return { row: pos.col, col: pos.row };
}

export function isPuzzleTool(tool: string): tool is PuzzleTool {
  return (PUZZLE_TOOLS as readonly string[]).includes(tool);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
