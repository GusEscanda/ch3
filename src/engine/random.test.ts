import { describe, expect, it } from 'vitest';
import { nextRandom, Rng } from './random';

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

describe('Rng', () => {
  it('draws integers in [0, n)', () => {
    const rng = new Rng(3);
    const values = Array.from({ length: 1000 }, () => rng.int(6));
    expect(new Set(values)).toEqual(new Set([0, 1, 2, 3, 4, 5]));
  });

  it('draws from a normal distribution', () => {
    const rng = new Rng(5);
    const values = Array.from({ length: 5000 }, () => rng.normal(10, 2));
    const mean = values.reduce((a, b) => a + b) / values.length;
    const sd = Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length);
    expect(mean).toBeCloseTo(10, 0);
    expect(sd).toBeCloseTo(2, 0);
  });

  it('samples distinct items without modifying the original', () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8];
    const sample = new Rng(9).sample(items, 5);
    expect(new Set(sample).size).toBe(5);
    expect(sample.every((x) => items.includes(x))).toBe(true);
    expect(items).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(() => new Rng(9).sample(items, 9)).toThrow();
  });
});
