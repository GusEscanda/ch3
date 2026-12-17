// Free mode: random levels, each one with more foes. See docs/reglas-del-juego.md, section 6.
import { Settings, Tool } from './constants';
import { addToStock, createGame } from './game';
import { Rng } from './random';
import {
  GameStatus,
  ObjectKind,
  type GameEvent,
  type GameState,
  type LevelStart,
  type ObjectSpec,
  type Pos,
} from './types';

// Tools that can lie on the floor in free mode (the common teleport is infinite, so it's never dropped)
const FLOOR_TOOLS = [Tool.SMALL_BOMB, Tool.BIG_BOMB, Tool.SAFE_TELEPORT, Tool.GUIDED_TELEPORT] as const;

export function foeCount(level: number): number {
  return Math.min(Settings.INIT_FOE_COUNT + Settings.INCREMENT_FOE_COUNT_BY_LEVEL * level, Settings.MAX_FOES_PER_LEVEL);
}

export function newFreeGame(seed: number): GameState {
  return createLevel(1, seed, { ...Settings.INIT_TOOL_STOCK }, 0);
}

// A free mode game that starts at a level made before (its levelStart, sent as a level code): the same board, the
// same stock and, if the same moves are played, the same random teleports. The score starts at 0.
export function startLevel({ level, seed, toolStock }: LevelStart): GameState {
  if (!(Number.isInteger(level) && level >= 1)) throw new Error(`Invalid level: ${level}`);
  return createLevel(level, seed, toolStock, 0);
}

// Goes on to the next level once the board is cleared. The tools left on the floor are collected
// (the events say which ones), and the stock and the score are kept.
export function nextLevel(state: GameState): { state: GameState; events: GameEvent[] } {
  if (state.status !== GameStatus.CLEARED) throw new Error(`Cannot go to the next level, the game is ${state.status}`);
  if (state.level === undefined || state.rngState === undefined) throw new Error('Not a free mode game');
  const toolStock = { ...state.toolStock };
  const events: GameEvent[] = [];
  for (const obj of state.objects) {
    if (obj.kind !== ObjectKind.TOOL) continue;
    addToStock(toolStock, obj.tool);
    events.push({ type: 'toolPicked', id: obj.id, tool: obj.tool });
  }
  return { state: createLevel(state.level + 1, state.rngState, toolStock, state.score), events };
}

// Hero, foes and floor tools, each in a random cell. A foe can start next to the hero: the hero moves first.
function createLevel(level: number, seed: number, toolStock: GameState['toolStock'], score: number): GameState {
  const levelStart: LevelStart = { level, seed: seed | 0, toolStock: { ...toolStock } };
  const rng = new Rng(seed);
  const rows = Settings.BOARD_ROWS;
  const cols = Settings.BOARD_COLS;
  // For each tool, max(0, int(normal)): with mu = 0 and sigma = 1, ~16% chance of at least one
  const floorTools = FLOOR_TOOLS.flatMap((tool) => {
    const count = Math.max(0, Math.trunc(rng.normal(Settings.DROP_TOOL_MU, Settings.DROP_TOOL_SIGMA)));
    return Array<Tool>(count).fill(tool);
  });
  const foes = foeCount(level);
  const allCells: Pos[] = [];
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) allCells.push({ row, col });
  const [heroPos, ...cells] = rng.sample(allCells, 1 + foes + floorTools.length);

  const objects: ObjectSpec[] = [
    { kind: ObjectKind.HERO, pos: heroPos! },
    ...cells.slice(0, foes).map((pos): ObjectSpec => ({ kind: ObjectKind.FOE, pos })),
    ...cells.slice(foes).map((pos, i): ObjectSpec => ({ kind: ObjectKind.TOOL, tool: floorTools[i]!, pos })),
  ];
  return { ...createGame({ rows, cols, objects, toolStock, score, seed: rng.state }), level, levelStart };
}
