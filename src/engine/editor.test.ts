import { describe, expect, it } from 'vitest';
import {
  editCopy,
  fillRandom,
  newPuzzle,
  placeObject,
  recordSolution,
  removeObject,
  setTexts,
  setToolStock,
  type Brush,
} from './editor';
import { puzzleProblems, verifySolution, type Puzzle } from './puzzle';
import { PRESETS } from './presets';
import { Settings } from './settings';
import { boardToText, parseBoard } from './textBoard';
import { ObjectKind, Tool, type Action, type Direction } from './types';

const HERO: Brush = { kind: ObjectKind.HERO };
const FOE: Brush = { kind: ObjectKind.FOE };
const FIRE: Brush = { kind: ObjectKind.FIRE };
const SMALL_BOMB: Brush = { kind: ObjectKind.TOOL, tool: Tool.SMALL_BOMB };
const BIG_BOMB: Brush = { kind: ObjectKind.TOOL, tool: Tool.BIG_BOMB };

const move = (dr: Direction['dr'], dc: Direction['dc']): Action => ({ type: 'move', dir: { dr, dc } });
const STAY = move(0, 0);

// A new puzzle with the text in the top left corner of the board
function puzzle(text: string): Puzzle {
  return { ...newPuzzle(), title: 'Test', author: 'Me', objects: parseBoard(text).objects };
}

// The top left corner of the board, as text
function corner(puzzle: Puzzle, rows = 3, cols = 3): string {
  return boardToText({ rows, cols, objects: puzzle.objects.map((obj, id) => ({ ...obj, id })) });
}

// Staying still, both foes step into the cell between them and become a fire: solved in 1 step
const TWO_FOES = `
  .H.
  ...
  F.F
`;
// Also solved by moving left and then staying (2 steps)
const SOLVED = { ...puzzle(TWO_FOES), solution: [STAY] };

describe('newPuzzle', () => {
  it('is an empty board of the game size with no tools', () => {
    const empty = newPuzzle();
    expect(empty.rows).toBe(Settings.BOARD_ROWS);
    expect(empty.cols).toBe(Settings.BOARD_COLS);
    expect(empty.objects).toEqual([]);
    expect(empty.toolStock).toEqual({ [Tool.SMALL_BOMB]: 0, [Tool.BIG_BOMB]: 0, [Tool.GUIDED_TELEPORT]: 0 });
    expect(empty.solution).toBeUndefined();
    expect(puzzleProblems(empty)).toEqual(['A puzzle needs exactly one hero, got 0', 'A puzzle needs at least one foe']);
  });
});

describe('placeObject', () => {
  it('puts the object on an empty cell', () => {
    const edited = placeObject(puzzle(TWO_FOES), SMALL_BOMB, { row: 1, col: 1 });
    expect(corner(edited)).toBe('.H.\n.v.\nF.F');
  });

  it('replaces what was on the cell', () => {
    let edited = placeObject(puzzle(TWO_FOES), FIRE, { row: 2, col: 0 });
    edited = placeObject(edited, BIG_BOMB, { row: 2, col: 2 });
    expect(corner(edited)).toBe('.H.\n...\n#.b');
    expect(edited.objects).toHaveLength(3);
  });

  it('moves the hero: there is only one', () => {
    const edited = placeObject(puzzle(TWO_FOES), HERO, { row: 1, col: 1 });
    expect(corner(edited)).toBe('...\n.H.\nF.F');
    expect(corner(placeObject(edited, HERO, { row: 2, col: 0 }))).toBe('...\n...\nH.F');
  });

  it('drops the solution', () => {
    expect(placeObject(SOLVED, FOE, { row: 0, col: 0 }).solution).toBeUndefined();
  });

  it('returns the same puzzle, solution included, if the object was already there', () => {
    expect(placeObject(SOLVED, FOE, { row: 2, col: 0 })).toBe(SOLVED);
    expect(placeObject(SOLVED, HERO, { row: 0, col: 1 })).toBe(SOLVED);
    const withBomb = placeObject(SOLVED, SMALL_BOMB, { row: 1, col: 1 });
    expect(placeObject(withBomb, SMALL_BOMB, { row: 1, col: 1 })).toBe(withBomb);
    expect(corner(placeObject(withBomb, BIG_BOMB, { row: 1, col: 1 }))).toBe('.H.\n.b.\nF.F');
  });

  it("doesn't modify the puzzle it gets", () => {
    const original = puzzle(TWO_FOES);
    const copy = structuredClone(original);
    placeObject(original, HERO, { row: 1, col: 1 });
    placeObject(original, FIRE, { row: 2, col: 0 });
    expect(original).toEqual(copy);
  });

  it('rejects a dead hero, the random tools and a cell out of the board', () => {
    const p = puzzle(TWO_FOES);
    expect(() => placeObject(p, { kind: ObjectKind.DEAD_HERO }, { row: 1, col: 1 })).toThrow();
    expect(() => placeObject(p, { kind: ObjectKind.TOOL, tool: Tool.TELEPORT }, { row: 1, col: 1 })).toThrow();
    expect(() => placeObject(p, { kind: ObjectKind.TOOL, tool: Tool.SAFE_TELEPORT }, { row: 1, col: 1 })).toThrow();
    expect(() => placeObject(p, FOE, { row: Settings.BOARD_ROWS, col: 0 })).toThrow();
    expect(() => placeObject(p, FOE, { row: 0, col: -1 })).toThrow();
  });
});

