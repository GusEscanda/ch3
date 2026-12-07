// Controller of the game screen: keeps the game state, sends the player's actions to the engine and
// animates the resulting events. The engine knows nothing about this.
// Puzzle mode, the library and the editor here are a minimal, temporary front (docs/plan.md, 3b and 3e): Nico replaces
// it with the full one (3c).
import { Tool } from '../engine/constants';
import { newFreeGame, nextLevel } from '../engine/freeMode';
import { applyAction, boardSafety } from '../engine/game';
import {
  addBestScore,
  addPuzzle,
  addReceived,
  entersBestScores,
  getEntry,
  removePuzzle,
  type Library,
} from '../engine/library';
import { puzzleFromState, startPuzzle, verifySolution, type Puzzle } from '../engine/puzzle';
import { decodePuzzle, encodePuzzle } from '../engine/puzzleCodec';
import {
  GameStatus,
  ObjectKind,
  type Action,
  type Delta,
  type Direction,
  type GameState,
  type Pos,
} from '../engine/types';
import { BoardView, sleep, STEP_MS } from './boardView';
import { Hud, type MessageButton, type Stat } from './hud';
import { libraryList, steps } from './libraryView';
import { Sound } from './sound';
import { loadLibrary, loadName, saveLibrary, saveName } from './storage';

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

// The puzzle being played, its id in the library (none while testing it from the editor) and the actions played so
// far (the ones that did something)
type PuzzleRun = { puzzle: Puzzle; entryId?: string; actions: Action[] };

