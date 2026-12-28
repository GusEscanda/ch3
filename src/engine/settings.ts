// Tunable game settings: board size, difficulty, starting stock. Ported from chase/constant.py.
// The engine must stay DOM-free: nothing in src/engine may import from src/ui or use window/document.
import { Tool, type ToolStock } from './types';

export const Settings = {
  BOARD_ROWS: 26,
  BOARD_COLS: 22,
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
  CAMPAIGN_OPEN_PUZZLES: 4, // how many unsolved puzzles of the campaign can be played at a time
  WALK_STOPS_ON_TOOL: true, // walking stops just before picking up a tool, so the player decides whether to take it
} as const;
