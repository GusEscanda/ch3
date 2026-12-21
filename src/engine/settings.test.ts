import { describe, expect, it } from 'vitest';
import { Settings } from './settings';
import { Tool } from './types';

describe('settings', () => {
  it('starts free mode with infinite teleports', () => {
    expect(Settings.INIT_TOOL_STOCK[Tool.TELEPORT]).toBe(Infinity);
  });
});
