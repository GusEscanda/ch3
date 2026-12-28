import { describe, expect, it } from 'vitest';
import { evaluateCandidate, findPuzzle } from './generator';
import { PRESETS } from './presets';
import { puzzleProblems, verifySolution } from './puzzle';
import { Rng } from './random';
import { randomPuzzle } from './randomBoard';
import { Settings } from './settings';
import { ObjectKind } from './types';

const easy = PRESETS.find((p) => p.id === 'Easy')!.puzzle; // shortest solution: 6 steps
const NO_TOOLS = { fires: 0, stock: [0, 0, 0], floor: [0, 0, 0] };

describe('randomPuzzle', () => {
  it('builds a valid board with the hero and the objects asked for', () => {
    const puzzle = randomPuzzle({ foes: 20, fires: 3, stock: [1, 0, 2], floor: [0, 1, 0] }, 42);
    expect(puzzleProblems(puzzle)).toEqual([]);
    expect([puzzle.rows, puzzle.cols]).toEqual([Settings.BOARD_ROWS, Settings.BOARD_COLS]);
    const count = (kind: string) => puzzle.objects.filter((obj) => obj.kind === kind).length;
    expect([count(ObjectKind.HERO), count(ObjectKind.FOE), count(ObjectKind.FIRE), count(ObjectKind.TOOL)]).toEqual([1, 20, 3, 1]);
    expect(Object.values(puzzle.toolStock)).toEqual([1, 0, 2]);
    expect(puzzle.title).toBe('Random 42');
  });

  it('gives the same board for the same seed, and another one for another seed', () => {
    const params = { foes: 20, ...NO_TOOLS };
    expect(randomPuzzle(params, 7)).toEqual(randomPuzzle(params, 7));
    expect(randomPuzzle(params, 8).objects).not.toEqual(randomPuzzle(params, 7).objects);
  });
});

describe('evaluateCandidate', () => {
  it('keeps a puzzle that passes the filters, with its shortest solution', () => {
    const candidate = evaluateCandidate(easy);
    expect(candidate.ok).toBe(true);
    if (!candidate.ok) return;
    expect(candidate.puzzle.solution).toHaveLength(6);
    expect(verifySolution(easy, candidate.puzzle.solution!).ok).toBe(true);
    expect(candidate.solutions).toBeGreaterThan(0);
  });

  it('says why it discards one', () => {
    expect(evaluateCandidate(easy, { minSteps: 7 })).toMatchObject({ ok: false, reason: 'too short' });
    expect(evaluateCandidate(easy, { maxSteps: 5 })).toMatchObject({ ok: false, reason: 'no solution' });
    expect(evaluateCandidate(easy, { maxSolutions: 0 })).toMatchObject({ ok: false, reason: 'too many solutions' });
    expect(evaluateCandidate(easy, { budget: 100 })).toMatchObject({ ok: false, reason: 'over budget' });
    expect(evaluateCandidate(easy, { minDeadEnds: 100 })).toMatchObject({ ok: false, reason: 'few dead ends' });
  });
});

describe('findPuzzle', () => {
  it('finds a puzzle that passes the filters, the same one for the same seed', () => {
    const options = { foes: 10, ...NO_TOOLS, minSteps: 4, maxSteps: 8 };
    const puzzle = findPuzzle(new Rng(1), options);
    expect(evaluateCandidate(puzzle, options).ok).toBe(true);
    expect(puzzle.solution!.length).toBeGreaterThanOrEqual(4);
    expect(findPuzzle(new Rng(1), options)).toEqual(puzzle);
  });

  it('gives up after maxTries candidates', () => {
    expect(() => findPuzzle(new Rng(1), { foes: 10, minSteps: 13, maxSteps: 12 }, 3)).toThrow('3 candidates');
  });
});
