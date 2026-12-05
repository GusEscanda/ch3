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
