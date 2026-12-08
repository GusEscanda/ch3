// Controller of the game screen: keeps the game state, sends the player's actions to the engine and
// animates the resulting events. The engine knows nothing about this.
// Puzzle mode, the library and the editor here are a minimal, temporary front (docs/plan.md, 3b and 3e): Nico replaces
// it with the full one (3c).
import { Tool } from '../engine/constants';
import {
  editCopy,
  fillRandom,
  newPuzzle,
  placeObject,
  recordSolution,
  removeObject,
  setTexts,
  setToolStock,
} from '../engine/editor';
import { newFreeGame, nextLevel } from '../engine/freeMode';
import { applyAction, boardSafety } from '../engine/game';
import {
  addBestScore,
  addPuzzle,
  addReceived,
  entersBestScores,
  getEntry,
  removePuzzle,
  updatePuzzle,
  type Library,
} from '../engine/library';
import { puzzleFromState, puzzleProblems, startPuzzle, verifySolution, type Puzzle } from '../engine/puzzle';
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
import { EditorView } from './editorView';
import { ReplayView } from './replayView';
import { Hud, type MessageButton, type Stat } from './hud';
import { libraryList, steps } from './libraryView';
import { Sound } from './sound';
import { loadLibrary, loadName, saveLibrary, saveName } from './storage';

const HIGH_SCORE_KEY = 'chase.highScore';
const LEVEL_MESSAGE_MS = 1200;
const WALK_SWIPE = 0.25; // a swipe this long (a fraction of the board width) walks; a shorter one is one step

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

// The puzzle in the editor: entryId is its own puzzle in the library (none until it's saved: a new one or a copy)
type EditSession = { puzzle: Puzzle; entryId?: string; dirty: boolean };

// A solution shown on the board, step by step: the state after the first `index` actions. It doesn't touch the game
// underneath (state, puzzleRun, edit): exiting shows it again and calls onExit.
type ReplaySession = {
  puzzle: Puzzle;
  actions: Action[];
  index: number;
  state: GameState;
  playing: boolean;
  onExit: () => void;
};

