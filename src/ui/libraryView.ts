// The puzzle library as a list, shown in a message card: every puzzle with its buttons.
// Built with textContent, not innerHTML: titles and names come from links, anyone could have written them.
import { libraryEntries, type Library, type LibraryEntry } from '../engine/library';
import { puzzleProblems } from '../engine/puzzle';

// A missing handler hides its button
export type LibraryHandlers = {
  onPlay: (id: string) => void;
  onShare: (id: string) => void;
  onDelete: (id: string) => void;
  onEdit?: (id: string) => void;
  onScores?: (id: string) => void;
  onReplay?: (id: string) => void; // own puzzles with a solution
  onNew?: () => void;
  onClose: () => void;
};

const ORIGIN_NAMES = { preset: 'preset', own: 'mine', received: 'received' } as const;

export function libraryList(library: Library, handlers: LibraryHandlers): HTMLElement {
  const el = document.createElement('div');
  el.className = 'library';
  const list = document.createElement('ul');
  for (const entry of libraryEntries(library)) list.append(entryItem(entry, handlers));
  el.append(list);
  const buttons = document.createElement('div');
  buttons.className = 'buttons';
  if (handlers.onNew) buttons.append(button('New puzzle', handlers.onNew));
  buttons.append(button('Close', handlers.onClose));
  el.append(buttons);
  return el;
}

function entryItem(entry: LibraryEntry, handlers: LibraryHandlers): HTMLElement {
  const { id, origin, puzzle, bestScores } = entry;
  const item = document.createElement('li');
  const title = document.createElement('b');
  title.textContent = puzzle.title || 'Untitled';
  const details = [ORIGIN_NAMES[origin], puzzle.solution ? steps(puzzle.solution.length) : 'draft'];
  if (bestScores[0]) details.push(`best ${bestScores[0].steps} (${bestScores[0].name})`);
  const info = document.createElement('span');
  info.textContent = details.join(' · ');
  item.append(title, info);

  const buttons = document.createElement('div');
  buttons.className = 'buttons';
  const play = button('Play', () => handlers.onPlay(id));
  play.disabled = puzzleProblems(puzzle).length > 0;
  buttons.append(play);
  if (handlers.onEdit) buttons.append(button('Edit', () => handlers.onEdit!(id)));
  if (handlers.onScores && bestScores.length > 0) buttons.append(button('Scores', () => handlers.onScores!(id)));
  if (handlers.onReplay && origin === 'own' && puzzle.solution) {
    buttons.append(button('Replay', () => handlers.onReplay!(id)));
  }
  if (puzzle.solution) buttons.append(button('Share', () => handlers.onShare(id)));
  if (origin !== 'preset') buttons.append(button('Delete', () => handlers.onDelete(id)));
  item.append(buttons);
  return item;
}

export function steps(count: number): string {
  return count === 1 ? '1 step' : `${count} steps`;
}

function button(label: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}
