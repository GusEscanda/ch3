// Draws the board and animates the events of each turn.
// Each object is an absolutely positioned <img>; moving it is a CSS transition of its transform.
import { ObjectKind, type Delta, type Direction, type GameEvent, type GameState, type Pos } from '../engine/types';
import { DEAD_HERO_IMAGE, FIRE_IMAGE, GUIDED_TARGET_IMAGE, HERO_IMAGE, HERO_MOVING_IMAGE, imageOf } from './images';

export const STEP_MS = 150; // duration of the animation of one turn (keep in sync with --step in style.css)
const BLAST_MS = STEP_MS; // the flames of a bomb (keep in sync with .flame in style.css)
const TAP_MAX_PX = 12; // a pointer that moves less than this between down and up is a tap, not a swipe
const MIN_SWIPE = 1.5; // a swipe shorter than this (in cells) does nothing: shrinking it back cancels it
const WALK_SWIPE = 0.6; // a swipe this long (a fraction of the board width) walks; a shorter one is one step
const ARROW_CELLS = 3; // the arrow of a swipe (see drawSwipe) grows up to the center of this cell that way
// The heads of the arrow, in cells: each of their sides, and between one and the next
const ARROW_SIDE = 0.5;
const ARROW_GAP = 0.45;
const ARROW_ANGLE = (35 * Math.PI) / 180; // between a side and the line
const SVG_NS = 'http://www.w3.org/2000/svg';

// What a swipe does: nothing, one step, or walk
type SwipeKind = 'none' | 'step' | 'walk';

// Aiming, the board reports the pointer instead of taps and swipes: the cell under it (clamped to the board) and how
// far it went since it went down, in cells. `tap` on the end: it hardly moved.
export type AimPointer =
  | { phase: 'start'; cell: Pos }
  | { phase: 'move'; cell: Pos; dr: number; dc: number }
  | { phase: 'end'; cell: Pos; tap: boolean };

export class BoardView {
  private readonly el: HTMLElement;
  private readonly objects = new Map<number, HTMLElement>();
  private rows = 0;
  private cols = 0;
  private aiming = false;
  private painting = false; // editing: a touch or a drag paints the cells it goes over (onPaint)
  private readonly target: HTMLImageElement; // the aim of the guided teleport, on the board while there is one
  private swipeLine = false; // the line of the swipe shows
  // The swipe being made, drawn from the hero (drawSwipe): the way the finger goes and what the swipe does
  private readonly swipe: SVGSVGElement;
  private readonly fingerLine: SVGLineElement;
  private readonly moveArrow: SVGPathElement;

