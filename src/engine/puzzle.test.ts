import { describe, expect, it } from 'vitest';
import { Settings, Tool, type ToolStock } from './constants';
import { applyAction, createGame } from './game';
import { puzzleFromState, puzzleProblems, startPuzzle, transposePuzzle, verifySolution, type Puzzle } from './puzzle';
import { boardToText, parseBoard } from './textBoard';
import { GameStatus, ObjectKind, type Action, type Direction, type ObjectSpec } from './types';

const NO_TOOLS = { [Tool.SMALL_BOMB]: 0, [Tool.BIG_BOMB]: 0, [Tool.GUIDED_TELEPORT]: 0 };

// The text is the top left corner of a full size board
function board(text: string): { rows: number; cols: number; objects: ObjectSpec[] } {
  return { rows: Settings.BOARD_ROWS, cols: Settings.BOARD_COLS, objects: parseBoard(text).objects };
}

function puzzle(text: string, toolStock: Partial<Puzzle['toolStock']> = {}): Puzzle {
  return { title: 'Test', author: 'Me', description: '', ...board(text), toolStock: { ...NO_TOOLS, ...toolStock } };
}

function game(text: string, toolStock: ToolStock) {
  return createGame({ ...board(text), toolStock, seed: 1 });
}

const move = (dr: Direction['dr'], dc: Direction['dc']): Action => ({ type: 'move', dir: { dr, dc } });
const STAY = move(0, 0);

// Staying still, both foes step into the cell between them and become a fire: solved in 1 step
const TWO_FOES = `
  .H.
  ...
  F.F
`;

describe('puzzleProblems', () => {
  it('accepts a valid puzzle', () => {
    expect(puzzleProblems(puzzle(TWO_FOES, { [Tool.SMALL_BOMB]: Settings.MAX_TOOL_STOCK }))).toEqual([]);
  });

  it('needs exactly one hero and some foe', () => {
    expect(puzzleProblems(puzzle('F.F'))).toEqual(['A puzzle needs exactly one hero, got 0']);
    expect(puzzleProblems(puzzle('HFH'))).toEqual(['A puzzle needs exactly one hero, got 2']);
    expect(puzzleProblems(puzzle('H.#'))).toEqual(['A puzzle needs at least one foe']);
  });

  it('has no dead hero and no random tools on the floor', () => {
    expect(puzzleProblems(puzzle('HFX'))).toEqual(['A dead hero at 0,2']);
    expect(puzzleProblems(puzzle('HFtsvbg'))).toEqual([`A ${Tool.TELEPORT} at 0,2`, `A ${Tool.SAFE_TELEPORT} at 0,3`]);
  });

  it('keeps the objects on the board, one per cell', () => {
    const p = puzzle('HF.');
    const out = { row: 0, col: Settings.BOARD_COLS };
    p.objects.push({ kind: ObjectKind.FOE, pos: out }, { kind: ObjectKind.FIRE, pos: { row: 0, col: 1 } });
    expect(puzzleProblems(p)).toEqual([`Object out of the board at 0,${out.col}`, 'Two objects at 0,1']);
  });

  it('is the size of the game board', () => {
    const { BOARD_ROWS, BOARD_COLS } = Settings;
    expect(puzzleProblems({ ...puzzle('HF'), cols: BOARD_COLS - 1 })).toEqual([
      `The board must be ${BOARD_ROWS}x${BOARD_COLS}, got ${BOARD_ROWS}x${BOARD_COLS - 1}`,
    ]);
  });

  it('has only the puzzle tools in the stock, between 0 and the max', () => {
    const p = puzzle('HF', { [Tool.SMALL_BOMB]: Settings.MAX_TOOL_STOCK + 1, [Tool.BIG_BOMB]: -1, [Tool.GUIDED_TELEPORT]: 1.5 });
    (p.toolStock as Record<string, number>)[Tool.TELEPORT] = 1;
    expect(puzzleProblems(p)).toEqual([
      `The stock of ${Tool.SMALL_BOMB} must be between 0 and ${Settings.MAX_TOOL_STOCK}, got ${Settings.MAX_TOOL_STOCK + 1}`,
      `The stock of ${Tool.BIG_BOMB} must be between 0 and ${Settings.MAX_TOOL_STOCK}, got -1`,
      `The stock of ${Tool.GUIDED_TELEPORT} must be between 0 and ${Settings.MAX_TOOL_STOCK}, got 1.5`,
      `A ${Tool.TELEPORT} in the stock`,
    ]);
  });
});

