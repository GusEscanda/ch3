// Generated puzzles rated by playing them, to check which metrics tell the good ones apart (see puzzleMetrics.ts
// and docs/plan.md, step 5). Each one is rebuilt from its seed and board parameters (see randomBoard.ts).
// RATED_PUZZLES rating: 3 very good, 2 liked but easy, 1 didn't like.
// DIFFICULTY_RATED and DAILY_RATED rating: 3 hard, 2 so-so, 1 easy (in practice Gustavo rated those by difficulty).
import type { BoardParams } from '../src/engine/randomBoard';

export type RatedPuzzle = { seed: number; board: BoardParams; steps: number; rating: 0 | 1 | 2 | 3; note: string }; // 0 = not rated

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

function difficulty(seed: number, steps: number, rating: 1 | 2 | 3, note = '', foes = 20): RatedPuzzle {
  return rated(seed, foes, NO_TOOLS, steps, rating, note);
}

// Played by Gustavo, 2026-12-11 to 2026-12-18: 48 puzzles of 20 foes with no tools (--min-steps 10, at most 20
// optimal solutions), from --seed 912000000 (the ones the blind test didn't use) and --seed 913000000 --count 24,
// and the 12 of the second blind test.
// Rated by difficulty, so they're kept apart from RATED_PUZZLES.
export const DIFFICULTY_RATED: RatedPuzzle[] = [
  difficulty(913001079, 12, 3, 'took a long time to solve'),
  difficulty(913000693, 11, 1, 'too easy, almost any sensible play solves it'),
  difficulty(912000827, 10, 3, "couldn't solve it"),
  difficulty(912000378, 10, 2),
  difficulty(913000979, 10, 2, 'not that easy, but not as good as the 3s'),
  difficulty(913000763, 10, 3, "couldn't solve it"),
  difficulty(912000726, 12, 1, 'too easy, you see what to do from the start'),
  difficulty(913000525, 10, 3),
  difficulty(913000183, 10, 1, 'very easy'),
  difficulty(913000023, 10, 1, 'very easy'),
  difficulty(913000977, 11, 1),
  difficulty(913000521, 10, 1),
  difficulty(913001124, 12, 1),
  difficulty(913000191, 11, 3),
  difficulty(912000098, 11, 3),
  difficulty(913000383, 10, 3, "couldn't solve it"),
  difficulty(913001027, 11, 1),
  difficulty(912000677, 11, 2),
  difficulty(913000518, 10, 3, "couldn't solve it"),
  difficulty(913001132, 10, 3, 'not that hard but liked it, between 3 and 2'),
  difficulty(913000124, 11, 3),
  difficulty(912000262, 10, 1),
  difficulty(913001103, 11, 2),
  difficulty(912000414, 10, 1),
  difficulty(913000215, 11, 3),
  difficulty(912000215, 12, 2, 'not that easy, but easier than the 3s'),
  difficulty(913000374, 11, 1),
  difficulty(912000851, 11, 3),
  difficulty(913001080, 11, 2, 'the only one really "liked it but easy"'),
  difficulty(913000230, 11, 2, 'very easy, but liked it anyway'),
  difficulty(913000754, 10, 1),
  difficulty(912000310, 12, 1),
  difficulty(912000306, 11, 3),
  difficulty(913000737, 10, 2, 'easy, found 3 different solutions quickly, but fun'),
  difficulty(912000815, 10, 2),
  difficulty(913000403, 11, 2),
  // Blind test of the combined measures (2026-12-18), from --seed 914000000 --count 30
  difficulty(914000103, 10, 1),
  difficulty(914000358, 12, 2),
  difficulty(914000598, 11, 3),
  difficulty(914000167, 10, 2),
  difficulty(914000072, 10, 1),
  difficulty(914000051, 12, 2),
  difficulty(914000485, 12, 3),
  difficulty(914000692, 11, 2),
  difficulty(914000100, 10, 1),
  difficulty(914000923, 10, 2),
  difficulty(914000147, 11, 1),
  difficulty(914000360, 10, 2),
];

// Played by Gustavo, 2026-12-18: 24 puzzles of 50 to 60 foes with no tools, as the daily puzzle (--min-steps 10), from
// --seed 9160FF000 (FF = foes). Rated by difficulty against each other, not against the ones of 20 foes; some of the
// 3s are there because he liked them (see the notes).
export const DAILY_RATED: RatedPuzzle[] = [
  difficulty(916050060, 11, 2, '', 50),
  difficulty(916057145, 12, 3, "couldn't solve it", 57),
  difficulty(916056009, 12, 2, '', 56),
  difficulty(916056029, 10, 1, '', 56),
  difficulty(916060012, 10, 1, '', 60),
  difficulty(916055039, 10, 1, '', 55),
  difficulty(916059231, 10, 3, '', 59),
  difficulty(916054040, 10, 2, '', 54),
  difficulty(916052094, 10, 3, 'not that hard (few possible ways from the start), but very nice: you build a fort and wait for them. Now a preset, The fort', 52),
  difficulty(916050008, 10, 3, 'not hard, but counterintuitive: two foes could die early, but it pays to let them follow you and kill them later', 50),
  difficulty(916053087, 12, 1, '', 53),
  difficulty(916055169, 10, 1, '', 55),
  difficulty(916052211, 11, 1, '', 52),
  difficulty(916054033, 12, 2, 'not that hard, but liked it', 54),
  difficulty(916051300, 11, 1, 'easier than 916054033, but liked it', 51),
  difficulty(916053126, 10, 2, '', 53),
  difficulty(916058251, 11, 3, '', 58),
  difficulty(916057183, 11, 2, '', 57),
  difficulty(916051516, 11, 2, '', 51),
  difficulty(916057172, 11, 1, '', 57),
  difficulty(916053069, 12, 1, '', 53),
  difficulty(916060301, 10, 2, 'easy but nice', 60),
  difficulty(916058024, 10, 1, '', 58),
  difficulty(916059277, 10, 1, 'easy but nice', 59),
];
