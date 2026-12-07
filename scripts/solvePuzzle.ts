// Searches for the shortest solution of a preset by brute force: every action at each step, one more step at a time
// (iterative deepening), skipping states already seen. A development tool: it's not part of the game.
// Usage: npm run solve -- "<preset title>" [max steps]
//        npm run solve -- "<preset title>" --show    shows the preset's solution, step by step
import { Tool } from '../src/engine/constants';
import { applyAction } from '../src/engine/game';
import { PRESETS } from '../src/engine/presets';
import { startPuzzle, verifySolution, type Puzzle } from '../src/engine/puzzle';
import { encodeActions } from '../src/engine/puzzleCodec';
import { boardToText } from '../src/engine/textBoard';
import { GameStatus, ObjectKind, type Action, type Delta, type GameState } from '../src/engine/types';

const DIRECTIONS = [-1, 0, 1].flatMap((dr) => [-1, 0, 1].map((dc) => ({ dr: dr as Delta, dc: dc as Delta })));

// Every action worth trying. A guided teleport never goes next to a foe (it would step onto the hero) nor onto
// a foe or a fire (the hero would die).
function candidateActions(state: GameState): Action[] {
  const actions: Action[] = [];
  for (const tool of [Tool.SMALL_BOMB, Tool.BIG_BOMB] as const) {
    if ((state.toolStock[tool] ?? 0) > 0) actions.push({ type: 'useTool', tool });
  }
  for (const dir of DIRECTIONS) actions.push({ type: 'move', dir }, { type: 'walk', dir });
  if ((state.toolStock[Tool.GUIDED_TELEPORT] ?? 0) > 0) {
    const blocked = new Set<string>();
    for (const obj of state.objects) {
      if (obj.kind === ObjectKind.FIRE || obj.kind === ObjectKind.HERO) blocked.add(`${obj.pos.row},${obj.pos.col}`);
      if (obj.kind !== ObjectKind.FOE) continue;
      for (const { dr, dc } of DIRECTIONS) blocked.add(`${obj.pos.row + dr},${obj.pos.col + dc}`);
    }
    for (let row = 0; row < state.rows; row++) {
      for (let col = 0; col < state.cols; col++) {
        if (!blocked.has(`${row},${col}`)) actions.push({ type: 'useTool', tool: Tool.GUIDED_TELEPORT, target: { row, col } });
      }
    }
  }
  return actions;
}

// Two states with the same objects in the same cells and the same stock play the same from there on
function keyOf(state: GameState): string {
  const cells = state.objects.map((obj) => `${obj.kind === ObjectKind.TOOL ? obj.tool : obj.kind}${obj.pos.row},${obj.pos.col}`);
  return `${cells.sort().join(' ')}|${JSON.stringify(state.toolStock)}`;
}

let nodes = 0;
let visited = new Map<string, number>(); // state -> steps left when it was searched

function search(state: GameState, stepsLeft: number): Action[] | undefined {
  for (const action of candidateActions(state)) {
    nodes++;
    const { state: next, turns } = applyAction(state, action);
    if (turns.length === 0 || next.status === GameStatus.LOST) continue;
    if (next.status === GameStatus.CLEARED) return [action];
    if (stepsLeft === 1) continue;
    const key = keyOf(next);
    if ((visited.get(key) ?? 0) >= stepsLeft - 1) continue;
    visited.set(key, stepsLeft - 1);
    const rest = search(next, stepsLeft - 1);
    if (rest) return [action, ...rest];
  }
  return undefined;
}

function solve(puzzle: Puzzle, max: number): void {
  const known = puzzle.solution?.length;
  console.log(`${puzzle.title}: searching up to ${max} steps${known ? ` (known: ${known})` : ''}`);
  const start = startPuzzle(puzzle);
  const begin = performance.now();
  for (let steps = 1; steps <= max; steps++) {
    visited = new Map();
    const solution = search(start, steps);
    const seconds = ((performance.now() - begin) / 1000).toFixed(1);
    console.log(`  ${steps} steps: ${solution ? 'found' : 'none'} (${nodes} actions tried, ${seconds} s)`);
    if (solution) {
      const verification = verifySolution(puzzle, solution);
      if (!verification.ok) throw new Error(`The solution found doesn't verify: ${verification.reason}`);
      console.log(`  solution: ${encodeActions(solution)}`);
      return;
    }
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

const args = process.argv.slice(2);
const puzzle = PRESETS.find((p) => p.title === args[0]);
if (!puzzle) {
  console.error(`No preset '${args[0] ?? ''}'. Presets: ${PRESETS.map((p) => p.title).join(', ')}`);
  process.exit(1);
}
if (args.includes('--show')) show(puzzle);
else solve(puzzle, Number(args[1] ?? 8));
