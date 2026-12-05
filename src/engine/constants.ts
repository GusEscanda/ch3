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

// Stock of tools: only the enabled tools are present (missing = disabled). Infinity means unlimited.
export type ToolStock = Partial<Record<Tool, number>>;

export const PlayMode = {
  FREE: 'free', // free style game, board objects randomly generated
  PUZZLE: 'puzzle', // playing a puzzle
  EDIT: 'edit', // editing a puzzle
  REPLAY: 'replay', // replaying the moves that solve a puzzle
} as const;
export type PlayMode = (typeof PlayMode)[keyof typeof PlayMode];

export const Settings = {
  BOARD_ROWS: 22,
  BOARD_COLS: 26,
  INIT_FOE_COUNT: 0,
  INCREMENT_FOE_COUNT_BY_LEVEL: 5,
  MAX_FOES_PER_LEVEL: 250,
  // Tools dropped on the floor per level, for each kind: max(0, trunc(normal(MU, SIGMA))). Decimals are fine.
  DROP_TOOL_MU: 0,
  DROP_TOOL_SIGMA: 1,
  MAX_TOOL_STOCK: 5, // does not apply to infinite tools
  INIT_TOOL_STOCK: {
    [Tool.TELEPORT]: Infinity,
    [Tool.SAFE_TELEPORT]: 2,
    [Tool.GUIDED_TELEPORT]: 2,
    [Tool.SMALL_BOMB]: 2,
    [Tool.BIG_BOMB]: 2,
  } satisfies ToolStock,
  DIE_BEYOND_EDGES: false,
  WALK_STOPS_ON_TOOL: true, // walking stops just before picking up a tool, so the player decides whether to take it
} as const;
