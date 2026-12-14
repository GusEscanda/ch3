// A random puzzle board from a seed. Used by the generator (generator.ts) and by scripts/puzzleMetrics.ts. Changing
// how it builds the board changes the puzzle every seed gives.
import { fillRandom, newPuzzle, placeObject, setTexts, setToolStock } from './editor';
import { PUZZLE_TOOLS, transposePuzzle, type Puzzle } from './puzzle';
import { Rng } from './random';
import { ObjectKind } from './types';

export type BoardParams = {
  foes: number;
  fires: number;
  stock: number[]; // in the order of PUZZLE_TOOLS: small bomb, big bomb, guided teleport
  floor: number[]; // tools on the floor, same order
};

// Only the seed and the board parameters matter. The board is built horizontal (as before the board turned
// vertical, P6) and then transposed if the board is vertical, so every seed keeps its puzzle (scripts/ratedPuzzles.ts).
export function randomPuzzle(params: BoardParams, seed: number): Puzzle {
  const rng = new Rng(seed);
  const board = newPuzzle();
  const vertical = board.rows > board.cols;
  let puzzle = vertical ? { ...board, rows: board.cols, cols: board.rows } : board;
  puzzle = placeObject(puzzle, { kind: ObjectKind.HERO }, { row: rng.int(puzzle.rows), col: rng.int(puzzle.cols) });
  puzzle = fillRandom(puzzle, { kind: ObjectKind.FOE }, params.foes, rng.int(2 ** 31));
  puzzle = fillRandom(puzzle, { kind: ObjectKind.FIRE }, params.fires, rng.int(2 ** 31));
  for (const [i, tool] of PUZZLE_TOOLS.entries()) {
    puzzle = fillRandom(puzzle, { kind: ObjectKind.TOOL, tool }, params.floor[i]!, rng.int(2 ** 31));
    puzzle = setToolStock(puzzle, tool, params.stock[i]!);
  }
  puzzle = setTexts(puzzle, { title: `Random ${seed}`, author: 'Generator', description: '' });
  return vertical ? transposePuzzle(puzzle) : puzzle;
}
