// A short-sighted player, to tell how hard a puzzle is for a person: it only looks a few steps ahead, avoids dying
// within them and goes for the plays that kill the most foes. If it often solves a puzzle, the puzzle is easy.
// A development tool: it's not part of the game.
import { Rng } from '../src/engine/random';
import { GameStatus, ObjectKind, type GameState } from '../src/engine/types';
import { stateKey } from '../src/engine/search';
import { safeChildren } from './solver';

const WIN = 1000; // clearing the board is worth more than any number of kills

function foesLeft(state: GameState): number {
  return state.objects.filter((obj) => obj.kind === ObjectKind.FOE).length;
}

export class ShortSightedPlayer {
  private values = new Map<string, number>(); // `${state}#${steps}` -> value (see value)
  private children = new Map<string, GameState[]>();

  // lookahead: how many steps ahead it looks (1 = only the next play). greedy: it goes for kills; if not, it only
  // avoids dying (and still takes a play that clears the board)
  constructor(
    private readonly lookahead: number,
    private readonly greedy = true,
  ) {}

  // Plays once from `start`, breaking ties with `seed`. Returns the steps it took, or undefined if it died or
  // didn't clear the board within `maxSteps`.
  play(start: GameState, maxSteps: number, seed: number): number | undefined {
    const rng = new Rng(seed);
    let state = start;
    for (let step = 1; step <= maxSteps; step++) {
      const options = this.safeChildrenOf(state);
      if (options.length === 0) return undefined; // every play kills the hero
      const scored = options.map((child) => ({ child, score: this.kills(state, child) + this.value(child, this.lookahead - 1) }));
      const best = Math.max(...scored.map((s) => s.score));
      if (best === -Infinity) return undefined; // it sees no way to survive
      const top = scored.filter((s) => s.score === best);
      state = top[rng.int(top.length)]!.child;
      if (state.status === GameStatus.CLEARED) return step;
    }
    return undefined;
  }

  // The most it can get within `steps` more steps without dying, as far as it looks: kills, plus WIN if it clears
  // the board. -Infinity if every line it sees kills the hero.
  private value(state: GameState, steps: number): number {
    if (state.status === GameStatus.CLEARED) return WIN;
    if (steps === 0) return 0;
    const key = `${stateKey(state)}#${steps}`;
    const known = this.values.get(key);
    if (known !== undefined) return known;
    let best = -Infinity;
    for (const child of this.safeChildrenOf(state)) {
      best = Math.max(best, this.kills(state, child) + this.value(child, steps - 1));
    }
    this.values.set(key, best);
    return best;
  }

  private kills(state: GameState, child: GameState): number {
    if (child.status === GameStatus.CLEARED) return WIN;
    return this.greedy ? foesLeft(state) - foesLeft(child) : 0;
  }

  private safeChildrenOf(state: GameState): GameState[] {
    const key = stateKey(state);
    let children = this.children.get(key);
    if (!children) {
      children = [...safeChildren(state).values()];
      this.children.set(key, children);
    }
    return children;
  }
}