export class App {
  private state: GameState;
  private puzzleRun: PuzzleRun | undefined; // undefined = free mode or editing
  private edit: EditSession | undefined; // editing, or testing it if there is a puzzleRun too
  private replay: ReplaySession | undefined; // over any of the other modes
  private busy = false; // animating: input is ignored
  private walk = false; // the W button: the next move walks
  private aiming = false; // waiting for the target of the guided teleport
  private highScore = loadHighScore();
  private library = loadLibrary();
  private readonly board: BoardView;
  private readonly hud: Hud;
  private readonly controls: HTMLElement;
  private readonly editorControls: HTMLElement;
  private readonly editor: EditorView;
  private readonly replayControls: HTMLElement;
  private readonly replayView: ReplayView;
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
        <nav class="controls editor" hidden></nav>
        <nav class="controls replay" hidden></nav>
      </div>`;
    const $ = (selector: string) => root.querySelector<HTMLElement>(selector)!;
    this.board = new BoardView(
      $('.board'),
      (pos) => this.onCellClick(pos),
      (swipe) => this.onSwipe(swipe),
    );
    this.hud = new Hud($('.stats'), $('.controls'), $('.message'), {
      onTool: (tool) => this.useTool(tool),
      onWalk: () => this.toggleWalk(),
      onNewGame: () => this.newGame(),
      onLibrary: () => this.showLibrary(),
      onSaveBoard: () => this.saveBoard(),
      onRestart: () => this.restartPuzzle(),
      onUndo: () => this.undo(),
      onBackToEditor: () => this.backToEditor(),
      onSound: () => this.toggleSound(),
    });
    this.controls = $('.controls');
    this.editorControls = $('.controls.editor');
    this.editor = new EditorView(this.editorControls, {
      onFill: (brush, count) => this.changePuzzle((puzzle) => fillRandom(puzzle, brush, count, randomSeed())),
      onStock: (tool, count) => this.changePuzzle((puzzle) => setToolStock(puzzle, tool, count)),
      onTexts: () => this.editTexts(),
      onTest: () => this.testPuzzle(),
      onSave: () => this.savePuzzle(),
      onClose: () => this.closeEditor(),
    });
    this.replayControls = $('.controls.replay');
    this.replayView = new ReplayView(this.replayControls, {
      onBack: () => this.replayBack(),
      onPlay: () => void this.replayPlay(),
      onForward: () => void this.replayForward(),
      onExit: () => this.exitReplay(),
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
    if (this.busy || !this.leaveEditor()) return;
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
    if (this.replay) {
      this.onReplayKey(event);
      return;
    }
    if (this.editing) return; // the editor has no keys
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

  // A click or tap on the board: the target of the guided teleport, or one step towards the clicked cell
  // (on the hero, stay)
  private onCellClick(pos: Pos): void {
    if (this.replay) return;
    if (this.editing) {
      const { brush } = this.editor;
      this.changePuzzle((puzzle) => (brush === 'eraser' ? removeObject(puzzle, pos) : placeObject(puzzle, brush, pos)));
      return;
    }
    if (this.aiming) {
      this.setAiming(false);
      void this.play({ type: 'useTool', tool: Tool.GUIDED_TELEPORT, target: pos });
      return;
    }
    const hero = this.state.objects.find((obj) => obj.id === this.state.heroId);
    if (!hero) return;
    this.move(directionTowards(pos.row - hero.pos.row, pos.col - hero.pos.col), false);
  }

  // A swipe moves the hero that way: a short one, one step; a long one walks
  private onSwipe({ dr, dc, length }: { dr: number; dc: number; length: number }): void {
    if (this.replay || this.editing || this.aiming) return;
    this.move(directionTowards(dr, dc), length >= WALK_SWIPE);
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
      onEdit: (id) => this.openEditor(id),
      onReplay: (id) => {
        const puzzle = getEntry(this.library, id)?.puzzle;
        if (puzzle?.solution) this.startReplay(puzzle, puzzle.solution, () => this.showLibrary());
      },
      onNew: () => this.openEditor(),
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

  // From the library (with an entryId) it leaves the editor; without one, it's a test from the editor
  private startRun(run: PuzzleRun, intro: boolean): void {
    if (this.busy || (run.entryId !== undefined && !this.leaveEditor())) return;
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
    this.state = playActions(run.puzzle, run.actions);
    this.walk = false;
    this.aiming = false;
    this.hud.hideMessage();
    this.board.render(this.state);
    this.refresh();
  }

  private puzzleSolved({ puzzle, entryId, actions }: PuzzleRun): void {
    this.sound.play('levelCleared');
    if (this.edit) {
      this.solvedInEditor(this.edit, actions);
      return;
    }
    const author = puzzle.solution ? `\nThe author did it in ${puzzle.solution.length}` : '';
    const text = `Solved in ${steps(actions.length)}!${author}`;
    const showSolved = () => this.hud.showMessage(text, { buttons });
    const buttons: MessageButton[] = [
      { label: 'Replay', onClick: () => this.startReplay(puzzle, actions, showSolved) },
      { label: 'Restart', onClick: () => this.restartPuzzle() },
      { label: 'Library', onClick: () => this.showLibrary() },
    ];
    const entry = entryId === undefined ? undefined : getEntry(this.library, entryId);
    if (!entry || !entersBestScores(entry, actions.length)) {
      showSolved();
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
        { label: 'Skip', onClick: showSolved },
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

  private get editing(): boolean {
    return this.edit !== undefined && this.puzzleRun === undefined;
  }

  // An own puzzle is edited as it is; a received one or a preset, as an own copy (saved only with Save).
  // Without an id, a new puzzle.
  private openEditor(entryId?: string): void {
    if (this.busy || !this.leaveEditor()) return;
    const entry = entryId === undefined ? undefined : getEntry(this.library, entryId);
    if (entry?.origin === 'own') this.edit = { puzzle: entry.puzzle, entryId: entry.id, dirty: false };
    else {
      const puzzle = entry ? editCopy(entry.puzzle) : newPuzzle();
      this.edit = { puzzle: { ...puzzle, author: loadName() }, dirty: entry !== undefined };
    }
    this.puzzleRun = undefined;
    this.walk = false;
    this.aiming = false;
    this.hud.hideMessage();
    this.renderEdit();
  }

  private renderEdit(): void {
    if (!this.edit) return;
    const { rows, cols, objects } = this.edit.puzzle;
    this.board.render({ rows, cols, objects: objects.map((obj, id) => ({ ...obj, id })) });
    this.refresh();
  }

  // The engine returns the same puzzle when nothing changes
  private changePuzzle(change: (puzzle: Puzzle) => Puzzle): void {
    if (!this.edit) return;
    const puzzle = change(this.edit.puzzle);
    if (puzzle === this.edit.puzzle) return;
    this.edit = { ...this.edit, puzzle, dirty: true };
    this.renderEdit();
  }

  private editTexts(): void {
    if (!this.edit) return;
    const { title, author, description } = this.edit.puzzle;
    const field = <K extends 'input' | 'textarea'>(tag: K, value: string, placeholder: string) => {
      const el = document.createElement(tag);
      el.value = value;
      el.placeholder = placeholder;
      return el;
    };
    const titleEl = field('input', title, 'Title');
    const authorEl = field('input', author, 'Author');
    const descriptionEl = field('textarea', description, 'Description');
    descriptionEl.rows = 3;
    this.hud.showMessage('Puzzle texts', {
      content: [titleEl, authorEl, descriptionEl],
      buttons: [
        {
          label: 'OK',
          onClick: () => {
            this.hud.hideMessage();
            const texts = { title: titleEl.value.trim(), author: authorEl.value.trim(), description: descriptionEl.value.trim() };
            this.changePuzzle((puzzle) => setTexts(puzzle, texts));
          },
        },
        { label: 'Cancel', onClick: () => this.hud.hideMessage() },
      ],
    });
    titleEl.focus();
  }

  private testPuzzle(): void {
    if (!this.edit) return;
    const problems = puzzleProblems(this.edit.puzzle);
    if (problems.length > 0) {
      this.hud.showMessage(`It can't be played yet:\n${problems.join('\n')}`, {
        buttons: [{ label: 'OK', onClick: () => this.hud.hideMessage() }],
      });
      return;
    }
    this.startRun({ puzzle: this.edit.puzzle, actions: [] }, false);
  }

  private backToEditor(): void {
    if (this.busy || !this.edit) return;
    this.puzzleRun = undefined;
    this.walk = false;
    this.aiming = false;
    this.hud.hideMessage();
    this.renderEdit();
  }

  // Solving it while testing records the solution, if it's better than the one it had
  private solvedInEditor(edit: EditSession, actions: Action[]): void {
    const recorded = recordSolution(edit.puzzle, actions);
    let text = `Solved in ${steps(actions.length)}!`;
    if (recorded !== edit.puzzle) {
      this.edit = { ...edit, puzzle: recorded, dirty: true };
      text += '\nSolution recorded (save the puzzle to keep it)';
    } else if (edit.puzzle.solution) {
      text += `\nThe recorded solution is better or the same: ${steps(edit.puzzle.solution.length)}`;
    }
    const showSolved = () => this.hud.showMessage(text, { buttons });
    const buttons: MessageButton[] = [
      { label: 'Back to editor', onClick: () => this.backToEditor() },
      { label: 'Replay', onClick: () => this.startReplay(edit.puzzle, actions, showSolved) },
      { label: 'Restart', onClick: () => this.restartPuzzle() },
    ];
    showSolved();
  }

  private savePuzzle(): void {
    if (!this.edit) return;
    const { puzzle, entryId } = this.edit;
    let id = entryId;
    if (id !== undefined && getEntry(this.library, id)) this.setLibrary(updatePuzzle(this.library, id, puzzle));
    else {
      const added = addPuzzle(this.library, puzzle);
      this.setLibrary(added.library);
      id = added.id;
    }
    if (puzzle.author) saveName(puzzle.author);
    this.edit = { puzzle, entryId: id, dirty: false };
    this.refresh();
    this.hud.showMessage('Saved to the library', { ms: LEVEL_MESSAGE_MS });
  }

  private closeEditor(): void {
    if (!this.leaveEditor()) return;
    this.newGame();
  }

  // Leaves the editor, asking first if there are unsaved changes. False if the player wants to stay.
  private leaveEditor(): boolean {
    if (this.edit?.dirty && !confirm('Discard the changes to the puzzle?')) return false;
    this.edit = undefined;
    return true;
  }

  // The actions were played on that puzzle before: they solve it
  private startReplay(puzzle: Puzzle, actions: Action[], onExit: () => void): void {
    if (this.busy) return;
    const state = startPuzzle(puzzle);
    this.replay = { puzzle, actions: [...actions], index: 0, state, playing: false, onExit };
    this.aiming = false;
    this.hud.hideMessage();
    this.board.render(state);
    this.refresh();
  }

  private onReplayKey(event: KeyboardEvent): void {
    if (event.code === 'ArrowLeft') this.replayBack();
    else if (event.code === 'ArrowRight') void this.replayForward();
    else if (event.code === 'Space') void this.replayPlay();
    else if (event.code === 'Escape') this.exitReplay();
    else return;
    event.preventDefault();
  }

  // One step forward, animated. False if there was none.
  private async replayForward(): Promise<boolean> {
    const replay = this.replay;
    if (!replay || this.busy || replay.index >= replay.actions.length) return false;
    this.busy = true;
    try {
      const { state, turns } = applyAction(replay.state, replay.actions[replay.index]!);
      let foes = foesLeft(replay.state);
      for (const events of turns) {
        await this.board.playTurn(events);
        const deaths = events.filter((event) => event.type === 'foeDied').length;
        this.sound.foeDeaths(deaths, STEP_MS);
        foes -= deaths;
        this.hud.setLiveStat(foes);
      }
      replay.state = state;
      replay.index++;
    } finally {
      this.busy = false;
    }
    if (this.replay === replay) this.refresh();
    return true;
  }

  // One step back, not animated: the actions before it are played again
  private replayBack(): void {
    const replay = this.replay;
    if (!replay || this.busy || replay.index === 0) return;
    replay.playing = false;
    replay.index--;
    replay.state = playActions(replay.puzzle, replay.actions.slice(0, replay.index));
    this.board.render(replay.state);
    this.refresh();
  }

  private async replayPlay(): Promise<void> {
    const replay = this.replay;
    if (!replay) return;
    if (replay.playing) {
      replay.playing = false;
      this.refresh();
      return;
    }
    if (this.busy || replay.index >= replay.actions.length) return;
    replay.playing = true;
    this.refresh();
    while (replay.playing && this.replay === replay && (await this.replayForward())) await sleep(STEP_MS * 2);
    replay.playing = false;
    if (this.replay === replay) this.refresh();
  }

  // Back to what was there before the replay
  private exitReplay(): void {
    const replay = this.replay;
    if (!replay) return;
    replay.playing = false;
    if (this.busy) {
      setTimeout(() => this.exitReplay(), STEP_MS); // a step is being animated: exit once it's over
      return;
    }
    this.replay = undefined;
    if (this.editing) this.renderEdit();
    else {
      this.board.render(this.state);
      this.refresh();
    }
    replay.onExit();
  }

  private refresh(): void {
    this.controls.hidden = this.editing || this.replay !== undefined;
    this.editorControls.hidden = !this.editing || this.replay !== undefined;
    this.replayControls.hidden = this.replay === undefined;
    let stats: Stat[];
    if (this.replay) {
      const { puzzle, actions, index, state, playing } = this.replay;
      stats = [
        { label: 'Replay', value: puzzle.title || 'Untitled' },
        { label: 'Foes', value: foesLeft(state), live: true },
        { label: 'Step', value: `${index} / ${actions.length}` },
      ];
      this.replayView.update(index, actions.length, playing);
    } else if (this.edit && this.editing) {
      const { puzzle, dirty } = this.edit;
      stats = [
        { label: 'Editing', value: `${puzzle.title || 'Untitled'}${dirty ? ' *' : ''}` },
        { label: 'Foes', value: puzzle.objects.filter((obj) => obj.kind === ObjectKind.FOE).length },
        { label: 'Solution', value: puzzle.solution ? steps(puzzle.solution.length) : 'none (draft)' },
      ];
      this.editor.update(puzzle, dirty);
    } else if (this.puzzleRun) {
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
      testing: this.edit !== undefined,
      undo: (this.puzzleRun?.actions.length ?? 0) > 0 && this.state.status !== GameStatus.CLEARED,
      toolStock: this.state.toolStock,
      walk: this.walk,
      aiming: this.aiming,
      sound: this.sound.enabled,
    });
    this.board.setAiming(this.aiming);
  }
}

// The closest of the 8 directions (45° each), or staying if there is no offset
function directionTowards(dr: number, dc: number): Direction {
  if (dr === 0 && dc === 0) return d(0, 0);
  const angle = (Math.round(Math.atan2(dr, dc) / (Math.PI / 4)) * Math.PI) / 4;
  return d(Math.round(Math.sin(angle)) as Delta, Math.round(Math.cos(angle)) as Delta);
}

// The state after playing the actions from the start of the puzzle
function playActions(puzzle: Puzzle, actions: Action[]): GameState {
  return actions.reduce((state, action) => applyAction(state, action).state, startPuzzle(puzzle));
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
