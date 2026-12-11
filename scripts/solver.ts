// Brute force puzzle solver: every action at each step, one more step at a time (iterative deepening), skipping
// states already seen. Used by solvePuzzle.ts and generatePuzzle.ts. A development tool: it's not part of the game.
import { Tool } from '../src/engine/constants';
import { applyAction } from '../src/engine/game';
import { GameStatus, ObjectKind, type Action, type Delta, type GameState } from '../src/engine/types';

const DIRECTIONS = [-1, 0, 1].flatMap((dr) => [-1, 0, 1].map((dc) => ({ dr: dr as Delta, dc: dc as Delta })));

// Every action worth trying. A guided teleport never goes next to a foe (it would step onto the hero) nor onto
// a foe or a fire (the hero would die).
export function candidateActions(state: GameState): Action[] {
  const actions: Action[] = [];
  for (const tool of [Tool.SMALL_BOMB, Tool.BIG_BOMB] as const) {
    if ((state.toolStock[tool] ?? 0) > 0) actions.push({ type: 'useTool', tool });
  }
  for (const dir of DIRECTIONS) actions.push({ type: 'move', dir }, { type: 'walk', dir });
  if ((state.toolStock[Tool.GUIDED_TELEPORT] ?? 0) > 0) {
    const blocked = new Set<string>();
    for (const obj of state.objects) {
      if (obj.kind === ObjectKind.FIRE || obj.kind === ObjectKind.HERO) blocked.add(`${obj.pos.row},${obj.pos.col}`);
      if (obj.kind !== ObjectKind.FOE) continue;
      for (const { dr, dc } of DIRECTIONS) blocked.add(`${obj.pos.row + dr},${obj.pos.col + dc}`);
    }
    for (let row = 0; row < state.rows; row++) {
      for (let col = 0; col < state.cols; col++) {
        if (!blocked.has(`${row},${col}`)) actions.push({ type: 'useTool', tool: Tool.GUIDED_TELEPORT, target: { row, col } });
      }
    }
  }
  return actions;
}

// Two states with the same objects in the same cells and the same stock play the same from there on
export function stateKey(state: GameState): string {
  const cells = state.objects.map((obj) => `${obj.kind === ObjectKind.TOOL ? obj.tool : obj.kind}${obj.pos.row},${obj.pos.col}`);
  return `${cells.sort().join(' ')}|${JSON.stringify(state.toolStock)}`;
}

// Thrown when a search tries more actions than its budget allows
export class BudgetExceeded extends Error {
  constructor() {
    super('Search budget exceeded');
  }
}

export type SolveOptions = {
  maxNodes?: number; // most actions to try in all; past it, BudgetExceeded
  onDepth?: (steps: number, found: boolean, nodes: number) => void; // after searching each number of steps
};

export type SolveResult = { solution?: Action[]; nodes: number };

// The shortest solution of at most `maxSteps` steps, if there is one
export function shortestSolution(start: GameState, maxSteps: number, options: SolveOptions = {}): SolveResult {
  const maxNodes = options.maxNodes ?? Infinity;
  let nodes = 0;
  let visited = new Map<string, number>(); // state -> steps left when it was searched

  function search(state: GameState, stepsLeft: number): Action[] | undefined {
    for (const action of candidateActions(state)) {
      if (++nodes > maxNodes) throw new BudgetExceeded();
      const { state: next, turns } = applyAction(state, action);
      if (turns.length === 0 || next.status === GameStatus.LOST) continue;
      if (next.status === GameStatus.CLEARED) return [action];
      if (stepsLeft === 1) continue;
      const key = stateKey(next);
      if ((visited.get(key) ?? 0) >= stepsLeft - 1) continue;
      visited.set(key, stepsLeft - 1);
      const rest = search(next, stepsLeft - 1);
      if (rest) return [action, ...rest];
    }
    return undefined;
  }

  for (let steps = 1; steps <= maxSteps; steps++) {
    visited = new Map();
    const solution = search(start, steps);
    options.onDepth?.(steps, solution !== undefined, nodes);
    if (solution) return { solution, nodes };
  }
  return { nodes };
}

