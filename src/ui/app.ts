// Controller of the free mode screen: keeps the game state, sends the player's actions to the engine and
// animates the resulting events. The engine knows nothing about this.
import { Tool } from '../engine/constants';
import { newFreeGame, nextLevel } from '../engine/freeMode';
import { applyAction, boardSafety } from '../engine/game';
import { GameStatus, type Action, type Delta, type Direction, type GameState, type Pos } from '../engine/types';
import { BoardView, sleep, STEP_MS } from './boardView';
import { Hud } from './hud';
import { Sound } from './sound';

const HIGH_SCORE_KEY = 'chase.highScore';
const LEVEL_MESSAGE_MS = 1200;

const d = (dr: Delta, dc: Delta): Direction => ({ dr, dc });

// Keyboard: KeyboardEvent.code, so it doesn't depend on the layout nor on Shift
const KEY_DIRECTIONS: Record<string, Direction> = {
  ArrowUp: d(-1, 0),
  ArrowDown: d(1, 0),
  ArrowLeft: d(0, -1),
  ArrowRight: d(0, 1),
  Home: d(-1, -1),
  PageUp: d(-1, 1),
  End: d(1, -1),
  PageDown: d(1, 1),
  Numpad7: d(-1, -1),
  Numpad8: d(-1, 0),
  Numpad9: d(-1, 1),
  Numpad4: d(0, -1),
  Numpad5: d(0, 0),
  Numpad6: d(0, 1),
  Numpad1: d(1, -1),
  Numpad2: d(1, 0),
  Numpad3: d(1, 1),
  Space: d(0, 0),
  Enter: d(0, 0),
  NumpadEnter: d(0, 0),
};

const KEY_TOOLS: Record<string, Tool> = {
  KeyT: Tool.TELEPORT,
  KeyS: Tool.SAFE_TELEPORT,
  KeyG: Tool.GUIDED_TELEPORT,
  KeyV: Tool.SMALL_BOMB,
  KeyB: Tool.BIG_BOMB,
};

export class App {
  private state: GameState;
  private busy = false; // animating: input is ignored
  private walk = false; // the W button: the next move walks
  private aiming = false; // waiting for the target of the guided teleport
  private highScore = loadHighScore();
  private readonly board: BoardView;
  private readonly hud: Hud;
  private readonly sound = new Sound();

  constructor(root: HTMLElement) {
    root.innerHTML = `
      <div class="game">
        <header class="stats"></header>
        <div class="board-wrap">
          <div class="board"></div>
          <div class="message" hidden></div>
        </div>
        <nav class="controls"></nav>
      </div>`;
    const $ = (selector: string) => root.querySelector<HTMLElement>(selector)!;
    this.board = new BoardView($('.board'), (pos) => this.onCellClick(pos));
    this.hud = new Hud($('.stats'), $('.controls'), $('.message'), {
      onTool: (tool) => this.useTool(tool),
      onWalk: () => this.toggleWalk(),
      onNewGame: () => this.newGame(),
      onSound: () => this.toggleSound(),
    });
    document.addEventListener('keydown', (event) => this.onKey(event));
    // Audio can only start after a user gesture
    document.addEventListener('keydown', () => this.sound.unlock());
    document.addEventListener('pointerdown', () => this.sound.unlock());
    this.state = newFreeGame(randomSeed());
    this.board.render(this.state);
    this.refresh();
  }

  private newGame(): void {
    if (this.busy) return;
    this.state = newFreeGame(randomSeed());
    this.walk = false;
    this.aiming = false;
    this.hud.hideMessage();
    this.board.render(this.state);
    this.refresh();
  }

