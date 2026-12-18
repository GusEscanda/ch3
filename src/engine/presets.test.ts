import { describe, expect, it } from 'vitest';
import { Tool } from './constants';
import { PRESETS } from './presets';
import { puzzleProblems, transposePuzzle, verifySolution, type Puzzle } from './puzzle';
import { ObjectKind } from './types';

describe('the presets', () => {
  it('are the 12 puzzles of chase/ and the generated ones', () => {
    expect(PRESETS.map((p) => p.title)).toEqual([
      'Easy',
      'Wait',
      'Lothlorien',
      'Tronador',
      'Gravity',
      'Snow',
      'Solve this one',
      'Mendieta',
      'Two ways',
      'El Renegau',
      'Taxi!!',
      'Walk',
      'The fort',
    ]);
  });

  it('are valid puzzles', () => {
    for (const preset of PRESETS) expect(puzzleProblems(preset), preset.title).toEqual([]);
  });

  it('are solved by their solutions, in the known steps', () => {
    const steps = Object.fromEntries(
      PRESETS.map((p) => {
        const verification = p.solution && verifySolution(p, p.solution);
        return [p.title, verification ? verification.ok && verification.steps : undefined];
      }),
    );
    expect(steps).toEqual({
      Easy: 6,
      Wait: 1,
      Lothlorien: 11,
      Tronador: 9,
      Gravity: 9,
      Snow: 3,
      'Solve this one': 5,
      Mendieta: 3,
      'Two ways': 6,
      'El Renegau': 5,
      'Taxi!!': 6,
      Walk: 1,
      'The fort': 10,
    });
  });

  it('keep the boards of chase/', () => {
    // chase/ drew them horizontal: transposed back to compare
    const asInChase = (puzzle: Puzzle) => (puzzle.rows > puzzle.cols ? transposePuzzle(puzzle) : puzzle);
    // Easy, as encoded in chase/: hero at ln, foes at gn ng pm po nr mu (a = 0)
    const easy = asInChase(PRESETS[0]!);
    expect(easy.objects.find((obj) => obj.kind === ObjectKind.HERO)?.pos).toEqual({ row: 11, col: 13 });
    expect(easy.objects.filter((obj) => obj.kind === ObjectKind.FOE)).toHaveLength(6);
    // Gravity has a small bomb at ml and lm and a big bomb at np on the floor
    const gravity = asInChase(PRESETS[4]!);
    expect(gravity.objects.filter((obj) => obj.kind === ObjectKind.TOOL)).toEqual([
      { kind: ObjectKind.TOOL, tool: Tool.SMALL_BOMB, pos: { row: 11, col: 12 } },
      { kind: ObjectKind.TOOL, tool: Tool.SMALL_BOMB, pos: { row: 12, col: 11 } },
      { kind: ObjectKind.TOOL, tool: Tool.BIG_BOMB, pos: { row: 13, col: 15 } },
    ]);
    expect(PRESETS[5]!.toolStock).toEqual({ [Tool.SMALL_BOMB]: 0, [Tool.BIG_BOMB]: 0, [Tool.GUIDED_TELEPORT]: 1 });
  });
});
