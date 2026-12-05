import { describe, expect, it } from 'vitest';
import { Settings, Tool } from './constants';

describe('constants', () => {
  it('starts free mode with infinite teleports', () => {
    expect(Settings.INIT_TOOL_STOCK[Tool.TELEPORT]).toBe(Infinity);
  });
});
