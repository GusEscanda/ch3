import { describe, expect, it } from 'vitest';
import { Settings, Tool, type ToolStock } from './constants';
import { applyAction, createGame } from './game';
import { boardToText, parseBoard } from './textBoard';
import { GameStatus, ObjectKind, type Delta, type GameState } from './types';

function game(text: string, toolStock: ToolStock = {}): GameState {
  return createGame({ ...parseBoard(text), toolStock });
}

function move(state: GameState, dr: Delta, dc: Delta) {
  const result = applyAction(state, { type: 'move', dir: { dr, dc } });
  expect(result.turns).toHaveLength(1);
  return { state: result.state, events: result.turns[0]! };
}

function expectNoMove(start: GameState, dr: Delta, dc: Delta) {
  const { state, turns } = applyAction(start, { type: 'move', dir: { dr, dc } });
  expect(turns).toEqual([]);
  expect(state).toBe(start);
  expect(state.steps).toBe(0);
}

function walk(state: GameState, dr: Delta, dc: Delta) {
  return applyAction(state, { type: 'walk', dir: { dr, dc } });
}

function board(text: string): string {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .join('\n');
}

describe('createGame', () => {
  it('gives each object a unique id', () => {
    const state = game('H.F\n#.v');
    expect(state.objects.map((obj) => obj.id)).toEqual([1, 2, 3, 4]);
    expect(state.nextId).toBe(5);
    expect(state.status).toBe(GameStatus.PLAYING);
  });

  it('needs exactly one hero', () => {
    expect(() => game('F.F')).toThrow();
    expect(() => game('H.H')).toThrow();
  });

  it('rejects two objects in the same cell and objects out of the board', () => {
    const pos = { row: 0, col: 0 };
    const hero = { kind: ObjectKind.HERO, pos } as const;
    expect(() => createGame({ rows: 2, cols: 2, toolStock: {}, objects: [hero, { kind: ObjectKind.FOE, pos }] })).toThrow();
    expect(() =>
      createGame({ rows: 2, cols: 2, toolStock: {}, objects: [hero, { kind: ObjectKind.FOE, pos: { row: 2, col: 0 } }] }),
    ).toThrow();
  });
});

describe('a turn', () => {
  it('moves the hero first and then every foe one step towards it, diagonally if needed', () => {
    const { state, events } = move(
      game(`
        F....
        .....
        ...H.
        .....
        ....F
      `),
      0,
      -1,
    );
    expect(boardToText(state)).toBe(
      board(`
        .....
        .F...
        ..H..
        ...F.
        .....
      `),
    );
    expect(events.map((e) => e.type)).toEqual(['moved', 'moved', 'moved']);
    expect(events[0]).toEqual({ type: 'moved', id: 2, from: { row: 2, col: 3 }, to: { row: 2, col: 2 } });
    expect(state.steps).toBe(1);
  });

  it('lets the hero stay in place', () => {
    const { state, events } = move(game('F..H'), 0, 0);
    expect(boardToText(state)).toBe('.F.H');
    expect(events).toEqual([{ type: 'moved', id: 1, from: { row: 0, col: 0 }, to: { row: 0, col: 1 } }]);
  });

  it('does nothing if the hero tries to go beyond the edge: no turn and no step', () => {
    expectNoMove(game('H..F'), 0, -1);
  });

  it('does not slide the hero along the edge on a diagonal move', () => {
    expectNoMove(game('.H.\n...\n..F'), -1, 1);
  });

  it('does nothing if the hero tries to step into a fire: no turn and no step', () => {
    expectNoMove(game('H#..F'), 0, 1);
  });

  it('does nothing if the hero tries to step into a fire that a foe is about to reach', () => {
    expectNoMove(game('H#F'), 0, 1);
  });

  it('moves the foes simultaneously: a foe can take the cell another one is leaving', () => {
    const { state, events } = move(game('FF...H'), 0, 0);
    expect(boardToText(state)).toBe('.FF..H');
    expect(events.every((e) => e.type === 'moved')).toBe(true);
  });

  it('does not mutate the state it receives', () => {
    const state = game('F.H');
    const copy = structuredClone(state);
    move(state, 0, 0);
    expect(state).toEqual(copy);
  });

  it('cannot be played once the game is over', () => {
    const { state } = move(game('FH'), 0, 0);
    expect(state.status).toBe(GameStatus.LOST);
    expect(() => move(state, 0, 0)).toThrow();
  });
});

