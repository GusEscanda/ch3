// Plain text representation of a board, for tests and debugging. One char per cell, one line per row:
//   .  empty         H  hero        F  foe        #  fire        X  dead hero
//   v  small bomb    b  big bomb    t  teleport   s  safe teleport   g  guided teleport
import { Tool } from './constants';
import { ObjectKind, type BoardObject, type GameState, type ObjectSpec } from './types';

const KIND_CHARS: Record<Exclude<ObjectKind, typeof ObjectKind.TOOL>, string> = {
  [ObjectKind.HERO]: 'H',
  [ObjectKind.FOE]: 'F',
  [ObjectKind.FIRE]: '#',
  [ObjectKind.DEAD_HERO]: 'X',
};

const TOOL_CHARS: Record<Tool, string> = {
  [Tool.SMALL_BOMB]: 'v',
  [Tool.BIG_BOMB]: 'b',
  [Tool.TELEPORT]: 't',
  [Tool.SAFE_TELEPORT]: 's',
  [Tool.GUIDED_TELEPORT]: 'g',
};

const EMPTY_CHAR = '.';

function charOf(obj: ObjectSpec): string {
  return obj.kind === ObjectKind.TOOL ? TOOL_CHARS[obj.tool] : KIND_CHARS[obj.kind];
}

// Blank lines and surrounding spaces are ignored, so the board can be written as an indented template literal
export function parseBoard(text: string): { rows: number; cols: number; objects: ObjectSpec[] } {
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
  const cols = lines[0]?.length ?? 0;
  const objects: ObjectSpec[] = [];
  lines.forEach((line, row) => {
    if (line.length !== cols) throw new Error(`Row ${row} has ${line.length} cells, expected ${cols}`);
    [...line].forEach((char, col) => {
      if (char === EMPTY_CHAR) return;
      const pos = { row, col };
      const kind = Object.entries(KIND_CHARS).find(([, c]) => c === char)?.[0];
      const tool = Object.entries(TOOL_CHARS).find(([, c]) => c === char)?.[0];
      if (kind !== undefined) objects.push({ kind: kind as Exclude<ObjectKind, typeof ObjectKind.TOOL>, pos });
      else if (tool !== undefined) objects.push({ kind: ObjectKind.TOOL, tool: tool as Tool, pos });
      else throw new Error(`Unknown board char '${char}' at ${row},${col}`);
    });
  });
  return { rows: lines.length, cols, objects };
}

export function boardToText(state: Pick<GameState, 'rows' | 'cols'> & { objects: BoardObject[] }): string {
  const cells = Array.from({ length: state.rows }, () => Array<string>(state.cols).fill(EMPTY_CHAR));
  for (const obj of state.objects) cells[obj.pos.row]![obj.pos.col] = charOf(obj);
  return cells.map((row) => row.join('')).join('\n');
}
