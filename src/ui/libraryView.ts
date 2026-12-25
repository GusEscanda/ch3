// The puzzle library, a screen of its own: the puzzle of the day on top, then a filter, and own puzzles, received
// ones and presets, each with a small picture of its board, what it is and its actions (behind ⋮, in a bubble over it,
// only icons). Tapping a puzzle plays it, or edits it if it can't be played yet; editing one that can be played is
// the Edit button of playing it.
// Built with textContent, not innerHTML: titles and names come from links, anyone could have written them.
import { newPuzzle } from '../engine/editor';
import { libraryEntries, type Library, type LibraryEntry, type PuzzleOrigin } from '../engine/library';
import { puzzleProblems, type Puzzle } from '../engine/puzzle';
import { ObjectKind } from '../engine/types';
import { dayName, todayKey } from './daily';
import { icon, ICONS, showNotice } from './hud';
import { t } from './i18n';
import type { DailyRecord } from './storage';

export type LibraryHandlers = {
  onPlay: (id: string) => void;
  onDaily: () => void; // the puzzle of the day, made or not yet
  onShare: (id: string) => void;
  onDelete: (id: string) => void;
  onEdit: (id: string) => void; // a draft that can't be played yet
  onScores: (id: string) => void;
  onReplay: (id: string) => void; // own puzzles with a solution
  onNew: () => void;
  onClose: () => void;
};

const SECTIONS: { origin: PuzzleOrigin; name: string }[] = [
  { origin: 'own', name: t.mine },
  { origin: 'received', name: t.received },
  { origin: 'preset', name: t.presets },
];

// What the list shows: every section, or only one
type Filter = PuzzleOrigin | 'all';

const THUMB_CELL = 2; // px per cell in the picture of the board
const THUMB_COLORS: Record<string, string> = {
  [ObjectKind.HERO]: '#8fd88a',
  [ObjectKind.FOE]: '#c9d6de',
  [ObjectKind.FIRE]: '#ff8a3d',
  [ObjectKind.TOOL]: '#40aa3a',
};

export class LibraryView {
  private readonly el: HTMLElement;
  private readonly list: HTMLElement;
  private readonly handlers: LibraryHandlers;
  private readonly sections = document.createElement('div'); // the sections the filter shows
  private entries: LibraryEntry[] = [];
  private filter: Filter = 'all'; // kept while the app is open: loading the page shows all again
  private openMenu: { menu: HTMLElement; more: HTMLButtonElement } | undefined; // the actions of one puzzle, open
  private daily: HTMLElement | undefined; // the section of the puzzle of the day

  constructor(el: HTMLElement, handlers: LibraryHandlers) {
    this.el = el;
    this.handlers = handlers;
    el.innerHTML = `
      <header class="library-top">
        <button type="button" class="icon-button">${icon(ICONS.back)}</button>
        <h1></h1>
        <button type="button" class="text-button"></button>
      </header>
      <div class="library-list"></div>`;
    const [back, add] = el.querySelectorAll('button');
    back!.setAttribute('aria-label', t.backToGame);
    back!.title = `${t.back} (Esc)`;
    back!.addEventListener('click', handlers.onClose);
    el.querySelector('h1')!.textContent = t.puzzles;
    add!.textContent = t.newPuzzle;
    add!.addEventListener('click', handlers.onNew);
    this.list = el.querySelector('.library-list')!;
    // With the menu of a puzzle open, a tap anywhere else only closes it: it doesn't also play the puzzle under it. The
    // ⋮ of another puzzle does go on, to open its own.
    el.addEventListener(
      'click',
      (event) => {
        const target = event.target as Element;
        if (!this.openMenu || this.openMenu.menu.contains(target) || target.closest('.entry-more')) return;
        this.closeMenu();
        event.stopPropagation();
        event.preventDefault();
      },
      true,
    );
  }

  get isOpen(): boolean {
    return !this.el.hidden;
  }

