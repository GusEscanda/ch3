// A level of free mode as a short code, to play it again or send it to someone (in a link: #l=<code>).
// See docs/reglas-del-juego.md, section 6, "Código de nivel".
// Like 7-2bq8x1-3120: the level, the seed it was made from (in base 36, as an unsigned number) and its stock at the
// start, one digit per tool of STOCK_TOOLS (the stock is at most MAX_TOOL_STOCK, 5). The common teleport isn't in it:
// in free mode it's always infinite. startLevel (freeMode.ts) makes the level again.
import { Settings, Tool, type ToolStock } from './constants';
import type { LevelStart } from './types';

// In the order of the digits of the stock. Changing it would change every code: only add at the end.
const STOCK_TOOLS = [Tool.SMALL_BOMB, Tool.BIG_BOMB, Tool.SAFE_TELEPORT, Tool.GUIDED_TELEPORT] as const;

// Level from 1 to 9999 (only so that a code can't be absurd: no one gets that far), a 32-bit seed, one digit per tool
const CODE = new RegExp(`^([1-9]\\d{0,3})-([0-9a-z]{1,7})-(\\d{${STOCK_TOOLS.length}})$`);

export function encodeLevel({ level, seed, toolStock }: LevelStart): string {
  const stock = STOCK_TOOLS.map((tool) => toolStock[tool] ?? 0).join('');
  return `${level}-${(seed >>> 0).toString(36)}-${stock}`;
}

// The level of the code. Throws if it isn't a valid code.
export function decodeLevel(code: string): LevelStart {
  const match = CODE.exec(code.trim().toLowerCase());
  if (!match) throw new Error(`Invalid level code: ${code}`);
  const [, level, seed, stock] = match;
  const seedValue = parseInt(seed!, 36);
  if (seedValue >= 2 ** 32) throw new Error(`Invalid seed in the level code: ${code}`);
  const counts = [...stock!].map(Number);
  if (counts.some((count) => count > Settings.MAX_TOOL_STOCK)) {
    throw new Error(`Invalid stock in the level code: ${code}`);
  }
  const toolStock: ToolStock = { [Tool.TELEPORT]: Infinity };
  STOCK_TOOLS.forEach((tool, i) => (toolStock[tool] = counts[i]!));
  return { level: Number(level), seed: seedValue | 0, toolStock };
}
