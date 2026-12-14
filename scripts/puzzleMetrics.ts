// Candidate metrics of how interesting a puzzle is, side by side for the rated puzzles (ratedPuzzles.ts), to see
// which ones tell the good puzzles apart. A development tool: it's not part of the game.
// Usage: npm run metrics -- [--slack N] [--depth N] [--horizon N] [--seed S]
//   --slack: a play counts as good if the puzzle can still be solved within the optimal steps + slack (default 4)
//   --depth: dead ends are measured among the states 1 to depth steps away from the start (default 3)
//   --horizon: a bad play is a late trap if the hero can still play this many steps without dying (default 3)
//   --look:  the short-sighted player plays looking 1 to this many steps ahead (default 3; 0 = not at all)
//   --runs:  games it plays for each lookahead (default 100)
//   --calm:  the player doesn't go for kills, it only avoids dying
//   --difficulty: the puzzles rated by difficulty (DIFFICULTY_RATED) instead of RATED_PUZZLES
//   --unrated F:S1,S2...: instead of rated puzzles, the random ones of F foes and no tools with these seeds
//            (rating 0; their shortest solution must have at most 14 steps)
//   --seed:  only the rated puzzle with this seed, with the details of every step
import { startPuzzle } from '../src/engine/puzzle';
import { encodeActions } from '../src/engine/puzzleCodec';
import { applyAction } from '../src/engine/game';
import { ObjectKind, type GameState } from '../src/engine/types';
import { randomPuzzle } from '../src/engine/randomBoard';
import { ShortSightedPlayer } from './player';
import { DIFFICULTY_RATED, RATED_PUZZLES, type RatedPuzzle } from './ratedPuzzles';
import { countSolutions, shortestSolution, stateKey } from '../src/engine/search';
import { fewestTurns, safeChildren, sparedFoes, Solvability, Survival } from './solver';

type Metrics = {
  steps: number;
  optimalSolutions: number;
  decisions: number; // the solution's steps, counting a run of the same action as one
  goodBySteps: string[]; // along the solution: good plays / safe plays, at each step
  bits: number; // sum of log2(safe / good) along the solution: how much a player must guess right
  forced: number; // steps along the solution where only one play is good
  deadEnds: number[]; // for each depth: share of the states that can't be solved any more
  obviousGood: string; // the plays that kill the most foes at the first step: how many of them are good
  lateBySteps: string[]; // along the solution: late traps / bad plays, at each step
  lateTraps: number; // bad plays along the solution after which the hero can still play `horizon` steps
  lateSteps: number; // steps along the solution with some late trap
  spared: string; // foes spared to use later (see sparedFoes): with the optimal steps, and with the slack
  turns: number; // the fewest changes of direction among the optimal solutions
  player: number[]; // for each lookahead (1, 2...): share of games the short-sighted player solves within the limit
  seconds: number;
};

function foesLeft(state: GameState): number {
  return state.objects.filter((obj) => obj.kind === ObjectKind.FOE).length;
}