  // A tap (or click) gives the cell under it. A swipe (touch or mouse drag) long enough to move gives the way it goes
  // (the closest of the 8 directions: the one its arrow shows) and whether it walks. Once the pointer went beyond a
  // tap, it isn't a tap any more: coming back and lifting it does nothing. Painting (setPainting), each cell the
  // pointer goes down on or goes into, once.
  constructor(
    el: HTMLElement,
    onCellClick: (pos: Pos) => void,
    onSwipe: (swipe: { dir: Direction; walk: boolean }) => void,
    onAim: (pointer: AimPointer) => void,
    onPaint: (pos: Pos) => void,
  ) {
    this.el = el;
    // Loaded beforehand: switching to an image that isn't loaded yet can make it jump on the first move
    for (const src of [HERO_MOVING_IMAGE, DEAD_HERO_IMAGE]) new Image().src = src;
    this.target = document.createElement('img');
    this.target.className = 'object target';
    this.target.src = GUIDED_TARGET_IMAGE;
    this.target.alt = '';
    this.target.draggable = false;
    this.swipe = document.createElementNS(SVG_NS, 'svg');
    this.swipe.setAttribute('class', 'swipe');
    this.fingerLine = document.createElementNS(SVG_NS, 'line');
    this.fingerLine.setAttribute('class', 'finger');
    this.moveArrow = document.createElementNS(SVG_NS, 'path');
    this.moveArrow.setAttribute('class', 'move');
    this.swipe.append(this.fingerLine, this.moveArrow); // the arrow over the finger's line
    let start: { id: number; x: number; y: number; aiming: boolean; swiped: boolean } | undefined;
    let painted: { id: number; cell: string } | undefined; // painting: the pointer and the last cell it painted
    const cellAt = (x: number, y: number): Pos => {
      const rect = this.el.getBoundingClientRect();
      const clamp = (n: number, max: number) => Math.min(Math.max(n, 0), max - 1);
      return {
        row: clamp(Math.floor(((y - rect.top) / rect.height) * this.rows), this.rows),
        col: clamp(Math.floor(((x - rect.left) / rect.width) * this.cols), this.cols),
      };
    };
    // Painting, the cell under the pointer if it's a new one. Not out of the board: a drag that goes out of it doesn't
    // paint its edge.
    const paint = (x: number, y: number) => {
      const rect = this.el.getBoundingClientRect();
      const row = Math.floor(((y - rect.top) / rect.height) * this.rows);
      const col = Math.floor(((x - rect.left) / rect.width) * this.cols);
      if (!painted || row < 0 || row >= this.rows || col < 0 || col >= this.cols) return;
      const cell = `${row},${col}`;
      if (cell === painted.cell) return;
      painted.cell = cell;
      onPaint({ row, col });
    };
    this.el.addEventListener('pointerdown', (event) => {
      this.el.setPointerCapture(event.pointerId); // the swipe can end out of the board
      if (this.painting) {
        start = undefined;
        painted = { id: event.pointerId, cell: '' };
        paint(event.clientX, event.clientY);
        return;
      }
      start = { id: event.pointerId, x: event.clientX, y: event.clientY, aiming: this.aiming, swiped: false };
      if (start.aiming) onAim({ phase: 'start', cell: cellAt(event.clientX, event.clientY) });
    });
    this.el.addEventListener('pointermove', (event) => {
      if (painted?.id === event.pointerId) {
        paint(event.clientX, event.clientY);
        return;
      }
      if (!start || start.id !== event.pointerId) return;
      if (!start.aiming) {
        start.swiped ||= Math.hypot(event.clientX - start.x, event.clientY - start.y) >= TAP_MAX_PX;
        this.drawSwipe(start, event.clientX, event.clientY);
        return;
      }
      const cell = this.el.getBoundingClientRect().width / this.cols;
      const dr = (event.clientY - start.y) / cell;
      const dc = (event.clientX - start.x) / cell;
      onAim({ phase: 'move', cell: cellAt(event.clientX, event.clientY), dr, dc });
    });
    this.el.addEventListener('pointercancel', () => {
      start = undefined;
      painted = undefined;
      this.swipe.remove();
    });
    this.el.addEventListener('pointerup', (event) => {
      if (painted?.id === event.pointerId) painted = undefined;
      if (!start || start.id !== event.pointerId) return;
      const { x, y, aiming, swiped } = start;
      start = undefined;
      this.swipe.remove();
      const rect = this.el.getBoundingClientRect();
      const dx = event.clientX - x;
      const dy = event.clientY - y;
      if (aiming) {
        onAim({ phase: 'end', cell: cellAt(event.clientX, event.clientY), tap: Math.hypot(dx, dy) < TAP_MAX_PX });
        return;
      }
      if (swiped || Math.hypot(dx, dy) >= TAP_MAX_PX) {
        const kind = this.swipeKind(dx, dy, rect.width);
        if (kind !== 'none') onSwipe({ dir: directionTowards(dy, dx), walk: kind === 'walk' });
        return;
      }
      const row = Math.floor(((y - rect.top) / rect.height) * this.rows);
      const col = Math.floor(((x - rect.left) / rect.width) * this.cols);
      if (row >= 0 && row < this.rows && col >= 0 && col < this.cols) onCellClick({ row, col });
    });
  }

  render(state: Pick<GameState, 'rows' | 'cols' | 'objects'>): void {
    this.rows = state.rows;
    this.cols = state.cols;
    // On the root, not on the board: the column of the game is rounded to whole cells too (style.css)
    document.documentElement.style.setProperty('--rows', String(state.rows));
    document.documentElement.style.setProperty('--cols', String(state.cols));
    this.el.replaceChildren();
    this.objects.clear();
    for (const obj of state.objects) this.add(obj.id, imageOf(obj), obj.pos).dataset.kind = obj.kind;
  }

  // Whether the line of the swipe shows (an option of the menu, and only while a swipe moves the hero: not editing
  // nor in a replay)
  setSwipeLine(show: boolean): void {
    this.swipeLine = show;
    if (!show) this.swipe.remove();
  }

  // Editing: touches and drags paint the cells (onPaint) instead of being taps and swipes
  setPainting(painting: boolean): void {
    this.painting = painting;
    this.el.classList.toggle('painting', painting);
  }

  // Aiming the guided teleport: the target so far (none yet)
  setAim(aim: { target: Pos | undefined } | undefined): void {
    this.aiming = aim !== undefined;
    this.el.classList.toggle('aiming', this.aiming);
    if (aim?.target) {
      place(this.target, aim.target);
      this.el.append(this.target); // on top of everything
    } else this.target.remove();
  }

