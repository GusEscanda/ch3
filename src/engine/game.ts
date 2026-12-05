// Game engine: receives an action and returns the new state plus the events the UI has to show.
// See docs/reglas-del-juego.md, sections 3, 4 and 5.
import { Collision, collide } from './collisions';
import { Settings, Tool, type ToolStock } from './constants';
import { nextRandom } from './random';
import {
  GameStatus,
  ObjectKind,
  type Action,
  type BoardObject,
  type BombTool,
  type Direction,
  type GameEvent,
  type GameState,
  type ObjectSpec,
  type Pos,
} from './types';

export type NewGame = {
  rows: number;
  cols: number;
  objects: ObjectSpec[]; // must include exactly one hero
  toolStock: ToolStock;
  score?: number;
  seed?: number; // needed to use random tools (free mode); a puzzle has none
};

// turns: the events of each turn played, in order (walking plays several turns; the UI animates one at a time).
// No turns means the action did nothing: the state is the same and no step is counted.
export type ActionResult = { state: GameState; turns: GameEvent[][] };

export function createGame({ rows, cols, objects, toolStock, score = 0, seed }: NewGame): GameState {
  const grid = new Grid(rows, cols);
  const boardObjects = objects.map((spec, index): BoardObject => {
    if (!isOnBoard({ rows, cols }, spec.pos)) throw new Error(`Object out of the board at ${spec.pos.row},${spec.pos.col}`);
    if (grid.get(spec.pos)) throw new Error(`Two objects at ${spec.pos.row},${spec.pos.col}`);
    const obj = { ...spec, pos: { ...spec.pos }, id: index + 1 };
    grid.set(obj.pos, obj);
    return obj;
  });
  const heroes = boardObjects.filter((obj) => obj.kind === ObjectKind.HERO);
  if (heroes.length !== 1) throw new Error(`A game needs exactly one hero, got ${heroes.length}`);
  if (boardObjects.some((obj) => obj.kind === ObjectKind.DEAD_HERO)) throw new Error('A game cannot start with a dead hero');

  const state: GameState = {
    rows,
    cols,
    objects: boardObjects,
    heroId: heroes[0]!.id,
    toolStock: { ...toolStock },
    steps: 0,
    score,
    status: GameStatus.PLAYING,
    nextId: boardObjects.length + 1,
  };
  if (seed !== undefined) state.rngState = seed | 0;
  state.status = statusOf(state);
  return state;
}

export function applyAction(state: GameState, action: Action): ActionResult {
  if (state.status !== GameStatus.PLAYING) throw new Error(`Cannot play, the game is ${state.status}`);
  let result: ActionResult;
  switch (action.type) {
    case 'move':
      result = singleTurn(state, moveHero(action.dir));
      break;
    case 'walk':
      result = walk(state, action.dir);
      break;
    case 'useTool':
      if (!((state.toolStock[action.tool] ?? 0) > 0)) throw new Error(`No ${action.tool} left`);
      result = singleTurn(state, useTool(action));
      break;
  }
  // Every action counts as one step, no matter how many turns it played
  if (result.turns.length > 0) result.state.steps += 1;
  return result;
}

// Repeats the move zero or more times, simulating each turn before taking it. It stops:
// - when the next turn would kill the hero (that turn is not taken),
// - at the edge of the board (it doesn't keep pushing against it),
// - when no foes are left,
// - just before picking up a tool, if Settings.WALK_STOPS_ON_TOOL (that turn is not taken).
function walk(state: GameState, dir: Direction): ActionResult {
  const turns: GameEvent[][] = [];
  const moving = dir.dr !== 0 || dir.dc !== 0;
  const maxTurns = state.rows * state.cols; // a walk always ends much sooner: this only guards against an endless loop
  let current = state;
  while (current.status === GameStatus.PLAYING) {
    if (turns.length >= maxTurns) throw new Error('Endless walk');
    const heroPos = getHero(current).pos;
    if (moving && !isOnBoard(current, { row: heroPos.row + dir.dr, col: heroPos.col + dir.dc })) break;
    const next = playTurn(current, moveHero(dir));
    if (!next || next.state.status === GameStatus.LOST) break;
    if (Settings.WALK_STOPS_ON_TOOL && next.events.some((event) => event.type === 'toolPicked')) break;
    current = next.state;
    turns.push(next.events);
  }
  return { state: current, turns };
}

