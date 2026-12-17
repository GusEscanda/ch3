// Controller of the game screen: keeps the game state, sends the player's actions to the engine and
// animates the resulting events. The engine knows nothing about this.
// Puzzle mode, the library and the editor here are a minimal, temporary front (docs/plan.md, 3b and 3e): Nico replaces
// it with the full one (3c).
import { Tool } from '../engine/constants';
import {
  editCopy,
  newPuzzle,
  placeObject,
  recordSolution,
  removeObject,
  setTexts,
  setToolStock,
  type PuzzleTexts,
} from '../engine/editor';
import { newFreeGame, nextLevel, startLevel } from '../engine/freeMode';
import { applyAction, boardSafety } from '../engine/game';
import {
  addBestScore,
  addPuzzle,
  addReceived,
  entersBestScores,
  getEntry,
  libraryEntries,
  removePuzzle,
  updatePuzzle,
  type Library,
} from '../engine/library';
import { decodeLevel, encodeLevel } from '../engine/levelCode';
import { puzzleFromState, puzzleProblems, startPuzzle, verifySolution, type Puzzle } from '../engine/puzzle';
import { decodePuzzle, encodePuzzle } from '../engine/puzzleCodec';
import {
  GameStatus,
  ObjectKind,
  type Action,
  type Delta,
  type Direction,
  type GameEvent,
  type GameState,
  type LevelStart,
  type Pos,
} from '../engine/types';
import { BoardView, sleep, STEP_MS, type AimPointer } from './boardView';
import { Daily, dayName, todayKey } from './daily';
import { Dialog, type DialogButton } from './dialog';
import { EditorView } from './editorView';
import { editorHelp, HelpView, howToPlay } from './helpView';
import { lang, otherLang, t } from './i18n';
import { ReplayView } from './replayView';
import { Hud, type MessageButton, type Stat } from './hud';
import { LibraryView } from './libraryView';
import { Sound } from './sound';
import {
  loadDailyBannerClosed,
  loadLibrary,
  loadName,
  loadPuzzleGoalSeen,
  loadSwipeLine,
  saveDailyBannerClosed,
  saveLang,
  saveLibrary,
  saveName,
  savePuzzleGoalSeen,
  saveSwipeLine,
  type DailyRecord,
} from './storage';

const HIGH_SCORE_KEY = 'chase.highScore';
const LEVEL_MESSAGE_MS = 1200;
const DOUBLE_TAP_MS = 250; // a second tap within this time makes a double tap: walk in place
// A touch screen without a mouse (a phone, a tablet): the same query that hides the keys in style.css
const TOUCH_SCREEN = 'not all and (hover: hover) and (pointer: fine)';
// Where the links to puzzles and levels point: this same page, wherever it runs (the published game, or the
// development server while trying it). From a phone on the local network the address is 192.168…: WhatsApp doesn't
// make it a link to tap, but it can be copied.
const SITE = location.origin + location.pathname;
const GAME_NAME = 'Chase'; // in the message that shares a link: not translated, it's the name

const d = (dr: Delta, dc: Delta): Direction => ({ dr, dc });

// Keyboard: KeyboardEvent.code, so it doesn't depend on the layout nor on Shift.
// Two arrows pressed together (within CHORD_MS) are a diagonal: see onArrow.
const ARROWS: Record<string, Direction> = {
  ArrowUp: d(-1, 0),
  ArrowDown: d(1, 0),
  ArrowLeft: d(0, -1),
  ArrowRight: d(0, 1),
};
const CHORD_MS = 60;

