// Stats, buttons and messages around the board
import { Tool, type ToolStock } from '../engine/constants';
import { SOUND_OFF_IMAGE, SOUND_ON_IMAGE, TOOL_IMAGES } from './images';

export const TOOL_BUTTONS: { tool: Tool; key: string; name: string }[] = [
  { tool: Tool.TELEPORT, key: 'T', name: 'Teleport' },
  { tool: Tool.SAFE_TELEPORT, key: 'S', name: 'Safe teleport' },
  { tool: Tool.GUIDED_TELEPORT, key: 'G', name: 'Guided teleport' },
  { tool: Tool.SMALL_BOMB, key: 'V', name: 'Small bomb' },
  { tool: Tool.BIG_BOMB, key: 'B', name: 'Big bomb' },
];

export type HudHandlers = {
  onTool: (tool: Tool) => void;
  onWalk: () => void;
  onNewGame: () => void;
  onLibrary: () => void;
  onSaveBoard: () => void;
  onRestart: () => void;
  onUndo: () => void;
  onBackToEditor: () => void;
  onSound: () => void;
};

// One of the stats over the board. The live one changes while the turns of an action are animated.
export type Stat = { label: string; value: string | number; live?: boolean };

export type MessageButton = { label: string; onClick: (button: HTMLButtonElement) => void };

export type HudData = {
  stats: Stat[];
  puzzle: boolean; // playing a puzzle: it can be restarted
  undo: boolean; // there is an action to undo
  testing: boolean; // playing a puzzle from the editor
  toolStock: ToolStock;
  walk: boolean;
  aiming: boolean;
  sound: boolean;
};

export class Hud {
  private readonly stats: HTMLElement;
  private readonly message: HTMLElement;
  private readonly walkButton: HTMLButtonElement;
  private readonly soundButton: HTMLButtonElement;
  private readonly restartButton: HTMLButtonElement;
  private readonly undoButton: HTMLButtonElement;
  private readonly editorButton: HTMLButtonElement;
  private readonly toolButtons = new Map<Tool, HTMLButtonElement>();
  private messageToken = 0;

  constructor(stats: HTMLElement, controls: HTMLElement, message: HTMLElement, handlers: HudHandlers) {
    this.stats = stats;
    this.message = message;

    this.walkButton = button(controls, '<b>W</b> walk', 'Walk: repeat the next move while it is safe (or Shift + move)');
    this.walkButton.addEventListener('click', handlers.onWalk);
    for (const { tool, key, name } of TOOL_BUTTONS) {
      const b = button(controls, `<img src="${TOOL_IMAGES[tool]}" alt=""><span class="stock"></span><kbd>${key}</kbd>`, name);
      b.addEventListener('click', () => handlers.onTool(tool));
      this.toolButtons.set(tool, b);
    }
    button(controls, '<kbd>N</kbd> new game', 'New game').addEventListener('click', handlers.onNewGame);
    button(controls, '<kbd>P</kbd> puzzles', 'Puzzle library').addEventListener('click', handlers.onLibrary);
    button(controls, 'save board', 'Save the board to the library, as a draft puzzle').addEventListener(
      'click',
      handlers.onSaveBoard,
    );
    this.restartButton = button(controls, '<kbd>R</kbd> restart', 'Restart the puzzle');
    this.restartButton.addEventListener('click', handlers.onRestart);
    this.undoButton = button(controls, '<kbd>U</kbd> undo', 'Undo the last action (it takes the step back too)');
    this.undoButton.addEventListener('click', handlers.onUndo);
    this.editorButton = button(controls, 'back to editor', 'Back to the editor');
    this.editorButton.addEventListener('click', handlers.onBackToEditor);
    this.soundButton = button(controls, '<img alt=""><kbd>M</kbd>', 'Sound on/off');
    this.soundButton.addEventListener('click', handlers.onSound);
  }

  update(data: HudData): void {
    // textContent, not innerHTML: a puzzle title comes from a link, anyone could have written it
    this.stats.replaceChildren(
      ...data.stats.map(({ label, value, live }) => {
        const span = document.createElement('span');
        const b = document.createElement('b');
        b.textContent = String(value);
        if (live) b.className = 'live';
        span.append(`${label} `, b);
        return span;
      }),
    );
    this.walkButton.classList.toggle('active', data.walk);
    this.restartButton.hidden = !data.puzzle;
    this.undoButton.hidden = !data.puzzle;
    this.undoButton.disabled = !data.undo;
    this.editorButton.hidden = !data.testing;
    this.soundButton.querySelector('img')!.src = data.sound ? SOUND_ON_IMAGE : SOUND_OFF_IMAGE;
    for (const [tool, b] of this.toolButtons) {
      const stock = data.toolStock[tool];
      b.hidden = stock === undefined; // a tool missing from the stock is disabled
      b.disabled = !(stock !== undefined && stock > 0);
      b.classList.toggle('active', tool === Tool.GUIDED_TELEPORT && data.aiming);
      b.querySelector('.stock')!.textContent = stock === Infinity ? '∞' : String(stock ?? 0);
    }
  }

  // Updates the live stat while the turns of an action are being animated
  setLiveStat(value: number): void {
    const el = this.stats.querySelector('.live');
    if (el) el.textContent = String(value);
  }

  // A message over the board (one line per \n), with optional content and buttons. With `ms`, it hides by itself.
  showMessage(text: string, options: { content?: Node[]; buttons?: MessageButton[]; ms?: number } = {}): void {
    const token = ++this.messageToken;
    const card = document.createElement('div');
    card.className = 'card';
    card.textContent = text;
    if (options.content) card.append(...options.content);
    if (options.buttons) {
      const row = document.createElement('div');
      row.className = 'buttons';
      for (const { label, onClick } of options.buttons) {
        const b = document.createElement('button');
        b.textContent = label;
        b.addEventListener('click', () => onClick(b));
        row.append(b);
      }
      card.append(row);
    }
    this.message.replaceChildren(card);
    this.message.hidden = false;
    if (options.ms) setTimeout(() => token === this.messageToken && this.hideMessage(), options.ms);
  }

  hideMessage(): void {
    this.messageToken++;
    this.message.hidden = true;
  }
}

function button(parent: HTMLElement, html: string, title: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.innerHTML = html;
  b.title = title;
  parent.append(b);
  return b;
}
