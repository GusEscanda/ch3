// The puzzle library as data. The engine can't use localStorage: the UI stores and reads the text of
// serializeLibrary / parseLibrary. Pure functions: they return a new library and never modify the one they get.
// See docs/reglas-del-juego.md, section 7, "Biblioteca de puzzles".
// The presets come with the code and aren't stored: libraryEntries combines them with the stored puzzles, and only
// their best scores and own solutions are stored.
import { CAMPAIGN, openPresets } from './campaign';
import { draftProblems, PUZZLE_TOOLS, verifySolution, type Puzzle } from './puzzle';
import { decodeActions, encodeActions, puzzleFromPayload, puzzleToPayload } from './puzzleCodec';
import type { Guide, Preset } from './presets';
import { ObjectKind, type Action } from './types';

export const LIBRARY_FORMAT_VERSION = 1;
export const MAX_BEST_SCORES = 10;

// own: made in the editor or saved from a game, it can be edited. received: from a link. Both can be removed.
// received and preset are read only: editing them makes an own copy (see editCopy in editor.ts).
export type PuzzleOrigin = 'own' | 'received' | 'preset';

export type BestScore = { name: string; steps: number };

// What only a preset has
export type CampaignInfo = Pick<Preset, 'kind' | 'texts'> & {
  number: number; // its place in the campaign, from 1. Changes if the order does: to identify a preset, use its id
  open: boolean; // whether it can be played yet (see openPresets)
  guide?: Guide; // the plays to show to the player: see nextHint in campaign.ts
};

export type LibraryEntry = {
  id: string; // a preset's is 'preset:' + its id
  origin: PuzzleOrigin;
  puzzle: Puzzle;
  // Whether the player solved it (see isSolved). Worked out from the rest, not stored.
  solved: boolean;
  bestScores: BestScore[]; // from fewer to more steps; on a tie, first the one that came earlier
  // The player's shortest solution in this browser, if they solved it. Not the author's one (puzzle.solution), not even
  // in an own puzzle.
  ownSolution?: Action[];
  campaign?: CampaignInfo; // presets only
};

// An entry as the library keeps it
type KeptEntry = Omit<LibraryEntry, 'solved' | 'campaign'>;

export type Library = {
  entries: KeptEntry[]; // own and received, in the order they were added
  presetScores: Record<string, BestScore[]>; // by preset id
  presetSolutions: Record<string, Action[]>; // the own solutions, by preset id
  nextId: number;
};

export function emptyLibrary(): Library {
  return { entries: [], presetScores: {}, presetSolutions: {}, nextId: 1 };
}

// Own puzzles first, then received ones, the newest first in both; then the presets, in the order of the campaign
export function libraryEntries(library: Library): LibraryEntry[] {
  const newest = library.entries.map((entry) => ({ ...entry, solved: isSolved(entry) })).reverse();
  return [
    ...newest.filter((entry) => entry.origin === 'own'),
    ...newest.filter((entry) => entry.origin === 'received'),
    ...presetEntries(library),
  ];
}

// With an own solution or, if it was solved before they were stored, best scores. An own puzzle also with the author's
// solution: it only has one if it was solved in the editor or playing it.
function isSolved({ origin, puzzle, bestScores, ownSolution }: KeptEntry): boolean {
  return ownSolution !== undefined || bestScores.length > 0 || (origin === 'own' && puzzle.solution !== undefined);
}

export function getEntry(library: Library, id: string): LibraryEntry | undefined {
  return libraryEntries(library).find((entry) => entry.id === id);
}

// A new own puzzle (a draft is fine)
export function addPuzzle(library: Library, puzzle: Puzzle): { library: Library; id: string } {
  return addEntry(library, puzzle, 'own');
}

// A puzzle opened from a link. If the library already has it (the same puzzle, whatever its solution), it isn't
// added again: the id is the one it had.
export function addReceived(library: Library, puzzle: Puzzle): { library: Library; id: string } {
  const key = puzzleKey(puzzle);
  const existing = libraryEntries(library).find((entry) => keysOf(entry).includes(key));
  if (existing) return { library, id: existing.id };
  return addEntry(library, puzzle, 'received');
}

// Only an own puzzle can be modified. Its own solution stays only if it still solves it, and its best scores only if
// the board and the stock are the same: with others, they are of another puzzle.
export function updatePuzzle(library: Library, id: string, puzzle: Puzzle): Library {
  const entry = storedEntry(library, id);
  if (entry.origin !== 'own') throw new Error(`A ${entry.origin} puzzle can't be modified: edit a copy`);
  checkDraft(puzzle);
  const { ownSolution, ...rest } = entry;
  const bestScores = boardKey(puzzle) === boardKey(entry.puzzle) ? entry.bestScores : [];
  return replaceEntry(library, { ...rest, puzzle, bestScores, ...validOwnSolution(puzzle, ownSolution) });
}