function measure(rated: RatedPuzzle, slack: number, depth: number, horizon: number, look: number, runs: number, calm: boolean): Metrics {
  const begin = performance.now();
  const start = startPuzzle(randomPuzzle(rated.board, rated.seed));
  const { solution } = shortestSolution(start, rated.steps + 2);
  if (!solution) throw new Error(`Random ${rated.seed}: no solution of at most ${rated.steps + 2} steps`);
  const steps = solution.length;
  if (rated.rating > 0 && steps !== rated.steps) console.warn(`Random ${rated.seed}: ${steps} steps, rated as ${rated.steps}`);
  const limit = steps + slack; // the most steps a solution may take for a play to count as good
  const oracle = new Solvability();
  const survival = new Survival();

  const optimalSolutions = countSolutions(start, steps, Infinity, 99_999).total;
  const code = encodeActions(solution);
  const decisions = [...code].filter((char, i) => char !== code[i - 1]).length;

  // Along the solution: at each step, how many of the safe plays still lead to a solution
  const goodBySteps: string[] = [];
  let bits = 0;
  let forced = 0;
  const lateBySteps: string[] = [];
  let lateTraps = 0;
  let lateSteps = 0;
  let state = start;
  for (const [i, action] of solution.entries()) {
    const children = [...safeChildren(state).values()];
    const bad = children.filter((child) => !oracle.solvable(child, limit - i - 1));
    const good = children.length - bad.length;
    goodBySteps.push(`${good}/${children.length}`);
    // A late trap: a bad play that doesn't look bad, because the hero can go on playing for a while
    const late = bad.filter((child) => survival.steps(child, horizon) === horizon).length;
    lateBySteps.push(`${late}/${bad.length}`);
    lateTraps += late;
    if (late > 0) lateSteps++;
    bits += Math.log2(children.length / good);
    if (good === 1) forced++;
    state = applyAction(state, action).state;
  }

  // Dead ends: the states 1 to depth steps away (the hero alive, foes left) from which there's no solution any more
  const deadEnds: number[] = [];
  let level = new Map([[stateKey(start), start]]);
  for (let d = 1; d <= depth; d++) {
    const next = new Map<string, GameState>();
    for (const parent of level.values()) {
      for (const [key, child] of safeChildren(parent)) if (foesLeft(child) > 0) next.set(key, child);
    }
    const dead = [...next.values()].filter((child) => !oracle.solvable(child, limit - d)).length;
    deadEnds.push(next.size === 0 ? 0 : dead / next.size);
    level = next;
  }

  // The obvious first play: the one that kills the most foes
  const first = [...safeChildren(start).values()];
  const fewest = Math.min(...first.map(foesLeft));
  const obvious = first.filter((child) => foesLeft(child) === fewest);
  const obviousGood = `${obvious.filter((child) => oracle.solvable(child, limit - 1)).length}/${obvious.length}`;

  const player = Array.from({ length: look }, (_, i) => {
    const shortSighted = new ShortSightedPlayer(i + 1, !calm);
    let solved = 0;
    for (let run = 1; run <= runs; run++) if (shortSighted.play(start, limit, run) !== undefined) solved++;
    return solved / runs;
  });

  const turns = fewestTurns(start, steps);
  const strict = sparedFoes(start, solution, steps);
  const loose = sparedFoes(start, solution, limit);
  const spared = `${strict.foes}/${strict.steps} ${loose.foes}/${loose.steps}`;

  return { spared, turns, steps, optimalSolutions, decisions, goodBySteps, bits, forced, deadEnds, obviousGood, lateBySteps, lateTraps, lateSteps, player, seconds: (performance.now() - begin) / 1000 };
}

function option(args: string[], name: string, fallback: number): number {
  const i = args.indexOf(name);
  return i < 0 ? fallback : Number(args[i + 1]);
}

const args = process.argv.slice(2);
const slack = option(args, '--slack', 4);
const depth = option(args, '--depth', 3);
const horizon = option(args, '--horizon', 3);
const look = option(args, '--look', 3);
const runs = option(args, '--runs', 100);
const calm = args.includes('--calm');
const seed = option(args, '--seed', NaN);
const unrated = args[args.indexOf('--unrated') + 1];
const rated: RatedPuzzle[] = args.includes('--unrated')
  ? unrated!.split(':')[1]!.split(',').map((s) => ({
      seed: Number(s),
      board: { foes: Number(unrated!.split(':')[0]), fires: 0, stock: [0, 0, 0], floor: [0, 0, 0] },
      steps: 12,
      rating: 0,
      note: '',
    }))
  : args.includes('--difficulty')
    ? DIFFICULTY_RATED
    : RATED_PUZZLES;
const puzzles = rated.filter((rated) => Number.isNaN(seed) || rated.seed === seed).sort((a, b) => b.rating - a.rating);

