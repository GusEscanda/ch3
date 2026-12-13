// The puzzle library, a screen of its own: own puzzles, received ones and presets, each with a small picture of its
// board, what it is and its actions (behind ⋮). Tapping a puzzle plays it.
// Built with textContent, not innerHTML: titles and names come from links, anyone could have written them.
import { libraryEntries, type Library, type LibraryEntry, type PuzzleOrigin } from '../engine/library';
import { puzzleProblems } from '../engine/puzzle';
import { ObjectKind } from '../engine/types';

export type LibraryHandlers = {
  onPlay: (id: string) => void;
  onShare: (id: string) => void;
  onDelete: (id: string) => void;
  onEdit: (id: string) => void;
  onScores: (id: string) => void;
  onReplay: (id: string) => void; // own puzzles with a solution
  onNew: () => void;
  onClose: () => void;
};

const SECTIONS: { origin: PuzzleOrigin; name: string }[] = [
  { origin: 'own', name: 'Mine' },
  { origin: 'received', name: 'Received' },
  { origin: 'preset', name: 'Presets' },
];

const THUMB_CELL = 2; // px per cell in the picture of the board
const THUMB_COLORS: Record<string, string> = {
  [ObjectKind.HERO]: '#8fd88a',
  [ObjectKind.FOE]: '#c9d6de',
  [ObjectKind.FIRE]: '#ff8a3d',
  [ObjectKind.TOOL]: '#40aa3a',
};

const BACK_ICON =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';

export class LibraryView {
  private readonly el: HTMLElement;
  private readonly list: HTMLElement;
  private readonly handlers: LibraryHandlers;
  private openActions: HTMLElement | undefined; // the actions of one puzzle, open

  constructor(el: HTMLElement, handlers: LibraryHandlers) {
    this.el = el;
    this.handlers = handlers;
    el.innerHTML = `
      <header class="library-top">
        <button type="button" class="icon-button" aria-label="Back to the game" title="Back (Esc)">${BACK_ICON}</button>
        <h1>Puzzles</h1>
        <button type="button" class="text-button">+ New</button>
      </header>
      <div class="library-list"></div>`;
    const [back, add] = el.querySelectorAll('button');
    back!.addEventListener('click', handlers.onClose);
    add!.addEventListener('click', handlers.onNew);
    this.list = el.querySelector('.library-list')!;
  }

  get isOpen(): boolean {
    return !this.el.hidden;
  }

  show(library: Library): void {
    const entries = libraryEntries(library);
    this.openActions = undefined;
    this.list.replaceChildren(
      ...SECTIONS.flatMap(({ origin, name }) => {
        const items = entries.filter((entry) => entry.origin === origin);
        if (items.length === 0) return [];
        const section = document.createElement('section');
        const h2 = document.createElement('h2');
        h2.textContent = name;
        section.append(h2, ...items.map((entry) => this.entryItem(entry)));
        return [section];
      }),
    );
    this.el.hidden = false;
    this.el.scrollTop = 0;
  }

  hide(): void {
    this.el.hidden = true;
  }

  // A short note at the top of the list (like "Link copied") that goes away by itself
  notice(text: string): void {
    const note = document.createElement('p');
    note.className = 'library-notice';
    note.textContent = text;
    this.list.before(note);
    setTimeout(() => note.remove(), 1500);
  }

  private entryItem(entry: LibraryEntry): HTMLElement {
    const { id, origin, puzzle, bestScores } = entry;
    const item = document.createElement('div');
    item.className = 'entry';

    const playable = puzzleProblems(puzzle).length === 0;
    const main = document.createElement('button');
    main.type = 'button';
    main.className = 'entry-main';
    main.disabled = !playable;
    main.title = playable ? 'Play' : "It can't be played yet: edit it";
    main.addEventListener('click', () => this.handlers.onPlay(id));

    const text = document.createElement('span');
    text.className = 'entry-text';
    const title = document.createElement('b');
    title.textContent = puzzle.title || 'Untitled';
    const meta = document.createElement('span');
    meta.textContent = details(entry);
    text.append(title, meta);

    const state = document.createElement('span');
    const [stateText, stateClass] = stateOf(entry);
    state.className = `entry-state ${stateClass}`;
    state.textContent = stateText;
    main.append(thumbnail(entry), text, state);

    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'icon-button entry-more';
    more.textContent = '⋮';
    more.setAttribute('aria-label', 'Actions');
    more.setAttribute('aria-expanded', 'false');

    const actions = document.createElement('div');
    actions.className = 'entry-actions';
    actions.hidden = true;
    const action = (label: string, onClick: () => void, danger = false) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      if (danger) b.className = 'cancel';
      b.addEventListener('click', onClick);
      actions.append(b);
      return b;
    };
    action('Play', () => this.handlers.onPlay(id)).disabled = !playable;
    action('Edit', () => this.handlers.onEdit(id));
    if (bestScores.length > 0) action('Scores', () => this.handlers.onScores(id));
    if (origin === 'own' && puzzle.solution) action('Replay', () => this.handlers.onReplay(id));
    if (puzzle.solution) action('Share', () => this.handlers.onShare(id));
    if (origin !== 'preset') action('Delete', () => this.handlers.onDelete(id), true);

    more.addEventListener('click', () => {
      const open = actions.hidden;
      if (this.openActions && this.openActions !== actions) this.openActions.hidden = true;
      actions.hidden = !open;
      more.setAttribute('aria-expanded', String(open));
      this.openActions = open ? actions : undefined;
    });

    const row = document.createElement('div');
    row.className = 'entry-row';
    row.append(main, more);
    item.append(row, actions);
    return item;
  }
}

// What the list says under the title
function details({ origin, puzzle, bestScores }: LibraryEntry): string {
  const best = bestScores[0] ? `best: ${steps(bestScores[0].steps)} (${bestScores[0].name})` : '';
  if (origin === 'own') {
    const solution = puzzle.solution ? `Solution: ${steps(puzzle.solution.length)}` : 'Draft · not solved yet';
    return [solution, best].filter(Boolean).join(' · ');
  }
  const by = puzzle.author ? `by ${puzzle.author}` : '';
  const author = puzzle.solution ? `author: ${steps(puzzle.solution.length)}` : '';
  return [puzzle.description.split('\n')[0] || by, best || author].filter(Boolean).join(' · ');
}

// The state on the right: a draft or shareable (own), solved or new (received, presets)
function stateOf({ origin, puzzle, bestScores }: LibraryEntry): [string, string] {
  if (origin === 'own') return puzzle.solution ? ['Shareable', 'ok'] : ['Draft', 'draft'];
  return bestScores.length > 0 ? ['Solved', 'ok'] : ['New', 'new'];
}

function thumbnail({ puzzle }: LibraryEntry): HTMLElement {
  const el = document.createElement('span');
  el.className = 'thumb';
  el.style.width = `${puzzle.cols * THUMB_CELL}px`;
  el.style.height = `${puzzle.rows * THUMB_CELL}px`;
  for (const obj of puzzle.objects) {
    const dot = document.createElement('i');
    dot.style.left = `${obj.pos.col * THUMB_CELL}px`;
    dot.style.top = `${obj.pos.row * THUMB_CELL}px`;
    dot.style.background = THUMB_COLORS[obj.kind] ?? '#888';
    el.append(dot);
  }
  return el;
}

export function steps(count: number): string {
  return count === 1 ? '1 step' : `${count} steps`;
}