  private onKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const dir = KEY_DIRECTIONS[event.code];
    const tool = KEY_TOOLS[event.code];
    if (dir) this.move(dir, event.shiftKey);
    else if (tool) this.useTool(tool);
    else if (event.code === 'KeyW') this.toggleWalk();
    else if (event.code === 'KeyN') this.newGame();
    else if (event.code === 'KeyM') this.toggleSound();
    else if (event.code === 'Escape') this.setAiming(false);
    else return;
    event.preventDefault();
  }

  // A click on the board: the target of the guided teleport, or one step towards the clicked cell
  private onCellClick(pos: Pos): void {
    if (this.aiming) {
      this.setAiming(false);
      void this.play({ type: 'useTool', tool: Tool.GUIDED_TELEPORT, target: pos });
      return;
    }
    const hero = this.state.objects.find((obj) => obj.id === this.state.heroId);
    if (!hero) return;
    this.move(d(Math.sign(pos.row - hero.pos.row) as Delta, Math.sign(pos.col - hero.pos.col) as Delta), false);
  }

  private move(dir: Direction, shift: boolean): void {
    const walk = shift || this.walk;
    this.walk = false; // W applies to the next move only
    this.setAiming(false);
    void this.play({ type: walk ? 'walk' : 'move', dir });
  }

  private useTool(tool: Tool): void {
    if (this.busy || this.state.status !== GameStatus.PLAYING) return;
    if (!((this.state.toolStock[tool] ?? 0) > 0)) return;
    if (tool === Tool.GUIDED_TELEPORT) {
      this.setAiming(!this.aiming);
      return;
    }
    this.setAiming(false);
    void this.play({ type: 'useTool', tool });
  }

  private toggleWalk(): void {
    this.walk = !this.walk;
    this.refresh();
  }

  private toggleSound(): void {
    this.sound.toggle();
    this.refresh();
  }

  private setAiming(aiming: boolean): void {
    if (aiming === this.aiming) return;
    this.aiming = aiming;
    if (aiming) this.hud.showMessage('Choose the destination (Esc cancels)', { ms: LEVEL_MESSAGE_MS });
    this.refresh();
  }

  private async play(action: Action): Promise<void> {
    if (this.busy || this.state.status !== GameStatus.PLAYING) return;
    this.busy = true;
    try {
      const { state, turns } = applyAction(this.state, action);
      if (turns.length === 0 && action.type === 'useTool') {
        this.hud.showMessage(action.tool === Tool.SAFE_TELEPORT ? 'No safe cell' : 'No empty cell', { ms: LEVEL_MESSAGE_MS });
      }
      let score = this.state.score;
      for (const events of turns) {
        await this.board.playTurn(events);
        const deaths = events.filter((event) => event.type === 'foeDied').length;
        this.sound.foeDeaths(deaths, STEP_MS);
        if (events.some((event) => event.type === 'toolPicked')) this.sound.play('toolPicked');
        score += deaths;
        this.hud.setScore(score);
      }
      this.state = state;
      this.refresh();
      if (state.status === GameStatus.CLEARED) await this.levelCleared();
      else if (state.status === GameStatus.LOST) {
        this.sound.play('lost');
        this.hud.showMessage('Game over', { button: { label: 'New game', onClick: () => this.newGame() } });
      }
    } finally {
      this.busy = false;
    }
  }

  private async levelCleared(): Promise<void> {
    this.sound.play('levelCleared');
    this.hud.showMessage(`Level ${this.state.level} cleared!`);
    await sleep(LEVEL_MESSAGE_MS);
    this.state = nextLevel(this.state).state;
    this.hud.hideMessage();
    this.board.render(this.state);
    this.refresh();
  }

  private refresh(): void {
    if (this.state.score > this.highScore) {
      this.highScore = this.state.score;
      saveHighScore(this.highScore);
    }
    this.hud.update({
      level: this.state.level ?? 0,
      score: this.state.score,
      highScore: this.highScore,
      safety: boardSafety(this.state),
      toolStock: this.state.toolStock,
      walk: this.walk,
      aiming: this.aiming,
      sound: this.sound.enabled,
    });
    this.board.setAiming(this.aiming);
  }
}

function randomSeed(): number {
  return Math.floor(Math.random() * 2 ** 32);
}

// localStorage can be unavailable (private mode, blocked site data): the game works anyway
function loadHighScore(): number {
  try {
    return Number(localStorage.getItem(HIGH_SCORE_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveHighScore(score: number): void {
  try {
    localStorage.setItem(HIGH_SCORE_KEY, String(score));
  } catch {
    // ignore
  }
}