describe('collisions between foes', () => {
  it('turns two foes arriving at the same cell into a fire', () => {
    const { state, events } = move(game('F.F\n...\n.H.'), 0, 0);
    expect(boardToText(state)).toBe('...\n.#.\n.H.');
    expect(state.score).toBe(2);
    expect(events.filter((e) => e.type === 'foeDied')).toEqual([
      { type: 'foeDied', id: 1, pos: { row: 1, col: 1 }, cause: ObjectKind.FOE },
      { type: 'foeDied', id: 2, pos: { row: 1, col: 1 }, cause: ObjectKind.FOE },
    ]);
    expect(events).toContainEqual({ type: 'fireCreated', id: 4, pos: { row: 1, col: 1 } });
    expect(state.status).toBe(GameStatus.CLEARED);
    expect(events.at(-1)).toEqual({ type: 'boardCleared' });
  });

  it('kills a third foe arriving at the same cell on the new fire', () => {
    const { state, events } = move(game('FFF\n...\n.H.'), 0, 0);
    expect(boardToText(state)).toBe('...\n.#.\n.H.');
    expect(state.score).toBe(3);
    expect(state.objects.filter((obj) => obj.kind === ObjectKind.FIRE)).toHaveLength(1);
    expect(events.filter((e) => e.type === 'foeDied').at(-1)).toMatchObject({ cause: ObjectKind.FIRE });
  });

  it('kills a foe arriving at a fire, and the fire stays', () => {
    const { state, events } = move(game('F#.H'), 0, 0);
    expect(boardToText(state)).toBe('.#.H');
    expect(state.score).toBe(1);
    expect(events).toContainEqual({ type: 'foeDied', id: 1, pos: { row: 0, col: 1 }, cause: ObjectKind.FIRE });
  });
});

describe('tools on the floor', () => {
  it('lets the hero pick up a tool', () => {
    const { state, events } = move(game('Hv..F'), 0, 1);
    expect(boardToText(state)).toBe('.H.F.');
    expect(state.toolStock).toEqual({ [Tool.SMALL_BOMB]: 1 });
    expect(events).toContainEqual({ type: 'toolPicked', id: 2, tool: Tool.SMALL_BOMB });
  });

  it('caps the stock, but not an infinite one', () => {
    const max = Settings.MAX_TOOL_STOCK;
    expect(move(game('Hb..F', { [Tool.BIG_BOMB]: max }), 0, 1).state.toolStock[Tool.BIG_BOMB]).toBe(max);
    expect(move(game('Ht..F', { [Tool.TELEPORT]: Infinity }), 0, 1).state.toolStock[Tool.TELEPORT]).toBe(Infinity);
  });

  it('lets a foe destroy a tool', () => {
    const { state, events } = move(game('Fg.H'), 0, 0);
    expect(boardToText(state)).toBe('.F.H');
    expect(state.toolStock).toEqual({});
    expect(events).toContainEqual({ type: 'toolDestroyed', id: 2, pos: { row: 0, col: 1 }, tool: Tool.GUIDED_TELEPORT });
  });
});

