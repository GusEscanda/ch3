import { describe, expect, it } from 'vitest';
import { Tool } from './constants';
import { PRESETS } from './presets';
import { startPuzzle, verifySolution } from './puzzle';
import { BudgetExceeded, candidateActions, countSolutions, shortestSolution, stateKey } from './search';

const preset = (title: string) => PRESETS.find((p) => p.title === title)!;

describe('candidateActions', () => {
  it('without tools, moving and walking in the 9 directions', () => {
    expect(candidateActions(startPuzzle(preset('Easy')))).toHaveLength(18);
  });

  it('with a guided teleport, also every target not next to a foe nor on an object', () => {
    const actions = candidateActions(startPuzzle(preset('Snow')));
    const targets = actions.filter((a) => a.type === 'useTool' && a.tool === Tool.GUIDED_TELEPORT);
    expect(targets.length).toBeGreaterThan(0);
    expect(actions).toHaveLength(18 + targets.length);
  });
});

describe('stateKey', () => {
  it('is the same for the same board, whatever the order of the objects', () => {
    const state = startPuzzle(preset('Easy'));
    expect(stateKey({ ...state, objects: [...state.objects].reverse() })).toBe(stateKey(state));
  });
});

describe('shortestSolution', () => {
  it('finds the shortest solution of Easy (6 steps), and it solves the puzzle', () => {
    const { solution } = shortestSolution(startPuzzle(preset('Easy')), 8);
    expect(solution).toHaveLength(6);
    expect(verifySolution(preset('Easy'), solution!)).toMatchObject({ ok: true, steps: 6 });
  });

  it('finds nothing if the limit is shorter', () => {
    expect(shortestSolution(startPuzzle(preset('Easy')), 5).solution).toBeUndefined();
  });

  it('gives up past its budget', () => {
    expect(() => shortestSolution(startPuzzle(preset('Easy')), 8, { maxNodes: 100 })).toThrow(BudgetExceeded);
  });
});

describe('countSolutions', () => {
  it('counts the optimal solutions, and none shorter', () => {
    const start = startPuzzle(preset('Easy'));
    const { total, widths } = countSolutions(start, 6);
    expect(total).toBeGreaterThan(0);
    expect(widths).toHaveLength(6);
    expect(countSolutions(start, 5).total).toBe(0);
  });

  it('stops past the limit', () => {
    const start = startPuzzle(preset('Easy'));
    const { total } = countSolutions(start, 6);
    expect(countSolutions(start, 6, Infinity, total - 1)).toMatchObject({ total, widths: [] });
  });
});