describe('removeObject', () => {
  it('erases the object on the cell and drops the solution', () => {
    const edited = removeObject(SOLVED, { row: 2, col: 0 });
    expect(corner(edited)).toBe('.H.\n...\n..F');
    expect(edited.solution).toBeUndefined();
    expect(corner(removeObject(SOLVED, { row: 0, col: 1 }))).toBe('...\n...\nF.F');
  });

  it('returns the same puzzle on an empty cell', () => {
    expect(removeObject(SOLVED, { row: 1, col: 1 })).toBe(SOLVED);
  });

  it('rejects a cell out of the board', () => {
    expect(() => removeObject(SOLVED, { row: 0, col: Settings.BOARD_COLS })).toThrow();
  });
});

describe('fillRandom', () => {
  it('puts the objects on empty cells', () => {
    const original = puzzle(TWO_FOES);
    const filled = fillRandom(original, FOE, 100, 1);
    expect(filled.objects).toHaveLength(103);
    expect(filled.objects.slice(0, 3)).toEqual(original.objects);
    expect(filled.objects.slice(3).every((obj) => obj.kind === ObjectKind.FOE)).toBe(true);
    expect(puzzleProblems(filled)).toEqual([]);
  });

  it('is reproducible with the seed', () => {
    const p = puzzle(TWO_FOES);
    expect(fillRandom(p, FIRE, 20, 7)).toEqual(fillRandom(p, FIRE, 20, 7));
    expect(fillRandom(p, FIRE, 20, 7)).not.toEqual(fillRandom(p, FIRE, 20, 8));
  });

  it('puts as many as fit', () => {
    const cells = Settings.BOARD_ROWS * Settings.BOARD_COLS;
    const full = fillRandom(puzzle(TWO_FOES), SMALL_BOMB, cells, 1);
    expect(full.objects).toHaveLength(cells);
    expect(puzzleProblems(full)).toEqual([]);
    expect(fillRandom(full, FOE, 5, 1)).toBe(full);
  });

  it('drops the solution, unless it puts nothing', () => {
    expect(fillRandom(SOLVED, FOE, 1, 1).solution).toBeUndefined();
    expect(fillRandom(SOLVED, FOE, 0, 1)).toBe(SOLVED);
  });

  it('rejects the hero, an invalid brush and an invalid count', () => {
    const p = puzzle(TWO_FOES);
    expect(() => fillRandom(p, HERO, 1, 1)).toThrow();
    expect(() => fillRandom(p, { kind: ObjectKind.TOOL, tool: Tool.TELEPORT }, 1, 1)).toThrow();
    expect(() => fillRandom(p, FOE, -1, 1)).toThrow();
    expect(() => fillRandom(p, FOE, 1.5, 1)).toThrow();
  });
});

