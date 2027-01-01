// The campaign: the presets in order, from easy to hard, with only some of them open. See docs/reglas-del-juego.md,
// section 7, "Campaña".
import { applyAction } from './game';
import { PRESETS, type Guide, type Localized, type Preset } from './presets';
import { startPuzzle, type Puzzle } from './puzzle';
import { stateKey } from './search';
import { Settings } from './settings';
import { GameStatus, type Action } from './types';

// The order of the campaign, by preset id. To move a puzzle, move its line: nothing else depends on the order, and what
// each player solved is kept.
const ORDER = [
  'row-and-column',
  'shield',
  'Easy',
  'smile',
  'walk-and-wait',
  'Wait',
  'warm-up',
  'corner-teleport',
  'Snow',
  'corner-fort',
  'The fort',
  'round-fort',
  'crowd',
  'save-it',
  'Lothlorien',
  'stroll',
  'Mendieta',
  'Walk',
  'one-way',
  'bombs',
  'Gravity',
  'sixty',
  'Tronador',
  'long-way',
  'heart',
  'old-friends',
  'not-yet',
  'El Renegau',
  'one-bomb',
  'Taxi!!',
  'tight-start',
  'bodyguards',
  'Two ways',
  'the-plan',
  'Solve this one',
  'beginners-luck',
  'by-chance',
  'deja-vu',
  'once-more',
  'stubborn',
  'riddle',
  'seven-steps',
  'no-way-out',
  'head-scratcher',
  'impossible',
  'the-last-one',
];

export const CAMPAIGN: readonly Preset[] = ORDER.map((id) => {
  const preset = PRESETS.find((p) => p.id === id);
  if (!preset) throw new Error(`No preset with id ${id}`);
  return preset;
});

// The ids of the puzzles that can be played: the ones solved some time, and the first unsolved ones
export function openPresets(solved: ReadonlySet<string>): Set<string> {
  const unsolved = CAMPAIGN.filter(({ id }) => !solved.has(id)).slice(0, Settings.CAMPAIGN_OPEN_PUZZLES);
  return new Set([...CAMPAIGN.filter(({ id }) => solved.has(id)), ...unsolved].map(({ id }) => id));
}

export type Hint = { action: Action; text?: Localized<string> };

// The play to show to the player after the ones in `actions` (none yet: the first one), if the guide has it. Only while
// the board is as in the solution: with another play there's no hint until it's undone.
export function nextHint(puzzle: Puzzle, guide: Guide | undefined, actions: Action[]): Hint | undefined {
  const step = guide?.[actions.length + 1];
  const action = puzzle.solution?.[actions.length];
  if (!step || !action) return undefined;
  const key = keyAfter(puzzle, actions);
  if (key === undefined || key !== keyAfter(puzzle, puzzle.solution!.slice(0, actions.length))) return undefined;
  return { action, ...step };
}

// The state after the actions, or undefined if the game ended
function keyAfter(puzzle: Puzzle, actions: Action[]): string | undefined {
  let state = startPuzzle(puzzle);
  for (const action of actions) {
    if (state.status !== GameStatus.PLAYING) return undefined;
    state = applyAction(state, action).state;
  }
  return state.status === GameStatus.PLAYING ? stateKey(state) : undefined;
}