  // daily: today's puzzle of the day, or undefined if it isn't made (makingDaily: it's being made)
  show(library: Library, daily: DailyRecord | undefined, makingDaily: boolean): void {
    this.entries = libraryEntries(library);
    this.daily = this.dailySection(daily, makingDaily);
    // Only the kinds the library has; with only one, there's nothing to filter
    const kinds = SECTIONS.filter(({ origin }) => this.entries.some((entry) => entry.origin === origin));
    if (kinds.length < 2 || !kinds.some(({ origin }) => origin === this.filter)) this.filter = 'all';
    this.list.replaceChildren(this.daily, ...(kinds.length < 2 ? [] : [this.filterBar(kinds)]), this.sections);
    this.showSections();
    this.el.hidden = false;
    this.el.scrollTop = 0;
  }

  hide(): void {
    this.el.hidden = true;
  }

  // The puzzle of the day changed (it was made, or it couldn't be): only its section is built again
  setDaily(daily: DailyRecord | undefined, making: boolean): void {
    if (!this.daily) return;
    const section = this.dailySection(daily, making);
    this.daily.replaceWith(section);
    this.daily = section;
  }

  // A short note (like "Link copied") at the bottom of the screen that goes away by itself
  notice(text: string): void {
    showNotice(this.el, text);
  }

  // Closes the menu of a puzzle, if one is open. False if none was.
  closeMenu(): boolean {
    const open = this.openMenu;
    if (!open) return false;
    open.menu.hidden = true;
    open.more.setAttribute('aria-expanded', 'false');
    this.openMenu = undefined;
    return true;
  }

  // One button per kind and one for all of them; only one pressed
  private filterBar(kinds: typeof SECTIONS): HTMLElement {
    const bar = document.createElement('div');
    bar.className = 'library-filter';
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', t.show);
    const button = (filter: Filter, name: string) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = name;
      b.setAttribute('aria-pressed', String(filter === this.filter));
      b.addEventListener('click', () => {
        this.filter = filter;
        for (const other of bar.children) other.setAttribute('aria-pressed', String(other === b));
        this.showSections();
      });
      return b;
    };
    bar.append(button('all', t.all), ...kinds.map(({ origin, name }) => button(origin, name)));
    return bar;
  }

  private showSections(): void {
    this.openMenu = undefined;
    this.sections.replaceChildren(
      ...SECTIONS.flatMap(({ origin, name }) => {
        const items = this.entries.filter((entry) => entry.origin === origin);
        if (items.length === 0 || (this.filter !== 'all' && this.filter !== origin)) return [];
        const section = document.createElement('section');
        const h2 = document.createElement('h2');
        h2.textContent = name;
        section.append(h2, ...items.map((entry) => this.entryItem(entry)));
        return [section];
      }),
    );
  }

  private entryItem(entry: LibraryEntry): HTMLElement {
    const { id, origin, puzzle, bestScores } = entry;
    // Whether it can be played is the engine's to say (a draft may lack the hero or the foes)
    const playable = puzzleProblems(puzzle).length === 0;
    const main = entryMain(puzzle, puzzle.title || t.untitled, details(entry), stateOf(entry), () =>
      playable ? this.handlers.onPlay(id) : this.handlers.onEdit(id),
    );
    if (!playable) main.title = t.cantPlayEdit;

    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'icon-button entry-more';
    more.textContent = '⋮';
    more.setAttribute('aria-label', t.actions);
    more.setAttribute('aria-expanded', 'false');

    // Only the actions this puzzle has, each an icon with its name for the mouse and screen readers
    const menu = document.createElement('div');
    menu.className = 'entry-menu';
    menu.hidden = true;
    const action = (paths: string, name: string, onClick: () => void, danger = false) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = danger ? 'icon-button danger' : 'icon-button';
      b.innerHTML = icon(paths);
      b.title = name;
      b.setAttribute('aria-label', name);
      b.addEventListener('click', () => {
        this.closeMenu();
        onClick();
      });
      menu.append(b);
    };
    if (bestScores.length > 0) action(ICONS.scores, t.scores, () => this.handlers.onScores(id));
    if (origin === 'own' && puzzle.solution) action(ICONS.replay, t.replay, () => this.handlers.onReplay(id));
    if (puzzle.solution) action(ICONS.share, t.share, () => this.handlers.onShare(id));
    if (origin !== 'preset') action(ICONS.trash, t.delete, () => this.handlers.onDelete(id), true);

    more.addEventListener('click', () => {
      const open = menu.hidden;
      this.closeMenu();
      if (!open) return;
      menu.hidden = false;
      more.setAttribute('aria-expanded', 'true');
      this.openMenu = { menu, more };
      // Over the puzzle; under it if there's no room above (the first one of the list, scrolled to the top)
      menu.classList.remove('below');
      if (menu.getBoundingClientRect().top < 0) menu.classList.add('below');
    });

    return listItem(main, more, menu);
  }

  // Its own section, on top. It has no actions: it isn't in the library.
  // Not made yet, its picture is an empty board.
  private dailySection(daily: DailyRecord | undefined, making: boolean): HTMLElement {
    const section = document.createElement('section');
    section.className = 'daily';
    const h2 = document.createElement('h2');
    h2.textContent = t.puzzleOfTheDay;
    const title = dayName(daily?.date ?? todayKey());
    const main = entryMain(daily?.puzzle ?? newPuzzle(), title, dailyDetails(daily, making), dailyState(daily), () =>
      this.handlers.onDaily(),
    );
    // Where the others have ⋮, so that the state lines up with theirs
    const gap = document.createElement('span');
    gap.className = 'entry-more';
    section.append(h2, listItem(main, gap));
    return section;
  }
}

