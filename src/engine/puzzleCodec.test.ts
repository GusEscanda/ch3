import { describe, expect, it } from 'vitest';
import { Settings, Tool } from './constants';
import { PRESETS } from './presets';
import { type Puzzle } from './puzzle';
import { decodeActions, decodePuzzle, encodeActions, encodePuzzle, puzzleToPayload } from './puzzleCodec';
import { parseBoard } from './textBoard';
import { ObjectKind, type Action, type ObjectSpec } from './types';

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

// A version 1 code with any JSON inside, as the links were made before version 2, or a damaged or handmade one
async function codeOf(json: string, version = '1'): Promise<string> {
  const stream = new Blob([new TextEncoder().encode(json)]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  return `${version}.${btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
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

  it('gives back every preset, about half as long as in version 1', async () => {
    for (const preset of PRESETS) {
      const code = await encodePuzzle(preset);
      const decoded = await decodePuzzle(code);
      expect({ ...decoded, objects: sorted(decoded.objects) }).toEqual({ ...preset, objects: sorted(preset.objects) });
      expect(code.length).toBeLessThan((await codeOf(JSON.stringify(puzzleToPayload(preset)))).length * 0.55);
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
  });
});

describe('a version 1 code (the links from before)', () => {
  const VALID = '{"t":"T","a":"A","d":"","k":[0,1,2],"o":{"H":"aa","F":"ac"}}';

  it('still opens', async () => {
    const original = puzzle(BOARD, { title: 'Ñandú 🐦', solution: ALL_ACTIONS });
    const decoded = await decodePuzzle(await codeOf(JSON.stringify(puzzleToPayload(original))));
    expect({ ...decoded, objects: sorted(decoded.objects) }).toEqual({ ...original, objects: sorted(original.objects) });
  });

  it('reads a handmade code', async () => {
    const decoded = await decodePuzzle(await codeOf(VALID));
    expect(decoded.objects).toEqual(parseBoard('H.F').objects);
    expect(decoded.toolStock).toEqual({ [Tool.SMALL_BOMB]: 0, [Tool.BIG_BOMB]: 1, [Tool.GUIDED_TELEPORT]: 2 });
  });

  it('rejects other versions', async () => {
    await expect(decodePuzzle(await codeOf(VALID, '3'))).rejects.toThrow("Unknown puzzle format version '3'");
  });

  it('rejects a damaged code', async () => {
    const code = await codeOf(VALID);
    await expect(decodePuzzle(code.slice(0, -6))).rejects.toThrow('Damaged puzzle code');
    await expect(decodePuzzle('1.@@@')).rejects.toThrow('Damaged puzzle code');
    await expect(decodePuzzle('nodot')).rejects.toThrow('Damaged puzzle code');
    await expect(decodePuzzle(await codeOf('not json'))).rejects.toThrow('Damaged puzzle code');
  });

  it('rejects a payload with the wrong shape', async () => {
    const damaged = (json: string) => codeOf(json).then(decodePuzzle);
    await expect(damaged('"text"')).rejects.toThrow('Damaged puzzle code');
    await expect(damaged('{"t":1,"a":"A","d":"","k":[0,0,0],"o":{}}')).rejects.toThrow('Damaged puzzle texts');
    await expect(damaged('{"t":"T","a":"A","d":"","k":[0,0],"o":{}}')).rejects.toThrow('Damaged puzzle tool stock');
    await expect(damaged('{"t":"T","a":"A","d":"","k":[0,0,0],"o":{"t":"aa"}}')).rejects.toThrow('Damaged puzzle objects');
    await expect(damaged('{"t":"T","a":"A","d":"","k":[0,0,0],"o":{"H":"aab"}}')).rejects.toThrow('Damaged puzzle objects');
    await expect(damaged('{"t":"T","a":"A","d":"","k":[0,0,0],"o":{"H":"aa"},"s":5}')).rejects.toThrow('Damaged puzzle solution');
  });

  it('rejects an invalid puzzle', async () => {
    const code = await codeOf('{"t":"T","a":"A","d":"","k":[9,0,0],"o":{"H":"aa","F":"aa"}}');
    await expect(decodePuzzle(code)).rejects.toThrow(
      `Invalid puzzle: Two objects at 0,0; The stock of ${Tool.SMALL_BOMB} must be between 0 and ${Settings.MAX_TOOL_STOCK}, got 9`,
    );
    // Out by the columns: with 26 rows, every letter is a row of the board
    const outOfBoard = 'a' + String.fromCharCode(97 + Settings.BOARD_COLS);
    await expect(decodePuzzle(await codeOf(`{"t":"T","a":"A","d":"","k":[0,0,0],"o":{"H":"aa","F":"${outOfBoard}"}}`))).rejects.toThrow(
      `Invalid puzzle: Object out of the board at 0,${Settings.BOARD_COLS}`,
    );
  });
});
