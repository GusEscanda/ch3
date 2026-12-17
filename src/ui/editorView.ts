// The editor's controls: the puzzle's texts, above the board, and its toolbar under it: a row of brushes with the
// eraser, the tools the hero starts with, and the puzzle's buttons.
// The editing itself is done by the engine (src/engine/editor.ts); App applies it to the clicked cells.
import { Settings } from '../engine/constants';
import type { Brush, PuzzleTexts } from '../engine/editor';
import { PUZZLE_TOOLS, type Puzzle, type PuzzleTool } from '../engine/puzzle';
import { ObjectKind } from '../engine/types';
import { icon, ICONS } from './hud';
import { t } from './i18n';
import { imageOf, TOOL_IMAGES } from './images';

export type EditorBrush = Brush | 'eraser';

export type EditorHandlers = {
  onTexts: (texts: Partial<PuzzleTexts>) => void; // on each key
  onStock: (tool: PuzzleTool, count: number) => void;
  onTest: () => void;
  onSave: () => void;
  onClose: () => void;
};

const BRUSHES: { brush: Brush; name: string }[] = [
  { brush: { kind: ObjectKind.HERO }, name: t.hero },
  { brush: { kind: ObjectKind.FOE }, name: t.foe },
  { brush: { kind: ObjectKind.FIRE }, name: t.fire },
  ...PUZZLE_TOOLS.map((tool): { brush: Brush; name: string } => ({ brush: { kind: ObjectKind.TOOL, tool }, name: t.tools[tool].name })),
];

const TEXTS: { key: keyof PuzzleTexts; name: string }[] = [
  { key: 'title', name: t.title },
  { key: 'author', name: t.author },
  { key: 'description', name: t.description },
];

export class EditorView {
  brush: EditorBrush = BRUSHES[1]!.brush; // a foe
  private readonly textInputs: { key: keyof PuzzleTexts; input: HTMLInputElement }[] = [];
  private readonly brushButtons: { brush: EditorBrush; button: HTMLButtonElement }[] = [];
  private readonly stockControls = new Map<PuzzleTool, { count: HTMLElement; minus: HTMLButtonElement; plus: HTMLButtonElement }>();
  private readonly saveButton: HTMLButtonElement;

  // texts: where the inputs of the puzzle's texts go; toolbar: under the board
  constructor(texts: HTMLElement, toolbar: HTMLElement, handlers: EditorHandlers) {
    for (const { key, name } of TEXTS) {
      const input = document.createElement('input');
      input.className = key;
      input.placeholder = name;
      input.setAttribute('aria-label', name);
      input.addEventListener('input', () => handlers.onTexts({ [key]: input.value }));
      // On leaving it (or Enter), without the spaces around
      input.addEventListener('change', () => {
        const value = input.value.trim();
        if (value === input.value) return;
        input.value = value;
        handlers.onTexts({ [key]: value });
      });
      texts.append(input);
      this.textInputs.push({ key, input });
    }

    const brushes = row(toolbar, 'brushes', t.brushesTitle);
    for (const { brush, name } of BRUSHES) {
      const src = brush.kind === ObjectKind.TOOL ? TOOL_IMAGES[brush.tool] : imageOf({ ...brush, id: 0, pos: { row: 0, col: 0 } });
      const img = document.createElement('img');
      img.src = src;
      img.alt = '';
      this.addBrush(brushes, brush, img, name);
    }
    this.addBrush(brushes, 'eraser', iconElement(ICONS.eraser), t.eraserTitle);

    // Not the brushes of the tools: those put a tool on the board, to pick it up
    const stock = row(toolbar, 'stock', t.startsWithTitle);
    const caption = document.createElement('span');
    caption.className = 'caption';
    caption.textContent = t.startsWith;
    stock.append(caption);
    for (const tool of PUZZLE_TOOLS) {
      const span = document.createElement('span');
      span.className = 'stock-control';
      const img = document.createElement('img');
      img.src = TOOL_IMAGES[tool];
      img.alt = '';
      const minus = button(span, '−', t.oneLess, () => handlers.onStock(tool, Number(countEl.textContent) - 1));
      const countEl = document.createElement('b');
      span.prepend(img);
      span.append(countEl);
      const plus = button(span, '+', t.oneMore, () => handlers.onStock(tool, Number(countEl.textContent) + 1));
      stock.append(span);
      this.stockControls.set(tool, { count: countEl, minus, plus });
    }

    const buttons = row(toolbar, 'puzzle-buttons', '');
    button(buttons, t.test, t.testTitle, handlers.onTest);
    // Lower case, as the other buttons of the editor
    this.saveButton = button(buttons, t.save.toLowerCase(), t.saveTitle, handlers.onSave);
    button(buttons, t.close.toLowerCase(), t.closeEditorTitle, handlers.onClose);
  }

  update(puzzle: Puzzle, dirty: boolean): void {
    for (const { key, input } of this.textInputs) {
      // An input has a single line: a description with more (from a link) shows them joined
      const value = puzzle[key].replace(/\s*\n\s*/g, ' ');
      if (input.value !== value) input.value = value;
    }
    for (const { brush, button } of this.brushButtons) button.classList.toggle('active', brush === this.brush);
    for (const [tool, { count, minus, plus }] of this.stockControls) {
      const n = puzzle.toolStock[tool];
      count.textContent = String(n);
      minus.disabled = n <= 0;
      plus.disabled = n >= Settings.MAX_TOOL_STOCK;
    }
    this.saveButton.classList.toggle('active', dirty);
  }

  private addBrush(parent: HTMLElement, brush: EditorBrush, content: Node, title: string): void {
    const b = button(parent, content, title, () => {
      this.brush = brush;
      for (const other of this.brushButtons) other.button.classList.toggle('active', other.brush === brush);
    });
    this.brushButtons.push({ brush, button: b });
  }
}

// A row of the toolbar
function row(parent: HTMLElement, className: string, title: string): HTMLElement {
  const el = document.createElement('div');
  el.className = className;
  el.title = title;
  parent.append(el);
  return el;
}

// Its content as text (or an element), never as HTML: it's translated text
function button(parent: HTMLElement, content: string | Node, title: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.append(content);
  b.title = title;
  b.addEventListener('click', onClick);
  parent.append(b);
  return b;
}

// One of the HUD's icons as an element: our own SVG, not text
function iconElement(paths: string): Element {
  const template = document.createElement('template');
  template.innerHTML = icon(paths);
  return template.content.firstElementChild!;
}
