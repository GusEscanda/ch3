import { describe, expect, it } from 'vitest';
import { Tool } from './constants';
import { PRESETS } from './presets';
import { puzzleProblems } from './puzzle';
import { ObjectKind } from './types';

describe('the presets', () => {
  it('are the 12 puzzles of chase/', () => {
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
    ]);
  });

  it('are valid puzzles, with no solution yet', () => {
    for (const preset of PRESETS) {
      expect(puzzleProblems(preset), preset.title).toEqual([]);
      expect(preset.solution, preset.title).toBeUndefined();
    }
  });

  it('keep the boards of chase/', () => {
    // Easy, as encoded in chase/: hero at ln, foes at gn ng pm po nr mu (a = 0)
    const easy = PRESETS[0]!;
    expect(easy.objects.find((obj) => obj.kind === ObjectKind.HERO)?.pos).toEqual({ row: 11, col: 13 });
    expect(easy.objects.filter((obj) => obj.kind === ObjectKind.FOE)).toHaveLength(6);
    // Gravity has a small bomb at ml and lm and a big bomb at np on the floor
    const gravity = PRESETS[4]!;
    expect(gravity.objects.filter((obj) => obj.kind === ObjectKind.TOOL)).toEqual([
      { kind: ObjectKind.TOOL, tool: Tool.SMALL_BOMB, pos: { row: 11, col: 12 } },
      { kind: ObjectKind.TOOL, tool: Tool.SMALL_BOMB, pos: { row: 12, col: 11 } },
      { kind: ObjectKind.TOOL, tool: Tool.BIG_BOMB, pos: { row: 13, col: 15 } },
    ]);
    expect(PRESETS[5]!.toolStock).toEqual({ [Tool.SMALL_BOMB]: 0, [Tool.BIG_BOMB]: 0, [Tool.GUIDED_TELEPORT]: 1 });
  });
});
