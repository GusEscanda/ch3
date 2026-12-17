import { describe, expect, it } from 'vitest';
import { Settings, Tool } from './constants';
import { applyAction, boardSafety, createGame } from './game';
import { foeCount, newFreeGame, nextLevel, startLevel } from './freeMode';
import { parseBoard } from './textBoard';
import { GameStatus, ObjectKind, type GameState } from './types';

function count(state: GameState, kind: string): number {
  return state.objects.filter((obj) => obj.kind === kind).length;
}

// A free mode game whose board is cleared in one turn, with tools left on the floor
function clearedLevel(level: number): GameState {
  const start = createGame({
    ...parseBoard(`
      F.F.v
      ....g
      .H..v
    `),
    toolStock: { [Tool.TELEPORT]: Infinity, [Tool.SMALL_BOMB]: Settings.MAX_TOOL_STOCK },
    score: 40,
    seed: 123,
  });
  const { state } = applyAction({ ...start, level }, { type: 'move', dir: { dr: 0, dc: 0 } });
  expect(state.status).toBe(GameStatus.CLEARED);
  return state;
}

describe('foeCount', () => {
  it('grows 5 foes per level, up to 250', () => {
    expect(foeCount(1)).toBe(5);
    expect(foeCount(2)).toBe(10);
    expect(foeCount(50)).toBe(250);
    expect(foeCount(60)).toBe(250);
  });
});

describe('newFreeGame', () => {
  it('starts at level 1 with the initial stock and no score', () => {
    const state = newFreeGame(1);
    expect(state.level).toBe(1);
    expect([state.rows, state.cols]).toEqual([Settings.BOARD_ROWS, Settings.BOARD_COLS]);
    expect(count(state, ObjectKind.HERO)).toBe(1);
    expect(count(state, ObjectKind.FOE)).toBe(foeCount(1));
    expect(state.toolStock).toEqual(Settings.INIT_TOOL_STOCK);
    expect(state.score).toBe(0);
    expect(state.status).toBe(GameStatus.PLAYING);
    expect(state.rngState).toBeDefined();
  });

  it('is reproducible from the seed', () => {
    expect(newFreeGame(7)).toEqual(newFreeGame(7));
    expect(newFreeGame(7)).not.toEqual(newFreeGame(8));
  });

  it('drops only bombs, safe and guided teleports on the floor, at least one of a kind ~16% of the times', () => {
    const levels = 2000;
    const withSmallBomb = Array.from({ length: levels }, (_, seed) => newFreeGame(seed)).filter((state) => {
      const tools = state.objects.flatMap((obj) => (obj.kind === ObjectKind.TOOL ? [obj.tool] : []));
      expect(tools).not.toContain(Tool.TELEPORT);
      return tools.includes(Tool.SMALL_BOMB);
    }).length;
    expect(withSmallBomb / levels).toBeGreaterThan(0.12);
    expect(withSmallBomb / levels).toBeLessThan(0.2);
  });
});

describe('nextLevel', () => {
  it('collects the tools left on the floor and keeps the stock and the score', () => {
    const cleared = clearedLevel(3);
    const { state, events } = nextLevel(cleared);
    expect(state.level).toBe(4);
    expect(count(state, ObjectKind.FOE)).toBe(foeCount(4));
    expect(state.score).toBe(cleared.score);
    expect(state.status).toBe(GameStatus.PLAYING);
    expect(events.map((e) => e.type === 'toolPicked' && e.tool)).toEqual([
      Tool.SMALL_BOMB,
      Tool.GUIDED_TELEPORT,
      Tool.SMALL_BOMB,
    ]);
    // the small bombs were already at the maximum
    expect(state.toolStock).toEqual({
      [Tool.TELEPORT]: Infinity,
      [Tool.SMALL_BOMB]: Settings.MAX_TOOL_STOCK,
      [Tool.GUIDED_TELEPORT]: 1,
    });
  });

  it('only works once the board is cleared, in free mode', () => {
    expect(() => nextLevel(newFreeGame(1))).toThrow();
    expect(() => nextLevel({ ...clearedLevel(1), level: undefined })).toThrow();
  });
});

describe('startLevel', () => {
  it('makes the first level of a game again', () => {
    const game = newFreeGame(9);
    expect(game.levelStart).toEqual({ level: 1, seed: 9, toolStock: Settings.INIT_TOOL_STOCK });
    expect(startLevel(game.levelStart!)).toEqual(game);
  });

  it('makes a later level again, with the stock it started with, from 0 points', () => {
    const cleared = clearedLevel(3);
    const { state } = nextLevel(cleared);
    expect(state.levelStart).toEqual({ level: 4, seed: cleared.rngState, toolStock: state.toolStock });
    expect(startLevel(state.levelStart!)).toEqual({ ...state, score: 0 });
  });

  it('gives the same random teleports, if the same moves are played', () => {
    const { state } = nextLevel(clearedLevel(3));
    const teleport = { type: 'useTool', tool: Tool.TELEPORT } as const;
    const original = applyAction(state, teleport).state;
    const again = applyAction(startLevel(state.levelStart!), teleport).state;
    expect(again.objects).toEqual(original.objects);
    expect(again.rngState).toBe(original.rngState);
  });

  it('only makes a level from 1 on', () => {
    const toolStock = Settings.INIT_TOOL_STOCK;
    expect(() => startLevel({ level: 0, seed: 1, toolStock })).toThrow();
    expect(() => startLevel({ level: 1.5, seed: 1, toolStock })).toThrow();
  });
});

describe('boardSafety', () => {
  it('is the proportion of empty cells (but the hero) with no foes around', () => {
    // empty cells: 3; the one next to the foe isn't safe
    expect(boardSafety(createGame({ ...parseBoard('H...F'), toolStock: {} }))).toBeCloseTo(2 / 3);
    expect(boardSafety(createGame({ ...parseBoard('H.F'), toolStock: {} }))).toBe(0);
    expect(boardSafety(createGame({ ...parseBoard('HF'), toolStock: {} }))).toBe(0);
  });
});