describe('startPuzzle', () => {
  it('starts a game with no randomness', () => {
    const p = puzzle(TWO_FOES, { [Tool.BIG_BOMB]: 2 });
    const state = startPuzzle(p);
    expect(state.rngState).toBeUndefined();
    expect(state.toolStock).toEqual(p.toolStock);
    expect(state.toolStock).not.toBe(p.toolStock);
    expect(state.objects.map(({ kind, pos }) => ({ kind, pos }))).toEqual(p.objects);
  });

  it('rejects an invalid puzzle', () => {
    expect(() => startPuzzle(puzzle('H.#'))).toThrow('Invalid puzzle: A puzzle needs at least one foe');
  });
});

describe('verifySolution', () => {
  it('accepts actions that clear the board; the steps are the number of actions', () => {
    expect(verifySolution(puzzle(TWO_FOES), [STAY])).toEqual({ ok: true, steps: 1 });
    expect(verifySolution(puzzle(TWO_FOES), [{ type: 'walk', dir: { dr: 0, dc: 0 } }])).toEqual({ ok: true, steps: 1 });
  });

  it('rejects a solution that leaves foes', () => {
    expect(verifySolution(puzzle(TWO_FOES), [])).toEqual({ ok: false, reason: 'Some foes are left' });
    expect(verifySolution(puzzle(TWO_FOES), [move(0, -1)])).toEqual({ ok: false, reason: 'Some foes are left' });
  });

  it('rejects a solution where the hero dies, even if no foes are left', () => {
    expect(verifySolution(puzzle(TWO_FOES), [move(1, 0)])).toEqual({ ok: false, reason: 'The hero dies' });
  });

  it('rejects actions that do nothing or come after the end', () => {
    const walkUp: Action = { type: 'walk', dir: { dr: -1, dc: 0 } }; // the hero is on the top edge
    expect(verifySolution(puzzle(TWO_FOES), [walkUp, STAY])).toEqual({ ok: false, reason: 'Action 1 does nothing' });
    expect(verifySolution(puzzle(TWO_FOES), [STAY, STAY])).toEqual({ ok: false, reason: 'Action 2 comes after the game is cleared' });
  });

  it('rejects actions the engine refuses', () => {
    const guided: Action = { type: 'useTool', tool: Tool.GUIDED_TELEPORT, target: { row: 0, col: Settings.BOARD_COLS } };
    expect(verifySolution(puzzle(TWO_FOES), [guided])).toEqual({ ok: false, reason: `Action 1: No ${Tool.GUIDED_TELEPORT} left` });
    expect(verifySolution(puzzle(TWO_FOES, { [Tool.GUIDED_TELEPORT]: 1 }), [guided])).toEqual({
      ok: false,
      reason: 'Action 1: Teleport target out of the board',
    });
    const teleport: Action = { type: 'useTool', tool: Tool.TELEPORT };
    const p = puzzle(TWO_FOES);
    (p.toolStock as Record<string, number>)[Tool.TELEPORT] = 1;
    expect(verifySolution(p, [teleport])).toEqual({ ok: false, reason: `Invalid puzzle: A ${Tool.TELEPORT} in the stock` });
  });
});