export type SolutionCount = {
  total: number; // different solutions of exactly `steps` steps, as paths of different states
  widths: number[]; // for each step (1 to `steps`), how many different states some of those solutions go through
  nodes: number;
};

// Counts the solutions of exactly `steps` steps, the optimal ones if `steps` is the shortest solution's length.
// Two actions that leave the same state in the same step are the same play, so a solution is a path of states.
// Once it knows there are more than `limit`, it stops and returns `limit + 1` with no widths.
export function countSolutions(start: GameState, steps: number, maxNodes = Infinity, limit = Infinity): SolutionCount {
  let nodes = 0;
  const memo = new Map<string, number>(); // `${state}#${steps left}` -> solutions from there
  const onSolutions = Array.from({ length: steps }, () => new Set<string>());

  function count(state: GameState, stepsLeft: number): number {
    const children = new Map<string, GameState>();
    for (const action of candidateActions(state)) {
      if (++nodes > maxNodes) throw new BudgetExceeded();
      const { state: next, turns } = applyAction(state, action);
      if (turns.length === 0 || next.status === GameStatus.LOST) continue;
      if (next.status === GameStatus.PLAYING && stepsLeft === 1) continue;
      children.set(stateKey(next), next);
    }
    let total = 0;
    for (const [key, next] of children) {
      let solutions: number;
      if (next.status === GameStatus.CLEARED) {
        solutions = stepsLeft === 1 ? 1 : 0; // cleared too soon: shorter than `steps`
      } else {
        const memoKey = `${key}#${stepsLeft - 1}`;
        const known = memo.get(memoKey);
        solutions = known ?? count(next, stepsLeft - 1);
        if (known === undefined) memo.set(memoKey, solutions);
      }
      if (solutions > 0) onSolutions[steps - stepsLeft]!.add(key);
      total += solutions;
      // Every state searched can be reached, so the solutions from it are a part of the total
      if (total > limit) throw new OverLimit();
    }
    return total;
  }

  try {
    const total = count(start, steps);
    return { total, widths: onSolutions.map((keys) => keys.size), nodes };
  } catch (error) {
    if (error instanceof OverLimit) return { total: limit + 1, widths: [], nodes };
    throw error;
  }
}

class OverLimit extends Error {}

// The different states one step away where the hero is still alive (or the board is cleared), by state key
export function safeChildren(state: GameState): Map<string, GameState> {
  const children = new Map<string, GameState>();
  for (const action of candidateActions(state)) {
    const { state: next, turns } = applyAction(state, action);
    if (turns.length === 0 || next.status === GameStatus.LOST) continue;
    children.set(stateKey(next), next);
  }
  return children;
}

// Answers "can this state still be solved in at most k steps?", and remembers what it learned for the next questions
export class Solvability {
  private solvableWithin = new Map<string, number>(); // state -> fewest steps known to be enough
  private unsolvableWithin = new Map<string, number>(); // state -> most steps known not to be enough
  nodes = 0;

  constructor(private readonly maxNodes = Infinity) {}

  solvable(state: GameState, steps: number): boolean {
    if (state.status === GameStatus.CLEARED) return true;
    if (state.status === GameStatus.LOST || steps === 0) return false;
    const key = stateKey(state);
    if ((this.solvableWithin.get(key) ?? Infinity) <= steps) return true;
    if ((this.unsolvableWithin.get(key) ?? 0) >= steps) return false;
    for (const action of candidateActions(state)) {
      if (++this.nodes > this.maxNodes) throw new BudgetExceeded();
      const { state: next, turns } = applyAction(state, action);
      if (turns.length === 0 || next.status === GameStatus.LOST) continue;
      if (next.status === GameStatus.CLEARED || this.solvable(next, steps - 1)) {
        this.solvableWithin.set(key, next.status === GameStatus.CLEARED ? 1 : steps);
        return true;
      }
    }
    this.unsolvableWithin.set(key, steps);
    return false;
  }
}

// How many steps the hero can still play without dying, up to `cap` (a cleared board counts as surviving)
export class Survival {
  private known = new Map<string, { steps: number; cap: number }>();

