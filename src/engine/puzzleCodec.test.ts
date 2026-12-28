import { describe, expect, it } from 'vitest';
import { PRESETS } from './presets';
import { type Puzzle } from './puzzle';
import { decodeActions, decodePuzzle, encodeActions, encodePuzzle, puzzleFromPayload } from './puzzleCodec';
import { Settings } from './settings';
import { parseBoard } from './textBoard';
import { ObjectKind, Tool, type Action, type ObjectSpec } from './types';

function puzzle(text: string, extra: Partial<Puzzle> = {}): Puzzle {
  return {
    title: 'Test',
    author: 'Me',
    description: 'Try this one first...',
    rows: Settings.BOARD_ROWS,
    cols: Settings.BOARD_COLS,
    objects: parseBoard(text).objects,
    toolStock: { [Tool.SMALL_BOMB]: 1, [Tool.BIG_BOMB]: 0, [Tool.GUIDED_TELEPORT]: Settings.MAX_TOOL_STOCK },
    ...extra,
  };
}

// The codec groups the objects by kind, so the order may change
function sorted(objects: ObjectSpec[]): ObjectSpec[] {
  const key = (obj: ObjectSpec) => `${obj.pos.row},${obj.pos.col}`;
  return [...objects].sort((a, b) => key(a).localeCompare(key(b)));
}

const BOARD = `
  H.F.#
  vbg.F
  .....
  ....F
`;

const ALL_ACTIONS: Action[] = [
  ...[-1, 0, 1].flatMap((dr) => [-1, 0, 1].map((dc): Action => ({ type: 'move', dir: { dr: dr as -1, dc: dc as -1 } }))),
  ...[-1, 0, 1].flatMap((dr) => [-1, 0, 1].map((dc): Action => ({ type: 'walk', dir: { dr: dr as -1, dc: dc as -1 } }))),
  { type: 'useTool', tool: Tool.SMALL_BOMB },
  { type: 'useTool', tool: Tool.BIG_BOMB },
  { type: 'useTool', tool: Tool.GUIDED_TELEPORT, target: { row: Settings.BOARD_ROWS - 1, col: Settings.BOARD_COLS - 1 } },
];

describe('actions', () => {
  it('take one char each (a guided teleport adds its target), laid out like the keypad', () => {
    expect(encodeActions(ALL_ACTIONS)).toBe('789456123QWEASDZXCVBGzv');
    expect(decodeActions('789456123QWEASDZXCVBGzv')).toEqual(ALL_ACTIONS);
  });

  it('only the puzzle tools', () => {
    expect(() => encodeActions([{ type: 'useTool', tool: Tool.TELEPORT }])).toThrow(`A puzzle cannot use a ${Tool.TELEPORT}`);
    expect(() => decodeActions('5T')).toThrow("Unknown action 'T'");
    expect(() => decodeActions('5Ga')).toThrow("Damaged position 'a'");
  });
});

describe('a puzzle code', () => {
  it('has the version and is safe for a URL', async () => {
    const code = await encodePuzzle(puzzle(BOARD, { solution: ALL_ACTIONS }));
    expect(code).toMatch(/^2\.[A-Za-z0-9_-]+$/);
  });

  it('gives back the same puzzle', async () => {
    const original = puzzle(BOARD, { title: 'Ñandú 🐦', description: 'Árbol, "comillas" y / barras', solution: ALL_ACTIONS });
    const decoded = await decodePuzzle(await encodePuzzle(original));
    expect({ ...decoded, objects: sorted(decoded.objects) }).toEqual({ ...original, objects: sorted(original.objects) });
  });

  it('may have no solution (a draft)', async () => {
    const decoded = await decodePuzzle(await encodePuzzle(puzzle(BOARD)));
    expect(decoded.solution).toBeUndefined();
    expect('solution' in decoded).toBe(false);
  });

  it('is only made of a valid puzzle', async () => {
    await expect(encodePuzzle(puzzle('H.#'))).rejects.toThrow('Invalid puzzle: A puzzle needs at least one foe');
  });

  it('gives back every preset', async () => {
    for (const { puzzle: preset } of PRESETS) {
      const decoded = await decodePuzzle(await encodePuzzle(preset));
      expect({ ...decoded, objects: sorted(decoded.objects) }).toEqual({ ...preset, objects: sorted(preset.objects) });
    }
  });

  it('fits a board full of foes', async () => {
    const objects: ObjectSpec[] = [];
    for (let row = 0; row < Settings.BOARD_ROWS; row++) {
      for (let col = 0; col < Settings.BOARD_COLS; col++) {
        objects.push({ kind: row + col === 0 ? ObjectKind.HERO : ObjectKind.FOE, pos: { row, col } });
      }
    }
    const decoded = await decodePuzzle(await encodePuzzle(puzzle('', { objects })));
    expect(sorted(decoded.objects)).toEqual(sorted(objects));
  });

  it('is rejected when damaged', async () => {
    const code = await encodePuzzle(puzzle(BOARD, { solution: ALL_ACTIONS }));
    await expect(decodePuzzle(code.slice(0, -2))).rejects.toThrow('Damaged puzzle code'); // cut
    await expect(decodePuzzle(code + 'AAAA')).rejects.toThrow('Damaged puzzle code'); // with extra bits
    await expect(decodePuzzle('2.@@@')).rejects.toThrow('Damaged puzzle code');
    await expect(decodePuzzle('2.')).rejects.toThrow('Damaged puzzle code');
    await expect(decodePuzzle('nodot')).rejects.toThrow('Damaged puzzle code');
  });

  it('is rejected if it has another version', async () => {
    const code = await encodePuzzle(puzzle(BOARD));
    await expect(decodePuzzle(code.replace('2.', '1.'))).rejects.toThrow("Unknown puzzle format version '1'");
    await expect(decodePuzzle(code.replace('2.', '3.'))).rejects.toThrow("Unknown puzzle format version '3'");
  });

  it('is rejected if the puzzle is not valid', async () => {
    // Handmade: only a hero, at 0,0
    await expect(decodePuzzle('2.6AD7gA')).rejects.toThrow('Invalid puzzle: A puzzle needs at least one foe');
  });
});

describe('puzzleFromPayload', () => {
  it('reads a handmade payload', () => {
    const read = puzzleFromPayload({ t: 'T', a: 'A', d: '', k: [0, 1, 2], o: { H: 'aa', F: 'ac' } });
    expect(read.objects).toEqual(parseBoard('H.F').objects);
    expect(read.toolStock).toEqual({ [Tool.SMALL_BOMB]: 0, [Tool.BIG_BOMB]: 1, [Tool.GUIDED_TELEPORT]: 2 });
  });

  it('rejects a payload with the wrong shape', () => {
    const valid = { t: 'T', a: 'A', d: '', k: [0, 0, 0], o: { H: 'aa' } };
    expect(() => puzzleFromPayload('text')).toThrow('Damaged puzzle code');
    expect(() => puzzleFromPayload({ ...valid, t: 1 })).toThrow('Damaged puzzle texts');
    expect(() => puzzleFromPayload({ ...valid, k: [0, 0] })).toThrow('Damaged puzzle tool stock');
    expect(() => puzzleFromPayload({ ...valid, o: { t: 'aa' } })).toThrow('Damaged puzzle objects');
    expect(() => puzzleFromPayload({ ...valid, o: { H: 'aab' } })).toThrow('Damaged puzzle objects');
    expect(() => puzzleFromPayload({ ...valid, s: 5 })).toThrow('Damaged puzzle solution');
  });
});
