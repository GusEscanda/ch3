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
  onSound: () => void;
};

export type HudData = {
  level: number;
  score: number;
  highScore: number;
  safety: number; // 0..1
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
    this.soundButton = button(controls, '<img alt=""><kbd>M</kbd>', 'Sound on/off');
    this.soundButton.addEventListener('click', handlers.onSound);
  }

  update(data: HudData): void {
    this.stats.innerHTML = [
      `Level <b>${data.level}</b>`,
      `Score <b class="score">${data.score}</b>`,
      `Best <b>${data.highScore}</b>`,
      `Safety <b>${Math.round(data.safety * 100)}%</b>`,
    ]
      .map((text) => `<span>${text}</span>`)
      .join('');
    this.walkButton.classList.toggle('active', data.walk);
    this.soundButton.querySelector('img')!.src = data.sound ? SOUND_ON_IMAGE : SOUND_OFF_IMAGE;
    for (const [tool, b] of this.toolButtons) {
      const stock = data.toolStock[tool];
      b.hidden = stock === undefined; // a tool missing from the stock is disabled
      b.disabled = !(stock !== undefined && stock > 0);
      b.classList.toggle('active', tool === Tool.GUIDED_TELEPORT && data.aiming);
      b.querySelector('.stock')!.textContent = stock === Infinity ? '∞' : String(stock ?? 0);
    }
  }

  // Updates the score while the turns of an action are being animated
  setScore(score: number): void {
    const el = this.stats.querySelector('.score');
    if (el) el.textContent = String(score);
  }

  // A message over the board, with an optional button. With `ms`, it hides by itself.
  showMessage(text: string, options: { button?: { label: string; onClick: () => void }; ms?: number } = {}): void {
    const token = ++this.messageToken;
    const card = document.createElement('div');
    card.className = 'card';
    card.textContent = text;
    if (options.button) {
      const { label, onClick } = options.button;
      const b = document.createElement('button');
      b.textContent = label;
      b.addEventListener('click', onClick);
      card.append(document.createElement('br'), b);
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
