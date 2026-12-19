// Puzzle measures for the generator and the metrics: survival, late traps, spared foes... A development tool: it's
// not part of the game. The search itself (shortestSolution, countSolutions, Solvability) is in src/engine/search.ts.
import { applyAction } from '../src/engine/game';
import { candidateActions, safeChildren, Solvability, stateKey } from '../src/engine/search';
import { GameStatus, ObjectKind, type Action, type GameState } from '../src/engine/types';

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
