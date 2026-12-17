// Draws the board and animates the events of each turn.
// Each object is an absolutely positioned <img>; moving it is a CSS transition of its transform.
import { ObjectKind, type GameEvent, type GameState, type Pos } from '../engine/types';
import { DEAD_HERO_IMAGE, FIRE_IMAGE, GUIDED_TARGET_IMAGE, HERO_IMAGE, HERO_MOVING_IMAGE, imageOf } from './images';

export const STEP_MS = 150; // duration of the animation of one turn (keep in sync with --step in style.css)
const BLAST_MS = STEP_MS; // the flames of a bomb (keep in sync with .flame in style.css)
const TAP_MAX_PX = 12; // a pointer that moves less than this between down and up is a tap, not a swipe
const MIN_SWIPE = 1.5; // a swipe shorter than this (in cells) does nothing: shrinking it back cancels it
const WALK_SWIPE = 0.6; // a swipe this long (a fraction of the board width) walks; a shorter one is one step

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
  private readonly target: HTMLImageElement; // the aim of the guided teleport, on the board while there is one
  private swipeLine: { walk: boolean } | undefined; // the line of the swipe, if it shows: whether W is on
  private readonly line: HTMLElement; // the swipe being made, drawn from the hero as the finger goes


  // A tap (or click) gives the cell under it. A swipe (touch or mouse drag) long enough to move gives how far it
  // went in cells (dc to the right and dr down) and whether it walks. Once the pointer went beyond a tap, it isn't
  // a tap any more: coming back and lifting it does nothing.
  constructor(
    el: HTMLElement,
    onCellClick: (pos: Pos) => void,
    onSwipe: (swipe: { dr: number; dc: number; walk: boolean }) => void,
    onAim: (pointer: AimPointer) => void,
  ) {
    this.el = el;
    // Loaded beforehand: switching to an image that isn't loaded yet can make it jump on the first move
    for (const src of [HERO_MOVING_IMAGE, DEAD_HERO_IMAGE]) new Image().src = src;
    this.target = document.createElement('img');
    this.target.className = 'object target';
    this.target.src = GUIDED_TARGET_IMAGE;
    this.target.alt = '';
    this.target.draggable = false;
    this.line = document.createElement('div');
    let start: { id: number; x: number; y: number; aiming: boolean; swiped: boolean } | undefined;
    const cellAt = (x: number, y: number): Pos => {
      const rect = this.el.getBoundingClientRect();
      const clamp = (n: number, max: number) => Math.min(Math.max(n, 0), max - 1);
      return {
        row: clamp(Math.floor(((y - rect.top) / rect.height) * this.rows), this.rows),
        col: clamp(Math.floor(((x - rect.left) / rect.width) * this.cols), this.cols),
      };
    };
    this.el.addEventListener('pointerdown', (event) => {
      start = { id: event.pointerId, x: event.clientX, y: event.clientY, aiming: this.aiming, swiped: false };
      this.el.setPointerCapture(event.pointerId); // the swipe can end out of the board
      if (start.aiming) onAim({ phase: 'start', cell: cellAt(event.clientX, event.clientY) });
    });
    this.el.addEventListener('pointermove', (event) => {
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
      this.line.remove();
    });
    this.el.addEventListener('pointerup', (event) => {
      if (!start || start.id !== event.pointerId) return;
      const { x, y, aiming, swiped } = start;
      start = undefined;
      this.line.remove();
      const rect = this.el.getBoundingClientRect();
      const dx = event.clientX - x;
      const dy = event.clientY - y;
      if (aiming) {
        onAim({ phase: 'end', cell: cellAt(event.clientX, event.clientY), tap: Math.hypot(dx, dy) < TAP_MAX_PX });
        return;
      }
      if (swiped || Math.hypot(dx, dy) >= TAP_MAX_PX) {
        const kind = this.swipeKind(dx, dy, rect.width);
        const cell = rect.width / this.cols;
        if (kind !== 'none') onSwipe({ dr: dy / cell, dc: dx / cell, walk: kind === 'walk' });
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
  // nor in a replay), and whether W is on: then a step walks and the line is thick
  setSwipeLine(line: { walk: boolean } | undefined): void {
    this.swipeLine = line;
    if (!line) this.line.remove();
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
  // While the hero moves (or teleports) it shows its surprised face.
  async playTurn(events: GameEvent[]): Promise<void> {
    const firstMove = events.findIndex((event) => event.type === 'moved' || event.type === 'teleported');
    const before = firstMove < 0 ? events : events.slice(0, firstMove);
    for (const event of before) {
      if (event.type === 'bombExploded') await this.blast(event.pos);
      else this.apply(event);
    }
    if (firstMove < 0) return;
    const later: GameEvent[] = [];
    let hero: HTMLImageElement | undefined;
    for (const event of events.slice(firstMove)) {
      if (event.type === 'moved' || event.type === 'teleported') {
        this.moveTo(event.id, event.to, event.type === 'teleported');
        const el = this.objects.get(event.id);
        if (el instanceof HTMLImageElement && el.dataset.kind === ObjectKind.HERO) {
          hero = el;
          hero.src = HERO_MOVING_IMAGE;
        }
      } else later.push(event);
    }
    await sleep(STEP_MS);
    if (hero) hero.src = HERO_IMAGE;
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

  // The line of the swipe so far, from the center of the hero's cell as far and that way as the finger went (from
  // where the finger went down if there is no hero): none while it's too short to move, thin for a step, thick
  // once it walks
  private drawSwipe(start: { x: number; y: number }, x: number, y: number): void {
    const dx = x - start.x;
    const dy = y - start.y;
    const rect = this.el.getBoundingClientRect();
    const kind = this.swipeKind(dx, dy, rect.width);
    if (!this.swipeLine || kind === 'none') {
      this.line.remove();
      return;
    }
    this.line.className = kind === 'walk' || this.swipeLine.walk ? 'swipe-line walk' : 'swipe-line';
    const hero = [...this.objects.values()].find((el) => el.dataset.kind === ObjectKind.HERO);
    const cell = rect.width / this.cols;
    const left = hero ? (Number(hero.style.getPropertyValue('--col')) + 0.5) * cell : start.x - rect.left;
    const top = hero ? (Number(hero.style.getPropertyValue('--row')) + 0.5) * cell : start.y - rect.top;
    this.line.style.left = `${left}px`;
    this.line.style.top = `${top}px`;
    this.line.style.width = `${Math.hypot(dx, dy)}px`;
    this.line.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
    if (!this.line.isConnected) this.el.append(this.line); // also after a render, that empties the board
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

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