  steps(state: GameState, cap: number): number {
    if (cap === 0 || state.status === GameStatus.CLEARED) return cap;
    const key = stateKey(state);
    const known = this.known.get(key);
    if (known && (known.steps < known.cap || cap <= known.cap)) return Math.min(known.steps, cap);
    let best = 0;
    for (const child of safeChildren(state).values()) {
      best = Math.max(best, 1 + this.steps(child, cap - 1));
      if (best === cap) break;
    }
    this.known.set(key, { steps: best, cap });
    return best;
  }
}

// At each step along the solution, the late traps: bad plays (after them the puzzle can't be solved within `limit`
// steps in all) after which the hero can still play `horizon` steps without dying. Mistakes that don't show at once.
export function lateTraps(start: GameState, solution: Action[], limit: number, horizon: number): number[] {
  const oracle = new Solvability();
  const survival = new Survival();
  const traps: number[] = [];
  let state = start;
  for (const [i, action] of solution.entries()) {
    const children = [...safeChildren(state).values()];
    const bad = children.filter((child) => !oracle.solvable(child, limit - i - 1));
    traps.push(bad.filter((child) => survival.steps(child, horizon) === horizon).length);
    state = applyAction(state, action).state;
  }
  return traps;
}

// The fewest changes of direction among the solutions of exactly `steps` steps (the optimal ones, if `steps` is the
// shortest solution's length). Moves and walks have a direction; staying, waiting and tools don't, and don't break
// a straight line. Infinity if there's no solution of that length.
export function fewestTurns(start: GameState, steps: number): number {
  const memo = new Map<string, number>();

  function turns(state: GameState, stepsLeft: number, last: string): number {
    const key = `${stateKey(state)}#${stepsLeft}#${last}`;
    const known = memo.get(key);
    if (known !== undefined) return known;
    let best = Infinity;
    for (const action of candidateActions(state)) {
      const { state: next, turns: played } = applyAction(state, action);
      if (played.length === 0 || next.status === GameStatus.LOST) continue;
      const moving = action.type !== 'useTool' && (action.dir.dr !== 0 || action.dir.dc !== 0);
      const dir = moving ? `${action.dir.dr},${action.dir.dc}` : last;
      const turn = moving && last !== '' && dir !== last ? 1 : 0;
      if (next.status === GameStatus.CLEARED) {
        if (stepsLeft === 1) best = Math.min(best, turn);
      } else if (stepsLeft > 1) {
        best = Math.min(best, turn + turns(next, stepsLeft - 1, dir));
      }
    }
    memo.set(key, best);
    return best;
  }

  return turns(start, steps, '');
}

// Foes the solution spares to use them later: at some step a play kills the foe at once, but after it the puzzle
// can't be solved within `limit` steps in all, while the solution leaves it alive and later it dies crashing into
// another foe (so it was worth more alive). Returns how many different foes, and at how many steps.
export function sparedFoes(start: GameState, solution: Action[], limit: number): { foes: number; steps: number } {
  const killedBy = (state: GameState, action: Action) => {
    const { state: next, turns } = applyAction(state, action);
    const killed = turns.flat().flatMap((event) => (event.type === 'foeDied' ? [event] : []));
    return { next, turns, killed };
  };

  // When and how each foe dies along the solution
  const deaths = new Map<number, { step: number; cause: string }>();
  let state = start;
  for (const [i, action] of solution.entries()) {
    const { next, killed } = killedBy(state, action);
    for (const event of killed) deaths.set(event.id, { step: i, cause: event.cause });
    state = next;
  }

  const oracle = new Solvability();
  const spared = new Set<number>();
  let steps = 0;
  state = start;
  for (const [i, action] of solution.entries()) {
    let found = false;
    for (const other of candidateActions(state)) {
      const { next, turns, killed } = killedBy(state, other);
      if (turns.length === 0 || next.status === GameStatus.LOST || killed.length === 0) continue;
      if (oracle.solvable(next, limit - i - 1)) continue;
      for (const { id } of killed) {
        const death = deaths.get(id);
        if (death && death.step > i && death.cause === ObjectKind.FOE) {
          spared.add(id);
          found = true;
        }
      }
    }
    if (found) steps++;
    state = applyAction(state, action).state;
  }
  return { foes: spared.size, steps };
}
