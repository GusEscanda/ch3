// A random puzzle board from a seed. Used by generatePuzzle.ts and puzzleMetrics.ts. A development tool: it's not
// part of the game. Changing how it builds the board changes the puzzle every seed gives.
import { fillRandom, newPuzzle, placeObject, setTexts, setToolStock } from '../src/engine/editor';
import { PUZZLE_TOOLS, type Puzzle } from '../src/engine/puzzle';
import { Rng } from '../src/engine/random';
import { ObjectKind } from '../src/engine/types';

export type BoardParams = {
  foes: number;
  fires: number;
  stock: number[]; // in the order of PUZZLE_TOOLS: small bomb, big bomb, guided teleport
  floor: number[]; // tools on the floor, same order
};

// Only the seed and the board parameters matter
export function randomPuzzle(params: BoardParams, seed: number): Puzzle {
  const rng = new Rng(seed);
  let puzzle = newPuzzle();
  puzzle = placeObject(puzzle, { kind: ObjectKind.HERO }, { row: rng.int(puzzle.rows), col: rng.int(puzzle.cols) });
  puzzle = fillRandom(puzzle, { kind: ObjectKind.FOE }, params.foes, rng.int(2 ** 31));
  puzzle = fillRandom(puzzle, { kind: ObjectKind.FIRE }, params.fires, rng.int(2 ** 31));
  for (const [i, tool] of PUZZLE_TOOLS.entries()) {
    puzzle = fillRandom(puzzle, { kind: ObjectKind.TOOL, tool }, params.floor[i]!, rng.int(2 ** 31));
    puzzle = setToolStock(puzzle, tool, params.stock[i]!);
  }
  return setTexts(puzzle, { title: `Random ${seed}`, author: 'Generator', description: '' });
}
