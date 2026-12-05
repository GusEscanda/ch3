// Game rules and metrics. Ported from chase/constant.py.
// The engine must stay DOM-free: nothing in src/engine may import from src/ui or use window/document.

export const Tool = {
  SMALL_BOMB: 'smallBomb',
  BIG_BOMB: 'bigBomb',
  TELEPORT: 'teleport',
  SAFE_TELEPORT: 'safeTeleport',
  GUIDED_TELEPORT: 'guidedTeleport',
} as const;
export type Tool = (typeof Tool)[keyof typeof Tool];

export const PlayMode = {
  FREE: 'free', // free style game, board objects randomly generated
  PUZZLE: 'puzzle', // playing a puzzle
  EDIT: 'edit', // editing a puzzle
  REPLAY: 'replay', // replaying the moves that solve a puzzle
} as const;
export type PlayMode = (typeof PlayMode)[keyof typeof PlayMode];

// Priority to remain in a cell of the grid when two board objects run into each other.
export const Priority = {
  LOWER: 0,
  HERO: 10,
  FOE: 50,
  FIRE: 80,
  DEAD_HERO: 90,
} as const;

// Special tool stock values
export const TOOL_INFINITE = 100;
export const TOOL_DISABLED = -1;

export const Settings = {
  BOARD_ROWS: 22,
  BOARD_COLS: 26,
  INIT_FOE_COUNT: 0,
  INCREMENT_FOE_COUNT_BY_LEVEL: 5,
  MAX_FOES_PER_LEVEL: 250,
  DROP_TOOL_MU: 0,
  DROP_TOOL_SIGMA: 1,
  MAX_TOOL_STOCK: 5,
  INIT_TOOL_STOCK: {
    [Tool.TELEPORT]: TOOL_INFINITE,
    [Tool.SAFE_TELEPORT]: 2,
    [Tool.GUIDED_TELEPORT]: 2,
    [Tool.SMALL_BOMB]: 2,
    [Tool.BIG_BOMB]: 2,
  } satisfies Record<Tool, number>,
  DIE_BEYOND_EDGES: false,
  WALK_STOPS_ON_TOOL: true, // walking stops right after picking up a tool
} as const;