  // Moves start right away; what happens after the first move (deaths, fires, pickups) is shown once the
  // moves are over, so a foe is seen arriving before it dies. Events before any move (a bomb) go first: a bomb's
  // flames burn out before its results (and the moves) are shown.
  // While anything moves (or teleports) the hero shows its surprised face, also if it stays still: foes coming at it.
  async playTurn(events: GameEvent[]): Promise<void> {
    const firstMove = events.findIndex((event) => event.type === 'moved' || event.type === 'teleported');
    const before = firstMove < 0 ? events : events.slice(0, firstMove);
    for (const event of before) {
      if (event.type === 'bombExploded') await this.blast(event.pos);
      else this.apply(event);
    }
    if (firstMove < 0) return;
    const later: GameEvent[] = [];
    for (const event of events.slice(firstMove)) {
      if (event.type === 'moved' || event.type === 'teleported') this.moveTo(event.id, event.to, event.type === 'teleported');
      else later.push(event);
    }
    const hero = [...this.objects.values()].find((el) => el.dataset.kind === ObjectKind.HERO);
    if (hero instanceof HTMLImageElement) hero.src = HERO_MOVING_IMAGE;
    await sleep(STEP_MS);
    if (hero instanceof HTMLImageElement) hero.src = HERO_IMAGE;
    for (const event of later) this.apply(event);
  }

  // A short blink of an object: the move that was refused because of it (a step into a fire)
  blink(id: number): void {
    const el = this.objects.get(id);
    if (!el) return;
    el.classList.remove('blink');
    void el.offsetWidth; // restarts the animation if it was already blinking
    el.classList.add('blink');
    setTimeout(() => el.classList.remove('blink'), STEP_MS * 3);
  }

  // A short flash of the edges a step from `from` that way would go beyond (none, one, or two in a corner): the move
  // that was refused because of them
  flashEdges(from: Pos, dir: Direction): void {
    const row = from.row + dir.dr;
    const col = from.col + dir.dc;
    const sides = [
      row < 0 && 'top',
      row >= this.rows && 'bottom',
      col < 0 && 'left',
      col >= this.cols && 'right',
    ].filter((side) => side !== false);
    for (const side of sides) {
      const flash = document.createElement('div');
      flash.className = `edge-flash ${side}`;
      flash.addEventListener('animationend', () => flash.remove());
      this.el.append(flash);
    }
  }

  private apply(event: GameEvent): void {
    switch (event.type) {
      case 'foeDied':
      case 'toolPicked':
      case 'toolDestroyed':
        this.remove(event.id);
        break;
      case 'fireCreated':
        this.add(event.id, imageOf({ id: event.id, kind: ObjectKind.FIRE, pos: event.pos }), event.pos).classList.add('appear');
        break;
      case 'heroDied': {
        const hero = this.objects.get(event.id);
        if (hero instanceof HTMLImageElement) {
          hero.src = DEAD_HERO_IMAGE;
          hero.dataset.kind = ObjectKind.DEAD_HERO;
        }
        if (event.cause === ObjectKind.FIRE) this.remove(event.causeId);
        break;
      }
      case 'bombExploded': // played by playTurn
      case 'moved':
      case 'teleported':
      case 'boardCleared':
        break;
    }
  }

  private add(id: number, src: string, pos: Pos): HTMLElement {
    const img = document.createElement('img');
    img.className = 'object';
    img.src = src;
    img.alt = '';
    img.draggable = false;
    place(img, pos);
    this.el.append(img);
    this.objects.set(id, img);
    return img;
  }

  private moveTo(id: number, pos: Pos, jump: boolean): void {
    const el = this.objects.get(id);
    if (!el) return;
    el.classList.toggle('jump', jump);
    place(el, pos);
  }

  private remove(id: number): void {
    const el = this.objects.get(id);
    if (!el) return;
    this.objects.delete(id);
    el.classList.add('vanish');
    setTimeout(() => el.remove(), STEP_MS);
  }

  // A swipe by its length in pixels on a board this wide
  private swipeKind(dx: number, dy: number, width: number): SwipeKind {
    const length = Math.hypot(dx, dy);
    if (length < (MIN_SWIPE * width) / this.cols) return 'none';
    return length >= WALK_SWIPE * width ? 'walk' : 'step';
  }