const KEY_DIRECTIONS: Record<string, Direction> = {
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

// The puzzle being played, where it comes from and the actions played so far (the ones that did something). It comes
// from the library (entryId, its id there), it's the puzzle of the day (daily, as it was made: its date and best
// possible) or, with neither, it's being tested from the editor.
type PuzzleRun = { puzzle: Puzzle; entryId?: string; daily?: DailyRecord; actions: Action[] };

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
  private swipeLine = loadSwipeLine(); // an option of the menu: the line of the swipe shows
  private aiming = false; // choosing the target of the guided teleport
  private aimTarget: Pos | undefined; // the target chosen so far
  private aimDrag: { origin: Pos; absolute: boolean } | undefined; // a pointer moving the target
  private readonly heldArrows = new Set<string>(); // the arrow keys down now
  private tapTimer: ReturnType<typeof setTimeout> | undefined; // a tap waiting to see if a second one comes
  private chord: { keys: Set<string>; shift: boolean } | undefined; // arrows pressed, waiting for a second one
  private highScore = loadHighScore();
  private recreated = false; // a free game started from a level link: it doesn't count for the best score
  private library = loadLibrary();
  // The links to the puzzles that can be shared, made when the library opens (see share). By puzzle: a puzzle that
  // changes is a new object, with a link of its own.
  private readonly links = new WeakMap<Puzzle, string>();
  private readonly daily = new Daily(() => this.dailyChanged());
  // The date (dailyKey) the banner of the puzzle of the day was put away: closed (kept for the day), the puzzle
  // played, or a move of free mode. It shows again the next day, until today's puzzle is solved.
  private dailyBannerOff = loadDailyBannerClosed();
  private readonly board: BoardView;
  private readonly hud: Hud;
  private readonly editorTexts: HTMLElement;
  private readonly editorControls: HTMLElement;
  private readonly editor: EditorView;
  private readonly replayControls: HTMLElement;
  private readonly replayView: ReplayView;
  private readonly libraryView: LibraryView;
  private readonly helpView: HelpView;
  private readonly editorHelpView: HelpView;
  private readonly dialog: Dialog;
  private readonly gameEl: HTMLElement;
  private readonly sound = new Sound();

  constructor(root: HTMLElement) {
    root.innerHTML = `
      <div class="game">
        <header class="top">
          <h1 class="brand"><button type="button">Chase.</button></h1>
          <div class="stats"></div>
          <div class="actions"><div class="menu" hidden></div></div>
        </header>
        <div class="editor-texts" hidden></div>
        <div class="board-wrap">
          <div class="board"></div>
          <div class="banner" hidden></div>
          <div class="message" hidden></div>
        </div>
        <div class="play">
          <p class="hint"></p>
          <div class="tools"></div>
          <div class="aim" hidden></div>
        </div>
        <nav class="controls editor" hidden></nav>
        <nav class="controls replay" hidden></nav>
      </div>
      <div class="library-screen" hidden></div>
      <dialog class="help-screen game-help"></dialog>
      <dialog class="help-screen editor-help"></dialog>
      <dialog class="dialog"></dialog>`;
    const $ = (selector: string) => root.querySelector<HTMLElement>(selector)!;
    document.documentElement.lang = lang;
    $('.hint').textContent = t.hint;
    $('.brand button').title = t.homeTitle;
    $('.brand button').addEventListener('click', () => void this.goHome());
    this.gameEl = $('.game');
    fitBoard(this.gameEl, $('.board'));
    this.board = new BoardView(
      $('.board'),
      (pos) => this.onCellClick(pos),
      (swipe) => this.onSwipe(swipe),
      (pointer) => this.onAim(pointer),
    );
    this.hud = new Hud(root, {
      onTool: (tool) => this.useTool(tool),
      onWalk: () => this.toggleWalk(),
      onNewGame: () => this.newGame(),
      onLibrary: () => this.showLibrary(),
      onDaily: () => void this.playDaily(),
      onCloseBanner: () => this.hideDailyBanner(true),
      onSaveBoard: () => this.saveBoard(),
      onShareLevel: () => this.shareLevel(),
      onRestart: () => this.restartPuzzle(),
      onUndo: () => this.undo(),
      onBackToEditor: () => this.backToEditor(),
      onSound: () => this.toggleSound(),
      onSwipeLine: () => this.toggleSwipeLine(),
      onLanguage: () => this.changeLanguage(),
      onHelp: () => this.helpView.show(),
      onEditorHelp: () => this.editorHelpView.show(),
      onAimConfirm: () => this.confirmAim(),
      onAimCancel: () => this.setAiming(false),
    });
    this.editorTexts = $('.editor-texts');
    this.editorControls = $('.controls.editor');
    this.editor = new EditorView(this.editorTexts, this.editorControls, {
      onTexts: (texts) => this.changeTexts(texts),
      onStock: (tool, count) => this.changePuzzle((puzzle) => setToolStock(puzzle, tool, count)),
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
    // Every action of the library closes it first
    const closing = <A extends unknown[]>(action: (...args: A) => void) => (...args: A) => {
      this.hideLibrary();
      action(...args);
    };
    this.libraryView = new LibraryView($('.library-screen'), {
      onPlay: closing((id) => this.openPuzzle(id)),
      onDaily: closing(() => void this.playDaily()),
      onShare: (id) => void this.share(id),
      onDelete: (id) => void this.deletePuzzle(id),
      onScores: closing((id) => this.showScores(id, [{ label: t.back, onClick: () => this.showLibrary() }])),
      onEdit: closing((id) => this.openEditor(id)),
      onReplay: closing((id) => {
        const puzzle = getEntry(this.library, id)?.puzzle;
        if (puzzle?.solution) this.startReplay(puzzle, puzzle.solution, () => this.showLibrary());
      }),
      onNew: closing(() => this.openEditor()),
      onClose: () => this.hideLibrary(),
    });
    this.helpView = new HelpView(root.querySelector('dialog.game-help')!, t.howToPlay, howToPlay());
    this.editorHelpView = new HelpView(root.querySelector('dialog.editor-help')!, t.editorHelpTitle, editorHelp());
    this.dialog = new Dialog(root.querySelector('dialog.dialog')!);
    document.addEventListener('keydown', (event) => this.onKey(event));
    document.addEventListener('keyup', (event) => this.heldArrows.delete(event.code));
    window.addEventListener('blur', () => this.heldArrows.clear());
    // Audio can only start after a user gesture
    document.addEventListener('keydown', () => this.sound.unlock());
    document.addEventListener('pointerdown', () => this.sound.unlock());
    preventDoubleTapZoom();
    this.state = newFreeGame(randomSeed());
    this.board.render(this.state);
    this.refresh();
    window.addEventListener('hashchange', () => void this.openLink());
    void this.openLink();
    this.makeDaily(); // in the background: when it's asked for, it's almost always ready
  }

  // A free game: a new one, or one that starts at a level made before (from a level link), which doesn't count for
  // the best score. It leaves the editor and any replay. False if it didn't start (busy, or the player stays in the
  // editor).
  private newGame(start?: LevelStart): boolean {
    if (this.busy || !this.leaveEditor()) return false;
    if (this.replay) this.replay.playing = false;
    this.replay = undefined;
    this.puzzleRun = undefined;
    this.recreated = start !== undefined;
    this.state = start ? startLevel(start) : newFreeGame(randomSeed());
    this.walk = false;
    this.resetAim();
    this.hud.hideMessage();
    this.board.render(this.state);
    this.refresh();
    return true;
  }

  // The logo: back to the start, a new free game, as when the game opens. From any mode (a puzzle, the editor, a
  // replay). A free game in progress would be lost: it asks first, a tap on the logo is easy to make by mistake.
  private async goHome(): Promise<void> {
    if (this.busy) return;
    const free = !this.puzzleRun && !this.edit;
    const inProgress = free && this.state.status === GameStatus.PLAYING && this.state.steps > 0;
    if (inProgress && !(await this.dialog.confirm(t.newGameConfirm, t.newGame))) return;
    this.newGame();
  }

  private onKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    // A modal open (a help, a dialog) takes the keys itself: Esc closes it (only it, not the screen under it), H a help
    // (it comes here already handled), Enter and Space press its buttons
    if (event.defaultPrevented || document.querySelector('dialog[open]')) return;
    if (this.libraryView.isOpen) {
      if (event.code === 'Escape' || event.code === 'KeyP') {
        event.preventDefault();
        this.hideLibrary();
      }
      return;
    }
    if (event.code === 'KeyH') {
      event.preventDefault();
      this.helpView.show(); // in any mode (a replay, the editor, aiming): it only opens a modal
      return;
    }
    if (this.replay) {
      this.onReplayKey(event);
      return;
    }
    if (this.editing) return; // the editor has no keys of its own (H works in any mode, above)
    if (event.code in ARROWS) {
      event.preventDefault();
      this.onArrow(event);
      return;
    }
    if (this.aiming && this.onAimKey(event)) {
      event.preventDefault();
      return;
    }
    const dir = KEY_DIRECTIONS[event.code];
    const tool = KEY_TOOLS[event.code];
    if (dir) this.move(dir, event.shiftKey);
    else if (tool) this.useTool(tool);
    else if (event.code === 'KeyW') this.toggleWalk();
    else if (event.code === 'KeyN') this.newGame();
    else if (event.code === 'KeyP') this.showLibrary();
    else if (event.code === 'KeyD') void this.playDaily();
    else if (event.code === 'KeyR') this.restartPuzzle();
    else if (event.code === 'KeyU') this.undo();
    else if (event.code === 'KeyM') this.toggleSound();
    else if (event.code === 'Escape') this.setAiming(false);
    else return;
    event.preventDefault();
  }

  // A click or tap on the board: the cell to edit, or else stay in place (moving is swiping: see onSwipe; aiming the
  // guided teleport: see onAim)
  private onCellClick(pos: Pos): void {
    if (this.replay) return;
    if (this.editing) {
      const { brush } = this.editor;
      this.changePuzzle((puzzle) => (brush === 'eraser' ? removeObject(puzzle, pos) : placeObject(puzzle, brush, pos)));
      return;
    }
    this.onTap();
  }

  // A tap (or click) waits one turn; a double tap walks in place (waits while it's safe). So a tap waits
  // DOUBLE_TAP_MS for a second one before waiting. With W on, the tap walks anyway: no need to wait.
  private onTap(): void {
    if (this.walk) {
      this.move(d(0, 0), false);
      return;
    }
    if (this.tapTimer !== undefined) {
      clearTimeout(this.tapTimer);
      this.tapTimer = undefined;
      this.move(d(0, 0), true);
      return;
    }
    this.tapTimer = setTimeout(() => {
      this.tapTimer = undefined;
      this.move(d(0, 0), false);
    }, DOUBLE_TAP_MS);
  }

  // Aiming the guided teleport. The first touch puts the target under the finger and it follows the finger. Once
  // there is a target, a drag anywhere moves it as far as the finger goes (relative, so the finger doesn't cover it:
  // it's for the fine-tuning) and a tap puts it there. Lifting the finger doesn't teleport: Teleport does.
  private onAim(pointer: AimPointer): void {
    if (!this.aiming || this.busy) return;
    if (pointer.phase === 'start') {
      const absolute = this.aimTarget === undefined;
      this.aimDrag = { origin: absolute ? pointer.cell : this.aimTarget!, absolute };
      if (absolute) this.setAimTarget(pointer.cell);
      return;
    }
    const drag = this.aimDrag;
    if (!drag) return;
    if (pointer.phase === 'move') {
      if (drag.absolute) this.setAimTarget(pointer.cell);
      else this.setAimTarget({ row: drag.origin.row + Math.round(pointer.dr), col: drag.origin.col + Math.round(pointer.dc) });
      return;
    }
    this.aimDrag = undefined;
    if (pointer.tap && !drag.absolute) this.setAimTarget(pointer.cell);
  }

  // Aiming with the keyboard: a direction moves the target (from the hero, if there is none yet), Enter or Space
  // teleports, Esc or G cancels. False if the key isn't for aiming.
  private onAimKey(event: KeyboardEvent): boolean {
    if (event.code === 'Enter' || event.code === 'NumpadEnter' || event.code === 'Space') this.confirmAim();
    else if (event.code === 'Escape' || event.code === 'KeyG') this.setAiming(false);
    else {
      const dir = KEY_DIRECTIONS[event.code];
      if (!dir) return false;
      this.nudgeAim(dir);
    }
    return true;
  }

  // An arrow waits CHORD_MS for a second one: up and right together is a diagonal. Holding them, the key repeat
  // goes on with the arrows that are down.
  private onArrow(event: KeyboardEvent): void {
    if (event.repeat) {
      const dir = arrowsDirection(new Set([...this.heldArrows, event.code]));
      if (dir) this.arrowMove(dir, event.shiftKey);
      return;
    }
    this.heldArrows.add(event.code);
    if (this.chord) {
      this.chord.keys.add(event.code);
      this.chord.shift ||= event.shiftKey;
      return;
    }
    const chord = { keys: new Set([event.code]), shift: event.shiftKey };
    this.chord = chord;
    setTimeout(() => {
      this.chord = undefined;
      const dir = arrowsDirection(chord.keys);
      if (dir) this.arrowMove(dir, chord.shift);
    }, CHORD_MS);
  }

  private arrowMove(dir: Direction, shift: boolean): void {
    if (this.replay || this.editing) return;
    if (this.aiming) this.nudgeAim(dir);
    else this.move(dir, shift);
  }

  // Moves the target of the guided teleport one cell (from the hero, if there is none yet)
  private nudgeAim(dir: Direction): void {
    const from = this.aimTarget ?? heroPos(this.state);
    if (from) this.setAimTarget({ row: from.row + dir.dr, col: from.col + dir.dc });
  }

  private setAimTarget(pos: Pos): void {
    const row = Math.min(Math.max(pos.row, 0), this.state.rows - 1);
    const col = Math.min(Math.max(pos.col, 0), this.state.cols - 1);
    if (this.aimTarget?.row === row && this.aimTarget.col === col) return;
    this.aimTarget = { row, col };
    this.refresh();
  }

  private confirmAim(): void {
    const target = this.aimTarget;
    if (!this.aiming || !target) return;
    this.setAiming(false);
    void this.play({ type: 'useTool', tool: Tool.GUIDED_TELEPORT, target });
  }

  // A swipe moves the hero that way (the board tells which of the 8 ways, as its arrow shows): a short one, one step;
  // a long one walks (a very short one never gets here)
  private onSwipe({ dir, walk }: { dir: Direction; walk: boolean }): void {
    if (this.replay || this.editing || this.aiming) return;
    this.move(dir, walk);
  }

  private move(dir: Direction, shift: boolean): void {
    // A step into a fire is never sent to the engine (it would kill the hero): the fire blinks and nothing happens,
    // no turn, no step. A UI rule, to avoid accidents: see docs/reglas-del-juego.md, section 3.
    const fire = this.fireAhead(dir);
    if (fire !== undefined) {
      if (!this.busy) this.board.blink(fire);
      return;
    }
    const walk = shift || this.walk;
    this.walk = false; // W applies to the next move only
    this.setAiming(false);
    void this.play({ type: walk ? 'walk' : 'move', dir });
  }

  // The id of the fire the hero would step into going that way, if there is one
  private fireAhead(dir: Direction): number | undefined {
    const hero = heroPos(this.state);
    if (!hero || (dir.dr === 0 && dir.dc === 0)) return undefined;
    const row = hero.row + dir.dr;
    const col = hero.col + dir.dc;
    return this.state.objects.find((obj) => obj.kind === ObjectKind.FIRE && obj.pos.row === row && obj.pos.col === col)?.id;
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

  private toggleSwipeLine(): void {
    this.swipeLine = !this.swipeLine;
    saveSwipeLine(this.swipeLine);
    this.refresh();
  }

  // To the other language. The page is loaded again, so it asks first if something would be lost: the game being
  // played (a puzzle's steps are its actions) or the changes in the editor. Not the game behind the editor: leaving
  // the editor starts a new one anyway.
  private changeLanguage(): void {
    if (this.busy) return;
    const playing = !this.editing && (this.state.steps > 0 || (this.state.level ?? 1) > 1);
    if ((playing || this.edit?.dirty) && !confirm(t.languageConfirm)) return;
    // Without localStorage the choice isn't kept: reloading would only lose the game
    if (!saveLang(otherLang)) {
      this.hud.showMessage(t.languageNotSaved, { buttons: [{ label: t.ok, onClick: () => this.hud.hideMessage() }] });
      return;
    }
    location.reload();
  }

  private setAiming(aiming: boolean): void {
    if (aiming === this.aiming) return;
    this.resetAim();
    this.aiming = aiming;
    this.refresh();
  }

  // Not aiming, without refreshing
  private resetAim(): void {
    this.aiming = false;
    this.aimTarget = undefined;
    this.aimDrag = undefined;
  }

  private async play(action: Action): Promise<void> {
    if (this.busy || this.state.status !== GameStatus.PLAYING) return;
    this.busy = true;
    try {
      this.hud.hideMessage();
      if (this.dailyBannerShowing()) this.hideDailyBanner(); // playing free mode: it would cover the top of the board
      const { state, turns } = applyAction(this.state, action);
      if (turns.length === 0 && action.type === 'useTool') {
        this.hud.showMessage(action.tool === Tool.SAFE_TELEPORT ? t.noSafeCell : t.noEmptyCell, { ms: LEVEL_MESSAGE_MS });
      }
      if (turns.length > 0) this.puzzleRun?.actions.push(action);
      // The step counts as soon as it's played, not when its animation is over (the engine doesn't count an action
      // with no turns)
      this.hud.setStat('steps', state.steps);
      // The live stat: the score in free mode, the foes left in a puzzle
      let live = this.puzzleRun ? foesLeft(this.state) : this.state.score;
      for (const events of turns) {
        const deaths = await this.playTurn(events);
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
          this.hud.showMessage(t.youDied, {
            buttons: [
              { label: t.undo, onClick: () => this.undo() },
              { label: t.restart, onClick: () => this.restartPuzzle() },
            ],
          });
        }
        else this.hud.showMessage(t.gameOver, { buttons: [{ label: t.newGame, onClick: () => this.newGame() }] });
      }
    } finally {
      this.busy = false;
    }
  }

  private async levelCleared(): Promise<void> {
    this.sound.play('levelCleared');
    this.hud.showMessage(t.levelCleared(this.state.level ?? 0));
    await sleep(LEVEL_MESSAGE_MS);
    this.state = nextLevel(this.state).state;
    this.hud.hideMessage();
    this.board.render(this.state);
    this.refresh();
  }

  // A link to a puzzle (#p=<code>) opens it, if its solution solves it, and adds it to the library. A link to a level
  // (#l=<code>) starts a free game at that level.
  private async openLink(): Promise<void> {
    const params = new URLSearchParams(location.hash.slice(1));
    const code = params.get('p');
    const levelCode = params.get('l');
    if (!code && !levelCode) return;
    // Without the hash, opening the same link again is a hashchange too
    history.replaceState(null, '', location.pathname + location.search);
    if (!code) {
      this.openLevel(levelCode!);
      return;
    }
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
      this.hud.showMessage(t.invalidLink, { ms: LEVEL_MESSAGE_MS * 2 });
    }
  }

  // A level of free mode as it was made, with a card that says it doesn't count for the best score
  private openLevel(code: string): void {
    let start: LevelStart;
    try {
      start = decodeLevel(code);
    } catch (error) {
      console.warn('Invalid level link:', error);
      this.hud.showMessage(t.invalidLevelLink, { ms: LEVEL_MESSAGE_MS * 2 });
      return;
    }
    if (!this.newGame(start)) return;
    this.hud.showMessage(t.sharedLevel(start.level), {
      buttons: [{ label: t.play, onClick: () => this.hud.hideMessage() }],
    });
  }

  // The level being played in free mode, as a link (#l=<code>, the one openLink opens): whoever opens it gets the same
  // board, with the same stock. Made right in the tap (see shareLink).
  private shareLevel(): void {
    const start = this.state.levelStart;
    if (!start || this.puzzleRun || this.edit || this.replay) return;
    const link = `${SITE}#l=${encodeLevel(start)}`;
    const copied = () => this.hud.showMessage(t.linkCopied, { ms: LEVEL_MESSAGE_MS });
    void this.shareLink(`${t.levelName(start.level)} · ${GAME_NAME}`, link, copied);
  }

  private setLibrary(library: Library): void {
    this.library = library;
    saveLibrary(library);
  }

  // The library takes the place of the game screen; closing it shows the game as it was
  private showLibrary(): void {
    if (this.busy) return;
    this.setAiming(false);
    this.hud.hideMessage();
    this.gameEl.hidden = true;
    this.makeDaily(); // if it isn't there: a new day with the app open, or it couldn't be made before
    this.makeLinks();
    this.libraryView.show(this.library, this.daily.today, this.daily.isMaking);
  }

  private hideLibrary(): void {
    this.libraryView.hide();
    this.gameEl.hidden = false;
  }

  // The link to the puzzle (it has a solution: the library only offers it then). It was made before (makeLinks): it's
  // compressed, and that's async (see shareLink).
  private async share(id: string): Promise<void> {
    const puzzle = getEntry(this.library, id)?.puzzle;
    if (!puzzle?.solution) return;
    const link = this.links.get(puzzle) ?? (await this.linkOf(puzzle));
    const name = [puzzle.title, GAME_NAME].filter(Boolean).join(' · ');
    await this.shareLink(name, link, () => this.libraryView.notice(t.linkCopied));
  }

  // On a touch screen, with the system's share menu (WhatsApp, etc.); on a computer, copied (then `copied` says so).
  // If neither can be done, a dialog shows it. A browser only lets a page share or copy right in the tap, before any
  // await: the link has to be ready by then.
  private async shareLink(name: string, link: string, copied: () => void): Promise<void> {
    if (matchMedia(TOUCH_SCREEN).matches && 'share' in navigator) {
      try {
        // The name (of the puzzle or the level, and of the game), and the link on a line of its own: one text, the
        // same in every app (given apart, each app puts them together its own way). The preview of the link has the
        // name and the Ω (index.html).
        await navigator.share({ text: `${name}\n${link}` });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return; // the menu was closed
      }
    }
    try {
      await navigator.clipboard.writeText(link);
      copied();
    } catch {
      this.showLink(link);
    }
  }

  // The link to a puzzle in the published game (#p=<code>, the one openLink opens)
  private async linkOf(puzzle: Puzzle): Promise<string> {
    const made = this.links.get(puzzle);
    if (made !== undefined) return made;
    const link = `${SITE}#p=${await encodePuzzle(puzzle)}`;
    this.links.set(puzzle, link);
    return link;
  }

  // The links of the puzzles of the library that can be shared, in the background: they are compressed
  private makeLinks(): void {
    for (const { puzzle } of libraryEntries(this.library)) {
      if (puzzle.solution) this.linkOf(puzzle).catch((error: unknown) => console.warn("A link couldn't be made:", error));
    }
  }

  // The link in a dialog, selected, to copy it by hand or with Copy (if this browser can: not on a page without https)
  private showLink(link: string): void {
    const input = document.createElement('input');
    input.readOnly = true;
    input.value = link;
    input.setAttribute('aria-label', t.copyLink);
    // All of it, showing its start (http…): selecting it scrolls the field to its end
    const select = () => {
      input.select();
      input.scrollLeft = 0;
    };
    const buttons: DialogButton[] = [{ label: t.close }];
    if ('clipboard' in navigator) {
      const copy = () =>
        navigator.clipboard.writeText(link).then(
          () => {
            this.dialog.close();
            this.libraryView.notice(t.linkCopied);
          },
          select, // it stays open, to copy it by hand
        );
      buttons.push({ label: t.copy, onClick: () => void copy() });
    }
    void this.dialog.show(t.copyLink, buttons, [input]);
    select();
  }

  // Asking first, in a dialog of the game: it can't be undone
  private async deletePuzzle(id: string): Promise<void> {
    const title = getEntry(this.library, id)?.puzzle.title || t.untitled;
    if (!(await this.dialog.confirm(t.deleteConfirm(title), t.delete))) return;
    this.setLibrary(removePuzzle(this.library, id));
    this.showLibrary();
  }

  // The board and stock as a draft puzzle in the library, from any mode
  private saveBoard(): void {
    if (this.busy) return;
    const title = this.puzzleRun
      ? t.savedBoardTitle(this.puzzleRun.puzzle.title || t.untitled, this.state.steps)
      : t.levelBoardTitle(this.state.level ?? 0, this.state.steps);
    const puzzle: Puzzle = { ...puzzleFromState(this.state), title, author: loadName() };
    this.setLibrary(addPuzzle(this.library, puzzle).library);
    this.hud.showMessage(t.savedAs(title), { ms: LEVEL_MESSAGE_MS * 2 });
  }

  // It leaves the editor
  private openPuzzle(entryId: string): void {
    const puzzle = getEntry(this.library, entryId)?.puzzle;
    if (!puzzle || this.busy || !this.leaveEditor()) return;
    const solved = puzzle.solution ? t.introSolvedIn(t.steps(puzzle.solution.length)) : t.notSolvedYet;
    const by = puzzle.author ? t.solvedBy(puzzle.author, solved) : solved;
    this.startRun({ puzzle, entryId, actions: [] }, [puzzle.title, puzzle.description, by]);
  }

  // Leaving the editor is for the callers: a test from the editor stays in it. With an intro, a card presents the
  // puzzle with its lines (the empty ones are left out). The card of the first puzzle played also says what the goal
  // is: How to play only tells that there are puzzles.
  private startRun(run: PuzzleRun, intro?: string[]): void {
    if (this.busy) return;
    // A replay (the menu and the library can be opened during one) is left without going back to what was under it
    if (this.replay) this.replay.playing = false;
    this.replay = undefined;
    this.puzzleRun = run;
    this.state = startPuzzle(run.puzzle);
    this.walk = false;
    this.resetAim();
    this.hud.hideMessage();
    this.board.render(this.state);
    this.refresh();
    if (!intro) return;
    const text = intro.filter((line) => line !== '').join('\n');
    const content: Node[] = [];
    if (!loadPuzzleGoalSeen()) {
      const goal = document.createElement('p');
      goal.className = 'card-hint';
      goal.textContent = t.puzzleGoal;
      content.push(goal);
      savePuzzleGoalSeen();
    }
    this.hud.showMessage(text, { content, buttons: [{ label: t.play, onClick: () => this.hud.hideMessage() }] });
  }

  // Starts making today's puzzle of the day, if it isn't made or being made
  private makeDaily(): void {
    this.daily.get().catch((error: unknown) => console.warn("The puzzle of the day couldn't be made:", error));
  }

  // Making today's puzzle of the day ended: it was made, or it couldn't be
  private dailyChanged(): void {
    if (this.libraryView.isOpen) this.libraryView.setDaily(this.daily.today, this.daily.isMaking);
  }

  // From the menu, the banner or the library. If it isn't made yet, a card waits for it; anything that hides the
  // card (Cancel, a move, another screen) stops waiting.
  private async playDaily(): Promise<void> {
    if (this.busy) return;
    this.hideDailyBanner();
    const ready = this.daily.today;
    if (ready) {
      this.startDaily(ready);
      return;
    }
    const spinner = document.createElement('div');
    spinner.className = 'spinner';
    const card = this.hud.showMessage(t.dailyMaking, {
      content: [spinner],
      buttons: [{ label: t.cancel, onClick: () => this.hud.hideMessage() }],
    });
    try {
      const daily = await this.daily.get();
      if (!this.hud.isShowing(card)) return;
      // In the editor, leaving it is the player's choice, made now (it can ask to discard the changes)
      if (this.edit) {
        this.hud.showMessage(t.dailyReady, {
          buttons: [
            { label: t.play, onClick: () => this.startDaily(daily) },
            { label: t.later, onClick: () => this.hud.hideMessage() },
          ],
        });
      } else this.startDaily(daily);
    } catch {
      if (this.hud.isShowing(card)) {
        this.hud.showMessage(t.dailyFailed, {
          buttons: [{ label: t.ok, onClick: () => this.hud.hideMessage() }],
        });
      }
    }
  }

  // It leaves the editor. The solution it brings (the best possible) is only for its steps: it's never shown, as the
  // author's.
  private startDaily(daily: DailyRecord): void {
    if (this.busy || !this.leaveEditor()) return;
    const { date, puzzle, best } = daily;
    const yours = best === undefined ? '' : t.yourBestToday(t.steps(best));
    // The title, for Save board
    const run = { puzzle: setTexts(puzzle, { title: t.dailyTitle(date) }), daily, actions: [] };
    const possible = t.bestPossibleSteps(t.steps(puzzle.solution.length));
    this.startRun(run, [t.puzzleOfTheDay, dayName(date), possible, yours]);
  }

  // On the board in free mode (in the others the player chose what to play), until it's put away for today or today's
  // puzzle is solved
  private dailyBannerShowing(): boolean {
    if (this.puzzleRun || this.edit || this.replay || this.dailyBannerOff === todayKey()) return false;
    if (this.daily.today?.best === undefined) return true;
    this.dailyBannerOff = todayKey(); // solved: no need to read it again today
    return false;
  }

  // For today. Closed by the player (save), it stays away when the app is opened again today.
  private hideDailyBanner(save = false): void {
    this.dailyBannerOff = todayKey();
    if (save) saveDailyBannerClosed(this.dailyBannerOff);
    this.refresh();
  }

  private restartPuzzle(): void {
    if (this.puzzleRun) this.startRun({ ...this.puzzleRun, actions: [] });
  }

  // Back one action: the puzzle is played again without the last one, so the step is undone too.
  // Also after dying, but not once solved.
  private undo(): void {
    const run = this.puzzleRun;
    if (this.busy || !run || run.actions.length === 0 || this.state.status === GameStatus.CLEARED) return;
    run.actions.pop();
    this.state = playActions(run.puzzle, run.actions);
    this.walk = false;
    this.resetAim();
    this.hud.hideMessage();
    this.board.render(this.state);
    this.refresh();
  }

  private puzzleSolved({ puzzle, entryId, daily, actions }: PuzzleRun): void {
    this.sound.play('levelCleared');
    if (this.edit) {
      this.solvedInEditor(this.edit, actions);
      return;
    }
    let text = t.solvedIn(t.steps(actions.length));
    if (daily) text += this.dailySolved(daily, actions.length);
    else if (puzzle.solution) text += `\n${t.authorDidIt(puzzle.solution.length)}`;
    const showSolved = () => this.hud.showMessage(text, { buttons });
    const buttons: MessageButton[] = [
      { label: t.replay, onClick: () => this.startReplay(puzzle, actions, showSolved) },
      { label: t.restart, onClick: () => this.restartPuzzle() },
      { label: t.library, onClick: () => this.showLibrary() },
    ];
    const entry = entryId === undefined ? undefined : getEntry(this.library, entryId);
    if (!entry || !entersBestScores(entry, actions.length)) {
      showSolved();
      return;
    }
    // Into the best scores: the name, or skip
    const input = document.createElement('input');
    input.value = loadName();
    input.placeholder = t.yourName;
    input.maxLength = 30;
    const save = () => {
      const name = input.value.trim();
      if (!name) return;
      saveName(name);
      this.setLibrary(addBestScore(this.library, entry.id, name, actions.length));
      this.showScores(entry.id, buttons);
    };
    input.addEventListener('keydown', (event) => event.key === 'Enter' && save());
    this.hud.showMessage(`${text}\n${t.madeBestScores}`, {
      content: [input],
      buttons: [
        { label: t.save, onClick: save },
        { label: t.skip, onClick: showSolved },
      ],
    });
    input.focus();
    input.select();
  }

  // Keeps the best of the day and says how it went against the best possible (the lines after "Solved in")
  private dailySolved({ date, puzzle }: DailyRecord, count: number): string {
    const best = this.daily.solved(date, count);
    const optimal = puzzle.solution.length;
    let text = `\n${count <= optimal ? t.bestPossibleReached : t.bestPossibleIs(optimal)}`;
    if (best < count) text += `\n${t.yourBestToday(t.steps(best))}`;
    return text;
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
    this.hud.showMessage(`${t.bestScores}\n${entry.puzzle.title || t.untitled}`, { content: [list], buttons });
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
    this.resetAim();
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

  // On each key: the board isn't drawn again, the texts don't change it
  private changeTexts(texts: Partial<PuzzleTexts>): void {
    if (!this.edit) return;
    this.edit = { ...this.edit, puzzle: setTexts(this.edit.puzzle, texts), dirty: true };
    this.refresh();
  }

  private testPuzzle(): void {
    if (!this.edit) return;
    const problems = puzzleProblems(this.edit.puzzle);
    if (problems.length > 0) {
      this.hud.showMessage(`${t.cantPlayYet}\n${problems.join('\n')}`, {
        buttons: [{ label: t.ok, onClick: () => this.hud.hideMessage() }],
      });
      return;
    }
    this.startRun({ puzzle: this.edit.puzzle, actions: [] });
  }

  private backToEditor(): void {
    if (this.busy || !this.edit) return;
    this.puzzleRun = undefined;
    this.walk = false;
    this.resetAim();
    this.hud.hideMessage();
    this.renderEdit();
  }

  // Solving it while testing offers to record the solution, if it's better than the one it had. Not recording it:
  // Restart, or Back to editor in the menu.
  private solvedInEditor(edit: EditSession, actions: Action[]): void {
    const recorded = recordSolution(edit.puzzle, actions);
    let text = t.solvedIn(t.steps(actions.length));
    if (recorded === edit.puzzle && edit.puzzle.solution) {
      text += `\n${t.recordedIsBetter(t.steps(edit.puzzle.solution.length))}`;
    }
    const record = () => {
      this.edit = { ...edit, puzzle: recorded, dirty: true };
      this.backToEditor();
      this.hud.showMessage(t.solutionRecorded, { ms: LEVEL_MESSAGE_MS * 2 });
    };
    const showSolved = () => this.hud.showMessage(text, { buttons });
    const buttons: MessageButton[] = [
      recorded === edit.puzzle
        ? { label: t.backToEditor, onClick: () => this.backToEditor() }
        : { label: t.recordSolution, onClick: record },
      { label: t.replay, onClick: () => this.startReplay(edit.puzzle, actions, showSolved) },
      { label: t.restart, onClick: () => this.restartPuzzle() },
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
    this.hud.showMessage(t.savedToLibrary, { ms: LEVEL_MESSAGE_MS });
  }

  private closeEditor(): void {
    if (!this.leaveEditor()) return;
    this.newGame();
  }

  // Leaves the editor, asking first if there are unsaved changes. False if the player wants to stay.
  private leaveEditor(): boolean {
    if (this.edit?.dirty && !confirm(t.discardChanges)) return false;
    this.edit = undefined;
    return true;
  }

  // The actions were played on that puzzle before: they solve it
  private startReplay(puzzle: Puzzle, actions: Action[], onExit: () => void): void {
    if (this.busy) return;
    const state = startPuzzle(puzzle);
    this.replay = { puzzle, actions: [...actions], index: 0, state, playing: false, onExit };
    this.resetAim();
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

  // Animates a turn with its sounds and returns how many foes died. The foes a bomb kills sound with the blast,
  // the rest once the moves are over.
  private async playTurn(events: GameEvent[]): Promise<number> {
    const deaths = events.filter((event) => event.type === 'foeDied');
    const byBomb = deaths.filter((event) => event.cause === Tool.SMALL_BOMB || event.cause === Tool.BIG_BOMB).length;
    this.sound.foeDeaths(byBomb, STEP_MS);
    await this.board.playTurn(events);
    this.sound.foeDeaths(deaths.length - byBomb, STEP_MS);
    return deaths.length;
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
        const deaths = await this.playTurn(events);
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
    this.editorControls.hidden = !this.editing || this.replay !== undefined;
    this.editorTexts.hidden = this.editorControls.hidden;
    this.replayControls.hidden = this.replay === undefined;
    let stats: Stat[];
    if (this.replay) {
      const { puzzle, actions, index, state, playing } = this.replay;
      stats = [
        { label: t.replay, value: puzzle.title || t.untitled, fill: true },
        { label: t.foes, value: foesLeft(state), live: true },
        { label: t.step, value: `${index} / ${actions.length}` },
      ];
      this.replayView.update(index, actions.length, playing);
    } else if (this.edit && this.editing) {
      // The title is in its input, over the board; save shows if there are changes
      const { puzzle, dirty } = this.edit;
      stats = [
        { label: t.foes, value: puzzle.objects.filter((obj) => obj.kind === ObjectKind.FOE).length },
        { label: t.solution, value: puzzle.solution ? t.steps(puzzle.solution.length) : t.noSolution },
      ];
      this.editor.update(puzzle, dirty);
    } else if (this.puzzleRun) {
      const { puzzle, entryId, daily } = this.puzzleRun;
      // The puzzle is one more stat, as in the replay and the editor: the top doesn't get taller than in free mode,
      // and the board doesn't get smaller. The last one, the steps of the solution it has.
      let title: Stat;
      let solution: Stat | undefined;
      if (daily) {
        title = { label: t.puzzleOfTheDay, value: dayName(daily.date), fill: true };
        solution = { label: t.bestPossible, value: daily.puzzle.solution.length };
      } else {
        const origin = entryId === undefined ? 'testing' : getEntry(this.library, entryId)?.origin;
        const by = puzzle.author ? t.by(puzzle.author) : '';
        // An own puzzle doesn't say where it comes from: the rest do
        const from = origin && origin !== 'own' ? t.origins[origin] : '';
        const about = [by, from].filter(Boolean).join(' · ') || t.puzzle;
        title = { label: about, value: puzzle.title || t.untitled, fill: true };
        if (puzzle.solution) solution = { label: t.author, value: puzzle.solution.length };
      }
      stats = [
        title,
        { label: t.foesLeft, value: foesLeft(this.state), live: true },
        { label: t.stepsLabel, value: this.state.steps, key: 'steps' },
      ];
      if (solution) stats.push(solution);
    } else {
      if (this.state.score > this.highScore && !this.recreated) {
        this.highScore = this.state.score;
        saveHighScore(this.highScore);
      }
      stats = [
        { label: t.level, value: this.state.level ?? 0 },
        { label: t.score, value: this.state.score, live: true },
        { label: t.best, value: this.highScore },
        { label: t.safety, value: `${Math.round(boardSafety(this.state) * 100)}%` },
      ];
    }
    const playing = !this.editing && this.replay === undefined;
    const aim = playing && this.aiming ? { target: this.aimTarget } : undefined;
    this.hud.update({
      stats,
      playing,
      puzzle: this.puzzleRun !== undefined,
      freeGame: !this.puzzleRun && !this.edit && !this.replay,
      testing: this.edit !== undefined,
      undo: (this.puzzleRun?.actions.length ?? 0) > 0 && this.state.status !== GameStatus.CLEARED,
      toolStock: this.state.toolStock,
      walk: this.walk,
      aim: aim && { ...aim, objects: this.state.objects },
      sound: this.sound.enabled,
      swipeLine: this.swipeLine,
      banner: this.dailyBannerShowing(),
      editorHelp: this.editing && this.replay === undefined,
    });
    this.board.setAim(aim);
    this.board.setSwipeLine(playing && this.swipeLine ? { walk: this.walk } : undefined);
  }
}

// The direction of the arrow keys together (up + right = up-right). None if they cancel out (up + down).
function arrowsDirection(keys: Set<string>): Direction | undefined {
  let dr = 0;
  let dc = 0;
  for (const key of keys) {
    const dir = ARROWS[key];
    if (dir) {
      dr += dir.dr;
      dc += dir.dc;
    }
  }
  if (dr === 0 && dc === 0) return undefined;
  return d(Math.sign(dr) as Delta, Math.sign(dc) as Delta);
}

// The state after playing the actions from the start of the puzzle
function playActions(puzzle: Puzzle, actions: Action[]): GameState {
  return actions.reduce((state, action) => applyAction(state, action).state, startPuzzle(puzzle));
}

function heroPos(state: GameState): Pos | undefined {
  return state.objects.find((obj) => obj.id === state.heroId)?.pos;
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

// iOS Safari zooms the page with a double tap even with touch-action: manipulation (style.css): a tap that ends
// soon after the one before doesn't do what the browser would (the zoom). The board works with pointer events, that
// already went. Only taps: a touch that moved is a swipe or a scroll, and cancelling its end can stop the scroll.
// Not on buttons and fields (they don't zoom, and a quick second tap on them must still work) nor on the screens that
// scroll (the list of puzzles, how to play).
function preventDoubleTapZoom(): void {
  const DOUBLE_TAP_ZOOM_MS = 350;
  const TAP_MOVE_PX = 10;
  let lastTapEnd = -Infinity;
  let start: { x: number; y: number } | undefined;
  document.addEventListener('touchstart', (event) => {
    const touch = event.touches[0];
    start = event.touches.length === 1 && touch ? { x: touch.clientX, y: touch.clientY } : undefined;
  });
  document.addEventListener(
    'touchend',
    (event) => {
      const touch = event.changedTouches[0];
      if (!start || !touch || Math.hypot(touch.clientX - start.x, touch.clientY - start.y) > TAP_MOVE_PX) return;
      const last = lastTapEnd;
      lastTapEnd = event.timeStamp;
      if (event.timeStamp - last > DOUBLE_TAP_ZOOM_MS || !event.cancelable) return;
      if (!(event.target instanceof Element)) return;
      if (event.target.closest('button, input, select, textarea, a, label, .library-screen, .help-screen')) return;
      event.preventDefault();
    },
    { passive: false },
  );
}

// Keeps --reserve (style.css) up to date: the height of the page but the board, so that the board takes what's left
// of the screen and everything else shows without scrolling (unless the board would be smaller than its minimum, in
// style.css). Measured each time the game changes size.
function fitBoard(game: HTMLElement, board: HTMLElement): void {
  const BOTTOM_GAP = 8; // under the last row of buttons
  const root = document.documentElement;
  const recent: number[] = []; // the last values: a value that comes back flips between two layouts
  let lastBoard: DOMRect | undefined; // the board in the last measure
  let pending = false;
  // Measured in the next frame: resizing the board right in the observer makes the browser warn about a loop
  new ResizeObserver(() => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      update();
    });
  }).observe(game);
  function update(): void {
    if (game.hidden) return;
    const pageBottom = game.getBoundingClientRect().bottom + window.scrollY;
    const boardRect = board.getBoundingClientRect();
    let reserve = Math.ceil(pageBottom - boardRect.height) + BOTTOM_GAP;
    // The board the same size as before: the rest of the page changed (the stats wrapping, the editor's controls),
    // not because of the board. The values before are of another layout: going back to one of them is not
    // a flip.
    if (boardRect.width === lastBoard?.width && boardRect.height === lastBoard.height) recent.length = 0;
    lastBoard = boardRect;
    // A narrower board can wrap the hint in one more line, and that line makes the board narrower: if the value
    // flips back and forth, keep the larger one
    if (reserve === recent[recent.length - 2]) reserve = Math.max(...recent.slice(-2));
    if (reserve === recent[recent.length - 1]) return;
    recent.push(reserve);
    if (recent.length > 2) recent.shift();
    root.style.setProperty('--reserve', `${reserve}px`);
  }
}