export class App {
  private state: GameState;
  private puzzleRun: PuzzleRun | undefined; // undefined = free mode
  private busy = false; // animating: input is ignored
  private walk = false; // the W button: the next move walks
  private aiming = false; // waiting for the target of the guided teleport
  private highScore = loadHighScore();
  private library = loadLibrary();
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
      onLibrary: () => this.showLibrary(),
      onSaveBoard: () => this.saveBoard(),
      onRestart: () => this.restartPuzzle(),
      onUndo: () => this.undo(),
      onSound: () => this.toggleSound(),
    });
    document.addEventListener('keydown', (event) => this.onKey(event));
    // Audio can only start after a user gesture
    document.addEventListener('keydown', () => this.sound.unlock());
    document.addEventListener('pointerdown', () => this.sound.unlock());
    this.state = newFreeGame(randomSeed());
    this.board.render(this.state);
    this.refresh();
    window.addEventListener('hashchange', () => void this.openLink());
    void this.openLink();
  }

  private newGame(): void {
    if (this.busy) return;
    this.puzzleRun = undefined;
    this.state = newFreeGame(randomSeed());
    this.walk = false;
    this.aiming = false;
    this.hud.hideMessage();
    this.board.render(this.state);
    this.refresh();
  }

  private onKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    const dir = KEY_DIRECTIONS[event.code];
    const tool = KEY_TOOLS[event.code];
    if (dir) this.move(dir, event.shiftKey);
    else if (tool) this.useTool(tool);
    else if (event.code === 'KeyW') this.toggleWalk();
    else if (event.code === 'KeyN') this.newGame();
    else if (event.code === 'KeyP') this.showLibrary();
    else if (event.code === 'KeyR') this.restartPuzzle();
    else if (event.code === 'KeyU') this.undo();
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
      this.hud.hideMessage();
      const { state, turns } = applyAction(this.state, action);
      if (turns.length === 0 && action.type === 'useTool') {
        this.hud.showMessage(action.tool === Tool.SAFE_TELEPORT ? 'No safe cell' : 'No empty cell', { ms: LEVEL_MESSAGE_MS });
      }
      if (turns.length > 0) this.puzzleRun?.actions.push(action);
      // The live stat: the score in free mode, the foes left in a puzzle
      let live = this.puzzleRun ? foesLeft(this.state) : this.state.score;
      for (const events of turns) {
        await this.board.playTurn(events);
        const deaths = events.filter((event) => event.type === 'foeDied').length;
        this.sound.foeDeaths(deaths, STEP_MS);
        if (events.some((event) => event.type === 'toolPicked')) this.sound.play('toolPicked');
        live += this.puzzleRun ? -deaths : deaths;
        this.hud.setLiveStat(live);
      }
      this.state = state;
      this.refresh();
      if (state.status === GameStatus.CLEARED) {
        if (this.puzzleRun) this.puzzleSolved(this.puzzleRun);
        else await this.levelCleared();
      } else if (state.status === GameStatus.LOST) {
        this.sound.play('lost');
        if (this.puzzleRun) {
          this.hud.showMessage('You died', {
            buttons: [
              { label: 'Undo', onClick: () => this.undo() },
              { label: 'Restart', onClick: () => this.restartPuzzle() },
            ],
          });
        }
        else this.hud.showMessage('Game over', { buttons: [{ label: 'New game', onClick: () => this.newGame() }] });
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

  // A link to a puzzle (#p=<code>) opens it, if its solution solves it, and adds it to the library
  private async openLink(): Promise<void> {
    const code = new URLSearchParams(location.hash.slice(1)).get('p');
    if (!code) return;
    // Without the hash, opening the same link again is a hashchange too
    history.replaceState(null, '', location.pathname + location.search);
    try {
      const puzzle = await decodePuzzle(code);
      if (!puzzle.solution) throw new Error('The puzzle has no solution');
      const verification = verifySolution(puzzle, puzzle.solution);
      if (!verification.ok) throw new Error(verification.reason);
      const { library, id } = addReceived(this.library, puzzle);
      this.setLibrary(library);
      this.openPuzzle(id);
    } catch (error) {
      console.warn('Invalid puzzle link:', error);
      this.hud.showMessage('Invalid puzzle link', { ms: LEVEL_MESSAGE_MS * 2 });
    }
  }

  private setLibrary(library: Library): void {
    this.library = library;
    saveLibrary(library);
  }

  private showLibrary(): void {
    if (this.busy) return;
    const list = libraryList(this.library, {
      onPlay: (id) => this.openPuzzle(id),
      onShare: (id) => void this.share(id),
      onDelete: (id) => this.deletePuzzle(id),
      onScores: (id) => this.showScores(id, [{ label: 'Back', onClick: () => this.showLibrary() }]),
      onClose: () => this.hud.hideMessage(),
    });
    this.hud.showMessage('Puzzles', { content: [list] });
  }

  // Copies the link to the puzzle (it has a solution: the library only offers it then)
  private async share(id: string): Promise<void> {
    const puzzle = getEntry(this.library, id)?.puzzle;
    if (!puzzle) return;
    const link = `${location.origin}${location.pathname}#p=${await encodePuzzle(puzzle)}`;
    try {
      await navigator.clipboard.writeText(link);
      this.hud.showMessage('Link copied', { ms: LEVEL_MESSAGE_MS });
    } catch {
      this.hud.showMessage(`Copy this link:\n${link}`, { buttons: [{ label: 'OK', onClick: () => this.hud.hideMessage() }] });
    }
  }

  private deletePuzzle(id: string): void {
    const title = getEntry(this.library, id)?.puzzle.title || 'Untitled';
    if (!confirm(`Delete "${title}"?`)) return;
    this.setLibrary(removePuzzle(this.library, id));
    this.showLibrary();
  }

  // The board and stock as a draft puzzle in the library, from any mode
  private saveBoard(): void {
    if (this.busy) return;
    const title = this.puzzleRun
      ? `${this.puzzleRun.puzzle.title || 'Untitled'}, step ${this.state.steps}`
      : `Level ${this.state.level ?? 0}, step ${this.state.steps}`;
    const puzzle: Puzzle = { ...puzzleFromState(this.state), title, author: loadName() };
    this.setLibrary(addPuzzle(this.library, puzzle).library);
    this.hud.showMessage(`Saved to the library as "${title}"`, { ms: LEVEL_MESSAGE_MS * 2 });
  }

  private openPuzzle(entryId: string): void {
    const puzzle = getEntry(this.library, entryId)?.puzzle;
    if (puzzle) this.startRun({ puzzle, entryId, actions: [] }, true);
  }

  private startRun(run: PuzzleRun, intro: boolean): void {
    if (this.busy) return;
    const { puzzle } = run;
    this.puzzleRun = run;
    this.state = startPuzzle(puzzle);
    this.walk = false;
    this.aiming = false;
    this.hud.hideMessage();
    this.board.render(this.state);
    this.refresh();
    if (!intro) return;
    const solved = puzzle.solution ? `solved in ${steps(puzzle.solution.length)}` : 'not solved yet';
    const by = puzzle.author ? `by ${puzzle.author}, ${solved}` : solved;
    const lines = [puzzle.title, puzzle.description, by].filter((line) => line !== '');
    this.hud.showMessage(lines.join('\n'), { buttons: [{ label: 'Play', onClick: () => this.hud.hideMessage() }] });
  }

  private restartPuzzle(): void {
    if (this.puzzleRun) this.startRun({ ...this.puzzleRun, actions: [] }, false);
  }

  // Back one action: the puzzle is played again without the last one, so the step is undone too.
  // Also after dying, but not once solved.
  private undo(): void {
    const run = this.puzzleRun;
    if (this.busy || !run || run.actions.length === 0 || this.state.status === GameStatus.CLEARED) return;
    run.actions.pop();
    this.state = run.actions.reduce((state, action) => applyAction(state, action).state, startPuzzle(run.puzzle));
    this.walk = false;
    this.aiming = false;
    this.hud.hideMessage();
    this.board.render(this.state);
    this.refresh();
  }

  private puzzleSolved({ puzzle, entryId, actions }: PuzzleRun): void {
    this.sound.play('levelCleared');
    const author = puzzle.solution ? `\nThe author did it in ${puzzle.solution.length}` : '';
    const text = `Solved in ${steps(actions.length)}!${author}`;
    const buttons: MessageButton[] = [
      { label: 'Restart', onClick: () => this.restartPuzzle() },
      { label: 'Library', onClick: () => this.showLibrary() },
    ];
    const entry = entryId === undefined ? undefined : getEntry(this.library, entryId);
    if (!entry || !entersBestScores(entry, actions.length)) {
      this.hud.showMessage(text, { buttons });
      return;
    }
    // Into the best scores: the name, or skip
    const input = document.createElement('input');
    input.value = loadName();
    input.placeholder = 'Your name';
    input.maxLength = 30;
    const save = () => {
      const name = input.value.trim();
      if (!name) return;
      saveName(name);
      this.setLibrary(addBestScore(this.library, entry.id, name, actions.length));
      this.showScores(entry.id, buttons);
    };
    input.addEventListener('keydown', (event) => event.key === 'Enter' && save());
    this.hud.showMessage(`${text}\nYou made the best scores:`, {
      content: [input],
      buttons: [
        { label: 'Save', onClick: save },
        { label: 'Skip', onClick: () => this.hud.showMessage(text, { buttons }) },
      ],
    });
    input.focus();
    input.select();
  }

  private showScores(id: string, buttons: MessageButton[]): void {
    const entry = getEntry(this.library, id);
    if (!entry) return;
    const list = document.createElement('ol');
    list.className = 'scores';
    for (const { name, steps } of entry.bestScores) {
      const item = document.createElement('li');
      const b = document.createElement('b');
      b.textContent = String(steps);
      item.append(`${name} `, b);
      list.append(item);
    }
    this.hud.showMessage(`Best scores\n${entry.puzzle.title || 'Untitled'}`, { content: [list], buttons });
  }

  private refresh(): void {
    let stats: Stat[];
    if (this.puzzleRun) {
      const { puzzle } = this.puzzleRun;
      stats = [
        { label: 'Puzzle', value: puzzle.title },
        { label: 'Foes', value: foesLeft(this.state), live: true },
        { label: 'Steps', value: this.state.steps },
      ];
      if (puzzle.solution) stats.push({ label: 'Author', value: puzzle.solution.length });
    } else {
      if (this.state.score > this.highScore) {
        this.highScore = this.state.score;
        saveHighScore(this.highScore);
      }
      stats = [
        { label: 'Level', value: this.state.level ?? 0 },
        { label: 'Score', value: this.state.score, live: true },
        { label: 'Best', value: this.highScore },
        { label: 'Safety', value: `${Math.round(boardSafety(this.state) * 100)}%` },
      ];
    }
    this.hud.update({
      stats,
      puzzle: this.puzzleRun !== undefined,
      undo: (this.puzzleRun?.actions.length ?? 0) > 0 && this.state.status !== GameStatus.CLEARED,
      toolStock: this.state.toolStock,
      walk: this.walk,
      aiming: this.aiming,
      sound: this.sound.enabled,
    });
    this.board.setAiming(this.aiming);
  }
}

function foesLeft(state: GameState): number {
  return state.objects.filter((obj) => obj.kind === ObjectKind.FOE).length;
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
