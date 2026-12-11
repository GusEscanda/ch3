// Generates random puzzles: random boards, kept only if the solver says they are interesting. A development tool:
// it's not part of the game. Every candidate comes from its own seed, so the same seed and parameters give the
// same puzzle again (as long as this script doesn't change).
// Usage: npm run generate -- [options]   (npm run generate -- --help lists them)
import { Settings } from '../src/engine/constants';
import { setToolStock } from '../src/engine/editor';
import { PUZZLE_TOOLS, startPuzzle, verifySolution, type Puzzle } from '../src/engine/puzzle';
import { encodeActions, encodePuzzle } from '../src/engine/puzzleCodec';
import { boardToText } from '../src/engine/textBoard';
import { randomPuzzle, type BoardParams } from './randomBoard';
import { BudgetExceeded, countSolutions, lateTraps, shortestSolution } from './solver';

const SITE = 'https://gusescanda.github.io/ch3/';

type Params = BoardParams & {
  seed: number; // the first candidate's; the next ones use seed + 1, seed + 2...
  count: number; // puzzles wanted
  tries: number; // most candidates to try
  minSteps: number; // the shortest solution must have at least this many steps
  maxSolutions: number; // and at most this many different optimal solutions
  maxSteps: number; // a board with no solution of at most this many steps is discarded
  budget: number; // most actions each search may try; past it, the board is discarded
  maxLate: number; // most late traps along the solution (see lateTraps in solver.ts)
};

// For the late traps: a play is bad if the puzzle can't be solved any more within the optimal steps + LATE_SLACK,
// and a bad play is a late trap if the hero can still play LATE_HORIZON steps without dying
const LATE_SLACK = 4;
const LATE_HORIZON = 3;

const OPTIONS: Record<string, { key: keyof Params; help: string }> = {
  '--foes': { key: 'foes', help: 'number of foes' },
  '--fires': { key: 'fires', help: 'number of fires' },
  '--stock': { key: 'stock', help: 'tool stock: small bomb, big bomb, guided teleport (e.g. 1,0,1)' },
  '--floor': { key: 'floor', help: 'tools on the floor, same order' },
  '--seed': { key: 'seed', help: "first candidate's seed (default: random)" },
  '--count': { key: 'count', help: 'puzzles wanted' },
  '--tries': { key: 'tries', help: 'most candidates to try' },
  '--min-steps': { key: 'minSteps', help: 'least steps of the shortest solution' },
  '--max-solutions': { key: 'maxSolutions', help: 'most different optimal solutions' },
  '--max-steps': { key: 'maxSteps', help: 'longest solution searched' },
  '--budget': { key: 'budget', help: 'most actions tried by each search' },
  '--max-late': { key: 'maxLate', help: 'most late traps along the solution (default: no limit)' },
};

const DEFAULTS: Params = {
  foes: 10,
  fires: 0,
  stock: [0, 0, 0],
  floor: [0, 0, 0],
  seed: Math.floor(Math.random() * 1e9),
  count: 5,
  tries: 200,
  minSteps: 5,
  maxSolutions: 20,
  maxSteps: 12,
  budget: 2_000_000,
  maxLate: Infinity,
};

function parseArgs(args: string[]): Params {
  const params = { ...DEFAULTS };
  for (let i = 0; i < args.length; i += 2) {
    const option = OPTIONS[args[i]!];
    const value = args[i + 1];
    if (!option || value === undefined) {
      if (args[i] !== '--help') console.error(`Unknown option or missing value: ${args[i]}\n`);
      console.error('Options:');
      for (const [name, { key, help }] of Object.entries(OPTIONS)) {
        const fallback = key === 'seed' || key === 'maxLate' ? '' : ` (default: ${DEFAULTS[key]})`;
        console.error(`  ${name.padEnd(16)}${help}${fallback}`);
      }
      process.exit(1);
    }
    if (option.key === 'stock' || option.key === 'floor') {
      const counts = value.split(',').map(Number);
      if (counts.length !== PUZZLE_TOOLS.length || !counts.every((n) => Number.isInteger(n) && n >= 0)) {
        throw new Error(`${args[i]} takes ${PUZZLE_TOOLS.length} counts, like 1,0,1`);
      }
      params[option.key] = counts;
    } else {
      const n = Number(value);
      if (!Number.isInteger(n) || n < 0) throw new Error(`${args[i]} takes a whole number`);
      params[option.key] = n;
    }
  }
  return params;
}

type Rejection = 'no solution' | 'too short' | 'unneeded tool' | 'too many solutions' | 'too many late traps' | 'over budget';

type Candidate =
  | { ok: true; puzzle: Puzzle; solutions: number; widths: number[]; late: number[] }
  | { ok: false; reason: Rejection; detail?: string };

