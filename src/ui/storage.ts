// What the game keeps in localStorage. It can be unavailable (private mode, blocked site data): the game works anyway.
import { parseLibrary, serializeLibrary, type Library } from '../engine/library';
import { puzzleProblems, type Puzzle } from '../engine/puzzle';
import { puzzleFromPayload, puzzleToPayload } from '../engine/puzzleCodec';
import type { Action } from '../engine/types';

const LIBRARY_KEY = 'chase.library';
const NAME_KEY = 'chase.name'; // the last name used, as an author or in the best scores
const SWIPE_LINE_KEY = 'chase.swipeLine'; // the option of the menu that shows the line of the swipe
const DAILY_KEY = 'chase.daily'; // the puzzle of the day, with the player's best
const DAILY_BANNER_KEY = 'chase.dailyBanner'; // the date the banner of the puzzle of the day was closed
const LANG_KEY = 'chase.lang'; // the language chosen in the menu (none: the browser's)
const PUZZLE_GOAL_KEY = 'chase.puzzleGoal'; // whether the card of a puzzle already said what the goal is

// A puzzle with its solution
export type SolvedPuzzle = Puzzle & { solution: Action[] };

// The puzzle of the day of a date (dailyKey), with its shortest solution (the best possible), and the fewest steps
// the player solved it in. The puzzle is kept, not only the date: another version of the generator can give another
// puzzle for the same date.
export type DailyRecord = { date: string; puzzle: SolvedPuzzle; best?: number };

export function loadLibrary(): Library {
  return parseLibrary(read(LIBRARY_KEY));
}

export function saveLibrary(library: Library): void {
  write(LIBRARY_KEY, serializeLibrary(library));
}

export function loadName(): string {
  return read(NAME_KEY) ?? '';
}

export function saveName(name: string): void {
  write(NAME_KEY, name);
}

// The line of the swipe is opt-in: off unless it was turned on
export function loadSwipeLine(): boolean {
  return read(SWIPE_LINE_KEY) === 'on';
}

export function saveSwipeLine(on: boolean): void {
  write(SWIPE_LINE_KEY, on ? 'on' : 'off');
}

// Only one is kept: the one of a new day replaces it. Damaged, or without its solution, it's as if there were none.
export function loadDaily(): DailyRecord | undefined {
  try {
    const data: unknown = JSON.parse(read(DAILY_KEY) ?? 'null');
    if (typeof data !== 'object' || data === null) return undefined;
    const { date, puzzle: payload, best } = data as Record<string, unknown>;
    const puzzle = withSolution(puzzleFromPayload(payload));
    if (typeof date !== 'string' || !puzzle || puzzleProblems(puzzle).length > 0) return undefined;
    return Number.isInteger(best) && (best as number) > 0 ? { date, puzzle, best: best as number } : { date, puzzle };
  } catch {
    return undefined;
  }
}

export function saveDaily({ date, puzzle, best }: DailyRecord): void {
  write(DAILY_KEY, JSON.stringify({ date, puzzle: puzzleToPayload(puzzle), best }));
}

// The date (dailyKey) the banner was closed on: it doesn't show again that day
export function loadDailyBannerClosed(): string {
  return read(DAILY_BANNER_KEY) ?? '';
}

export function saveDailyBannerClosed(date: string): void {
  write(DAILY_BANNER_KEY, date);
}

// The code of the language ('en', 'es'), as it was saved: i18n.ts checks it
export function loadLang(): string | undefined {
  return read(LANG_KEY) ?? undefined;
}

// False if it couldn't be saved
export function saveLang(lang: string): boolean {
  return write(LANG_KEY, lang);
}

// The goal of the puzzles is told once, on the card of the first one played
export function loadPuzzleGoalSeen(): boolean {
  return read(PUZZLE_GOAL_KEY) === 'seen';
}

export function savePuzzleGoalSeen(): void {
  write(PUZZLE_GOAL_KEY, 'seen');
}

// The puzzle as a SolvedPuzzle, or undefined if it has no solution
export function withSolution(puzzle: Puzzle): SolvedPuzzle | undefined {
  return puzzle.solution ? { ...puzzle, solution: puzzle.solution } : undefined;
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

// False if it couldn't be written (most callers can ignore it: the game works anyway)
function write(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}
