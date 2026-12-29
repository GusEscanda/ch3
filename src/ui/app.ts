// Controller of the game screen: keeps the game state, sends the player's actions to the engine and
// animates the resulting events. The engine knows nothing about this.
// Puzzle mode, the library and the editor here are a minimal, temporary front (docs/plan.md, 3b and 3e): Nico replaces
// it with the full one (3c).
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
import { newFreeGame, nextLevel } from '../engine/freeMode';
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
import { puzzleProblems, startPuzzle, verifySolution, type Puzzle } from '../engine/puzzle';
import { decodePuzzle, encodePuzzle } from '../engine/puzzleCodec';
import {
  GameStatus,
  ObjectKind,
  Tool,
  type Action,
  type Delta,
  type Direction,
  type GameEvent,
  type GameState,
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
// Clearing a level, one sound for each tool left on the board (they go to the stock): the first one this long after
// the level's sound starts, and the next ones this far apart
const LEVEL_TOOL_SOUND_START_MS = 300;
const LEVEL_TOOL_SOUND_GAP_MS = 200;
const DOUBLE_TAP_MS = 250; // a second tap within this time makes a double tap: walk in place
// A touch screen without a mouse (a phone, a tablet): the same query that hides the keys in style.css
const TOUCH_SCREEN = 'not all and (hover: hover) and (pointer: fine)';
// Where the links to puzzles point: this same page, wherever it runs (the published game, or the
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
// possible) or, with neither, it's played from the editor with changes that aren't saved (played from the editor as
// it's saved, it has its entryId). fromHome: it was opened from the free game (the puzzle of the day from the banner,
// the menu or D): the arrow on top goes back to the start, not to the library.
type PuzzleRun = { puzzle: Puzzle; entryId?: string; daily?: DailyRecord; actions: Action[]; fromHome?: boolean };

// Where a copy in the editor comes from (a received puzzle, a preset or the puzzle of the day): while the copy has no
// changes, Play plays that one
type CopySource = { entryId: string } | { daily: DailyRecord };

// The puzzle in the editor: entryId is its own puzzle in the library (none until it's saved: a new one or a copy)
type EditSession = { puzzle: Puzzle; entryId?: string; dirty: boolean; source?: CopySource };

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
  private edit: EditSession | undefined; // editing, or playing it from the editor if there is a puzzleRun too
  private replay: ReplaySession | undefined; // over any of the other modes
  private busy = false; // animating: input is ignored
  private swipeLine = loadSwipeLine(); // an option of the menu: the line of the swipe shows
  private aiming = false; // choosing the target of the guided teleport
  private aimTarget: Pos | undefined; // the target chosen so far
  private aimDrag: { origin: Pos; absolute: boolean } | undefined; // a pointer moving the target
  private readonly heldArrows = new Set<string>(); // the arrow keys down now
  private tapTimer: ReturnType<typeof setTimeout> | undefined; // a tap waiting to see if a second one comes
  private chord: { keys: Set<string>; shift: boolean } | undefined; // arrows pressed, waiting for a second one
  private highScore = loadHighScore();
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
          <p class="hint"><span class="touch-only"></span><span class="keys-only"></span></p>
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
    // The gestures on a touch screen, the keys with a mouse (style.css shows one of them)
    $('.hint .touch-only').textContent = t.hint;
    $('.hint .keys-only').textContent = t.hintKeyboard;
    $('.brand button').title = t.homeTitle;
    $('.brand button').addEventListener('click', () => void this.goHome());
    this.gameEl = $('.game');
    fitBoard(this.gameEl, $('.board'));
    this.board = new BoardView(
      $('.board'),
      () => this.onCellClick(),
      (swipe) => this.onSwipe(swipe),
      (pointer) => this.onAim(pointer),
      (pos) => this.paintCell(pos),
    );
    this.hud = new Hud(root, {
      onTool: (tool) => this.useTool(tool),
      onNewGame: () => void this.newGame(),
      onLibrary: () => void this.goToLibrary(),
      onDaily: () => void this.playDaily(this.inFreeGame()),
      onCloseBanner: () => this.hideDailyBanner(true),
      onRestart: () => this.restartPuzzle(),
      onUndo: () => this.undo(),
      onBack: () => this.back(),
      onEdit: () => void this.editPuzzle(),
      onShare: () => this.shareCurrent(),
      onScores: () => this.showRunScores(),
      onSound: () => this.toggleSound(),
      onSwipeLine: () => this.toggleSwipeLine(),
      onLanguage: () => void this.changeLanguage(),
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
      onPlay: () => void this.playEdited(),
      onSave: () => this.savePuzzle(),
    });
    this.replayControls = $('.controls.replay');
    this.replayView = new ReplayView(this.replayControls, {
      onStart: () => this.replayToStart(),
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
      onPlay: closing((id) => void this.openPuzzle(id)),
      onDaily: closing(() => void this.playDaily(false)),
      onShare: (id) => void this.share(id),
      onDelete: (id) => void this.deletePuzzle(id),
      onScores: closing((id) => this.showScores(id, [{ label: t.back, onClick: () => this.showLibrary() }])),
      onEdit: closing((id) => void this.openEditor(id)), // a draft that can't be played yet
      onReplay: closing((id) => {
        const puzzle = getEntry(this.library, id)?.puzzle;
        if (puzzle?.solution) this.startReplay(puzzle, puzzle.solution, () => this.showLibrary());
      }),
      onNew: closing(() => void this.openEditor()),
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

  // A new free game. It leaves the editor (asking first if there are unsaved changes) and any replay.
  private async newGame(): Promise<void> {
    if (this.busy || !(await this.leaveEditor())) return;
    this.startFreeGame();
  }

  // Out of the editor already
  private startFreeGame(): void {
    if (this.replay) this.replay.playing = false;
    this.replay = undefined;
    this.puzzleRun = undefined;
    this.state = newFreeGame(randomSeed());
    this.resetAim();
    this.hud.hideMessage();
    this.board.render(this.state);
    this.refresh();
  }

  // The logo: back to the start, a new free game, as when the game opens. From any mode (a puzzle, the editor, a
  // replay). A free game in progress would be lost: it asks first, a tap on the logo is easy to make by mistake.
  private async goHome(): Promise<void> {
    if (this.busy) return;
    const free = !this.puzzleRun && !this.edit;
    const inProgress = free && this.state.status === GameStatus.PLAYING && this.state.steps > 0;
    if (inProgress && !(await this.dialog.confirm(t.newGameConfirm, t.newGame))) return;
    await this.newGame();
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
        // Esc closes the menu of a puzzle first, if one is open
        if (event.code === 'KeyP' || !this.libraryView.closeMenu()) this.hideLibrary();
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
    else if (event.code === 'KeyN') void this.newGame();
    else if (event.code === 'KeyP') void this.goToLibrary();
    else if (event.code === 'KeyD') void this.playDaily(this.inFreeGame());
    else if (event.code === 'KeyR') this.restartPuzzle();
    else if (event.code === 'KeyU') this.undo();
    else if (event.code === 'KeyM') this.toggleSound();
    else if (event.code === 'Escape') this.setAiming(false);
    else return;
    event.preventDefault();
  }

  // A click or tap on the board: stay in place (moving is swiping: see onSwipe; aiming the guided teleport: see onAim;
  // editing, the board paints: see paintCell)
  private onCellClick(): void {
    if (this.replay || this.editing) return;
    this.onTap();
  }

  // A cell painted in the editor (touched, or dragged over): the brush chosen goes there, or the eraser empties it
  private paintCell(pos: Pos): void {
    if (!this.editing || this.replay) return;
    const { brush } = this.editor;
    this.changePuzzle((puzzle) => (brush === 'eraser' ? removeObject(puzzle, pos) : placeObject(puzzle, brush, pos)));
  }

  // A tap (or click) waits one turn; a double tap walks in place (waits while it's safe). So a tap waits
  // DOUBLE_TAP_MS for a second one before waiting.
  private onTap(): void {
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

  private move(dir: Direction, walk: boolean): void {
    this.setAiming(false);
    void this.play({ type: walk ? 'walk' : 'move', dir });
  }

  // A step the engine didn't do (no turn, no step): into a fire or beyond the edge (docs/reglas-del-juego.md,
  // sections 2 and 3). The engine doesn't say why: the fire that way blinks, or the edges it would go beyond flash.
  // A walk is also not done when its first step would kill the hero or pick up a tool: then nothing shows.
  private showRefused(dir: Direction): void {
    const fire = this.fireAhead(dir);
    const hero = heroPos(this.state);
    if (fire !== undefined) this.board.blink(fire);
    else if (hero) this.board.flashEdges(hero, dir);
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

  private toggleSound(): void {
    this.sound.toggle();
    this.refresh();
  }

  private toggleSwipeLine(): void {
    this.swipeLine = !this.swipeLine;
    saveSwipeLine(this.swipeLine);
    this.refresh();
  }

  // To the other language. The page is loaded again, so it asks first if something would be lost: the changes to a
  // puzzle (Save, Discard or Cancel, as leaving it any other way) or else the game being played (a puzzle's steps are
  // its actions).
  private async changeLanguage(): Promise<void> {
    if (this.busy) return;
    if (this.edit?.dirty) {
      if (!(await this.leaveEditor())) return;
    } else {
      const playing = !this.editing && (this.state.steps > 0 || (this.state.level ?? 1) > 1);
      if (playing && !confirm(t.languageConfirm)) return;
    }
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
      if (turns.length === 0 && (action.type === 'move' || action.type === 'walk')) this.showRefused(action.dir);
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
        else this.hud.showMessage(t.gameOver, { buttons: [{ label: t.newGame, onClick: () => void this.newGame() }] });
      }
    } finally {
      this.busy = false;
    }
  }

  private async levelCleared(): Promise<void> {
    const next = nextLevel(this.state);
    this.sound.play('levelCleared');
    const tools = next.events.filter((event) => event.type === 'toolPicked').length;
    for (let i = 0; i < tools; i++) {
      this.sound.play('toolPicked', LEVEL_TOOL_SOUND_START_MS + i * LEVEL_TOOL_SOUND_GAP_MS);
    }
    this.hud.showMessage(t.levelCleared(this.state.level ?? 0));
    await sleep(LEVEL_MESSAGE_MS);
    this.state = next.state;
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
      await this.openPuzzle(id);
    } catch (error) {
      console.warn('Invalid puzzle link:', error);
      this.hud.showMessage(t.invalidLink, { ms: LEVEL_MESSAGE_MS * 2 });
    }
  }

  private setLibrary(library: Library): void {
    this.library = library;
    saveLibrary(library);
  }

  // The arrow on top, playing or editing a puzzle: back to where it was opened from. To the start (a new free game, as
  // the logo) if it was opened from the free game; else to the library.
  private back(): void {
    if (this.backTo() === 'home') void this.newGame();
    else void this.goToLibrary();
  }

  // Where the arrow on top goes back to, if it shows. The editor always goes to the library (its way out).
  private backTo(): 'library' | 'home' | undefined {
    if (this.replay || (!this.puzzleRun && !this.editing)) return undefined;
    return this.puzzleRun?.fromHome && !this.edit ? 'home' : 'library';
  }

  // Playing the free game: what a puzzle opened now comes back to
  private inFreeGame(): boolean {
    return !this.puzzleRun && !this.edit;
  }

  // To the library from the game screen: the arrow on top, the menu, P, the card of a solved puzzle. Leaving the editor
  // asks first if there are unsaved changes, and then there's a new free game behind the library: its arrow goes back
  // to it, as closing the editor did.
  private async goToLibrary(): Promise<void> {
    if (this.busy) return;
    if (this.edit) {
      if (!(await this.leaveEditor())) return;
      this.startFreeGame();
    }
    this.showLibrary();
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
    await this.shareLink(name, link, () => this.notice(t.linkCopied));
  }

  // The share button on top. Its link was made before: when the puzzle started (startRun), when the editor opened it
  // or saved it, or when it got a solution (recordOwnSolution).
  private shareCurrent(): void {
    const id = this.shareableId();
    if (id !== undefined) void this.share(id);
  }

  // The puzzle the share button on top is for: the one being played, from the library, or the one being edited, saved
  // and with no changes (#81). Not the puzzle of the day, nor one with unsaved changes, nor during a replay.
  private shareableId(): string | undefined {
    if (this.replay) return undefined;
    const run = this.puzzleRun;
    if (run) return run.daily ? undefined : run.entryId;
    return this.edit && !this.edit.dirty ? this.edit.entryId : undefined;
  }

  // Whether the share button shows: there's a puzzle for it, and it has a solution
  private canShare(): boolean {
    const id = this.shareableId();
    return id !== undefined && getEntry(this.library, id)?.puzzle.solution !== undefined;
  }

  // A short note at the bottom of the screen showing: the library or the game
  private notice(text: string): void {
    if (this.libraryView.isOpen) this.libraryView.notice(text);
    else this.hud.notice(text);
  }

  // On a touch screen, with the system's share menu (WhatsApp, etc.); on a computer, copied (then `copied` says so).
  // If neither can be done, a dialog shows it. A browser only lets a page share or copy right in the tap, before any
  // await: the link has to be ready by then.
  private async shareLink(name: string, link: string, copied: () => void): Promise<void> {
    if (matchMedia(TOUCH_SCREEN).matches && 'share' in navigator) {
      try {
        // The names of the puzzle and of the game, and the link on a line of its own: one text, the same in every app
        // (given apart, each app puts them together its own way). The preview of the link has the name and the Ω
        // (index.html).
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
    for (const { id } of libraryEntries(this.library)) this.makeLink(id);
  }

  // The link of a puzzle of the library, in the background, if it can be shared
  private makeLink(id: string): void {
    const puzzle = getEntry(this.library, id)?.puzzle;
    if (puzzle?.solution) this.linkOf(puzzle).catch((error: unknown) => console.warn("A link couldn't be made:", error));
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
            this.notice(t.linkCopied);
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

  // It leaves the editor
  private async openPuzzle(entryId: string): Promise<void> {
    const puzzle = getEntry(this.library, entryId)?.puzzle;
    if (!puzzle || this.busy || !(await this.leaveEditor())) return;
    const solved = puzzle.solution ? t.introSolvedIn(t.steps(puzzle.solution.length)) : t.notSolvedYet;
    const by = puzzle.author ? t.solvedBy(puzzle.author, solved) : solved;
    this.startRun({ puzzle, entryId, actions: [] }, [puzzle.title, puzzle.description, by]);
  }

  // Leaving the editor is for the callers: playing from the editor stays in it. With an intro, a card presents the
  // puzzle with its lines (the empty ones are left out). The card of the first puzzle played also says what the goal
  // is: How to play only tells that there are puzzles.
  private startRun(run: PuzzleRun, intro?: string[]): void {
    if (this.busy) return;
    // A replay (the menu and the library can be opened during one) is left without going back to what was under it
    if (this.replay) this.replay.playing = false;
    this.replay = undefined;
    this.puzzleRun = run;
    // Ready for the share button: a browser only lets a page share right in the tap (see shareLink)
    if (run.entryId !== undefined) this.makeLink(run.entryId);
    this.state = startPuzzle(run.puzzle);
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
  // fromHome: asked for from the free game (see PuzzleRun)
  private async playDaily(fromHome: boolean): Promise<void> {
    if (this.busy) return;
    this.hideDailyBanner();
    const ready = this.daily.today;
    if (ready) {
      await this.startDaily(ready, fromHome);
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
            { label: t.play, onClick: () => void this.startDaily(daily) }, // from the editor
            { label: t.later, onClick: () => this.hud.hideMessage() },
          ],
        });
      } else await this.startDaily(daily, fromHome);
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
  private async startDaily(daily: DailyRecord, fromHome = false): Promise<void> {
    if (this.busy || !(await this.leaveEditor())) return;
    const { date, puzzle, best } = daily;
    const yours = best === undefined ? '' : t.yourBestToday(t.steps(best));
    // The title, for its replay
    const run = { puzzle: setTexts(puzzle, { title: t.dailyTitle(date) }), daily, actions: [], fromHome };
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
    this.resetAim();
    this.hud.hideMessage();
    this.board.render(this.state);
    this.refresh();
  }

  // Played from the editor, a card says in how many steps, with Back to editor and Play again (the solution is
  // recorded, if it's better). Any other puzzle, a card with how it went and what can be done next.
  private puzzleSolved(run: PuzzleRun): void {
    const { entryId, daily, actions } = run;
    this.sound.play('levelCleared');
    const own = this.recordOwnSolution(run);
    let text = t.solvedIn(t.steps(actions.length));
    if (this.edit) {
      this.hud.showMessage(text, {
        buttons: [
          { label: t.backToEditor, onClick: () => this.backToEditor() },
          { label: t.playAgain, onClick: () => this.restartPuzzle() },
        ],
      });
      return;
    }
    if (daily) text += this.dailySolved(daily, actions.length);
    else if (own !== undefined) text += own && `\n${own}`;
    else if (run.puzzle.solution) text += `\n${t.authorDidIt(run.puzzle.solution.length)}`;
    const showSolved = () => this.hud.showMessage(text, { buttons });
    const buttons: MessageButton[] = [
      { label: t.replay, onClick: () => this.startReplay(run.puzzle, actions, showSolved) },
      { label: t.restart, onClick: () => this.restartPuzzle() },
      { label: t.backToPuzzles, onClick: () => void this.goToLibrary() },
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

  // Solving an own puzzle (or one played from the editor): the solution is the author's, if it's better than the one it
  // had (docs/reglas-del-juego.md, section 7). Saved and without pending changes, the library is updated; if not, it
  // stays as a pending change, until it's saved. The line that says how it went, or undefined if the puzzle isn't own.
  private recordOwnSolution(run: PuzzleRun): string | undefined {
    const edit = this.edit;
    const entry = run.entryId === undefined ? undefined : getEntry(this.library, run.entryId);
    const before = edit ? edit.puzzle : entry?.origin === 'own' ? entry.puzzle : undefined;
    if (!before) return undefined;
    const recorded = recordSolution(before, run.actions);
    if (recorded === before) return before.solution ? t.recordedIsBetter(t.steps(before.solution.length)) : '';
    run.puzzle = recorded;
    let line = t.newAuthorSolution;
    if (edit && (edit.entryId === undefined || edit.dirty)) {
      this.edit = { ...edit, puzzle: recorded, dirty: true };
      line = ''; // played from the editor: its card only says the steps (the editor's save shows there are changes)
    } else {
      const id = edit?.entryId ?? entry!.id;
      this.setLibrary(updatePuzzle(this.library, id, recorded));
      if (edit) this.edit = { ...edit, puzzle: recorded };
      this.makeLink(id); // a new solution, a new link
    }
    this.refresh(); // the author's steps on top, and share if it couldn't be shared without a solution
    return line;
  }

  // Keeps the best of the day and says how it went against the best possible (the lines after "Solved in")
  private dailySolved({ date, puzzle }: DailyRecord, count: number): string {
    const best = this.daily.solved(date, count);
    const optimal = puzzle.solution.length;
    let text = `\n${count <= optimal ? t.bestPossibleReached : t.bestPossibleIs(optimal)}`;
    if (best < count) text += `\n${t.yourBestToday(t.steps(best))}`;
    return text;
  }

  // With none yet, it says so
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
    const none = document.createElement('p');
    none.className = 'card-hint';
    none.textContent = t.noScoresYet;
    const content = entry.bestScores.length > 0 ? list : none;
    this.hud.showMessage(`${t.bestScores}\n${entry.puzzle.title || t.untitled}`, { content: [content], buttons });
  }

  // The best scores of the puzzle being played, from the menu, over the board. Back goes on with the game as it was,
  // with the message it had (the card of a solved puzzle, of dying).
  private showRunScores(): void {
    const id = this.puzzleRun?.entryId;
    if (this.busy || this.replay || id === undefined) return;
    this.showScores(id, [{ label: t.back, onClick: this.hud.keepMessage() }]);
  }

  private get editing(): boolean {
    return this.edit !== undefined && this.puzzleRun === undefined;
  }

  // The Edit button, playing a puzzle: the editor, with the puzzle at step 0 (not the board as it is now). Played from
  // the editor, back to it with its changes.
  private async editPuzzle(): Promise<void> {
    const run = this.puzzleRun;
    if (this.busy || !run) return;
    if (this.edit) this.backToEditor();
    else if (run.entryId !== undefined) await this.openEditor(run.entryId);
    else if (run.daily) await this.openEditor(undefined, run.daily);
  }

  // An own puzzle is edited as it is; a received one, a preset or the puzzle of the day, as an own copy (saved only
  // with Save) that remembers where it came from. With neither, a new puzzle. A copy has no changes yet: leaving it
  // doesn't ask.
  private async openEditor(entryId?: string, daily?: DailyRecord): Promise<void> {
    if (this.busy || !(await this.leaveEditor())) return;
    const entry = entryId === undefined ? undefined : getEntry(this.library, entryId);
    if (entry?.origin === 'own') {
      this.edit = { puzzle: entry.puzzle, entryId: entry.id, dirty: false };
      this.makeLink(entry.id); // for the share button, if it has a solution
    } else {
      let puzzle = newPuzzle();
      let source: CopySource | undefined;
      if (entry) {
        puzzle = editCopy(entry.puzzle);
        source = { entryId: entry.id };
      } else if (daily) {
        puzzle = editCopy(setTexts(daily.puzzle, { title: t.dailyTitle(daily.date) }));
        source = { daily };
      }
      this.edit = { puzzle: { ...puzzle, author: loadName() }, dirty: false, source };
    }
    this.puzzleRun = undefined;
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

  // Play, in the editor: from step 0, without saving. If it can't be played yet, says why (the engine knows). A copy
  // with no changes plays the puzzle it came from.
  private async playEdited(): Promise<void> {
    const edit = this.edit;
    if (this.busy || !edit) return;
    const problems = puzzleProblems(edit.puzzle);
    if (problems.length > 0) {
      this.hud.showMessage(`${t.cantPlayYet}\n${problems.join('\n')}`, {
        buttons: [{ label: t.ok, onClick: () => this.hud.hideMessage() }],
      });
      return;
    }
    const { source } = edit;
    if (source && !edit.dirty) {
      if ('entryId' in source) await this.openPuzzle(source.entryId);
      else await this.startDaily(source.daily);
      return;
    }
    // As it's saved, it's the puzzle of the library: it can be shared and it has its best scores
    const saved = edit.entryId !== undefined && !edit.dirty;
    this.startRun({ puzzle: edit.puzzle, ...(saved ? { entryId: edit.entryId } : {}), actions: [] });
  }

  private backToEditor(): void {
    if (this.busy || !this.edit) return;
    this.puzzleRun = undefined;
    this.resetAim();
    this.hud.hideMessage();
    this.renderEdit();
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
    this.makeLink(id); // for the share button, if it has a solution
    this.refresh();
    this.hud.showMessage(t.savedToLibrary, { ms: LEVEL_MESSAGE_MS });
  }

  // Leaves the editor (also playing from it). With unsaved changes it asks first, in a dialog of the game: Save, Discard
  // or Cancel. False if the player stays.
  private async leaveEditor(): Promise<boolean> {
    const edit = this.edit;
    if (!edit) return true;
    if (edit.dirty) {
      const answer = await this.dialog.show(t.unsavedChanges(edit.puzzle.title || t.untitled), [
        { label: t.save, onClick: () => this.dialog.close('save') },
        { label: t.discard, danger: true, onClick: () => this.dialog.close('discard') },
        { label: t.cancel },
      ]);
      if (answer === '') return false; // Cancel, or Esc
      if (answer === 'save') this.savePuzzle();
    }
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
    if (event.code === 'Home') this.replayToStart();
    else if (event.code === 'ArrowLeft') this.replayBack();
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

  // Back to step 0, paused. Not animated, as a step back. If a step is being animated, once it's over.
  private replayToStart(): void {
    const replay = this.replay;
    if (!replay || replay.index === 0) return;
    replay.playing = false;
    if (this.busy) {
      setTimeout(() => this.replayToStart(), STEP_MS);
      return;
    }
    this.rewind(replay);
    this.refresh();
  }

  private rewind(replay: ReplaySession): void {
    replay.index = 0;
    replay.state = startPuzzle(replay.puzzle);
    this.board.render(replay.state);
  }

  // At the end, it plays again from the start (after showing it a moment)
  private async replayPlay(): Promise<void> {
    const replay = this.replay;
    if (!replay) return;
    if (replay.playing) {
      replay.playing = false;
      this.refresh();
      return;
    }
    if (this.busy) return;
    replay.playing = true;
    const atEnd = replay.index >= replay.actions.length;
    if (atEnd) this.rewind(replay);
    this.refresh();
    if (atEnd) await sleep(STEP_MS * 2);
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
        // Played from the editor with changes, it isn't in the library yet
        const origin = entryId === undefined ? undefined : getEntry(this.library, entryId)?.origin;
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
      if (this.state.score > this.highScore) {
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
      back: this.backTo(),
      share: this.canShare(),
      scores: !this.replay && this.puzzleRun?.entryId !== undefined,
      fromEditor: this.edit !== undefined && this.puzzleRun !== undefined,
      undo: (this.puzzleRun?.actions.length ?? 0) > 0 && this.state.status !== GameStatus.CLEARED,
      toolStock: this.state.toolStock,
      aim: aim && { ...aim, objects: this.state.objects },
      sound: this.sound.enabled,
      swipeLine: this.swipeLine,
      banner: this.dailyBannerShowing(),
      editorHelp: this.editing && this.replay === undefined,
    });
    this.board.setAim(aim);
    this.board.setSwipeLine(playing && this.swipeLine);
    this.board.setPainting(this.editing && this.replay === undefined);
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
