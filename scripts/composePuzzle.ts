// Composes a fancy puzzle: from a drawing made of fires, works out how the hero walks and where the foes start so that
// their crashes draw it. A development tool: it's not part of the game.
// Usage: npm run compose -- <figure> [--seed N] [--tries N]
//   <figure>: one of FIGURES, below
//   --seed:   another seed gives other walks and foes (default 1)
//   --tries:  how many compositions to choose from; the best one is shown (default 40)
// Shows the composition as a preset (the board and the solution) and a link to play it.
//
// How it works: two foes only crash on the row or the column of the hero (each one goes diagonally until it's on one
// of them). So each fire of the drawing has to show up at a step when the hero is on its row or its column. For that
// step, any two cells whose foes get to the fire at once will do, as long as nothing else changes.
import { applyAction } from '../src/engine/game';
import { newPuzzle } from '../src/engine/editor';
import { startPuzzle, verifySolution, type Puzzle } from '../src/engine/puzzle';
import { encodeActions, encodePuzzle } from '../src/engine/puzzleCodec';
import { Rng } from '../src/engine/random';
import { Settings } from '../src/engine/settings';
import { boardToText } from '../src/engine/textBoard';
import { ObjectKind, type Action, type Delta, type Pos } from '../src/engine/types';

const { BOARD_ROWS: ROWS, BOARD_COLS: COLS } = Settings;

type Figure = {
  drawing: string[]; // # a fire
  at?: Pos; // where its top left corner goes; missing = anywhere
  // The walk of the hero, as in encodeActions, from a cell of the drawing (it can be out of it); missing = any
  walk?: { from: Pos; moves: string };
  minSteps?: number; // the least steps of the solution (default 1: a short straight walk is fine)
  besiegers?: number; // the most foes that get there when the drawing is done, and die on it while the hero waits
  away?: number; // how far from the drawing the hero ends, at least (it walks straight); missing = anywhere
};

const FIGURES: Record<string, Figure> = {
  fort: {
    drawing: ['.###.', '#...#', '#...#', '#...#', '.###.'],
    at: { row: 6, col: 13 }, // the besiegers have a long way to come, from the left and from below
    walk: { from: { row: 1, col: 1 }, moves: '66224488' },
    besiegers: 40,
  },
  corner: {
    drawing: ['###.', '...#', '...#', '...#'],
    at: { row: 22, col: 0 },
    walk: { from: { row: 1, col: 0 }, moves: '226688' },
    besiegers: 12,
  },
  heart: { drawing: ['.##.##.', '#..#..#', '#.....#', '.#...#.', '..#.#..', '...#...'], minSteps: 8 },
  smile: { drawing: ['.##...##.', '.##...##.', '.........', '#.......#', '#.......#', '.#.....#.', '..#####..'], away: 3 },
};

const MIN_WALK = 7;
const MAX_WALK = 12;
const PAIRS_TRIED = 300; // for each fire
const TURNS_WAITING = 40; // more than enough for the besiegers to arrive

// The moves as in encodeActions: the numeric keypad
const KEYPAD: Record<string, Pos> = Object.fromEntries(
  [...'789456123'].map((key, i) => [key, { row: Math.floor(i / 3) - 1, col: (i % 3) - 1 }]),
);

const cellOf = ({ row, col }: Pos) => row * COLS + col;
const posOf = (cell: number): Pos => ({ row: Math.floor(cell / COLS), col: cell % COLS });
const add = (a: Pos, b: Pos): Pos => ({ row: a.row + b.row, col: a.col + b.col });
const isOnBoard = ({ row, col }: Pos) => row >= 0 && row < ROWS && col >= 0 && col < COLS;
const step = (from: Pos, to: Pos): Pos => ({
  row: from.row + Math.sign(to.row - from.row),
  col: from.col + Math.sign(to.col - from.col),
});

function shuffle<T>(items: T[], rng: Rng): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
  return items;
}

// The cells of a random walk that stays near the drawing without touching it, and goes on in the same way most times
function randomWalk(fires: Set<number>, corner: Pos, height: number, width: number, rng: Rng): Pos[] | undefined {
  const isNear = ({ row, col }: Pos) =>
    row >= corner.row - 2 && row <= corner.row + height + 1 && col >= corner.col - 2 && col <= corner.col + width + 1;
  const randomDir = () => ({ row: rng.int(3) - 1, col: rng.int(3) - 1 });
  const path = [add(corner, { row: rng.int(height), col: rng.int(width) })];
  if (fires.has(cellOf(path[0]!))) return undefined;
  const length = MIN_WALK + rng.int(MAX_WALK - MIN_WALK + 1);
  let dir = randomDir();
  for (let i = 0; i < 50 && path.length <= length; i++) {
    const next = add(path.at(-1)!, dir);
    const isFree = isOnBoard(next) && isNear(next) && !fires.has(cellOf(next)) && !path.some((p) => cellOf(p) === cellOf(next));
    if (isFree) path.push(next);
    if (!isFree || rng.int(4) === 0) dir = randomDir();
  }
  return path.length > MIN_WALK ? path : undefined;
}