describe('the death of the hero', () => {
  it('happens when a foe reaches the hero: the foe dies too and the dead hero is left', () => {
    const { state, events } = move(game('.FH'), 0, 0);
    expect(boardToText(state)).toBe('..X');
    expect(state.status).toBe(GameStatus.LOST);
    expect(state.score).toBe(1);
    expect(events).toContainEqual({ type: 'heroDied', id: 2, pos: { row: 0, col: 2 }, cause: ObjectKind.FOE, causeId: 1 });
    expect(events).toContainEqual({ type: 'foeDied', id: 1, pos: { row: 0, col: 2 }, cause: ObjectKind.HERO });
  });

  it('happens when the hero walks into a foe, and the turn is completed anyway', () => {
    const { state, events } = move(
      game(`
        F...
        ..FH
      `),
      0,
      -1,
    );
    expect(boardToText(state)).toBe('....\n.FX.');
    expect(state.score).toBe(1);
    expect(events.find((e) => e.type === 'heroDied')).toMatchObject({ cause: ObjectKind.FOE, causeId: 2 });
  });

  it('kills the foes that reach the dead hero, and they score', () => {
    // both foes arrive at the hero in the same turn: the first one kills it, the second one dies at the dead hero
    const { state, events } = move(game('F.F\n.H.'), 0, 0);
    expect(boardToText(state)).toBe('...\n.X.');
    expect(state.score).toBe(2);
    expect(events.flatMap((e) => (e.type === 'foeDied' ? [e.cause] : []))).toEqual([
      ObjectKind.HERO,
      ObjectKind.DEAD_HERO,
    ]);
  });

  it('means losing even if no foes are left', () => {
    const { state, events } = move(game('FH'), 0, 0);
    expect(state.objects.some((obj) => obj.kind === ObjectKind.FOE)).toBe(false);
    expect(state.status).toBe(GameStatus.LOST);
    expect(events.some((e) => e.type === 'boardCleared')).toBe(false);
  });
});

describe('walking', () => {
  it('repeats the move up to the edge, and counts as a single step', () => {
    const { state, turns } = walk(game('FH...'), 0, 1);
    expect(boardToText(state)).toBe('...FH');
    expect(turns).toHaveLength(3);
    expect(state.steps).toBe(1);
  });

  it('does nothing if the hero is already on the edge: no turns and no step', () => {
    const start = game('F...H');
    const { state, turns } = walk(start, 0, 1);
    expect(turns).toEqual([]);
    expect(state).toBe(start);
    expect(state.steps).toBe(0);
  });

  it('stops next to a fire', () => {
    const { state, turns } = walk(game('F.H..#'), 0, 1);
    expect(boardToText(state)).toBe('..F.H#');
    expect(turns).toHaveLength(2);
    expect(state.steps).toBe(1);
  });

  it('stops one turn before the hero would die', () => {
    const { state, turns } = walk(game('H..F'), 0, 1);
    expect(boardToText(state)).toBe('.HF.');
    expect(turns).toHaveLength(1);
    expect(state.status).toBe(GameStatus.PLAYING);
  });

  it('does nothing if the first turn would already kill the hero', () => {
    const { state, turns } = walk(game('H.F'), 0, 1);
    expect(turns).toEqual([]);
    expect(boardToText(state)).toBe('H.F');
  });

  it('waits in place while the foes crash, until one of them would reach the hero', () => {
    const { state, turns } = walk(
      game(`
        F...F
        .....
        .....
        .....
        F.H..
      `),
      0,
      0,
    );
    // turn 1: the top foes get closer, the left one steps next to the hero; turn 2 would kill it
    expect(turns).toHaveLength(1);
    expect(boardToText(state)).toBe(board(`
      .....
      .F.F.
      .....
      .....
      .FH..
    `));
  });

  it('stops when no foes are left', () => {
    const { state, turns } = walk(
      game(`
        F...F
        .....
        .....
        ..H..
      `),
      0,
      0,
    );
    // both foes meet next to the hero on the second turn
    expect(turns).toHaveLength(2);
    expect(state.status).toBe(GameStatus.CLEARED);
    expect(boardToText(state)).toBe(board(`
      .....
      .....
      ..#..
      ..H..
    `));
    expect(turns[1]!.at(-1)).toEqual({ type: 'boardCleared' });
    expect(state.steps).toBe(1);
  });

  it('stops just before picking up a tool, so the player decides whether to take it', () => {
    expect(Settings.WALK_STOPS_ON_TOOL).toBe(true);
    const { state, turns } = walk(game('FH..v.'), 0, 1);
    expect(boardToText(state)).toBe('..FHv.');
    expect(turns).toHaveLength(2);
    expect(state.toolStock).toEqual({});
  });

  it('does nothing if the first step would pick up a tool', () => {
    const { turns } = walk(game('FHv...'), 0, 1);
    expect(turns).toEqual([]);
  });
});
