// The editor's toolbar: brushes, eraser, random fill, tool stock and the puzzle buttons.
// The editing itself is done by the engine (src/engine/editor.ts); App applies it to the clicked cells.
import { Settings, Tool } from '../engine/constants';
import type { Brush } from '../engine/editor';
import { PUZZLE_TOOLS, type Puzzle, type PuzzleTool } from '../engine/puzzle';
import { ObjectKind } from '../engine/types';
import { imageOf, TOOL_IMAGES } from './images';

export type EditorBrush = Brush | 'eraser';

export type EditorHandlers = {
  onFill: (brush: Brush, count: number) => void;
  onStock: (tool: PuzzleTool, count: number) => void;
  onTexts: () => void;
  onTest: () => void;
  onSave: () => void;
  onClose: () => void;
};

const BRUSHES: { brush: Brush; name: string }[] = [
  { brush: { kind: ObjectKind.HERO }, name: 'Hero' },
  { brush: { kind: ObjectKind.FOE }, name: 'Foe' },
  { brush: { kind: ObjectKind.FIRE }, name: 'Fire' },
  { brush: { kind: ObjectKind.TOOL, tool: Tool.SMALL_BOMB }, name: 'Small bomb' },
  { brush: { kind: ObjectKind.TOOL, tool: Tool.BIG_BOMB }, name: 'Big bomb' },
  { brush: { kind: ObjectKind.TOOL, tool: Tool.GUIDED_TELEPORT }, name: 'Guided teleport' },
];

export class EditorView {
  brush: EditorBrush = BRUSHES[1]!.brush; // a foe
  private readonly brushButtons: { brush: EditorBrush; button: HTMLButtonElement }[] = [];
  private readonly fillButton: HTMLButtonElement;
  private readonly stockControls = new Map<PuzzleTool, { count: HTMLElement; minus: HTMLButtonElement; plus: HTMLButtonElement }>();
  private readonly saveButton: HTMLButtonElement;

  constructor(el: HTMLElement, handlers: EditorHandlers) {
    const brushes = group(el, 'Brushes: click a cell to put it there');
    for (const { brush, name } of BRUSHES) {
      const src = brush.kind === ObjectKind.TOOL ? TOOL_IMAGES[brush.tool] : imageOf({ ...brush, id: 0, pos: { row: 0, col: 0 } });
      this.addBrush(brushes, brush, `<img src="${src}" alt="">`, name);
    }
    this.addBrush(brushes, 'eraser', 'eraser', 'Eraser: click a cell to empty it');

    const fill = group(el, 'Random fill: put that many objects of the brush on empty cells');
    const count = document.createElement('input');
    count.type = 'number';
    count.min = '1';
    count.value = '10';
    fill.append(count);
    this.fillButton = button(fill, 'fill', 'Random fill with the brush (not the hero)', () => {
      const n = Math.floor(Number(count.value));
      if (this.brush !== 'eraser' && n > 0) handlers.onFill(this.brush, n);
    });

    const stock = group(el, 'Tool stock of the puzzle');
    for (const tool of PUZZLE_TOOLS) {
      const span = document.createElement('span');
      span.className = 'stock-control';
      const img = document.createElement('img');
      img.src = TOOL_IMAGES[tool];
      img.alt = '';
      const minus = button(span, '−', 'One less', () => handlers.onStock(tool, Number(countEl.textContent) - 1));
      const countEl = document.createElement('b');
      span.prepend(img);
      span.append(countEl);
      const plus = button(span, '+', 'One more', () => handlers.onStock(tool, Number(countEl.textContent) + 1));
      stock.append(span);
      this.stockControls.set(tool, { count: countEl, minus, plus });
    }

    const actions = group(el, '');
    button(actions, 'texts', 'Title, author and description', handlers.onTexts);
    button(actions, 'test', 'Play it: solving it records the solution', handlers.onTest);
    this.saveButton = button(actions, 'save', 'Save it to the library', handlers.onSave);
    button(actions, 'close', 'Close the editor', handlers.onClose);
  }

  update(puzzle: Puzzle, dirty: boolean): void {
    for (const { brush, button } of this.brushButtons) button.classList.toggle('active', brush === this.brush);
    this.fillButton.disabled = this.brush === 'eraser' || this.brush.kind === ObjectKind.HERO;
    for (const [tool, { count, minus, plus }] of this.stockControls) {
      const n = puzzle.toolStock[tool];
      count.textContent = String(n);
      minus.disabled = n <= 0;
      plus.disabled = n >= Settings.MAX_TOOL_STOCK;
    }
    this.saveButton.classList.toggle('active', dirty);
  }

  private addBrush(parent: HTMLElement, brush: EditorBrush, html: string, title: string): void {
    const b = button(parent, html, title, () => {
      this.brush = brush;
      for (const other of this.brushButtons) other.button.classList.toggle('active', other.brush === brush);
      this.fillButton.disabled = brush === 'eraser' || brush.kind === ObjectKind.HERO;
    });
    this.brushButtons.push({ brush, button: b });
  }
}

function group(parent: HTMLElement, title: string): HTMLElement {
  const el = document.createElement('span');
  el.className = 'group';
  el.title = title;
  parent.append(el);
  return el;
}

function button(parent: HTMLElement, html: string, title: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.innerHTML = html;
  b.title = title;
  b.addEventListener('click', onClick);
  parent.append(b);
  return b;
}