// Presets can't be removed
export function removePuzzle(library: Library, id: string): Library {
  storedEntry(library, id);
  return { ...library, entries: library.entries.filter((entry) => entry.id !== id) };
}

// Whether a solution in these steps gets into the best scores (so the UI asks for the name)
export function entersBestScores(entry: LibraryEntry, steps: number): boolean {
  const scores = entry.bestScores;
  return scores.length < MAX_BEST_SCORES || steps < scores[scores.length - 1]!.steps;
}

// After the ones with the same steps. If it doesn't get in, returns the same library.
export function addBestScore(library: Library, id: string, name: string, steps: number): Library {
  if (!(Number.isInteger(steps) && steps > 0)) throw new Error(`Invalid steps: ${steps}`);
  const entry = getEntry(library, id);
  if (!entry) throw new Error(`No puzzle with id ${id}`);
  if (!entersBestScores(entry, steps)) return library;
  const scores = [...entry.bestScores];
  const index = scores.findIndex((score) => score.steps > steps);
  scores.splice(index < 0 ? scores.length : index, 0, { name, steps });
  const bestScores = scores.slice(0, MAX_BEST_SCORES);
  if (entry.origin === 'preset') return { ...library, presetScores: { ...library.presetScores, [id]: bestScores } };
  return replaceEntry(library, { ...storedEntry(library, id), bestScores });
}

// To call whenever a puzzle of the library is solved, whether or not it gets into the best scores. Keeps the shortest
// solution (on a tie, the old one). If it isn't better, or doesn't solve the puzzle, returns the same library.
export function recordOwnSolution(library: Library, id: string, actions: Action[]): Library {
  const entry = getEntry(library, id);
  if (!entry) throw new Error(`No puzzle with id ${id}`);
  if (entry.ownSolution && entry.ownSolution.length <= actions.length) return library;
  if (!verifySolution(entry.puzzle, actions).ok) return library;
  const ownSolution = [...actions];
  if (entry.origin === 'preset') {
    return { ...library, presetSolutions: { ...library.presetSolutions, [id]: ownSolution } };
  }
  return replaceEntry(library, { ...storedEntry(library, id), ownSolution });
}

type StoredEntry = {
  id: string;
  origin: PuzzleOrigin;
  puzzle: unknown;
  bestScores: BestScore[];
  ownSolution?: string; // see encodeActions
};

export function serializeLibrary(library: Library): string {
  return JSON.stringify({
    version: LIBRARY_FORMAT_VERSION,
    nextId: library.nextId,
    entries: library.entries.map(
      ({ ownSolution, ...entry }): StoredEntry => ({
        ...entry,
        puzzle: puzzleToPayload(entry.puzzle),
        ...(ownSolution && { ownSolution: encodeActions(ownSolution) }),
      }),
    ),
    presetScores: library.presetScores,
    presetSolutions: Object.fromEntries(
      Object.entries(library.presetSolutions).map(([id, actions]) => [id, encodeActions(actions)]),
    ),
  });
}

// Never throws: damaged data is left out (a damaged puzzle, a damaged score, a score of a preset that no longer
// exists, an own solution that doesn't solve its puzzle), and text that isn't a library at all gives an empty one
export function parseLibrary(text: string | null): Library {
  let data: unknown;
  try {
    data = JSON.parse(text ?? '');
  } catch {
    return emptyLibrary();
  }
  if (!isRecord(data) || data.version !== LIBRARY_FORMAT_VERSION) return emptyLibrary();

  const entries: KeptEntry[] = [];
  const ids = new Set(CAMPAIGN.map(presetId));
  for (const item of Array.isArray(data.entries) ? data.entries : []) {
    const entry = parseEntry(item);
    if (entry && !ids.has(entry.id)) {
      entries.push(entry);
      ids.add(entry.id);
    }
  }

  const presetScores: Record<string, BestScore[]> = {};
  if (isRecord(data.presetScores)) {
    for (const preset of CAMPAIGN) {
      const scores = parseScores(data.presetScores[presetId(preset)]);
      if (scores.length > 0) presetScores[presetId(preset)] = scores;
    }
  }

  const presetSolutions: Record<string, Action[]> = {};
  if (isRecord(data.presetSolutions)) {
    for (const preset of CAMPAIGN) {
      const { ownSolution } = parseOwnSolution(preset.puzzle, data.presetSolutions[presetId(preset)]);
      if (ownSolution) presetSolutions[presetId(preset)] = ownSolution;
    }
  }

  // Never reuse an id, even if nextId is damaged
  const maxId = Math.max(0, ...entries.map((entry) => Number(entry.id)).filter(Number.isInteger));
  const nextId = Number.isInteger(data.nextId) && (data.nextId as number) > maxId ? (data.nextId as number) : maxId + 1;
  return { entries, presetScores, presetSolutions, nextId };
}