// The cells of a straight walk that starts in the drawing and doesn't touch it
function straightWalk(fires: Set<number>, corner: Pos, height: number, width: number, rng: Rng): Pos[] | undefined {
  const dir = { row: rng.int(3) - 1, col: rng.int(3) - 1 };
  const path = [add(corner, { row: rng.int(height), col: rng.int(width) })];
  const length = MIN_WALK + rng.int(MAX_WALK - MIN_WALK + 1);
  while (path.length <= length) path.push(add(path.at(-1)!, dir));
  return path.some((pos) => fires.has(cellOf(pos))) ? undefined : path;
}

// The foes that draw the fires while the hero goes along the path, or undefined if it doesn't find them
function findFoes(path: Pos[], fires: number[], besiegers: number, rng: Rng): number[] | undefined {
  const last = path.length - 1;
  const steps = fires.map((cell) => {
    const { row, col } = posOf(cell);
    return path.flatMap((hero, t) => (t > 0 && (hero.row === row || hero.col === col) ? [t] : []));
  });
  if (steps.some((list) => list.length === 0)) return undefined;

  // Where a foe that starts in each cell is after each step, if it doesn't crash
  const ways: Pos[][] = Array.from({ length: ROWS * COLS }, (_, cell) => {
    const way = [posOf(cell)];
    for (let t = 1; t <= last; t++) way.push(step(way[t - 1]!, path[t]!));
    return way;
  });

  // The step of each fire, or undefined if the hero dies, the foes make another fire, some die on a fire
  // before the end of the walk or some are left at the end
  const plan = new Map<number, number>(); // fire -> its step
  function play(foes: number[]): Map<number, number> | undefined {
    let alive = foes.map(posOf);
    const made = new Map<number, number>();
    for (let t = 1; t <= last + (besiegers > 0 ? TURNS_WAITING : 0) && alive.length > 0; t++) {
      const hero = path[Math.min(t, last)]!;
      if (made.has(cellOf(hero)) || alive.some((foe) => cellOf(foe) === cellOf(hero))) return undefined;
      const arrived = new Map<number, Pos[]>();
      for (const foe of alive) {
        const to = step(foe, hero);
        const cell = cellOf(to);
        if (cell === cellOf(hero)) return undefined;
        if (made.has(cell) && t <= last) return undefined; // the besiegers don't get there before the drawing is done
        if (!made.has(cell)) arrived.set(cell, [...(arrived.get(cell) ?? []), to]);
      }
      alive = [];
      for (const [cell, there] of arrived) {
        if (there.length === 1) alive.push(there[0]!);
        else if (plan.get(cell) === t) made.set(cell, t);
        else return undefined;
      }
    }
    return alive.length === 0 ? made : undefined;
  }

  // The steps with fewer fires first, so that they are spread along the walk
  const load = new Array<number>(last + 1).fill(0);
  for (const i of shuffle([...fires.keys()], rng)) {
    const best = shuffle([...steps[i]!], rng).sort((a, b) => load[a]! - load[b]!)[0]!;
    load[best]!++;
    plan.set(fires[i]!, best);
  }

  const foes: number[] = [];
  let made = 0;
  for (const [fire, planned] of [...plan].sort((a, b) => a[1] - b[1])) {
    // At its step, or at another one if no pair of foes will do
    const others = steps[fires.indexOf(fire)]!.filter((t) => t !== planned);
    const pair = [planned, ...shuffle(others, rng)].reduce<number[] | undefined>((found, t) => found ?? findPair(fire, t), undefined);
    if (!pair) return undefined;
    foes.push(...pair);
    made++;
  }

  // Two foes that crash there at that step and change nothing else
  function findPair(fire: number, t: number): number[] | undefined {
    plan.set(fire, t);
    const starts = ways.flatMap((way, cell) => (cellOf(way[t]!) === fire && !foes.includes(cell) ? [cell] : []));
    const pairs = starts.flatMap((a) => starts.filter((b) => a < b && cellOf(ways[a]![t - 1]!) !== cellOf(ways[b]![t - 1]!)).map((b) => [a, b]));
    return shuffle(pairs, rng)
      .slice(0, PAIRS_TRIED)
      .find((pair) => {
        const result = play([...foes, ...pair]);
        return result?.get(fire) === t && result.size === made + 1;
      });
  }

  if (besiegers > 0) {
    const { row, col } = path[last]!;
    const isLate = (cell: number) => Math.max(Math.abs(posOf(cell).row - row), Math.abs(posOf(cell).col - col)) > last;
    let added = 0;
    for (const cell of shuffle([...ways.keys()].filter(isLate), rng)) {
      if (added === besiegers) break;
      if (foes.includes(cell) || play([...foes, cell])?.size !== made) continue;
      foes.push(cell);
      added++;
    }
    if (added === 0) return undefined;
  }
  return foes;
}

