// Data model of the engine: plain, serializable data. The engine never mutates a state it receives.
import type { Tool, ToolStock } from './constants';

export type Pos = { row: number; col: number };

export type Delta = -1 | 0 | 1;
export type Direction = { dr: Delta; dc: Delta }; // { dr: 0, dc: 0 } = stay in place

export const ObjectKind = {
  HERO: 'hero',
  FOE: 'foe',
  FIRE: 'fire',
  DEAD_HERO: 'deadHero',
  TOOL: 'tool', // a tool lying on the floor
} as const;
export type ObjectKind = (typeof ObjectKind)[keyof typeof ObjectKind];

export type BombTool = typeof Tool.SMALL_BOMB | typeof Tool.BIG_BOMB;
export type RandomTeleportTool = typeof Tool.TELEPORT | typeof Tool.SAFE_TELEPORT;

// Kinds that move by themselves and can run into other objects
export type MovingKind = typeof ObjectKind.HERO | typeof ObjectKind.FOE;

// A board object without its id, as given to create a game
export type ObjectSpec =
  | { kind: Exclude<ObjectKind, typeof ObjectKind.TOOL>; pos: Pos }
  | { kind: typeof ObjectKind.TOOL; pos: Pos; tool: Tool };

// The id is stable for the whole game, so the UI can match events with what it is showing
export type BoardObject = ObjectSpec & { id: number };

export const GameStatus = {
  PLAYING: 'playing',
  CLEARED: 'cleared', // no foes left: next level (free mode) or puzzle solved
  LOST: 'lost', // the hero died
} as const;
export type GameStatus = (typeof GameStatus)[keyof typeof GameStatus];

export type GameState = {
  rows: number;
  cols: number;
  objects: BoardObject[]; // at most one object per cell
  heroId: number; // the hero, or the dead hero once it died
  toolStock: ToolStock;
  steps: number;
  score: number; // foes destroyed
  status: GameStatus;
  nextId: number;
  rngState?: number; // state of the random generator (see random.ts); missing = a game without randomness (puzzle)
  level?: number; // free mode only
  levelStart?: LevelStart; // free mode only: what this level was made from, to make it again (see levelCode.ts)
};

// A level of free mode as it was made: its number, the seed it was made from and the stock it started with.
// startLevel (freeMode.ts) makes it again.
export type LevelStart = { level: number; seed: number; toolStock: ToolStock };

export type Action =
  | { type: 'move'; dir: Direction } // a single step, or stay in place
  | { type: 'walk'; dir: Direction } // repeat the move while it's safe (see game.ts); { 0, 0 } = wait
  | { type: 'useTool'; tool: BombTool | RandomTeleportTool }
  | { type: 'useTool'; tool: typeof Tool.GUIDED_TELEPORT; target: Pos };

export type GameEvent =
  | { type: 'moved'; id: number; from: Pos; to: Pos }
  | { type: 'teleported'; id: number; from: Pos; to: Pos }
  | { type: 'bombExploded'; tool: BombTool; pos: Pos } // pos: the center (the hero)
  // cause: what killed the foe (another foe, fire, deadHero, the hero it killed, or a bomb)
  | { type: 'foeDied'; id: number; pos: Pos; cause: ObjectKind | BombTool }
  // causeId: the foe or fire that killed the hero; a fire is replaced by the dead hero (same id as the hero)
  | { type: 'heroDied'; id: number; pos: Pos; cause: typeof ObjectKind.FOE | typeof ObjectKind.FIRE; causeId: number }
  | { type: 'fireCreated'; id: number; pos: Pos }
  | { type: 'toolPicked'; id: number; tool: Tool }
  | { type: 'toolDestroyed'; id: number; pos: Pos; tool: Tool }
  | { type: 'boardCleared' };
