// The puzzle of the day: the same for everyone on the same (local) date, generated here, with no server. Each day
// draws its own candidates from a hash of the date, so neighbouring days don't share them. It takes a few seconds:
// the UI runs it in a Web Worker and keeps it by dailyKey. Changing DAILY or the generator changes every day's
// puzzle, past days included.
import { setTexts } from './editor';
import { findPuzzle, type GeneratorOptions } from './generator';
import type { Puzzle } from './puzzle';
import { Rng } from './random';

// The foes are drawn between minFoes and maxFoes, the same for all the candidates of a day
export const DAILY = {
  minFoes: 50,
  maxFoes: 60,
  options: { minSteps: 10, minDeadEnds: 80 } satisfies Partial<GeneratorOptions>, // no tools: the defaults
};

// 'YYYY-MM-DD', in the local time zone of `date`
export function dailyKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// The puzzle of the local date of `date`, with its shortest solution. A Promise so that, some day, it can come from
// a precomputed table without changing the callers.
export async function dailyPuzzle(date: Date): Promise<Puzzle> {
  const key = dailyKey(date);
  const rng = new Rng(hashText(key));
  const foes = DAILY.minFoes + rng.int(DAILY.maxFoes - DAILY.minFoes + 1);
  const puzzle = findPuzzle(rng, { ...DAILY.options, foes });
  return setTexts(puzzle, { title: `Daily ${key}`, author: 'Generator', description: '' });
}

// FNV-1a: a short text to a 32-bit seed
function hashText(text: string): number {
  let hash = 2166136261;
  for (const char of text) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
}
