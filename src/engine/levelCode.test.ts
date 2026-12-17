import { describe, expect, it } from 'vitest';
import { Settings, Tool } from './constants';
import { newFreeGame, startLevel } from './freeMode';
import { decodeLevel, encodeLevel } from './levelCode';
import type { LevelStart } from './types';

const STOCK = {
  [Tool.TELEPORT]: Infinity,
  [Tool.SMALL_BOMB]: 3,
  [Tool.BIG_BOMB]: 1,
  [Tool.SAFE_TELEPORT]: 2,
  [Tool.GUIDED_TELEPORT]: 0,
};

describe('encodeLevel', () => {
  it('writes the level, the seed in base 36 and one digit per tool', () => {
    expect(encodeLevel({ level: 7, seed: 123456789, toolStock: STOCK })).toBe('7-21i3v9-3120');
  });

  it('writes a negative seed as an unsigned number, and a missing tool as 0', () => {
    expect(encodeLevel({ level: 1, seed: -1, toolStock: { [Tool.TELEPORT]: Infinity } })).toBe('1-1z141z3-0000');
  });
});

describe('decodeLevel', () => {
  it('gives back what was encoded, with the common teleport infinite', () => {
    for (const seed of [0, 1, 123456789, -1, -(2 ** 31), 2 ** 31 - 1]) {
      const start: LevelStart = { level: 42, seed, toolStock: STOCK };
      expect(decodeLevel(encodeLevel(start))).toEqual(start);
    }
  });

  it('accepts capitals and spaces around', () => {
    expect(decodeLevel(' 7-21I3V9-3120 ')).toEqual({ level: 7, seed: 123456789, toolStock: STOCK });
  });

  it('rejects what is not a valid code', () => {
    const invalid = [
      '',
      'abc',
      '0-1-0000', // level 0
      '07-1-0000',
      '10000-1-0000', // level too high
      '7--0000', // no seed
      '7-zzzzzzz-0000', // a seed of more than 32 bits
      '7-12345678-0000',
      '7-21_3v9-3120',
      '7-21i3v9-312', // a digit less
      '7-21i3v9-31200', // a digit more
      `7-1-${Settings.MAX_TOOL_STOCK + 1}000`, // more than the maximum stock
      '7-1-0000-1',
    ];
    for (const code of invalid) expect(() => decodeLevel(code), code).toThrow();
  });
});

describe('a level made again from its code', () => {
  it('is the same level of the game it came from', () => {
    const game = newFreeGame(2026);
    const again = startLevel(decodeLevel(encodeLevel(game.levelStart!)));
    expect(again).toEqual(game);
  });
});
