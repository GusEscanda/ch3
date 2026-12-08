// Draws the board and animates the events of each turn.
// Each object is an absolutely positioned <img>; moving it is a CSS transition of its transform.
import { Tool } from '../engine/constants';
import { ObjectKind, type GameEvent, type GameState, type Pos } from '../engine/types';
import { DEAD_HERO_IMAGE, imageOf } from './images';

export const STEP_MS = 150; // duration of the animation of one turn (keep in sync with --step in style.css)
const TAP_MAX_PX = 12; // a pointer that moves less than this between down and up is a tap, not a swipe

export class BoardView {
  private readonly el: HTMLElement;
  private readonly objects = new Map<number, HTMLElement>();
  private rows = 0;
  private cols = 0;

  // A tap (or click) gives the cell under it. A swipe (touch or mouse drag) gives how far it went in cells: dc to
  // the right and dr down, and the fraction of the board width it covered.
  constructor(
    el: HTMLElement,
    onCellClick: (pos: Pos) => void,
    onSwipe: (swipe: { dr: number; dc: number; length: number }) => void,
  ) {
    this.el = el;
    let start: { id: number; x: number; y: number } | undefined;
    this.el.addEventListener('pointerdown', (event) => {
      start = { id: event.pointerId, x: event.clientX, y: event.clientY };
      this.el.setPointerCapture(event.pointerId); // the swipe can end out of the board
    });
    this.el.addEventListener('pointercancel', () => (start = undefined));
    this.el.addEventListener('pointerup', (event) => {
      if (!start || start.id !== event.pointerId) return;
      const { x, y } = start;
      start = undefined;
      const rect = this.el.getBoundingClientRect();
      const dx = event.clientX - x;
      const dy = event.clientY - y;
      if (Math.hypot(dx, dy) >= TAP_MAX_PX) {
        const cell = rect.width / this.cols;
        onSwipe({ dr: dy / cell, dc: dx / cell, length: Math.hypot(dx, dy) / rect.width });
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
    this.el.style.setProperty('--rows', String(state.rows));
    this.el.style.setProperty('--cols', String(state.cols));
    this.el.replaceChildren();
    this.objects.clear();
    for (const obj of state.objects) this.add(obj.id, imageOf(obj), obj.pos);
  }

  setAiming(aiming: boolean): void {
    this.el.classList.toggle('aiming', aiming);
  }

  // Moves start right away; what happens after the first move (deaths, fires, pickups) is shown once the
  // moves are over, so a foe is seen arriving before it dies. Events before any move (a bomb) go first.
  async playTurn(events: GameEvent[]): Promise<void> {
    const later: GameEvent[] = [];
    let moving = false;
    for (const event of events) {
      if (event.type === 'moved' || event.type === 'teleported') {
        moving = true;
        this.moveTo(event.id, event.to, event.type === 'teleported');
      } else if (moving) later.push(event);
      else this.apply(event);
    }
    await sleep(STEP_MS);
    for (const event of later) this.apply(event);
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
        if (hero instanceof HTMLImageElement) hero.src = DEAD_HERO_IMAGE;
        if (event.cause === ObjectKind.FIRE) this.remove(event.causeId);
        break;
      }
      case 'bombExploded':
        this.blast(event.pos, event.tool === Tool.BIG_BOMB);
        break;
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

  private blast(center: Pos, big: boolean): void {
    const el = document.createElement('div');
    el.className = big ? 'blast big' : 'blast';
    place(el, { row: center.row - 1, col: center.col - 1 });
    this.el.append(el);
    setTimeout(() => el.remove(), STEP_MS * 2);
  }
}

function place(el: HTMLElement, pos: Pos): void {
  el.style.setProperty('--row', String(pos.row));
  el.style.setProperty('--col', String(pos.col));
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
