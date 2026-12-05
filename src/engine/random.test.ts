import { describe, expect, it } from 'vitest';
import { nextRandom } from './random';

describe('nextRandom', () => {
  it('is reproducible from the same state', () => {
    expect(nextRandom(42)).toEqual(nextRandom(42));
  });

  it('gives numbers in [0, 1) spread over the whole range', () => {
    let state = 1;
    const values: number[] = [];
    for (let i = 0; i < 1000; i++) {
      const result = nextRandom(state);
      values.push(result.value);
      state = result.state;
    }
    expect(values.every((v) => v >= 0 && v < 1)).toBe(true);
    expect(Math.min(...values)).toBeLessThan(0.01);
    expect(Math.max(...values)).toBeGreaterThan(0.99);
    expect(new Set(values).size).toBe(values.length);
  });
});