type Composition = { puzzle: Puzzle; firesByStep: number[]; score: number };

function compose({ drawing, at, walk, minSteps = 1, besiegers = 0, away }: Figure, rng: Rng): Composition | undefined {
  const height = drawing.length;
  const width = drawing[0]!.length;
  const corner = at ?? { row: rng.int(ROWS - height + 1), col: rng.int(COLS - width + 1) };
  const fires = drawing.flatMap((line, row) => [...line].flatMap((char, col) => (char === '#' ? [cellOf(add(corner, { row, col }))] : [])));
  let path: Pos[] | undefined;
  if (walk) {
    path = [add(corner, walk.from)];
    for (const key of walk.moves) path.push(add(path.at(-1)!, KEYPAD[key]!));
  } else if (away) path = straightWalk(new Set(fires), corner, height, width, rng);
  else path = randomWalk(new Set(fires), corner, height, width, rng);
  if (!path?.every(isOnBoard)) return undefined;
  const foes = findFoes(path, fires, besiegers, rng);
  if (!foes) return undefined;

  const objects = [
    { kind: ObjectKind.HERO, pos: path[0]! },
    ...foes.map((cell) => ({ kind: ObjectKind.FOE, pos: posOf(cell) })),
  ];
  const puzzle: Puzzle = { ...newPuzzle(), objects };
  const moves = path.slice(1).map((to, i): Action => {
    const dir = { dr: (to.row - path[i]!.row) as Delta, dc: (to.col - path[i]!.col) as Delta };
    return { type: 'move', dir };
  });
  if (besiegers > 0) moves.push({ type: 'walk', dir: { dr: 0, dc: 0 } });

  // The engine has the last word. Without besiegers, the drawing may be done before the end of the walk
  const solution: Action[] = [];
  const firesByStep: number[] = [];
  let state = startPuzzle(puzzle);
  for (const action of moves) {
    if (state.status !== 'playing') break;
    const result = applyAction(state, action);
    state = result.state;
    solution.push(action);
    firesByStep.push(result.turns.flat().filter((event) => event.type === 'fireCreated').length);
  }
  if (solution.length < minSteps) return undefined;
  const hero = path[Math.min(solution.length, path.length - 1)]!;
  const isFar = (fire: Pos) => Math.max(Math.abs(fire.row - hero.row), Math.abs(fire.col - hero.col)) >= (away ?? 0);
  if (!fires.map(posOf).every(isFar)) return undefined;
  const drawn = state.objects.filter((obj) => obj.kind === ObjectKind.FIRE).map((obj) => cellOf(obj.pos));
  if (!verifySolution(puzzle, solution).ok || drawn.sort().join() !== [...fires].sort().join()) {
    throw new Error("The composition doesn't draw the figure");
  }

  // The best ones: something shows up at every step, the hero turns little and there are many besiegers
  const code = encodeActions(solution);
  const turns = [...code].filter((char, i) => i > 0 && char !== code[i - 1]).length;
  const empty = firesByStep.slice(0, besiegers > 0 ? -1 : undefined).filter((n) => n === 0).length;
  return { puzzle: { ...puzzle, solution }, firesByStep, score: empty * 3 + turns - (foes.length - 2 * fires.length) };
}

function option(args: string[], name: string, fallback: number): number {
  const i = args.indexOf(name);
  return i < 0 ? fallback : Number(args[i + 1]);
}

const args = process.argv.slice(2);
const figure = FIGURES[args[0] ?? ''];
if (!figure) {
  console.error(`No figure '${args[0] ?? ''}'. Figures: ${Object.keys(FIGURES).join(', ')}`);
  process.exit(1);
}
const rng = new Rng(option(args, '--seed', 1));
const wanted = option(args, '--tries', 40);
const MAX_ATTEMPTS = 20_000;
let best: Composition | undefined;
let found = 0;
for (let attempt = 0; attempt < MAX_ATTEMPTS && found < wanted; attempt++) {
  const composition = compose(figure, rng);
  if (!composition) continue;
  found++;
  if (!best || composition.score < best.score) best = composition;
}
if (!best) {
  console.error('No composition found: try another seed, or change the figure or its walk');
  process.exit(1);
}
const { puzzle, firesByStep } = best;
let state = startPuzzle(puzzle);
console.log(boardToText(state));
for (const action of puzzle.solution!) state = applyAction(state, action).state;
console.log(`\nsolution: ${encodeActions(puzzle.solution!)} (best of ${found}, fires by step: ${firesByStep.join(' ')})\n`);
console.log(boardToText(state));
const link = await encodePuzzle({ ...puzzle, title: args[0]!, author: 'Composer' });
console.log(`\nhttps://gusescanda.github.io/ch3/#p=${link}`);