// The part of an item of the list that plays the puzzle: its picture, its title, what it is and its state
function entryMain(
  puzzle: Puzzle,
  title: string,
  meta: string,
  [stateText, stateClass]: [string, string],
  onClick: () => void,
): HTMLButtonElement {
  const main = document.createElement('button');
  main.type = 'button';
  main.className = 'entry-main';
  main.title = t.play;
  main.addEventListener('click', onClick);
  const text = document.createElement('span');
  text.className = 'entry-text';
  const b = document.createElement('b');
  b.textContent = title;
  const span = document.createElement('span');
  span.textContent = meta;
  text.append(b, span);
  const state = document.createElement('span');
  state.className = `entry-state ${stateClass}`;
  state.textContent = stateText;
  main.append(thumbnail(puzzle), text, state);
  return main;
}

// An item of the list: a row with what plays it and what goes beside it, and what goes under the row
function listItem(main: HTMLElement, side: HTMLElement, ...below: HTMLElement[]): HTMLElement {
  const row = document.createElement('div');
  row.className = 'entry-row';
  row.append(main, side);
  const item = document.createElement('div');
  item.className = 'entry';
  item.append(row, ...below);
  return item;
}

// What the list says under the title
function details({ origin, puzzle, bestScores }: LibraryEntry): string {
  const best = bestScores[0] ? t.bestScore(t.steps(bestScores[0].steps), bestScores[0].name) : '';
  if (origin === 'own') {
    const solution = puzzle.solution ? t.solutionSteps(t.steps(puzzle.solution.length)) : t.draftNotSolved;
    return [solution, best].filter(Boolean).join(' · ');
  }
  const by = puzzle.author ? t.by(puzzle.author) : '';
  const author = puzzle.solution ? t.authorSteps(t.steps(puzzle.solution.length)) : '';
  return [puzzle.description.split('\n')[0] || by, best || author].filter(Boolean).join(' · ');
}

// The state on the right: a draft or shareable (own), solved or new (received, presets)
function stateOf({ origin, puzzle, bestScores }: LibraryEntry): [string, string] {
  if (origin === 'own') return puzzle.solution ? [t.shareable, 'ok'] : [t.draft, 'draft'];
  return bestScores.length > 0 ? [t.solved, 'ok'] : [t.isNew, 'new'];
}

// What the puzzle of the day says under its title
function dailyDetails(daily: DailyRecord | undefined, making: boolean): string {
  if (!daily) return making ? t.dailyGettingReady : t.dailyRetry;
  const yours = daily.best === undefined ? '' : t.yours(t.steps(daily.best));
  const possible = t.bestPossibleSteps(t.steps(daily.puzzle.solution.length)).toLowerCase(); // as the others: 'best: …'
  return [possible, yours].filter(Boolean).join(' · ');
}

// Its state: new, solved, or perfect (in the best possible steps). None while it isn't made.
function dailyState(daily: DailyRecord | undefined): [string, string] {
  if (!daily) return ['', 'new'];
  if (daily.best === undefined) return [t.isNew, 'new'];
  return daily.best <= daily.puzzle.solution.length ? [t.perfect, 'ok'] : [t.solved, 'ok'];
}

function thumbnail(puzzle: Puzzle): HTMLElement {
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
