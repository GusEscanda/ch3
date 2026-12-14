import { describe, expect, it } from 'vitest';
import { DAILY, dailyKey, dailyPuzzle } from './dailyPuzzle';
import { puzzleProblems, verifySolution } from './puzzle';
import { ObjectKind } from './types';

// Days that take well under a second (most take a few seconds)
const FAST_DAY = new Date(2027, 1, 6);
const OTHER_FAST_DAY = new Date(2027, 1, 7);

describe('dailyKey', () => {
  it('is the local date', () => {
    expect(dailyKey(new Date(2027, 0, 5, 0, 1))).toBe('2027-01-05');
    expect(dailyKey(new Date(2027, 11, 31, 23, 59))).toBe('2027-12-31');
  });
});

describe('dailyPuzzle', () => {
  it('is a valid puzzle with its shortest solution, as the filters ask', async () => {
    const puzzle = await dailyPuzzle(FAST_DAY);
    expect(puzzleProblems(puzzle)).toEqual([]);
    expect(puzzle.title).toBe('Daily 2027-02-06');
    const foes = puzzle.objects.filter((obj) => obj.kind === ObjectKind.FOE).length;
    expect(foes).toBeGreaterThanOrEqual(DAILY.minFoes);
    expect(foes).toBeLessThanOrEqual(DAILY.maxFoes);
    expect(puzzle.objects.some((obj) => obj.kind === ObjectKind.TOOL)).toBe(false);
    expect(Object.values(puzzle.toolStock).every((n) => n === 0)).toBe(true);
    expect(puzzle.solution!.length).toBeGreaterThanOrEqual(DAILY.options.minSteps);
    expect(verifySolution(puzzle, puzzle.solution!).ok).toBe(true);
  });

  it('is the same all day long, and another one the next day', async () => {
    const morning = await dailyPuzzle(new Date(2027, 1, 6, 8, 0));
    expect(await dailyPuzzle(new Date(2027, 1, 6, 22, 30))).toEqual(morning);
    expect((await dailyPuzzle(OTHER_FAST_DAY)).objects).not.toEqual(morning.objects);
  });
});
