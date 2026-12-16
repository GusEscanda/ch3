// The puzzle of the day (docs/reglas-del-juego.md, section 7). The engine makes it, but it takes seconds: it's made in
// a Web Worker (dailyWorker.ts), as soon as the app opens, and kept in localStorage, so it's made once a day. Only
// today's is kept.
import { dailyKey } from '../engine/dailyPuzzle';
import type { DailyWorkerReply } from './dailyWorker';
import { lang } from './i18n';
import { loadDaily, saveDaily, withSolution, type DailyRecord, type SolvedPuzzle } from './storage';

// The month short: in the stats on top, a long one didn't fit next to the others and was cut
const DAY_FORMAT = new Intl.DateTimeFormat(lang, { month: 'short', day: 'numeric' });

// What is stored rules: it's read every time, because another tab of the game can change it. The copy in memory is
// for when localStorage can't be used.
export class Daily {
  private record: DailyRecord | undefined; // the last one made or solved here
  private making: { date: string; promise: Promise<DailyRecord> } | undefined;
  private readonly onChange: () => void;

  // onChange: making today's puzzle ended, made or not (to update what shows it)
  constructor(onChange: () => void) {
    this.onChange = onChange;
  }

  // Today's, if it's made
  get today(): DailyRecord | undefined {
    return this.find(todayKey());
  }

  // Whether today's is being made now
  get isMaking(): boolean {
    return this.making?.date === todayKey();
  }

  // Today's, making it if it isn't (only once: the calls while it's being made get the same one). If it fails, the
  // next call tries again.
  get(): Promise<DailyRecord> {
    const now = new Date();
    const date = dailyKey(now);
    const record = this.find(date);
    if (record) return Promise.resolve(record);
    if (this.making?.date !== date) {
      const promise: Promise<DailyRecord> = make(now)
        .then((puzzle) => this.made({ date, puzzle }))
        .finally(() => {
          if (this.making?.promise === promise) this.making = undefined;
          this.onChange();
        });
      this.making = { date, promise };
    }
    return this.making.promise;
  }

  // A solution of the puzzle of that date, in that many steps: keeps the fewest. Returns the best so far.
  solved(date: string, steps: number): number {
    const record = this.find(date);
    if (!record) return steps;
    if (record.best !== undefined && record.best <= steps) return record.best;
    this.save({ ...record, best: steps });
    return steps;
  }

  private made(record: DailyRecord): DailyRecord | Promise<DailyRecord> {
    // Made for a day that's over (the app was open at midnight): today's is the one wanted
    if (record.date !== todayKey()) return this.get();
    // Another tab may have made it first, and it may have a best already
    const kept = this.find(record.date);
    if (kept) return kept;
    this.save(record);
    return record;
  }

  private find(date: string): DailyRecord | undefined {
    return [loadDaily(), this.record].find((record) => record?.date === date);
  }

  private save(record: DailyRecord): void {
    this.record = record;
    saveDaily(record);
  }
}

// The date of today, as dailyKey gives it
export function todayKey(): string {
  return dailyKey(new Date());
}

// 'Dec 15' (or '15 dic') for '2026-12-15'
export function dayName(date: string): string {
  return DAY_FORMAT.format(new Date(`${date}T00:00`));
}

// The puzzle of the day of `date`, made in a Web Worker
function make(date: Date): Promise<SolvedPuzzle> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./dailyWorker.ts', import.meta.url), { type: 'module' });
    worker.addEventListener('message', (event: MessageEvent<DailyWorkerReply>) => {
      worker.terminate();
      const puzzle = 'puzzle' in event.data ? withSolution(event.data.puzzle) : undefined;
      if (puzzle) resolve(puzzle);
      else reject(new Error('error' in event.data ? event.data.error : 'The puzzle came without its solution'));
    });
    worker.addEventListener('error', (event) => {
      worker.terminate();
      reject(new Error(event.message || 'The worker failed'));
    });
    worker.postMessage(date.getTime());
  });
}
