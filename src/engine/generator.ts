// Puzzle generator: random boards, kept only if the search says they pass the filters. Used by the puzzle of the day
// (dailyPuzzle.ts) and by scripts/generatePuzzle.ts. Changing the filters or how a board is built changes the
// puzzle that every seed (and every day) gives.
import { setToolStock } from './editor';
import { PUZZLE_TOOLS, startPuzzle, verifySolution, type Puzzle } from './puzzle';
import { randomPuzzle, type BoardParams } from './randomBoard';
import type { Rng } from './random';
import { BudgetExceeded, countSolutions, shortestSolution } from './search';

export type GeneratorOptions = BoardParams & {
  minSteps: number; // the shortest solution must have at least this many steps
  maxSteps: number; // a board with no solution of at most this many steps is discarded
  maxSolutions: number; // most different optimal solutions
  budget: number; // most actions each search may try; past it, the board is discarded
};

export const GENERATOR_DEFAULTS: GeneratorOptions = {
  foes: 10,
  fires: 0,
  stock: [0, 0, 0],
  floor: [0, 0, 0],
  minSteps: 5,
  maxSteps: 12,
  maxSolutions: 20,
  budget: 2_000_000,
};

export type Rejection = 'no solution' | 'too short' | 'unneeded tool' | 'too many solutions' | 'over budget';

export type Candidate =
  | { ok: true; puzzle: Puzzle; solutions: number; widths: number[] } // the puzzle with its shortest solution
  | { ok: false; reason: Rejection; detail?: string };

// Whether a board passes the filters (the missing options take GENERATOR_DEFAULTS)
export function evaluateCandidate(puzzle: Puzzle, options: Partial<GeneratorOptions> = {}): Candidate {
  const { minSteps, maxSteps, maxSolutions, budget: maxNodes } = { ...GENERATOR_DEFAULTS, ...options };
  try {
    const { solution } = shortestSolution(startPuzzle(puzzle), maxSteps, { maxNodes });
    if (!solution) return { ok: false, reason: 'no solution' };
    const steps = solution.length;
    if (steps < minSteps) return { ok: false, reason: 'too short', detail: `${steps} steps` };

    // Every tool in the stock must be needed: with one less, no solution as short
    for (const tool of PUZZLE_TOOLS) {
      if (puzzle.toolStock[tool] === 0) continue;
      const fewer = setToolStock(puzzle, tool, puzzle.toolStock[tool] - 1);
      if (shortestSolution(startPuzzle(fewer), steps, { maxNodes }).solution) {
        return { ok: false, reason: 'unneeded tool', detail: tool };
      }
    }

    const { total, widths } = countSolutions(startPuzzle(puzzle), steps, maxNodes, maxSolutions);
    if (total > maxSolutions) return { ok: false, reason: 'too many solutions' };
    const solved = { ...puzzle, solution };
    const verification = verifySolution(solved, solution);
    if (!verification.ok) throw new Error(`The solution found doesn't verify: ${verification.reason}`);
    return { ok: true, puzzle: solved, solutions: total, widths };
  } catch (error) {
    if (error instanceof BudgetExceeded) return { ok: false, reason: 'over budget' };
    throw error;
  }
}

// The first board that passes the filters, each candidate from its own seed drawn from `rng`. Throws after
// `maxTries` candidates.
export function findPuzzle(rng: Rng, options: Partial<GeneratorOptions> = {}, maxTries = 10_000): Puzzle {
  const params = { ...GENERATOR_DEFAULTS, ...options };
  for (let tried = 0; tried < maxTries; tried++) {
    const candidate = evaluateCandidate(randomPuzzle(params, rng.int(2 ** 31)), params);
    if (candidate.ok) return candidate.puzzle;
  }
  throw new Error(`No puzzle passed the filters in ${maxTries} candidates`);
}