function singleTurn(state: GameState, heroPhase: HeroPhase): ActionResult {
  const next = playTurn(state, heroPhase);
  return next ? { state: next.state, turns: [next.events] } : { state, turns: [] };
}

// Mutable context of the turn being played. It works on a copy, never on the state received.
type Turn = { state: GameState; events: GameEvent[]; removed: Set<number> };

// What the hero does in its part of the turn. The grid has every object but the hero.
// Returns false if the action can't be done: then the turn doesn't happen.
type HeroPhase = (turn: Turn, grid: Grid, hero: BoardObject) => boolean;

// Trying to go beyond the edge leaves the hero where it was, but the turn goes on
function moveHero(dir: Direction): HeroPhase {
  return (turn, grid, hero) => {
    const target = { row: hero.pos.row + dir.dr, col: hero.pos.col + dir.dc };
    if ((dir.dr !== 0 || dir.dc !== 0) && isOnBoard(turn.state, target)) arrive(turn, grid, hero, target);
    return true;
  };
}

function useTool(action: Extract<Action, { type: 'useTool' }>): HeroPhase {
  return (turn, grid, hero) => {
    switch (action.tool) {
      case Tool.SMALL_BOMB:
      case Tool.BIG_BOMB:
        explode(turn, grid, hero.pos, action.tool);
        break;
      case Tool.TELEPORT:
      case Tool.SAFE_TELEPORT: {
        const safe = action.tool === Tool.SAFE_TELEPORT;
        const cells = emptyCells(turn.state, grid, hero.pos).filter((pos) => !safe || isSafe(turn.state, grid, pos));
        if (cells.length === 0) return false;
        arrive(turn, grid, hero, cells[Math.floor(random(turn) * cells.length)]!, 'teleported');
        break;
      }
      case Tool.GUIDED_TELEPORT:
        if (!isOnBoard(turn.state, action.target)) throw new Error('Teleport target out of the board');
        arrive(turn, grid, hero, { ...action.target }, 'teleported');
        break;
    }
    const current = turn.state.toolStock[action.tool] ?? 0;
    turn.state.toolStock[action.tool] = current - 1; // Infinity - 1 is still Infinity
    return true;
  };
}

// Destroys everything in the 8 cells around the hero but fire. A big bomb leaves a fire where each foe was.
function explode(turn: Turn, grid: Grid, center: Pos, tool: BombTool): void {
  turn.events.push({ type: 'bombExploded', tool, pos: center });
  for (const pos of neighbors(turn.state, center)) {
    const obj = grid.get(pos);
    if (obj?.kind === ObjectKind.FOE) {
      killFoe(turn, obj, tool);
      grid.clear(pos);
      if (tool === Tool.BIG_BOMB) grid.set(pos, createFire(turn, pos));
    } else if (obj?.kind === ObjectKind.TOOL) {
      turn.removed.add(obj.id);
      turn.events.push({ type: 'toolDestroyed', id: obj.id, pos, tool: obj.tool });
      grid.clear(pos);
    }
  }
}