  // The swipe so far, from the center of the hero's cell (from where the finger went down if there is no hero), once
  // the finger moved more than a tap: a faint white line as far and that way as the finger went, and a green arrow
  // with what the swipe does. The arrow goes the way the hero would (the closest of the 8 directions), as far that way
  // as the finger went, up to the center of the third cell (ARROW_CELLS): there it stays. Never out of the board. One
  // head for a step, three for walking. None while the swipe is too short to move.
  private drawSwipe(start: { x: number; y: number; swiped: boolean }, x: number, y: number): void {
    if (!this.swipeLine || !start.swiped) {
      this.swipe.remove();
      return;
    }
    const dx = x - start.x;
    const dy = y - start.y;
    const rect = this.el.getBoundingClientRect();
    const cell = rect.width / this.cols;
    const hero = this.heroCell();
    const x0 = hero ? (hero.col + 0.5) * cell : start.x - rect.left;
    const y0 = hero ? (hero.row + 0.5) * cell : start.y - rect.top;
    setLine(this.fingerLine, x0, y0, x0 + dx, y0 + dy);
    const kind = this.swipeKind(dx, dy, rect.width);
    const { dr, dc } = directionTowards(dy, dx);
    const unit = Math.hypot(dr, dc); // 1, or √2 on a diagonal: from a cell to the next one that way, in cells
    const along = (dx * dc + dy * dr) / unit; // how far the finger went that way, in pixels
    const cells = hero ? Math.min(ARROW_CELLS, cellsToEdge(hero, dr, dc, this.rows, this.cols)) : ARROW_CELLS;
    const length = Math.min(along, cells * unit * cell);
    if (kind === 'none' || length <= 0) this.moveArrow.removeAttribute('d');
    else {
      const heads = kind === 'walk' ? 3 : 1;
      this.moveArrow.setAttribute('d', arrowPath(x0, y0, dc / unit, dr / unit, length, cell, heads));
    }
    if (!this.swipe.isConnected) this.el.append(this.swipe); // also after a render, that empties the board
  }

  // The cell of the hero on the board, if there is one
  private heroCell(): Pos | undefined {
    const hero = [...this.objects.values()].find((el) => el.dataset.kind === ObjectKind.HERO);
    if (!hero) return undefined;
    return { row: Number(hero.style.getPropertyValue('--row')), col: Number(hero.style.getPropertyValue('--col')) };
  }

  // A flame flickers in each of the (up to 8) cells around the hero, then burns out
  private async blast(center: Pos): Promise<void> {
    const flames: HTMLElement[] = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const pos = { row: center.row + dr, col: center.col + dc };
        if ((dr === 0 && dc === 0) || pos.row < 0 || pos.row >= this.rows || pos.col < 0 || pos.col >= this.cols) continue;
        const flame = document.createElement('img');
        flame.className = 'object flame';
        flame.src = FIRE_IMAGE;
        flame.alt = '';
        flame.draggable = false;
        place(flame, pos);
        this.el.append(flame);
        flames.push(flame);
      }
    }
    await sleep(BLAST_MS);
    for (const flame of flames) flame.remove();
  }
}

function place(el: HTMLElement, pos: Pos): void {
  el.style.setProperty('--row', String(pos.row));
  el.style.setProperty('--col', String(pos.col));
}

// The closest of the 8 directions (45° each) to a swipe of dr rows and dc columns: the one the hero moves, and the one
// its arrow shows
function directionTowards(dr: number, dc: number): Direction {
  const angle = (Math.round(Math.atan2(dr, dc) / (Math.PI / 4)) * Math.PI) / 4;
  return { dr: Math.round(Math.sin(angle)) as Delta, dc: Math.round(Math.cos(angle)) as Delta };
}

// How many cells there are from pos to the edge of the board going that way (not both 0)
function cellsToEdge(pos: Pos, dr: number, dc: number, rows: number, cols: number): number {
  const limits: number[] = [];
  if (dr !== 0) limits.push(dr > 0 ? rows - 1 - pos.row : pos.row);
  if (dc !== 0) limits.push(dc > 0 ? cols - 1 - pos.col : pos.col);
  return Math.min(...limits);
}

function setLine(line: SVGLineElement, x1: number, y1: number, x2: number, y2: number): void {
  line.setAttribute('x1', x1.toFixed(1));
  line.setAttribute('y1', y1.toFixed(1));
  line.setAttribute('x2', x2.toFixed(1));
  line.setAttribute('y2', y2.toFixed(1));
}

// A line from (x0, y0) that way (ux, uy: a unit vector) and that long, in pixels, with `heads` heads of an arrow at
// its end, one behind the other
function arrowPath(x0: number, y0: number, ux: number, uy: number, length: number, cell: number, heads: number): string {
  const x1 = x0 + ux * length;
  const y1 = y0 + uy * length;
  // A side of a head, from its tip: back along the line, turned that angle from it
  const side = (angle: number) => ({
    x: -(ux * Math.cos(angle) - uy * Math.sin(angle)) * ARROW_SIDE * cell,
    y: -(uy * Math.cos(angle) + ux * Math.sin(angle)) * ARROW_SIDE * cell,
  });
  const a = side(ARROW_ANGLE);
  const b = side(-ARROW_ANGLE);
  const n = (value: number) => value.toFixed(1);
  let path = `M${n(x0)} ${n(y0)}L${n(x1)} ${n(y1)}`;
  for (let i = 0; i < heads; i++) {
    const x = x1 - ux * i * ARROW_GAP * cell;
    const y = y1 - uy * i * ARROW_GAP * cell;
    path += `M${n(x + a.x)} ${n(y + a.y)}L${n(x)} ${n(y)}L${n(x + b.x)} ${n(y + b.y)}`;
  }
  return path;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
