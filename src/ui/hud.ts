// Everything around the board: the stats on top, the menu, the tool buttons, the aim panel of the
// guided teleport and the messages over the board
import { Tool, type BoardObject, type Pos, type ToolStock } from '../engine/types';
import { LANG_NAMES, otherLang, t } from './i18n';
import { GUIDED_TARGET_IMAGE, imageOf, SOUND_OFF_IMAGE, SOUND_ON_IMAGE, TOOL_IMAGES } from './images';

// The tool buttons, in order, with their keys (their names: t.tools)
export const TOOL_BUTTONS: { tool: Tool; key: string }[] = [
  { tool: Tool.TELEPORT, key: 'T' },
  { tool: Tool.SAFE_TELEPORT, key: 'S' },
  { tool: Tool.GUIDED_TELEPORT, key: 'G' },
  { tool: Tool.SMALL_BOMB, key: 'V' },
  { tool: Tool.BIG_BOMB, key: 'B' },
];

const ZOOM_RADIUS = 2; // the aim panel shows the target and 2 cells around it

// The line icons of the interface (paths in a 24x24 box), drawn with icon()
export const ICONS = {
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  restart: '<path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v5h-5"/>',
  swipeLine: '<path d="M5 19L19 5M9 5h10v10"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
  language: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15 15 0 0 1 0 20a15 15 0 0 1 0-20"/>',
  eraser: '<path d="M7 21l-4.3-4.3a2.4 2.4 0 0 1 0-3.4l9.6-9.6a2.4 2.4 0 0 1 3.4 0l5.6 5.6a2.4 2.4 0 0 1 0 3.4L13 21"/><path d="M22 21H7"/><path d="M5 11l9 9"/>',
  toLibrary: '<path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
  play: '<path d="M7 4.5l12 7.5-12 7.5z"/>',
  save: '<path d="M5 3h11l5 5v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M7 3v5h8V3"/><path d="M7 21v-7h10v7"/>',
  scores: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
  replay: '<circle cx="12" cy="12" r="10"/><path d="M10 8l6 4-6 4z"/>',
  trash: '<path d="M4 7h16"/><path d="M10 11v6M14 11v6"/><path d="M6 7l1 13h10l1-13"/><path d="M9 7V4h6v3"/>',
};
export const icon = (paths: string) =>
  `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

export type HudHandlers = {
  onTool: (tool: Tool) => void;
  onNewGame: () => void;
  onLibrary: () => void;
  onBack: () => void; // the arrow on top: back to where the puzzle was opened from
  onDaily: () => void;
  onCloseBanner: () => void;
  onRestart: () => void;
  onUndo: () => void;
  onEdit: () => void;
  onShare: () => void;
  onScores: () => void; // the best scores of the puzzle being played, from the menu
  onSound: () => void;
  onSwipeLine: () => void;
  onLanguage: () => void;
  onHelp: () => void;
  onEditorHelp: () => void;
  onAimConfirm: () => void;
  onAimCancel: () => void;
};

// One of the stats on top. The live one changes while the turns of an action are animated. One with a key can be
// updated by itself, without the rest (setStat). One that fills (a title) takes what the others leave in its row: if
// it's long it's cut, it doesn't push the others to one more row (that would make the board smaller).
export type Stat = { label: string; value: string | number; live?: boolean; key?: string; fill?: boolean };

// danger: in red, for what can't be undone
export type MessageButton = { label: string; onClick: (button: HTMLButtonElement) => void; danger?: boolean };

// Aiming the guided teleport: the target chosen so far (none yet) and the objects on the board, for the zoom
export type AimData = { target: Pos | undefined; objects: BoardObject[] };

export type HudData = {
  stats: Stat[];
  playing: boolean; // the board takes moves: the tools and the hint show
  puzzle: boolean; // playing a puzzle: undo, restart and edit, after its tools
  undo: boolean; // there is an action to undo
  back: 'library' | 'home' | undefined; // the arrow on top, playing or editing a puzzle: where it goes back to
  share: boolean; // the puzzle being played can be shared (it's in the library and has a solution)
  scores: boolean; // the puzzle being played is in the library: its best scores can be seen, from the menu
  fromEditor: boolean; // playing a puzzle from the editor: Edit is Back (to it)
  toolStock: ToolStock;
  aim: AimData | undefined;
  sound: boolean;
  swipeLine: boolean; // the option that shows the line of the swipe
  banner: boolean; // the banner of the puzzle of the day
  editorHelp: boolean; // editing: the button of its help, after the stats
};

export class Hud {
  private readonly game: HTMLElement; // the game screen: its notices hide with it
  private readonly stats: HTMLElement;
  private readonly editorHelpButton: HTMLButtonElement; // after the stats, while editing
  private readonly message: HTMLElement;
  private readonly banner: HTMLElement;
  private readonly play: HTMLElement; // the hint and the tools, or the aim panel in their place
  private readonly tools: HTMLElement;
  private readonly aim: HTMLElement;
  private readonly zoom: HTMLElement;
  private readonly aimText: HTMLElement;
  private readonly aimConfirm: HTMLButtonElement;
  private readonly menu: HTMLElement;
  private readonly menuButton: HTMLButtonElement;
  private readonly scoresItem: HTMLButtonElement;
  private readonly soundItem: HTMLButtonElement;
  private readonly swipeLineItem: HTMLButtonElement;
  private readonly backButton: HTMLButtonElement;
  private readonly shareButton: HTMLButtonElement;
  private readonly restartButton: HTMLButtonElement;
  private readonly undoButton: HTMLButtonElement;
  private readonly editButton: HTMLButtonElement;
  private readonly toolButtons = new Map<Tool, HTMLButtonElement>();
  private messageToken = 0;
  private messageTimed = false; // the message showing goes away by itself

  constructor(root: HTMLElement, handlers: HudHandlers) {
    const $ = (selector: string) => root.querySelector<HTMLElement>(selector)!;
    this.game = $('.game');
    this.stats = $('.stats');
    this.editorHelpButton = iconButton(this.stats, ICONS.help, t.editorHelpTitle);
    this.editorHelpButton.addEventListener('click', handlers.onEditorHelp);
    this.message = $('.message');
    this.banner = $('.banner');
    this.play = $('.play');
    this.tools = $('.tools');
    this.aim = $('.aim');

    // Top right: back (to the library, or to the start) and share (a puzzle), and the menu
    const actions = $('.actions');
    this.backButton = iconButton(actions, ICONS.toLibrary, t.backToPuzzles);
    this.backButton.addEventListener('click', handlers.onBack);
    this.shareButton = iconButton(actions, ICONS.share, t.share);
    this.shareButton.addEventListener('click', handlers.onShare);
    this.menuButton = iconButton(actions, ICONS.menu, t.menu);
    this.menuButton.setAttribute('aria-haspopup', 'true');
    this.menu = $('.menu');
    const item = (label: string, key: string, onClick: () => void) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = `<span></span><kbd>${key}</kbd>`;
      b.querySelector('span')!.textContent = label;
      b.addEventListener('click', () => {
        this.toggleMenu(false);
        onClick();
      });
      this.menu.append(b);
      return b;
    };
    item(t.newGame, 'N', handlers.onNewGame);
    item(t.puzzleOfTheDay, 'D', handlers.onDaily);
    item(t.puzzles, 'P', handlers.onLibrary);
    this.scoresItem = item(t.bestScores, '', handlers.onScores);
    this.scoresItem.insertAdjacentHTML('afterbegin', icon(ICONS.scores));
    this.soundItem = item('', 'M', handlers.onSound);
    this.soundItem.prepend(document.createElement('img'));
    this.swipeLineItem = item('', '', handlers.onSwipeLine);
    this.swipeLineItem.insertAdjacentHTML('afterbegin', icon(ICONS.swipeLine));
    item(t.howToPlay, 'H', handlers.onHelp).insertAdjacentHTML('afterbegin', icon(ICONS.help));
    const languageItem = item(LANG_NAMES[otherLang], '', handlers.onLanguage);
    languageItem.insertAdjacentHTML('afterbegin', icon(ICONS.language));
    languageItem.querySelector('span')!.lang = otherLang; // it's written in that language: read aloud as such
    this.menuButton.addEventListener('click', () => this.toggleMenu(this.menu.hidden));
    document.addEventListener('pointerdown', (event) => {
      if (!this.menu.hidden && !actions.contains(event.target as Node)) this.toggleMenu(false);
    });

    // Over the top of the board: the invitation to the puzzle of the day
    const bannerText = document.createElement('div');
    bannerText.className = 'banner-text';
    const bannerTitle = document.createElement('b');
    bannerTitle.textContent = t.puzzleOfTheDay;
    const bannerInvite = document.createElement('span');
    bannerInvite.textContent = t.dailyInvite;
    bannerText.append(bannerTitle, bannerInvite);
    const bannerPlay = document.createElement('button');
    bannerPlay.type = 'button';
    bannerPlay.className = 'confirm';
    bannerPlay.textContent = t.play;
    bannerPlay.addEventListener('click', handlers.onDaily);
    this.banner.append(bannerText, bannerPlay);
    iconButton(this.banner, ICONS.close, t.close).addEventListener('click', handlers.onCloseBanner);

    // Bottom: the tools and, playing a puzzle, undo, restart and edit after them, all as wide (docs/reglas-del-juego.md,
    // section 7: G, V, B and Edit in the same columns as G, V, B and Play in the editor)
    for (const { tool, key } of TOOL_BUTTONS) {
      const b = toolButton(this.tools, `<img src="${TOOL_IMAGES[tool]}" alt="">`, key, `${t.tools[tool].name} (${key})`);
      b.addEventListener('click', () => handlers.onTool(tool));
      this.toolButtons.set(tool, b);
    }
    this.undoButton = labeledButton(this.tools, ICONS.undo, t.undo, t.undoTitle, 'U');
    this.undoButton.addEventListener('click', handlers.onUndo);
    this.restartButton = labeledButton(this.tools, ICONS.restart, t.restart, t.restartTitle, 'R');
    this.restartButton.addEventListener('click', handlers.onRestart);
    this.editButton = labeledButton(this.tools, ICONS.edit, t.edit, t.editTitle);
    this.editButton.classList.add('mode'); // it changes the mode: in the accent color, as Play in the editor
    this.editButton.addEventListener('click', handlers.onEdit);

    // The aim panel: the zoom around the target, where it is, Teleport and Cancel
    this.zoom = document.createElement('div');
    this.zoom.className = 'zoom';
    this.zoom.style.setProperty('--size', String(ZOOM_RADIUS * 2 + 1));
    this.aimText = document.createElement('div');
    this.aimText.className = 'aim-text';
    const buttons = document.createElement('div');
    buttons.className = 'aim-buttons';
    this.aimConfirm = document.createElement('button');
    this.aimConfirm.className = 'confirm';
    this.aimConfirm.textContent = t.teleport;
    this.aimConfirm.addEventListener('click', handlers.onAimConfirm);
    const cancel = document.createElement('button');
    cancel.className = 'cancel';
    cancel.textContent = t.cancel;
    cancel.addEventListener('click', handlers.onAimCancel);
    buttons.append(this.aimConfirm, cancel);
    this.aim.append(this.zoom, this.aimText, buttons);
  }

  update(data: HudData): void {
    // textContent, not innerHTML: a puzzle's title and author come from a link, anyone could have written them
    this.stats.replaceChildren(
      ...data.stats.map(({ label, value, live, key, fill }) => {
        const stat = document.createElement('div');
        if (fill) stat.className = 'fill';
        const span = document.createElement('span');
        span.textContent = label;
        const b = document.createElement('b');
        b.textContent = String(value);
        if (live) b.className = 'live';
        if (key) b.dataset.key = key;
        stat.append(span, b);
        return stat;
      }),
    );
    if (data.editorHelp) this.stats.append(this.editorHelpButton);
    this.backButton.hidden = data.back === undefined;
    const backTitle = data.back === 'home' ? t.homeTitle : t.backToPuzzles;
    this.backButton.title = backTitle;
    this.backButton.setAttribute('aria-label', backTitle);
    this.shareButton.hidden = !data.share;
    this.scoresItem.hidden = !data.scores;
    this.restartButton.hidden = !data.puzzle;
    this.undoButton.hidden = !data.puzzle;
    this.undoButton.disabled = !data.undo;
    this.editButton.hidden = !data.puzzle;
    this.editButton.querySelector('.label')!.textContent = data.fromEditor ? t.back : t.edit;
    const editTitle = data.fromEditor ? t.backToEditor : t.editTitle;
    this.editButton.title = editTitle;
    this.editButton.setAttribute('aria-label', editTitle);
    this.banner.hidden = !data.banner;
    this.soundItem.querySelector('img')!.src = data.sound ? SOUND_ON_IMAGE : SOUND_OFF_IMAGE;
    this.soundItem.querySelector('span')!.textContent = data.sound ? t.soundOn : t.soundOff;
    this.swipeLineItem.querySelector('span')!.textContent = data.swipeLine ? t.swipeLineOn : t.swipeLineOff;

    const aiming = data.aim !== undefined;
    this.play.hidden = !data.playing;
    this.play.classList.toggle('aiming', aiming);
    for (const [tool, b] of this.toolButtons) {
      const stock = data.toolStock[tool];
      b.hidden = stock === undefined; // a tool missing from the stock is disabled
      const guided = tool === Tool.GUIDED_TELEPORT;
      b.disabled = !(stock !== undefined && stock > 0) || (aiming && !guided);
      b.classList.toggle('active', guided && aiming);
      b.querySelector('.stock')!.textContent = stock === Infinity ? '∞' : String(stock ?? 0);
    }
    this.aim.hidden = !data.playing || !aiming;
    if (data.aim) this.updateAim(data.aim);
  }

  private updateAim({ target, objects }: AimData): void {
    this.aimConfirm.disabled = target === undefined;
    const title = document.createElement('b');
    title.textContent = t.tools[Tool.GUIDED_TELEPORT].name;
    const where = document.createElement('span');
    where.textContent = target ? t.aimCell(target.row + 1, target.col + 1) : t.aimHelp;
    this.aimText.replaceChildren(title, where);
    const cells: HTMLElement[] = [];
    if (target) {
      for (const obj of objects) {
        const dr = obj.pos.row - target.row;
        const dc = obj.pos.col - target.col;
        if (Math.abs(dr) > ZOOM_RADIUS || Math.abs(dc) > ZOOM_RADIUS) continue;
        cells.push(zoomImage(imageOf(obj), dr, dc));
      }
      cells.push(zoomImage(GUIDED_TARGET_IMAGE, 0, 0));
    }
    this.zoom.replaceChildren(...cells);
  }

  private toggleMenu(open: boolean): void {
    this.menu.hidden = !open;
    this.menuButton.setAttribute('aria-expanded', String(open));
  }

  // Updates the live stat while the turns of an action are being animated
  setLiveStat(value: number): void {
    const el = this.stats.querySelector('.live');
    if (el) el.textContent = String(value);
  }

  // Updates the stat with that key, if it is showing
  setStat(key: string, value: string | number): void {
    const el = this.stats.querySelector(`[data-key="${key}"]`);
    if (el) el.textContent = String(value);
  }

  // A message over the board (one line per \n), with optional content and buttons. With `ms`, it hides by itself.
  // Returns its token, to know later if it's still showing (isShowing).
  showMessage(text: string, options: { content?: Node[]; buttons?: MessageButton[]; ms?: number } = {}): number {
    const token = ++this.messageToken;
    this.message.replaceChildren(messageCard(text, options.content, options.buttons));
    this.message.hidden = false;
    this.messageTimed = options.ms !== undefined;
    if (options.ms) setTimeout(() => token === this.messageToken && this.hideMessage(), options.ms);
    return token;
  }

  // Whether the message of that token (showMessage) is still showing: not hidden, nor replaced by another (both
  // change the token)
  isShowing(token: number): boolean {
    return token === this.messageToken;
  }

  hideMessage(): void {
    this.messageToken++;
    this.message.hidden = true;
  }

  // What shows now in place of the message, to put it back later as it is (its buttons still work, an input keeps
  // what was typed): a message shown over it for a while goes back to it. One that goes away by itself, isn't put
  // back.
  keepMessage(): () => void {
    const card = this.message.hidden || this.messageTimed ? undefined : this.message.firstElementChild;
    return () => {
      if (!card) {
        this.hideMessage();
        return;
      }
      this.messageToken++;
      this.messageTimed = false;
      this.message.replaceChildren(card);
      this.message.hidden = false;
    };
  }

  // A short note at the bottom of the game screen (like "Link copied")
  notice(text: string): void {
    showNotice(this.game, text);
  }
}

// A short note at the bottom of the screen that goes away by itself. In the screen it's about: it hides with it.
export function showNotice(screen: HTMLElement, text: string): void {
  const note = document.createElement('p');
  note.className = 'notice';
  note.textContent = text;
  screen.append(note);
  setTimeout(() => note.remove(), 1500);
}

// A card with a text (one line per \n), what goes under it and its buttons: a message over the board, or a dialog
// (dialog.ts). textContent, not innerHTML: the texts can have titles of puzzles, which come from links.
export function messageCard(text: string, content: Node[] = [], buttons: MessageButton[] = []): HTMLElement {
  const card = document.createElement('div');
  card.className = 'card';
  card.textContent = text;
  card.append(...content);
  if (buttons.length > 0) {
    const row = document.createElement('div');
    row.className = 'buttons';
    for (const { label, onClick, danger } of buttons) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      if (danger) b.className = 'cancel'; // red, as Delete in the library
      b.addEventListener('click', () => onClick(b));
      row.append(b);
    }
    card.append(row);
  }
  return card;
}

function iconButton(parent: HTMLElement, paths: string, title: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'icon-button';
  b.innerHTML = icon(paths);
  b.title = title;
  b.setAttribute('aria-label', title);
  parent.append(b);
  return b;
}

// A tool button: its picture, its stock (update fills it) and its key, shown only with a keyboard and mouse (see
// style.css). Also the editor's (with no key).
export function toolButton(parent: HTMLElement, html: string, key: string, title: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'tool';
  b.innerHTML = `${html}<span class="stock"></span><kbd>${key}</kbd>`;
  b.title = title;
  b.setAttribute('aria-label', title);
  parent.append(b);
  return b;
}

// A button of the row of the tools that isn't a tool: its icon and, under it, its name (instead of a stock)
export function labeledButton(parent: HTMLElement, paths: string, label: string, title: string, key = ''): HTMLButtonElement {
  const b = toolButton(parent, icon(paths), key, title);
  const name = b.querySelector('.stock')!;
  name.className = 'label';
  name.textContent = label; // translated text: not as HTML
  return b;
}

// An image in the zoom, dr rows and dc columns away from the target (which is at the center)
function zoomImage(src: string, dr: number, dc: number): HTMLElement {
  const img = document.createElement('img');
  img.src = src;
  img.alt = '';
  img.style.setProperty('--row', String(dr + ZOOM_RADIUS));
  img.style.setProperty('--col', String(dc + ZOOM_RADIUS));
  return img;
}
