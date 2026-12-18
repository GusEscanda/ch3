import { describe, expect, it } from 'vitest';
import { Tool, type ToolStock } from './constants';
import { applyAction, createGame } from './game';
import { boardToText, parseBoard } from './textBoard';
import { GameStatus, ObjectKind, type BombTool, type GameState, type Pos, type RandomTeleportTool } from './types';

function game(text: string, toolStock: ToolStock, seed?: number): GameState {
  return createGame({ ...parseBoard(text), toolStock, seed });
}

function use(state: GameState, tool: BombTool | RandomTeleportTool) {
  return applyAction(state, { type: 'useTool', tool });
}

function board(text: string): string {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .join('\n');
}

const AROUND = `
  FvF...
  #HF...
  ......
  .....F
`;

describe('bombs', () => {
  it('destroy foes and tools in the 8 cells around the hero, but not fire; then the foes step', () => {
    const { state, turns } = use(game(AROUND, { [Tool.SMALL_BOMB]: 2 }), Tool.SMALL_BOMB);
    expect(boardToText(state)).toBe(
      board(`
        ......
        #H....
        ....F.
        ......
      `),
    );
    expect(state.score).toBe(3);
    expect(state.toolStock[Tool.SMALL_BOMB]).toBe(1);
    expect(state.steps).toBe(1);
    const events = turns[0]!;
    expect(events[0]).toEqual({ type: 'bombExploded', tool: Tool.SMALL_BOMB, pos: { row: 1, col: 1 } });
    expect(events.filter((e) => e.type === 'foeDied').every((e) => e.cause === Tool.SMALL_BOMB)).toBe(true);
    expect(events).toContainEqual({ type: 'toolDestroyed', id: 2, pos: { row: 0, col: 1 }, tool: Tool.SMALL_BOMB });
  });

  it('a big one leaves a fire where each foe was', () => {
    const { state } = use(game(AROUND, { [Tool.BIG_BOMB]: 1 }), Tool.BIG_BOMB);
    expect(boardToText(state)).toBe(
      board(`
        #.#...
        #H#...
        ....F.
        ......
      `),
    );
    expect(state.toolStock[Tool.BIG_BOMB]).toBe(0);
  });

  it('work on the edge of the board', () => {
    const { state } = use(game('HF.\nF..\n..F', { [Tool.SMALL_BOMB]: 1 }), Tool.SMALL_BOMB);
    expect(boardToText(state)).toBe('H..\n.F.\n...');
  });
});

describe('the tool stock', () => {
  it('must have the tool', () => {
    expect(() => use(game('H.F', { [Tool.SMALL_BOMB]: 0 }), Tool.SMALL_BOMB)).toThrow();
    expect(() => use(game('H.F', {}), Tool.BIG_BOMB)).toThrow();
  });

  it('never runs out of an infinite tool', () => {
    const { state } = use(game('H#.#F', { [Tool.TELEPORT]: Infinity }, 1), Tool.TELEPORT);
    expect(state.toolStock[Tool.TELEPORT]).toBe(Infinity);
  });
});

describe('teleports', () => {
  it('take the hero to a random empty cell, and then the foes step', () => {
    const { state, turns } = use(game('H#.#F', { [Tool.TELEPORT]: Infinity }, 1), Tool.TELEPORT);
    // the only empty cell is in the middle; the foe dies in the fire trying to reach it
    expect(boardToText(state)).toBe('.#H#.');
    expect(turns[0]![0]).toEqual({ type: 'teleported', id: 1, from: { row: 0, col: 0 }, to: { row: 0, col: 2 } });
    expect(state.status).toBe(GameStatus.CLEARED);
  });

  it('a common one can leave the hero next to a foe', () => {
    const { state } = use(game('H.F', { [Tool.TELEPORT]: Infinity }, 1), Tool.TELEPORT);
    expect(state.status).toBe(GameStatus.LOST);
  });

  it('a safe one never leaves the hero next to a foe', () => {
    const start = `
      H.......
      ........
      ...F....
      ........
      .......F
    `;
    for (let seed = 1; seed <= 30; seed++) {
      const { state } = use(game(start, { [Tool.SAFE_TELEPORT]: 2 }, seed), Tool.SAFE_TELEPORT);
      expect(state.status).toBe(GameStatus.PLAYING);
      expect(state.toolStock[Tool.SAFE_TELEPORT]).toBe(1);
    }
  });

  it('a safe one does nothing if there is no safe cell: no turn, no step, the stock is kept', () => {
    const start = game('H.F', { [Tool.SAFE_TELEPORT]: 2 }, 1);
    const { state, turns } = use(start, Tool.SAFE_TELEPORT);
    expect(turns).toEqual([]);
    expect(state).toBe(start);
  });

  it('are reproducible from the seed', () => {
    const start = game('H.......\n........\n.......F', { [Tool.TELEPORT]: Infinity }, 7);
    expect(use(start, Tool.TELEPORT)).toEqual(use(start, Tool.TELEPORT));
    expect(use(start, Tool.TELEPORT).state.rngState).not.toBe(start.rngState);
  });

  it('need randomness, which a puzzle does not have', () => {
    expect(() => use(game('H.......\n.......F', { [Tool.TELEPORT]: Infinity }), Tool.TELEPORT)).toThrow();
  });
});

describe('the guided teleport', () => {
  function guided(state: GameState, target: Pos) {
    return applyAction(state, { type: 'useTool', tool: Tool.GUIDED_TELEPORT, target });
  }

  it('takes the hero to the chosen cell, without randomness', () => {
    const { state, turns } = guided(game('H.....\n.....F', { [Tool.GUIDED_TELEPORT]: 1 }), { row: 0, col: 3 });
    expect(boardToText(state)).toBe('...HF.\n......');
    expect(turns[0]![0]).toMatchObject({ type: 'teleported', to: { row: 0, col: 3 } });
    expect(state.toolStock[Tool.GUIDED_TELEPORT]).toBe(0);
  });

  it('picks up a tool in the chosen cell', () => {
    const { state } = guided(game('H..v..\n.....F', { [Tool.GUIDED_TELEPORT]: 1 }), { row: 0, col: 3 });
    expect(state.toolStock).toEqual({ [Tool.GUIDED_TELEPORT]: 0, [Tool.SMALL_BOMB]: 1 });
  });

  it('can take the hero to a deadly cell', () => {
    const { state, turns } = guided(game('H..#..\n.....F', { [Tool.GUIDED_TELEPORT]: 1 }), { row: 0, col: 3 });
    expect(state.status).toBe(GameStatus.LOST);
    expect(turns[0]).toContainEqual(expect.objectContaining({ type: 'heroDied', cause: ObjectKind.FIRE }));
    expect(boardToText(state)).toBe('...XF.\n......'); // the dead hero replaces the fire
  });

  it('rejects a target out of the board', () => {
    expect(() => guided(game('H.F', { [Tool.GUIDED_TELEPORT]: 1 }), { row: 1, col: 0 })).toThrow();
  });
});
