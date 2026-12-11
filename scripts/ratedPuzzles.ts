// Generated puzzles rated by playing them, to check which metrics tell the good ones apart (see puzzleMetrics.ts
// and docs/plan.md, step 5). Each one is rebuilt from its seed and board parameters (see randomBoard.ts).
// rating: 3 very good, 2 liked but easy, 1 didn't like
import type { BoardParams } from './randomBoard';

export type RatedPuzzle = { seed: number; board: BoardParams; steps: number; rating: 1 | 2 | 3; note: string };

const NO_TOOLS = [0, 0, 0];
const SMALL_BOMB = [1, 0, 0];

function rated(seed: number, foes: number, stock: number[], steps: number, rating: 1 | 2 | 3, note: string): RatedPuzzle {
  return { seed, board: { foes, fires: 0, stock, floor: NO_TOOLS }, steps, rating, note };
}

// Played by Gustavo, 2026-12-10 and 2026-12-11
export const RATED_PUZZLES: RatedPuzzle[] = [
  rated(663338267, 12, SMALL_BOMB, 7, 3, "couldn't solve it"),
  rated(663338272, 12, SMALL_BOMB, 10, 3, 'solved it, but it was hard'),
  rated(663338261, 12, SMALL_BOMB, 5, 1, 'shortening it to the optimal steps is no challenge'),
  rated(663338262, 12, SMALL_BOMB, 5, 1, 'shortening it to the optimal steps is no challenge'),
  rated(663338268, 12, SMALL_BOMB, 6, 1, 'shortening it to the optimal steps is no challenge'),
  rated(721312657, 60, NO_TOOLS, 12, 3, 'hard to find the solution again'),
  rated(721312709, 60, NO_TOOLS, 10, 3, "solved it easily once, couldn't repeat it"),
  rated(721312714, 60, NO_TOOLS, 12, 3, 'needs wit and planning'),
  rated(721312797, 60, NO_TOOLS, 11, 3, "couldn't solve it again"),
  rated(721312931, 60, NO_TOOLS, 10, 3, 'few moves at the start, then it gets interesting'),
  rated(755796290, 20, NO_TOOLS, 12, 3, 'spare a foe so it hits another one later'),
  rated(755796355, 20, NO_TOOLS, 10, 2, 'solved it in 15 steps almost effortlessly'),
  rated(755796374, 20, NO_TOOLS, 10, 2, 'relatively easy'),
  rated(755796570, 20, NO_TOOLS, 11, 2, 'easy'),
  rated(755796596, 20, NO_TOOLS, 11, 2, 'easy, but not unpleasant'),
  // Blind test of the late traps (2026-12-11): played without knowing which had few or many
  rated(912000819, 20, NO_TOOLS, 10, 2, 'blind A: easy but fine'),
  rated(912000647, 20, NO_TOOLS, 11, 3, 'blind B: spare a foe now to use it later'),
  rated(912000228, 20, NO_TOOLS, 12, 2, 'blind C: easy but not boring'),
  rated(912000520, 20, NO_TOOLS, 11, 2, 'blind D: very easy, almost every step is obvious'),
  rated(912000047, 20, NO_TOOLS, 10, 3, "blind E: solved it almost by chance, couldn't repeat it"),
  rated(912000223, 20, NO_TOOLS, 10, 2, 'blind F: fine, needed some wit at the end'),
  rated(912000571, 20, NO_TOOLS, 10, 3, "blind G: couldn't solve it"),
  rated(912000681, 20, NO_TOOLS, 10, 2, 'blind H: very easy, you see what to do at once'),
  rated(5098, 6, NO_TOOLS, 10, 1, 'long only because you must step one by one'),
  rated(5196, 6, NO_TOOLS, 10, 1, 'long only because you must step one by one'),
  rated(5078, 8, NO_TOOLS, 12, 1, 'long only because you must step one by one'),
  rated(5161, 8, NO_TOOLS, 11, 1, 'long only because you must step one by one'),
  rated(5194, 8, NO_TOOLS, 12, 1, 'long only because you must step one by one'),
];