// Plays a single turn. Doesn't count the step: that's up to the action.
// Returns undefined if the hero's action can't be done.
function playTurn(previous: GameState, heroPhase: HeroPhase): { state: GameState; events: GameEvent[] } | undefined {
  const turn: Turn = { state: cloneState(previous), events: [], removed: new Set() };
  const { state } = turn;
  const hero = getHero(state);

  // 1. The hero plays first
  if (!heroPhase(turn, gridWithout(state, hero), hero)) return undefined;

  // 2. All the foes step towards the hero (or where it died) at the same time: the grid starts with the objects
  //    that don't move, and each foe collides with whatever is in its new cell.
  const grid = new Grid(state.rows, state.cols);
  const foes: BoardObject[] = [];
  for (const obj of state.objects) {
    if (turn.removed.has(obj.id)) continue;
    if (obj.kind === ObjectKind.FOE) foes.push(obj);
    else grid.set(obj.pos, obj);
  }
  for (const foe of foes) arrive(turn, grid, foe, stepTowards(foe.pos, hero.pos));

  // 3. Wrap up
  state.objects = state.objects.filter((obj) => !turn.removed.has(obj.id));
  state.status = statusOf(state);
  if (state.status === GameStatus.CLEARED) turn.events.push({ type: 'boardCleared' });
  return { state, events: turn.events };
}

// Moves an object to a cell and resolves the collision with whatever is there
function arrive(turn: Turn, grid: Grid, mover: BoardObject, to: Pos, how: 'moved' | 'teleported' = 'moved'): void {
  if (mover.kind !== ObjectKind.HERO && mover.kind !== ObjectKind.FOE) throw new Error(`A ${mover.kind} cannot move`);
  const from = mover.pos;
  mover.pos = to;
  turn.events.push({ type: how, id: mover.id, from, to });

  const occupant = grid.get(to);
  const collision = collide(occupant?.kind, mover.kind);
  if (collision === Collision.OCCUPY || occupant === undefined) {
    grid.set(to, mover);
    return;
  }
  switch (collision) {
    case Collision.PICK_TOOL:
      if (occupant.kind !== ObjectKind.TOOL) throw new Error('Only tools can be picked up');
      turn.removed.add(occupant.id);
      addToStock(turn.state.toolStock, occupant.tool);
      turn.events.push({ type: 'toolPicked', id: occupant.id, tool: occupant.tool });
      grid.set(to, mover);
      break;
    case Collision.DESTROY_TOOL:
      if (occupant.kind !== ObjectKind.TOOL) throw new Error('Only tools can be destroyed');
      turn.removed.add(occupant.id);
      turn.events.push({ type: 'toolDestroyed', id: occupant.id, pos: to, tool: occupant.tool });
      grid.set(to, mover);
      break;
    case Collision.KILL_HERO: {
      const [hero, killer] = mover.kind === ObjectKind.HERO ? [mover, occupant] : [occupant, mover];
      if (killer.kind !== ObjectKind.FOE && killer.kind !== ObjectKind.FIRE) throw new Error(`A ${killer.kind} cannot kill the hero`);
      hero.kind = ObjectKind.DEAD_HERO;
      turn.events.push({ type: 'heroDied', id: hero.id, pos: to, cause: killer.kind, causeId: killer.id });
      // The dead hero takes the cell: a foe dies with the hero, a fire is replaced
      if (killer.kind === ObjectKind.FOE) killFoe(turn, killer, ObjectKind.HERO);
      else turn.removed.add(killer.id);
      grid.set(to, hero);
      break;
    }
    case Collision.FOES_TO_FIRE: {
      killFoe(turn, occupant, ObjectKind.FOE);
      killFoe(turn, mover, ObjectKind.FOE);
      grid.set(to, createFire(turn, to));
      break;
    }
    case Collision.ARRIVING_DIES:
      killFoe(turn, mover, occupant.kind);
      break;
  }
}

function killFoe(turn: Turn, foe: BoardObject, cause: ObjectKind | BombTool): void {
  turn.removed.add(foe.id);
  turn.state.score += 1;
  turn.events.push({ type: 'foeDied', id: foe.id, pos: foe.pos, cause });
}

function createFire(turn: Turn, pos: Pos): BoardObject {
  const fire: BoardObject = { id: turn.state.nextId++, kind: ObjectKind.FIRE, pos: { ...pos } };
  turn.state.objects.push(fire);
  turn.events.push({ type: 'fireCreated', id: fire.id, pos: fire.pos });
  return fire;
}