console.log(`slack ${slack}, dead ends up to ${depth} steps away, late traps with ${horizon} steps alive\n`);
const header = ['rating', 'seed', 'foes', 'steps', 'optimal', 'decisions', 'bits', 'forced', ...Array.from({ length: depth }, (_, d) => `dead${d + 1}`), 'obvious', 'late', 'lateSteps', 'turns', 'spared', ...Array.from({ length: look }, (_, i) => `look${i + 1}`), 'time'];
console.log(header.join('\t'));
const table: { rating: number; values: Record<string, number> }[] = [];
for (const rated of puzzles) {
  const m = measure(rated, slack, depth, horizon, look, runs, calm);
  const [good, total] = m.obviousGood.split('/').map(Number) as [number, number];
  table.push({
    rating: rated.rating,
    values: {
      steps: m.steps,
      optimal: m.optimalSolutions,
      decisions: m.decisions,
      'decisions/steps': m.decisions / m.steps,
      bits: m.bits,
      forced: m.forced,
      ...Object.fromEntries(m.deadEnds.map((share, d) => [`dead${d + 1}`, share])),
      obvious: good / total,
      late: m.lateTraps,
      lateSteps: m.lateSteps,
      turns: m.turns,
      'turns/steps': m.turns / (m.steps - 1),
      spared: Number(m.spared.split('/')[0]),
      ...Object.fromEntries(m.player.map((share, i) => [`look${i + 1}`, share])),
    },
  });
  const row = [
    rated.rating,
    rated.seed,
    rated.board.foes + (rated.board.stock.some((n) => n > 0) ? '+V' : ''),
    m.steps,
    m.optimalSolutions > 99_999 ? '>99999' : m.optimalSolutions,
    m.decisions,
    m.bits.toFixed(1),
    m.forced,
    ...m.deadEnds.map((share) => `${Math.round(share * 100)}%`),
    m.obviousGood,
    m.lateTraps,
    m.lateSteps,
    m.turns,
    m.spared,
    ...m.player.map((share) => `${Math.round(share * 100)}%`),
    `${m.seconds.toFixed(0)} s`,
  ];
  console.log(row.join('\t'));
  if (!Number.isNaN(seed) || args.includes('--steps')) {
    console.log(`  good/safe by step: ${m.goodBySteps.join(' ')}`);
    console.log(`  late traps/bad by step: ${m.lateBySteps.join(' ')}`);
  }
}

// Spearman's rank correlation of each metric with the rating, strongest first: +1 = the higher the metric, the
// higher the rating; -1 = the other way round; near 0 = it doesn't tell them apart
if (table.length > 2) {
  console.log('\nRank correlation with the rating:');
  const ratings = ranks(table.map((row) => row.rating));
  const correlations = Object.keys(table[0]!.values).map((name) => {
    const values = ranks(table.map((row) => row.values[name]!));
    return { name, rho: pearson(values, ratings) };
  });
  correlations.sort((a, b) => Math.abs(b.rho) - Math.abs(a.rho));
  for (const { name, rho } of correlations) console.log(`  ${name.padEnd(16)}${Number.isNaN(rho) ? '  -' : rho.toFixed(2).padStart(5)}`);
}

// Ranks from 1, ties get the average of their ranks
function ranks(values: number[]): number[] {
  const order = values.map((value, i) => ({ value, i })).sort((a, b) => a.value - b.value);
  const result: number[] = [];
  for (let start = 0; start < order.length; ) {
    let end = start;
    while (end + 1 < order.length && order[end + 1]!.value === order[start]!.value) end++;
    for (let k = start; k <= end; k++) result[order[k]!.i] = (start + end) / 2 + 1;
    start = end + 1;
  }
  return result;
}

function pearson(xs: number[], ys: number[]): number {
  const mean = (v: number[]) => v.reduce((sum, x) => sum + x, 0) / v.length;
  const mx = mean(xs);
  const my = mean(ys);
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (const [i, x] of xs.entries()) {
    sxy += (x - mx) * (ys[i]! - my);
    sxx += (x - mx) ** 2;
    syy += (ys[i]! - my) ** 2;
  }
  return sxy / Math.sqrt(sxx * syy);
}