describe('setToolStock', () => {
  it('sets the stock of a tool and drops the solution', () => {
    const edited = setToolStock(SOLVED, Tool.BIG_BOMB, Settings.MAX_TOOL_STOCK);
    expect(edited.toolStock).toEqual({ [Tool.SMALL_BOMB]: 0, [Tool.BIG_BOMB]: 5, [Tool.GUIDED_TELEPORT]: 0 });
    expect(edited.solution).toBeUndefined();
    expect(SOLVED.toolStock[Tool.BIG_BOMB]).toBe(0);
  });

  it('returns the same puzzle if the stock was already that', () => {
    expect(setToolStock(SOLVED, Tool.SMALL_BOMB, 0)).toBe(SOLVED);
  });

  it('rejects a count out of range and the random tools', () => {
    expect(() => setToolStock(SOLVED, Tool.SMALL_BOMB, Settings.MAX_TOOL_STOCK + 1)).toThrow();
    expect(() => setToolStock(SOLVED, Tool.SMALL_BOMB, -1)).toThrow();
    expect(() => setToolStock(SOLVED, Tool.SMALL_BOMB, 0.5)).toThrow();
    // @ts-expect-error: not a puzzle tool
    expect(() => setToolStock(SOLVED, Tool.TELEPORT, 1)).toThrow();
  });
});

describe('setTexts', () => {
  it('changes only the given texts and keeps the solution', () => {
    const edited = setTexts(SOLVED, { title: 'Two foes', description: 'Wait' });
    expect(edited).toEqual({ ...SOLVED, title: 'Two foes', description: 'Wait' });
    expect(edited.author).toBe('Me');
    expect(edited.solution).toEqual([STAY]);
  });
});

describe('recordSolution', () => {
  // The foes meet after two steps staying still; moving left and back right also works, in three
  const draft = puzzle(`
    ..H..
    .....
    .....
    .....
    F...F
  `);
  const twoSteps = [STAY, STAY];
  const threeSteps = [move(0, -1), STAY, move(0, 1)];

  it('records a solution in a draft', () => {
    expect(verifySolution(draft, threeSteps)).toEqual({ ok: true, steps: 3 });
    expect(recordSolution(draft, threeSteps).solution).toEqual(threeSteps);
  });

  it('keeps the best one: a tie keeps the old one', () => {
    const recorded = recordSolution(draft, threeSteps);
    const better = recordSolution(recorded, twoSteps);
    expect(better.solution).toEqual(twoSteps);
    expect(recordSolution(better, threeSteps)).toBe(better);
    expect(recordSolution(better, [STAY, move(0, -1)])).toBe(better);
  });

  it("doesn't record what doesn't solve the puzzle", () => {
    expect(recordSolution(draft, [STAY])).toBe(draft);
    expect(recordSolution(draft, [])).toBe(draft);
    expect(recordSolution(newPuzzle(), [STAY])).toEqual(newPuzzle());
  });

  it("isn't changed by changing the actions afterwards", () => {
    const actions = [...twoSteps];
    const recorded = recordSolution(draft, actions);
    actions.pop();
    expect(recorded.solution).toEqual(twoSteps);
  });
});

describe('editCopy', () => {
  it('is a draft with no author, based on the original', () => {
    const original = { ...SOLVED, title: 'Two foes', description: 'Just wait' };
    const copy = editCopy(original);
    expect(copy).toEqual({
      ...puzzle(TWO_FOES),
      title: 'Two foes',
      author: '',
      description: 'Based on "Two foes" by Me\nJust wait',
    });
    expect(copy.solution).toBeUndefined();
    expect(original.solution).toEqual([STAY]);
  });

  it('works with no description or author', () => {
    expect(editCopy({ ...SOLVED, description: '' }).description).toBe('Based on "Test" by Me');
    expect(editCopy({ ...SOLVED, author: '' }).description).toBe('Based on "Test"');
  });

  it('shares nothing with the original', () => {
    const preset = PRESETS[0]!.puzzle;
    const copy = editCopy(preset);
    expect(copy.objects).toEqual(preset.objects);
    expect(copy.objects).not.toBe(preset.objects);
    expect(copy.objects[0]!.pos).not.toBe(preset.objects[0]!.pos);
    expect(copy.toolStock).not.toBe(preset.toolStock);
  });
});
