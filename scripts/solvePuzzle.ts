// Searches for the shortest solution of a preset (see solver.ts). A development tool: it's not part of the game.
// Usage: npm run solve -- "<preset title>" [max steps]
//        npm run solve -- "<preset title>" --show    shows the preset's solution, step by step
// Instead of a preset title, a puzzle link (or the code after #p=): --show then shows the author's solution.
import { Tool } from '../src/engine/constants';
import { applyAction } from '../src/engine/game';
import { PRESETS } from '../src/engine/presets';
import { startPuzzle, verifySolution, type Puzzle } from '../src/engine/puzzle';
import { decodePuzzle, encodeActions } from '../src/engine/puzzleCodec';
import { boardToText } from '../src/engine/textBoard';
import { ObjectKind, type Action } from '../src/engine/types';
import { shortestSolution } from '../src/engine/search';

function solve(puzzle: Puzzle, max: number): void {
  const known = puzzle.solution?.length;
  console.log(`${puzzle.title}: searching up to ${max} steps${known ? ` (known: ${known})` : ''}`);
  const begin = performance.now();
  const { solution } = shortestSolution(startPuzzle(puzzle), max, {
    onDepth: (steps, found, nodes) => {
      const seconds = ((performance.now() - begin) / 1000).toFixed(1);
      console.log(`  ${steps} steps: ${found ? 'found' : 'none'} (${nodes} actions tried, ${seconds} s)`);
    },
  });
  if (solution) {
    const verification = verifySolution(puzzle, solution);
    if (!verification.ok) throw new Error(`The solution found doesn't verify: ${verification.reason}`);
    console.log(`  solution: ${encodeActions(solution)}`);
  }
}

// The board before the first action and after each one (H hero, F foe, # fire, X dead hero, v b g tools)
function show(puzzle: Puzzle): void {
  if (!puzzle.solution) throw new Error(`${puzzle.title} has no solution yet`);
  let state = startPuzzle(puzzle);
  console.log(`${puzzle.title}: ${encodeActions(puzzle.solution)} (${puzzle.solution.length} steps)\n`);
  console.log(withRuler(boardToText(state)));
  for (const [i, action] of puzzle.solution.entries()) {
    state = applyAction(state, action).state;
    const foes = state.objects.filter((obj) => obj.kind === ObjectKind.FOE).length;
    console.log(`\n${i + 1}. ${describe(action)}  (foes left: ${foes})`);
    console.log(withRuler(boardToText(state)));
  }
}

const ARROWS = ['↖', '↑', '↗', '←', '·', '→', '↙', '↓', '↘']; // index: (dr + 1) * 3 + (dc + 1)

function describe(action: Action): string {
  switch (action.type) {
    case 'move':
    case 'walk': {
      const { dr, dc } = action.dir;
      if (dr === 0 && dc === 0) return action.type === 'move' ? 'stay' : 'wait (walk without moving)';
      return `${action.type} ${ARROWS[(dr + 1) * 3 + (dc + 1)]}`;
    }
    case 'useTool':
      if (action.tool === Tool.GUIDED_TELEPORT) return `guided teleport to row ${action.target.row}, col ${action.target.col}`;
      return action.tool === Tool.SMALL_BOMB ? 'small bomb' : 'big bomb';
  }
}

// Row numbers on the left and the last digit of the column number on top, to find the teleport targets
function withRuler(board: string): string {
  const lines = board.split('\n');
  const ruler = '   ' + [...lines[0]!].map((_, col) => col % 10).join('');
  return [ruler, ...lines.map((line, row) => `${String(row).padStart(2)} ${line}`)].join('\n');
}

// A preset by its title, or a puzzle link (or just its code)
async function findPuzzle(name: string): Promise<Puzzle | undefined> {
  const preset = PRESETS.find((p) => p.title === name);
  if (preset) return preset;
  const code = name.includes('#p=') ? name.slice(name.indexOf('#p=') + 3) : name;
  return /^\d+\./.test(code) ? decodePuzzle(code) : undefined;
}

const args = process.argv.slice(2);
const puzzle = await findPuzzle(args[0] ?? '');
if (!puzzle) {
  console.error(`No preset '${args[0] ?? ''}'. Presets: ${PRESETS.map((p) => p.title).join(', ')}`);
  console.error('Or a puzzle link, between quotes');
  process.exit(1);
}
if (args.includes('--show')) show(puzzle);
else solve(puzzle, Number(args[1] ?? 8));