describe('puzzleFromState', () => {
  it('keeps the board and the stock, without random tools', () => {
    const state = game('HFtsvbg#', {
      [Tool.TELEPORT]: Infinity,
      [Tool.SAFE_TELEPORT]: 2,
      [Tool.SMALL_BOMB]: 3,
      [Tool.GUIDED_TELEPORT]: Infinity,
    });
    const p = puzzleFromState(state);
    expect(p.objects).toEqual(board('HF..vbg#').objects);
    expect(p.toolStock).toEqual({ [Tool.SMALL_BOMB]: 3, [Tool.BIG_BOMB]: 0, [Tool.GUIDED_TELEPORT]: Settings.MAX_TOOL_STOCK });
    expect(p.solution).toBeUndefined();
    expect(puzzleProblems(p)).toEqual([]);
  });

  it('turns a dead hero into the hero', () => {
    const { state } = applyAction(game('HF.F', {}), STAY);
    expect(state.status).toBe(GameStatus.LOST);
    const p = puzzleFromState(state);
    expect(p.objects.filter((obj) => obj.kind === ObjectKind.HERO)).toEqual([{ kind: ObjectKind.HERO, pos: { row: 0, col: 0 } }]);
  });
});

describe('transposePuzzle', () => {
  const ROUND_TRIP: Puzzle = {
    ...puzzle('H.vF\n.F#g', { [Tool.SMALL_BOMB]: 1 }),
    solution: [move(1, 0), { type: 'walk', dir: { dr: 0, dc: 1 } }, { type: 'useTool', tool: Tool.SMALL_BOMB }],
  };

  it('swaps rows and columns of the board, the objects and the solution', () => {
    const p: Puzzle = {
      ...ROUND_TRIP,
      solution: [move(1, -1), { type: 'walk', dir: { dr: 0, dc: 1 } }, { type: 'useTool', tool: Tool.GUIDED_TELEPORT, target: { row: 2, col: 5 } }],
    };
    const t = transposePuzzle(p);
    expect([t.rows, t.cols]).toEqual([Settings.BOARD_COLS, Settings.BOARD_ROWS]);
    expect(t.objects).toEqual(p.objects.map((obj) => ({ ...obj, pos: { row: obj.pos.col, col: obj.pos.row } })));
    expect(t.toolStock).toEqual(p.toolStock);
    expect(t.solution).toEqual([
      move(-1, 1),
      { type: 'walk', dir: { dr: 1, dc: 0 } },
      { type: 'useTool', tool: Tool.GUIDED_TELEPORT, target: { row: 5, col: 2 } },
    ]);
  });

  it('twice gives back the same puzzle, and never changes the original', () => {
    const copy = structuredClone(ROUND_TRIP);
    expect(transposePuzzle(transposePuzzle(ROUND_TRIP))).toEqual(ROUND_TRIP);
    expect(ROUND_TRIP).toEqual(copy);
  });

  it('the transposed actions play the same game, transposed', () => {
    const original = {
      ...parseBoard(`
        F......F
        ..H..v..
        F...#...
        .F....F.
        ...b...F
        F.....F.
      `),
      toolStock: { [Tool.SMALL_BOMB]: 1, [Tool.GUIDED_TELEPORT]: 1 },
    };
    const actions: Action[] = [
      move(1, 1),
      { type: 'walk', dir: { dr: 0, dc: 1 } },
      { type: 'useTool', tool: Tool.GUIDED_TELEPORT, target: { row: 5, col: 3 } },
      { type: 'useTool', tool: Tool.SMALL_BOMB },
      move(-1, 0),
      STAY,
      STAY,
    ];
    const p: Puzzle = { title: '', author: '', description: '', ...original, toolStock: { ...NO_TOOLS, ...original.toolStock }, solution: actions };
    const t = transposePuzzle(p);
    let a = createGame(p);
    let b = createGame(t);
    for (const [i, action] of actions.entries()) {
      if (a.status !== GameStatus.PLAYING) break;
      a = applyAction(a, action).state;
      b = applyAction(b, t.solution![i]!).state;
      expect(boardToText(b)).toBe(transposeText(boardToText(a)));
      expect([b.status, b.steps, b.score]).toEqual([a.status, a.steps, a.score]);
    }
    expect(a.steps).toBeGreaterThan(3); // the game went on long enough to mean something
  });
});

function transposeText(text: string): string {
  const lines = text.split('\n');
  return [...lines[0]!].map((_, col) => lines.map((line) => line[col]).join('')).join('\n');
}
