// The texts of the interface, in English and Spanish (docs/reglas-del-juego.md, section 8). The language is the one
// chosen in the menu or else the browser's: the first of its languages that the game has, English if none. Changing
// it reloads the page. Not translated: what the authors write (titles and descriptions of puzzles) and the engine's
// messages. Every new text of the interface goes here, in every language: TEXTS doesn't compile if one is missing.
import { Tool } from '../engine/constants';
import { loadLang } from './storage';

const en = {
  steps: (n: number) => (n === 1 ? '1 step' : `${n} steps`),
  untitled: 'Untitled',
  play: 'Play',
  ok: 'OK',
  cancel: 'Cancel',
  save: 'Save',
  back: 'Back',
  close: 'Close',
  undo: 'Undo',
  restart: 'Restart',
  replay: 'Replay',
  library: 'Library',
  later: 'Later',
  skip: 'Skip',

  // The menu and the buttons on top
  menu: 'Menu',
  undoTitle: 'Undo the last action (U)',
  restartTitle: 'Restart the puzzle (R)',
  backToEditor: 'Back to editor',
  newGame: 'New game',
  homeTitle: 'Back to the start',
  newGameConfirm: "Start a new game?\nYou'll lose this one.",
  puzzleOfTheDay: 'Puzzle of the Day',
  puzzles: 'Puzzles',
  saveBoard: 'Save board',
  shareLevel: 'Share level',
  soundOn: 'Sound on',
  soundOff: 'Sound off',
  swipeLineOn: 'Swipe line on',
  swipeLineOff: 'Swipe line off',
  languageConfirm: 'Change the language? The game in progress and any unsaved changes will be lost.',
  languageNotSaved: "The language can't be changed: this browser doesn't let the game save it.",
  howToPlay: 'How to play',

  // The stats on top
  level: 'Level',
  score: 'Score',
  best: 'Best',
  safety: 'Safety',
  foes: 'Foes',
  foesLeft: 'Foes left',
  stepsLabel: 'Steps',
  step: 'Step',
  author: 'Author',
  bestPossible: 'Best possible',
  solution: 'Solution',
  noSolution: 'none (draft)',
  puzzle: 'Puzzle',
  by: (author: string) => `by ${author}`,
  origins: { received: 'received', preset: 'preset', testing: 'testing' },

  // Playing
  hint: 'Tap: wait · Double tap: keep waiting · Short swipe: step · Long swipe: walk',
  walk: 'Walk',
  walkTitle: 'Walk: repeat the next move while it is safe (W, or Shift + move)',
  tools: {
    [Tool.TELEPORT]: { name: 'Teleport', text: 'Takes you to a random cell.' },
    [Tool.SAFE_TELEPORT]: { name: 'Safe teleport', text: 'The same, with no foes next to you.' },
    [Tool.GUIDED_TELEPORT]: { name: 'Guided teleport', text: 'You choose where.' },
    [Tool.SMALL_BOMB]: { name: 'Small bomb', text: 'Destroys everything around you.' },
    [Tool.BIG_BOMB]: { name: 'Big bomb', text: 'The same, and leaves fire.' },
  } satisfies Record<Tool, { name: string; text: string }>,
  teleport: 'Teleport',
  aimHelp: 'Touch the board to aim. Drag to fine-tune.',
  aimCell: (row: number, col: number) => `Row ${row} · Col ${col}`,
  noSafeCell: 'No safe cell',
  noEmptyCell: 'No empty cell',
  youDied: 'You died',
  gameOver: 'Game over',
  levelCleared: (level: number) => `Level ${level} cleared!`,
  levelName: (level: number) => `Level ${level}`, // in the message that shares a level
  sharedLevel: (level: number) => `Level ${level}\nA shared level: it doesn't count for your best score.`,
  invalidLevelLink: 'Invalid level link',
  savedBoardTitle: (title: string, step: number) => `${title}, step ${step}`,
  levelBoardTitle: (level: number, step: number) => `Level ${level}, step ${step}`,
  savedAs: (title: string) => `Saved to the library as "${title}"`,

  // Puzzles
  solvedBy: (author: string, solved: string) => `by ${author}, ${solved}`,
  introSolvedIn: (steps: string) => `solved in ${steps}`,
  notSolvedYet: 'not solved yet',
  puzzleGoal: 'Get rid of all the foes in as few steps as you can.',
  solvedIn: (steps: string) => `Solved in ${steps}!`,
  authorDidIt: (steps: number) => `The author did it in ${steps}`,
  madeBestScores: 'You made the best scores:',
  yourName: 'Your name',
  bestScores: 'Best scores',
  invalidLink: 'Invalid puzzle link',
  linkCopied: 'Link copied',
  copyLink: 'Copy this link:',
  copy: 'Copy',
  deleteConfirm: (title: string) => `Delete "${title}"?\nThis can't be undone.`,

  // The puzzle of the day
  dailyInvite: 'A new puzzle every day. Can you match the best possible?',
  dailyTitle: (date: string) => `Puzzle of the Day ${date}`,
  dailyMaking: "Getting today's puzzle ready…",
  dailyReady: "Today's puzzle is ready",
  dailyFailed: "Today's puzzle couldn't be made",
  bestPossibleSteps: (steps: string) => `Best possible: ${steps}`,
  yourBestToday: (steps: string) => `Your best today: ${steps}`,
  bestPossibleReached: "That's the best possible!",
  bestPossibleIs: (steps: number) => `The best possible is ${steps}`,

  // The library
  backToGame: 'Back to the game',
  newPuzzle: '+ New',
  show: 'Show', // what the filter of the list is, for screen readers
  all: 'All',
  mine: 'Mine',
  received: 'Received',
  presets: 'Presets',
  actions: 'Actions',
  edit: 'Edit',
  scores: 'Scores',
  share: 'Share',
  delete: 'Delete',
  cantPlayEdit: "It can't be played yet: edit it",
  bestScore: (steps: string, name: string) => `best: ${steps} (${name})`,
  solutionSteps: (steps: string) => `Solution: ${steps}`,
  draftNotSolved: 'Draft · not solved yet',
  authorSteps: (steps: string) => `author: ${steps}`,
  shareable: 'Shareable',
  draft: 'Draft',
  solved: 'Solved',
  isNew: 'New',
  perfect: 'Perfect',
  dailyGettingReady: 'Getting it ready…',
  dailyRetry: "Couldn't be made · tap to try again",
  yours: (steps: string) => `yours: ${steps}`,

  // The editor
  hero: 'Hero',
  foe: 'Foe',
  fire: 'Fire',
  brushesTitle: 'Brushes: click a cell to put it there',
  eraserTitle: 'Eraser: click a cell to empty it',
  startsWith: 'Starts with',
  startsWithTitle: 'The tools the hero has at the start (a brush puts a tool on the board, to pick it up)',
  oneLess: 'One less',
  oneMore: 'One more',
  test: 'test',
  testTitle: 'Play it: solving it records the solution',
  saveTitle: 'Save it to the library',
  closeEditorTitle: 'Close the editor',
  title: 'Title',
  description: 'Description',
  cantPlayYet: "It can't be played yet:",
  recordSolution: 'Record solution',
  solutionRecorded: 'Solution recorded (save the puzzle to keep it)',
  recordedIsBetter: (steps: string) => `The recorded solution is better or the same: ${steps}`,
  savedToLibrary: 'Saved to the library',
  discardChanges: 'Discard the changes to the puzzle?',

  // The replay
  stepBack: 'One step back',
  playOrPause: 'Play or pause',
  stepForward: 'One step forward',
  exitReplay: 'Exit the replay',
  replayExit: 'exit',
  replayPause: 'pause',
  replayPlay: 'play',
  keySpace: 'Space',

  // How to play
  helpIntro:
    'With every move you make, the foes take a step toward you. Make them crash into each other or into the fire. ' +
    'If they touch you, you lose.',
  helpModes:
    'There are two ways to play: The free game, level after level, and Puzzles, fixed boards to solve in as few ' +
    'steps as you can.',
  helpMoves: [
    ['Swipe', 'move'],
    ['Long swipe', 'walk'],
    ['Tap', 'wait'],
    ['Double tap', 'keep waiting'],
  ] satisfies [gesture: string, effect: string][],
  helpKeyboard: 'Keyboard: arrows, Shift to walk, Space to wait.',
  toolsTitle: 'Tools',

  // How to use the editor
  editorHelpTitle: 'How to use the editor',
  editorHelpIntro: 'Draw a puzzle on the board, solve it and save it.',
  editorHelpItems: [
    [
      'Brushes',
      'Pick one and tap the cells to put it there. The eraser empties them. There is only one hero, putting it ' +
        'somewhere else moves it.',
    ],
    ['Starts with', 'The tools the hero has at the start.'],
    ['Test', "Play it. When you solve it record the solution. Without one it's a draft, and it can't be shared."],
    ['Save', 'Saves it in Puzzles. You can share it from there.'],
  ] satisfies [term: string, text: string][],
  editorHelpNote: 'Changing the board or Starts with erases the recorded solution.',
};