function random(turn: Turn): number {
  if (turn.state.rngState === undefined) throw new Error('This game has no randomness');
  const { value, state } = nextRandom(turn.state.rngState);
  turn.state.rngState = state;
  return value;
}

// Cells with no object, other than the hero's own cell (the grid doesn't have the hero)
function emptyCells(board: { rows: number; cols: number }, grid: Grid, heroPos: Pos): Pos[] {
  const cells: Pos[] = [];
  for (let row = 0; row < board.rows; row++) {
    for (let col = 0; col < board.cols; col++) {
      if (!grid.get({ row, col }) && (row !== heroPos.row || col !== heroPos.col)) cells.push({ row, col });
    }
  }
  return cells;
}

// A cell with no foes around: no foe can reach it in the next turn
function isSafe(board: { rows: number; cols: number }, grid: Grid, pos: Pos): boolean {
  return neighbors(board, pos).every((n) => grid.get(n)?.kind !== ObjectKind.FOE);
}

// The (up to 8) cells around pos that are on the board
function neighbors(board: { rows: number; cols: number }, pos: Pos): Pos[] {
  const cells: Pos[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      const cell = { row: pos.row + dr, col: pos.col + dc };
      if ((dr !== 0 || dc !== 0) && isOnBoard(board, cell)) cells.push(cell);
    }
  }
  return cells;
}

// Proportion of the cells a common teleport can go to where the hero survives the next turn (0 if there are none).
// Shown in free mode, see docs/reglas-del-juego.md, section 6.
export function boardSafety(state: GameState): number {
  const hero = getHero(state);
  const grid = gridWithout(state, hero);
  const cells = emptyCells(state, grid, hero.pos);
  if (cells.length === 0) return 0;
  return cells.filter((pos) => isSafe(state, grid, pos)).length / cells.length;
}

export function addToStock(stock: ToolStock, tool: Tool): void {
  const current = stock[tool] ?? 0; // picking up a disabled tool enables it
  if (current !== Infinity) stock[tool] = Math.min(current + 1, Settings.MAX_TOOL_STOCK);
}

function isOnBoard(board: { rows: number; cols: number }, pos: Pos): boolean {
  return pos.row >= 0 && pos.row < board.rows && pos.col >= 0 && pos.col < board.cols;
}

function stepTowards(from: Pos, to: Pos): Pos {
  return { row: from.row + Math.sign(to.row - from.row), col: from.col + Math.sign(to.col - from.col) };
}

function getHero(state: GameState): BoardObject {
  const hero = state.objects.find((obj) => obj.id === state.heroId);
  if (!hero) throw new Error('The hero is missing');
  return hero;
}

function statusOf(state: GameState): GameStatus {
  if (getHero(state).kind === ObjectKind.DEAD_HERO) return GameStatus.LOST;
  if (!state.objects.some((obj) => obj.kind === ObjectKind.FOE)) return GameStatus.CLEARED;
  return GameStatus.PLAYING;
}

function gridWithout(state: GameState, excluded: BoardObject): Grid {
  const grid = new Grid(state.rows, state.cols);
  for (const obj of state.objects) if (obj !== excluded) grid.set(obj.pos, obj);
  return grid;
}

function cloneState(state: GameState): GameState {
  return {
    ...state,
    objects: state.objects.map((obj) => ({ ...obj, pos: { ...obj.pos } })),
    toolStock: { ...state.toolStock },
  };
}

// Lookup of the object in each cell
class Grid {
  private readonly cells: (BoardObject | undefined)[];
  private readonly cols: number;

  constructor(rows: number, cols: number) {
    this.cols = cols;
    this.cells = new Array<BoardObject | undefined>(rows * cols);
  }

  get(pos: Pos): BoardObject | undefined {
    return this.cells[pos.row * this.cols + pos.col];
  }

  set(pos: Pos, obj: BoardObject): void {
    this.cells[pos.row * this.cols + pos.col] = obj;
  }

  clear(pos: Pos): void {
    this.cells[pos.row * this.cols + pos.col] = undefined;
  }
}
