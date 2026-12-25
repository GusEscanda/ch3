// The editor's controls: the puzzle's texts, above the board, and two rows of buttons under it, as wide as the ones
// of playing (docs/reglas-del-juego.md, section 7): the tools G, V and B with their stock, a gap, save and Play; and
// the hero, the foe, the fire, the eraser, and − and + for the stock of the tool chosen.
// A tool is a brush too: it puts one on the board, to pick it up. The editing itself is done by the engine
// (src/engine/editor.ts); App applies it to the cells painted.
import type { Brush, PuzzleTexts } from '../engine/editor';
import { isPuzzleTool, type Puzzle, type PuzzleTool } from '../engine/puzzle';
import { Settings } from '../engine/settings';
import { ObjectKind } from '../engine/types';
import { icon, ICONS, labeledButton, TOOL_BUTTONS, toolButton } from './hud';
import { t } from './i18n';
import { imageOf, TOOL_IMAGES } from './images';

export type EditorBrush = Brush | 'eraser';

export type EditorHandlers = {
  onTexts: (texts: Partial<PuzzleTexts>) => void; // on each key
  onStock: (tool: PuzzleTool, count: number) => void;
  onPlay: () => void;
  onSave: () => void;
};

// The tools of a puzzle, in the order of the buttons of playing: G, V, B
const TOOLS = TOOL_BUTTONS.map(({ tool }) => tool).filter(isPuzzleTool);

const BOARD_BRUSHES: { brush: Brush; name: string }[] = [
  { brush: { kind: ObjectKind.HERO }, name: t.hero },
  { brush: { kind: ObjectKind.FOE }, name: t.foe },
  { brush: { kind: ObjectKind.FIRE }, name: t.fire },
];

const TEXTS: { key: keyof PuzzleTexts; name: string }[] = [
  { key: 'title', name: t.title },
  { key: 'author', name: t.author },
  { key: 'description', name: t.description },
];

export class EditorView {
  brush: EditorBrush = BOARD_BRUSHES[1]!.brush; // a foe
  private readonly handlers: EditorHandlers;
  private readonly textInputs: { key: keyof PuzzleTexts; input: HTMLInputElement }[] = [];
  private readonly brushButtons: { brush: EditorBrush; button: HTMLButtonElement }[] = [];
  private readonly toolButtons = new Map<PuzzleTool, HTMLButtonElement>();
  private readonly minus: HTMLButtonElement;
  private readonly plus: HTMLButtonElement;
  private readonly saveButton: HTMLButtonElement;
  private puzzle: Puzzle | undefined; // the one shown: − and + change its stock

  // texts: where the inputs of the puzzle's texts go; toolbar: under the board
  constructor(texts: HTMLElement, toolbar: HTMLElement, handlers: EditorHandlers) {
    this.handlers = handlers;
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

    // First row: the tools, the gap (Play goes in the column of Edit when playing), save and Play
    const tools = row(toolbar, 'tools');
    for (const tool of TOOLS) {
      const b = toolButton(tools, `<img src="${TOOL_IMAGES[tool]}" alt="">`, '', t.toolBrushTitle(t.tools[tool].name));
      this.addBrush(b, { kind: ObjectKind.TOOL, tool });
      this.toolButtons.set(tool, b);
    }
    tools.append(document.createElement('span'));
    this.saveButton = labeledButton(tools, ICONS.save, t.save, t.saveTitle);
    this.saveButton.addEventListener('click', handlers.onSave);
    const play = labeledButton(tools, ICONS.play, t.play, t.playTitle);
    play.classList.add('mode'); // it changes the mode: in the accent color, as Edit when playing
    play.addEventListener('click', handlers.onPlay);

    // Second row: the brushes of the board, the eraser, − and +
    const brushes = row(toolbar, 'tools brushes');
    brushes.title = t.brushesTitle;
    for (const { brush, name } of BOARD_BRUSHES) {
      const src = imageOf({ ...brush, id: 0, pos: { row: 0, col: 0 } });
      this.addBrush(iconOnly(toolButton(brushes, `<img src="${src}" alt="">`, '', name)), brush);
    }
    this.addBrush(iconOnly(toolButton(brushes, icon(ICONS.eraser), '', t.eraserTitle)), 'eraser');
    this.minus = signButton(brushes, '−', t.oneLess, () => this.changeStock(-1));
    this.plus = signButton(brushes, '+', t.oneMore, () => this.changeStock(1));
  }

  update(puzzle: Puzzle, dirty: boolean): void {
    this.puzzle = puzzle;
    for (const { key, input } of this.textInputs) {
      // An input has a single line: a description with more (from a link) shows them joined
      const value = puzzle[key].replace(/\s*\n\s*/g, ' ');
      if (input.value !== value) input.value = value;
    }
    for (const [tool, b] of this.toolButtons) b.querySelector('.stock')!.textContent = String(puzzle.toolStock[tool]);
    this.saveButton.classList.toggle('unsaved', dirty);
    this.showBrush();
  }

  // The brush chosen, and − and + for its stock if it's a tool (not beyond 0 nor the most: the engine refuses them)
  private showBrush(): void {
    for (const { brush, button } of this.brushButtons) button.classList.toggle('active', brush === this.brush);
    const tool = this.chosenTool();
    const count = tool === undefined || !this.puzzle ? undefined : this.puzzle.toolStock[tool];
    this.minus.disabled = count === undefined || count <= 0;
    this.plus.disabled = count === undefined || count >= Settings.MAX_TOOL_STOCK;
  }

  private chosenTool(): PuzzleTool | undefined {
    const brush = this.brush;
    return brush !== 'eraser' && brush.kind === ObjectKind.TOOL && isPuzzleTool(brush.tool) ? brush.tool : undefined;
  }

  private changeStock(delta: number): void {
    const tool = this.chosenTool();
    if (tool !== undefined && this.puzzle) this.handlers.onStock(tool, this.puzzle.toolStock[tool] + delta);
  }

  private addBrush(button: HTMLButtonElement, brush: EditorBrush): void {
    button.addEventListener('click', () => {
      this.brush = brush;
      this.showBrush();
    });
    this.brushButtons.push({ brush, button });
  }
}

// A row of buttons under the board
function row(parent: HTMLElement, className: string): HTMLElement {
  const el = document.createElement('div');
  el.className = className;
  parent.append(el);
  return el;
}

// A button of the second row: only its icon, with no stock under it
function iconOnly(button: HTMLButtonElement): HTMLButtonElement {
  button.querySelector('.stock')!.remove();
  return button;
}

// − or +: the sign as text, never as HTML
function signButton(parent: HTMLElement, sign: string, title: string, onClick: () => void): HTMLButtonElement {
  const b = iconOnly(toolButton(parent, '', '', title));
  const text = document.createElement('b');
  text.textContent = sign;
  b.prepend(text);
  b.addEventListener('click', onClick);
  return b;
}
