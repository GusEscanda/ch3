import { describe, expect, it } from 'vitest';
import { Priority, Settings, Tool, TOOL_INFINITE } from './constants';

// Toolchain smoke test; real engine tests come with the engine.
describe('constants', () => {
  it('keeps the collision priority order', () => {
    expect(Priority.LOWER).toBeLessThan(Priority.HERO);
    expect(Priority.HERO).toBeLessThan(Priority.FOE);
    expect(Priority.FOE).toBeLessThan(Priority.FIRE);
    expect(Priority.FIRE).toBeLessThan(Priority.DEAD_HERO);
  });

  it('starts free mode with infinite teleports', () => {
    expect(Settings.INIT_TOOL_STOCK[Tool.TELEPORT]).toBe(TOOL_INFINITE);
  });
});