function parseEntry(item: unknown): KeptEntry | undefined {
  if (!isRecord(item)) return undefined;
  const { id, origin } = item;
  if (typeof id !== 'string' || id.startsWith('preset:') || (origin !== 'own' && origin !== 'received')) return undefined;
  let puzzle: Puzzle;
  try {
    puzzle = puzzleFromPayload(item.puzzle);
  } catch {
    return undefined;
  }
  if (draftProblems(puzzle).length > 0) return undefined;
  return { id, origin, puzzle, bestScores: parseScores(item.bestScores), ...parseOwnSolution(puzzle, item.ownSolution) };
}

function parseOwnSolution(puzzle: Puzzle, data: unknown): Pick<LibraryEntry, 'ownSolution'> {
  if (typeof data !== 'string') return {};
  try {
    return validOwnSolution(puzzle, decodeActions(data));
  } catch {
    return {};
  }
}

// The field of the entry, or nothing (no key at all) if there is no solution or it doesn't solve the puzzle: the puzzle
// was edited, the data is damaged or the rules changed
function validOwnSolution(puzzle: Puzzle, ownSolution: Action[] | undefined): Pick<LibraryEntry, 'ownSolution'> {
  return ownSolution && verifySolution(puzzle, ownSolution).ok ? { ownSolution } : {};
}

function parseScores(data: unknown): BestScore[] {
  if (!Array.isArray(data)) return [];
  const scores = data.flatMap((item): BestScore[] => {
    if (!isRecord(item)) return [];
    const { name, steps } = item;
    if (typeof name !== 'string' || !(Number.isInteger(steps) && (steps as number) > 0)) return [];
    return [{ name, steps: steps as number }];
  });
  // A stable sort keeps the order of the ties
  return scores.sort((a, b) => a.steps - b.steps).slice(0, MAX_BEST_SCORES);
}

function presetEntries(library: Library): LibraryEntry[] {
  const kept = CAMPAIGN.map((preset) => {
    const id = presetId(preset);
    const ownSolution = library.presetSolutions[id];
    const bestScores = library.presetScores[id] ?? [];
    const entry: KeptEntry = { id, origin: 'preset', puzzle: preset.puzzle, bestScores, ...(ownSolution && { ownSolution }) };
    return { preset, entry, solved: isSolved(entry) };
  });
  const open = openPresets(new Set(kept.flatMap(({ preset, solved }) => (solved ? [preset.id] : []))));
  return kept.map(({ preset: { id, kind, texts, guide }, entry, solved }, index) => ({
    ...entry,
    solved,
    campaign: { kind, texts, number: index + 1, open: open.has(id), ...(guide && { guide }) },
  }));
}

function presetId(preset: Preset): string {
  return `preset:${preset.id}`;
}

function addEntry(library: Library, puzzle: Puzzle, origin: PuzzleOrigin): { library: Library; id: string } {
  checkDraft(puzzle);
  const id = String(library.nextId);
  const entry: KeptEntry = { id, origin, puzzle, bestScores: [] };
  return { library: { ...library, entries: [...library.entries, entry], nextId: library.nextId + 1 }, id };
}

// An own or received puzzle: presets can't be modified or removed
function storedEntry(library: Library, id: string): KeptEntry {
  const entry = library.entries.find((entry) => entry.id === id);
  if (entry) return entry;
  if (getEntry(library, id)) throw new Error(`A preset can't be modified or removed`);
  throw new Error(`No puzzle with id ${id}`);
}

function replaceEntry(library: Library, entry: KeptEntry): Library {
  return { ...library, entries: library.entries.map((old) => (old.id === entry.id ? entry : old)) };
}

function checkDraft(puzzle: Puzzle): void {
  const problems = draftProblems(puzzle);
  if (problems.length > 0) throw new Error(`Invalid puzzle: ${problems.join('; ')}`);
}

// A preset has one per language: its link may have the texts in any of them
function keysOf({ puzzle, campaign }: LibraryEntry): string[] {
  return campaign ? Object.values(campaign.texts).map((texts) => puzzleKey({ ...puzzle, ...texts })) : [puzzleKey(puzzle)];
}

// The texts, the board and the stock. Leaves the solution out.
function puzzleKey(puzzle: Puzzle): string {
  const { title, author, description } = puzzle;
  return JSON.stringify([title, author, description, boardKey(puzzle)]);
}

// The board and the stock, the same for any order of the objects
function boardKey(puzzle: Puzzle): string {
  const toolStock = PUZZLE_TOOLS.map((tool) => puzzle.toolStock[tool]);
  const objects = puzzle.objects
    .map((obj) => `${obj.kind === ObjectKind.TOOL ? obj.tool : obj.kind}@${obj.pos.row},${obj.pos.col}`)
    .sort();
  return JSON.stringify([toolStock, objects]);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