function evaluate(puzzle: Puzzle, params: Params): Candidate {
  const { budget: maxNodes } = params;
  try {
    const { solution } = shortestSolution(startPuzzle(puzzle), params.maxSteps, { maxNodes });
    if (!solution) return { ok: false, reason: 'no solution' };
    const steps = solution.length;
    if (steps < params.minSteps) return { ok: false, reason: 'too short', detail: `${steps} steps` };

    // Every tool in the stock must be needed: with one less, no solution as short
    for (const tool of PUZZLE_TOOLS) {
      if (puzzle.toolStock[tool] === 0) continue;
      const fewer = setToolStock(puzzle, tool, puzzle.toolStock[tool] - 1);
      if (shortestSolution(startPuzzle(fewer), steps, { maxNodes }).solution) {
        return { ok: false, reason: 'unneeded tool', detail: tool };
      }
    }

    const { total, widths } = countSolutions(startPuzzle(puzzle), steps, maxNodes, params.maxSolutions);
    if (total > params.maxSolutions) return { ok: false, reason: 'too many solutions' };
    const late = lateTraps(startPuzzle(puzzle), solution, steps + LATE_SLACK, LATE_HORIZON);
    const lateTotal = late.reduce((sum, n) => sum + n, 0);
    if (lateTotal > params.maxLate) return { ok: false, reason: 'too many late traps', detail: String(lateTotal) };
    const solved = { ...puzzle, solution };
    const verification = verifySolution(solved, solution);
    if (!verification.ok) throw new Error(`The solution found doesn't verify: ${verification.reason}`);
    return { ok: true, puzzle: solved, solutions: total, widths, late };
  } catch (error) {
    if (error instanceof BudgetExceeded) return { ok: false, reason: 'over budget' };
    throw error;
  }
}

// The options that give the same puzzle again
function recipe(params: Params, seed: number): string {
  const { foes, fires, stock, floor } = params;
  return `--foes ${foes} --fires ${fires} --stock ${stock.join(',')} --floor ${floor.join(',')} --seed ${seed}`;
}

// Row numbers on the left and the last digit of the column number on top, to find the teleport targets
function withRuler(board: string): string {
  const lines = board.split('\n');
  const ruler = '   ' + [...lines[0]!].map((_, col) => col % 10).join('');
  return [ruler, ...lines.map((line, row) => `${String(row).padStart(2)} ${line}`)].join('\n');
}

async function main(): Promise<void> {
  const params = parseArgs(process.argv.slice(2));
  for (const [i, tool] of PUZZLE_TOOLS.entries()) {
    if (params.stock[i]! > Settings.MAX_TOOL_STOCK) throw new Error(`The stock of ${tool} must be at most ${Settings.MAX_TOOL_STOCK}`);
  }
  console.log(`Generating ${params.count} puzzles: ${recipe(params, params.seed)}`);
  console.log(
    `  shortest solution between ${params.minSteps} and ${params.maxSteps} steps, at most ${params.maxSolutions} optimal solutions\n`,
  );

  const rejected = new Map<Rejection, number>();
  let found = 0;
  let tried = 0;
  const begin = performance.now();
  for (; tried < params.tries && found < params.count; tried++) {
    const seed = params.seed + tried;
    const start = performance.now();
    const candidate = evaluate(randomPuzzle(params, seed), params);
    const seconds = ((performance.now() - start) / 1000).toFixed(1);
    if (!candidate.ok) {
      rejected.set(candidate.reason, (rejected.get(candidate.reason) ?? 0) + 1);
      console.log(`  seed ${seed}: ${candidate.reason}${candidate.detail ? ` (${candidate.detail})` : ''}, ${seconds} s`);
      continue;
    }
    found++;
    const { puzzle, solutions, widths, late } = candidate;
    const steps = puzzle.solution!.length;
    console.log(`\n#${found}  seed ${seed}: ${steps} steps, ${solutions} optimal solutions, ${seconds} s`);
    console.log(`  states on optimal solutions, by step: ${widths.join(' · ')}`);
    console.log(`  late traps: ${late.reduce((sum, n) => sum + n, 0)} (by step: ${late.join(' · ')})`);
    console.log(`  solution: ${encodeActions(puzzle.solution!)}`);
    const { minSteps, maxSolutions, maxSteps, budget, maxLate } = params;
    const criteria =
      `--min-steps ${minSteps} --max-solutions ${maxSolutions} --max-steps ${maxSteps} --budget ${budget}` +
      (maxLate === Infinity ? '' : ` --max-late ${maxLate}`);
    console.log(`  again: npm run generate -- ${recipe(params, seed)} ${criteria} --tries 1`);
    console.log(withRuler(boardToText(startPuzzle(puzzle))));
    console.log(`${SITE}#p=${await encodePuzzle(puzzle)}\n`);
  }

  const seconds = ((performance.now() - begin) / 1000).toFixed(1);
  console.log(`\n${found} puzzles out of ${tried} candidates in ${seconds} s`);
  for (const [reason, n] of rejected) console.log(`  ${reason}: ${n}`);
}

void main();
