// Draws the board and animates the events of each turn.
// Each object is an absolutely positioned <img>; moving it is a CSS transition of its transform.
import { Tool } from '../engine/constants';
import { ObjectKind, type GameEvent, type GameState, type Pos } from '../engine/types';
import { DEAD_HERO_IMAGE, imageOf } from './images';

export const STEP_MS = 150; // duration of the animation of one turn (keep in sync with --step in style.css)

export class BoardView {
  private readonly el: HTMLElement;
  private readonly objects = new Map<number, HTMLElement>();
  private rows = 0;
  private cols = 0;

  constructor(el: HTMLElement, onCellClick: (pos: Pos) => void) {
    this.el = el;
    this.el.addEventListener('click', (event) => {
      const rect = this.el.getBoundingClientRect();
      const row = Math.floor(((event.clientY - rect.top) / rect.height) * this.rows);
      const col = Math.floor(((event.clientX - rect.left) / rect.width) * this.cols);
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
