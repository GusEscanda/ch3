import { describe, expect, it } from 'vitest';
import { CAMPAIGN, nextHint, openPresets } from './campaign';
import { newPuzzle } from './editor';
import { PRESETS, type Guide } from './presets';
import { verifySolution, type Puzzle } from './puzzle';
import { Settings } from './settings';
import { parseBoard } from './textBoard';
import { Tool, type Action } from './types';

const ids = CAMPAIGN.map(({ id }) => id);
const N = Settings.CAMPAIGN_OPEN_PUZZLES;

describe('the campaign', () => {
  it('has every preset once', () => {
    expect([...ids].sort()).toEqual(PRESETS.map(({ id }) => id).sort());
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('openPresets', () => {
  const open = (...solved: string[]) => [...openPresets(new Set(solved))].sort();
  const sorted = (...list: string[]) => [...list].sort();

  it('opens the first ones when none is solved', () => {
    expect(open()).toEqual(sorted(...ids.slice(0, N)));
  });

  it('opens the solved ones and the first unsolved ones', () => {
    expect(open(ids[1]!)).toEqual(sorted(...ids.slice(0, N + 1)));
    // One far ahead, solved before the order changed, stays open and doesn't take the place of another
    expect(open(ids.at(-1)!)).toEqual(sorted(...ids.slice(0, N), ids.at(-1)!));
  });

  it('opens them all in the end', () => {
    expect(open(...ids.slice(0, -1))).toEqual(sorted(...ids));
    expect(open(...ids)).toEqual(sorted(...ids));
  });

  it('ignores an id that is not in the campaign', () => {
    expect(open('Gone')).toEqual(open());
  });
});

describe('nextHint', () => {
  const RIGHT: Action = { type: 'move', dir: { dr: 0, dc: 1 } };
  const LEFT: Action = { type: 'move', dir: { dr: 0, dc: -1 } };
  const STAY: Action = { type: 'move', dir: { dr: 0, dc: 0 } };
  const WAIT: Action = { type: 'walk', dir: { dr: 0, dc: 0 } };
  const TELEPORT: Action = { type: 'useTool', tool: Tool.GUIDED_TELEPORT, target: { row: 0, col: 3 } };
  const BOMB: Action = { type: 'useTool', tool: Tool.SMALL_BOMB };
  const text = { en: 'Come here', es: 'Ven aquí' };

  function puzzle(board: string, solution: Action[], stock = {}): Puzzle {
    const base = newPuzzle();
    const made = { ...base, objects: parseBoard(board).objects, toolStock: { ...base.toolStock, ...stock }, solution };
    expect(verifySolution(made, solution)).toMatchObject({ ok: true });
    return made;
  }

  const FAR = puzzle('...H...\n.......\n.......\n.......\n.......\n.......\n.......\nF.....F', [RIGHT, LEFT, WAIT]);
  const ALL: Guide = { 1: { text }, 2: {}, 3: {} };

  it('gives the next play of the solution, with its text if it has one', () => {
    expect(nextHint(FAR, ALL, [])).toEqual({ action: RIGHT, text });
    expect(nextHint(FAR, ALL, [RIGHT])).toEqual({ action: LEFT });
    expect(nextHint(FAR, ALL, [RIGHT, LEFT])).toEqual({ action: WAIT });
  });

  it('gives only the steps of the guide', () => {
    expect(nextHint(FAR, { 2: {} }, [])).toBeUndefined();
    expect(nextHint(FAR, { 2: {} }, [RIGHT])).toEqual({ action: LEFT });
    expect(nextHint(FAR, undefined, [])).toBeUndefined();
  });

  it('gives nothing off the way of the solution, and comes back when the play is undone', () => {
    expect(nextHint(FAR, ALL, [LEFT])).toBeUndefined();
    expect(nextHint(FAR, ALL, [])).toEqual({ action: RIGHT, text });
  });

  it('gives nothing once the puzzle is solved', () => {
    expect(nextHint(FAR, ALL, [RIGHT, LEFT, WAIT])).toBeUndefined();
  });

  it('also gives the tools, the guided teleport with its cell', () => {
    const tools = puzzle('H....\n.....\n.....\n.F...', [TELEPORT, STAY, BOMB], { [Tool.GUIDED_TELEPORT]: 1, [Tool.SMALL_BOMB]: 1 });
    expect(nextHint(tools, ALL, [])).toEqual({ action: TELEPORT, text });
    expect(nextHint(tools, ALL, [TELEPORT, STAY])).toEqual({ action: BOMB });
  });
});
