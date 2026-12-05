// Seeded pseudo random generator (mulberry32). Its whole state is a 32-bit integer that lives in GameState,
// so the engine stays pure and a game can be reproduced from its seed.

// Returns a number in [0, 1) and the next state of the generator
export function nextRandom(state: number): { value: number; state: number } {
  const next = (state + 0x6d2b79f5) | 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, state: next };
}

// Convenience wrapper for code that draws many numbers in a row. Read `state` back when done.
export class Rng {
  state: number;

  constructor(state: number) {
    this.state = state | 0;
  }

  // A number in [0, 1)
  next(): number {
    const { value, state } = nextRandom(this.state);
    this.state = state;
    return value;
  }

  // An integer in [0, n)
  int(n: number): number {
    return Math.floor(this.next() * n);
  }

  // Normal distribution (Box-Muller)
  normal(mu: number, sigma: number): number {
    const u1 = 1 - this.next(); // (0, 1]: avoids log(0)
    const u2 = this.next();
    return mu + sigma * Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  }

  // The first `count` items of a random permutation of `items` (partial Fisher-Yates); doesn't modify `items`
  sample<T>(items: readonly T[], count: number): T[] {
    if (count > items.length) throw new Error(`Cannot take ${count} items out of ${items.length}`);
    const copy = [...items];
    for (let i = 0; i < count; i++) {
      const j = i + this.int(copy.length - i);
      [copy[i], copy[j]] = [copy[j]!, copy[i]!];
    }
    return copy.slice(0, count);
  }
}