type Texts = typeof en;

const es: Texts = {
  steps: (n) => (n === 1 ? '1 paso' : `${n} pasos`),
  untitled: 'Sin título',
  play: 'Jugar',
  ok: 'Aceptar',
  cancel: 'Cancelar',
  save: 'Guardar',
  back: 'Volver',
  close: 'Cerrar',
  undo: 'Deshacer',
  restart: 'Reiniciar',
  replay: 'Repetición',
  library: 'Biblioteca',
  later: 'Más tarde',
  skip: 'Omitir',

  menu: 'Menú',
  undoTitle: 'Deshacer la última jugada (U)',
  restartTitle: 'Reiniciar el puzzle (R)',
  backToEditor: 'Volver al editor',
  newGame: 'Juego nuevo',
  homeTitle: 'Volver al inicio',
  newGameConfirm: '¿Empezar un juego nuevo?\nSe pierde el que estás jugando.',
  puzzleOfTheDay: 'Puzzle del día',
  puzzles: 'Puzzles',
  saveBoard: 'Guardar tablero',
  shareLevel: 'Compartir nivel',
  soundOn: 'Sonido activado',
  soundOff: 'Sonido desactivado',
  swipeLineOn: 'Línea del gesto activada',
  swipeLineOff: 'Línea del gesto desactivada',
  languageConfirm: '¿Cambiar el idioma? Se pierden el juego en curso y los cambios sin guardar.',
  languageNotSaved: 'No se puede cambiar el idioma: este navegador no deja que el juego lo guarde.',
  howToPlay: 'Cómo jugar',

  level: 'Nivel',
  score: 'Puntos',
  best: 'Récord',
  safety: 'Seguridad',
  foes: 'Enemigos',
  foesLeft: 'Quedan',
  stepsLabel: 'Pasos',
  step: 'Paso',
  author: 'Autor',
  bestPossible: 'Mejor posible',
  solution: 'Solución',
  noSolution: 'ninguna (borrador)',
  puzzle: 'Puzzle',
  by: (author) => `de ${author}`,
  origins: { received: 'recibido', preset: 'predefinido', testing: 'probando' },

  hint: 'Toca: esperar · Doble toque: seguir esperando · Desliza corto: un paso · Desliza largo: caminar',
  walk: 'Caminar',
  walkTitle: 'Caminar: repite el próximo movimiento mientras sea seguro (W, o Shift + movimiento)',
  tools: {
    [Tool.TELEPORT]: { name: 'Teletransporte', text: 'Te lleva a una celda al azar.' },
    [Tool.SAFE_TELEPORT]: { name: 'Teletransporte seguro', text: 'Igual, pero sin enemigos al lado.' },
    [Tool.GUIDED_TELEPORT]: { name: 'Teletransporte guiado', text: 'Eliges a dónde.' },
    [Tool.SMALL_BOMB]: { name: 'Bomba chica', text: 'Destruye todo lo que te rodea.' },
    [Tool.BIG_BOMB]: { name: 'Bomba grande', text: 'Igual, y deja fuego.' },
  },
  teleport: 'Teletransportar',
  aimHelp: 'Toca el tablero para apuntar. Arrastra para ajustar.',
  aimCell: (row, col) => `Fila ${row} · Col. ${col}`,
  noSafeCell: 'No hay ninguna celda segura',
  noEmptyCell: 'No hay ninguna celda vacía',
  youDied: 'Moriste',
  gameOver: 'Fin del juego',
  levelCleared: (level) => `¡Nivel ${level} superado!`,
  levelName: (level) => `Nivel ${level}`,
  sharedLevel: (level) => `Nivel ${level}\nNivel compartido: no cuenta para tu récord.`,
  invalidLevelLink: 'El enlace del nivel no es válido',
  savedBoardTitle: (title, step) => `${title}, paso ${step}`,
  levelBoardTitle: (level, step) => `Nivel ${level}, paso ${step}`,
  savedAs: (title) => `Guardado en la biblioteca como "${title}"`,

  solvedBy: (author, solved) => `de ${author}, ${solved}`,
  introSolvedIn: (steps) => `resuelto en ${steps}`,
  notSolvedYet: 'aún sin resolver',
  puzzleGoal: 'Elimina a todos los enemigos en la menor cantidad de pasos.',
  solvedIn: (steps) => `¡Resuelto en ${steps}!`,
  authorDidIt: (steps) => `El autor lo hizo en ${steps}`,
  madeBestScores: 'Entraste en las mejores marcas:',
  yourName: 'Tu nombre',
  bestScores: 'Mejores marcas',
  invalidLink: 'El enlace del puzzle no es válido',
  linkCopied: 'Enlace copiado',
  copyLink: 'Copia este enlace:',
  copy: 'Copiar',
  deleteConfirm: (title) => `¿Borrar "${title}"?\nNo se puede deshacer.`,

  dailyInvite: 'Un puzzle nuevo cada día. ¿Puedes igualar lo mejor posible?',
  dailyTitle: (date) => `Puzzle del día ${date}`,
  dailyMaking: 'Preparando el puzzle de hoy…',
  dailyReady: 'El puzzle de hoy está listo',
  dailyFailed: 'No se pudo preparar el puzzle de hoy',
  bestPossibleSteps: (steps) => `Mejor posible: ${steps}`,
  yourBestToday: (steps) => `Tu mejor marca de hoy: ${steps}`,
  bestPossibleReached: '¡Es lo mejor posible!',
  bestPossibleIs: (steps) => `Lo mejor posible es ${steps}`,

  backToGame: 'Volver al juego',
  newPuzzle: '+ Nuevo',
  show: 'Mostrar',
  all: 'Todos',
  mine: 'Míos',
  received: 'Recibidos',
  presets: 'Predefinidos',
  actions: 'Acciones',
  edit: 'Editar',
  scores: 'Marcas',
  share: 'Compartir',
  delete: 'Borrar',
  cantPlayEdit: 'Todavía no se puede jugar: edítalo',
  bestScore: (steps, name) => `mejor: ${steps} (${name})`,
  solutionSteps: (steps) => `Solución: ${steps}`,
  draftNotSolved: 'Borrador · aún sin resolver',
  authorSteps: (steps) => `autor: ${steps}`,
  shareable: 'Para compartir',
  draft: 'Borrador',
  solved: 'Resuelto',
  isNew: 'Nuevo',
  perfect: 'Perfecto',
  dailyGettingReady: 'Preparándolo…',
  dailyRetry: 'No se pudo preparar · toca para reintentar',
  yours: (steps) => `tuyo: ${steps}`,

  hero: 'Héroe',
  foe: 'Enemigo',
  fire: 'Fuego',
  brushesTitle: 'Pinceles: haz clic en una celda para ponerlo ahí',
  eraserTitle: 'Goma: haz clic en una celda para vaciarla',
  startsWith: 'Empieza con',
  startsWithTitle: 'Las herramientas que tiene el héroe al empezar (un pincel pone una herramienta en el tablero, para juntarla)',
  oneLess: 'Una menos',
  oneMore: 'Una más',
  test: 'probar',
  testTitle: 'Jugarlo: al resolverlo se graba la solución',
  saveTitle: 'Guardarlo en la biblioteca',
  closeEditorTitle: 'Cerrar el editor',
  title: 'Título',
  description: 'Descripción',
  cantPlayYet: 'Todavía no se puede jugar:',
  recordSolution: 'Grabar solución',
  solutionRecorded: 'Solución grabada (guarda el puzzle para conservarla)',
  recordedIsBetter: (steps) => `La solución grabada es mejor o igual: ${steps}`,
  savedToLibrary: 'Guardado en la biblioteca',
  discardChanges: '¿Descartar los cambios del puzzle?',

  stepBack: 'Un paso atrás',
  playOrPause: 'Reproducir o pausar',
  stepForward: 'Un paso adelante',
  exitReplay: 'Salir de la repetición',
  replayExit: 'salir',
  replayPause: 'pausa',
  replayPlay: 'reproducir',
  keySpace: 'Espacio',

  helpIntro:
    'Con cada jugada que haces, los enemigos dan un paso hacia ti. Hazlos chocar entre sí o contra el fuego. ' +
    'Si te tocan, pierdes.',
  helpModes:
    'Hay dos formas de jugar: el juego libre, nivel tras nivel, y los Puzzles, tableros fijos para resolver en la ' +
    'menor cantidad de pasos.',
  helpMoves: [
    ['Desliza', 'moverte'],
    ['Desliza largo', 'caminar'],
    ['Toca', 'esperar'],
    ['Doble toque', 'seguir esperando'],
  ],
  helpKeyboard: 'Teclado: flechas, Shift para caminar, Espacio para esperar.',
  toolsTitle: 'Herramientas',

  editorHelpTitle: 'Cómo usar el editor',
  editorHelpIntro: 'Dibuja un puzzle en el tablero, resuélvelo y guárdalo.',
  editorHelpItems: [
    [
      'Pinceles',
      'elige uno y toca las celdas para ponerlo. La goma las vacía. Hay un solo héroe: si lo pones en otro lugar, ' +
        'se mueve.',
    ],
    [
      'Empieza con',
      'las herramientas que tiene el héroe al empezar. Las que pones con los pinceles quedan en el tablero, para juntarlas.',
    ],
    ['Probar', 'juégalo. Al resolverlo, graba la solución: sin ella es un borrador y no se puede compartir.'],
    ['Guardar', 'lo guarda en Puzzles. Desde ahí lo puedes compartir.'],
  ],
  editorHelpNote: 'Si cambias el tablero o Empieza con, se borra la solución grabada.',
};

// Every language of the game, with all its texts, in the order the menu goes through them
const TEXTS = { en, es } satisfies Record<string, Texts>;
export type Lang = keyof typeof TEXTS;
const LANGS = Object.keys(TEXTS) as Lang[];

// Each one named in itself, whatever the language of the interface: so it's named in the menu
export const LANG_NAMES: Record<Lang, string> = { en: 'English', es: 'Español' };

export const lang: Lang = asLang(loadLang()) ?? browserLang();
export const otherLang: Lang = LANGS[(LANGS.indexOf(lang) + 1) % LANGS.length]!; // the one the menu changes to
export const t: Texts = TEXTS[lang];

function asLang(code: string | undefined): Lang | undefined {
  return LANGS.find((l) => l === code);
}

// The first of the browser's languages that the game has (by its first two letters: 'es-AR' is 'es')
function browserLang(): Lang {
  const tags = navigator.languages.length ? navigator.languages : [navigator.language];
  for (const tag of tags) {
    const found = asLang(tag.slice(0, 2).toLowerCase());
    if (found) return found;
  }
  return 'en';
}
