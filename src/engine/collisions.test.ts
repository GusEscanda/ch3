import { describe, expect, it } from 'vitest';
import { Collision, collide } from './collisions';
import { ObjectKind } from './types';

describe('collide', () => {
  it.each([
    [undefined, ObjectKind.HERO, Collision.OCCUPY],
    [undefined, ObjectKind.FOE, Collision.OCCUPY],
    [ObjectKind.FOE, ObjectKind.HERO, Collision.KILL_HERO],
    [ObjectKind.FOE, ObjectKind.FOE, Collision.FOES_TO_FIRE],
    [ObjectKind.FIRE, ObjectKind.HERO, Collision.KILL_HERO],
    [ObjectKind.FIRE, ObjectKind.FOE, Collision.ARRIVING_DIES],
    [ObjectKind.TOOL, ObjectKind.HERO, Collision.PICK_TOOL],
    [ObjectKind.TOOL, ObjectKind.FOE, Collision.DESTROY_TOOL],
    [ObjectKind.HERO, ObjectKind.FOE, Collision.KILL_HERO],
    [ObjectKind.DEAD_HERO, ObjectKind.FOE, Collision.ARRIVING_DIES],
  ] as const)('%s + arriving %s -> %s', (occupant, arriving, expected) => {
    expect(collide(occupant, arriving)).toBe(expected);
  });

  it('rejects collisions that cannot happen', () => {
    expect(() => collide(ObjectKind.DEAD_HERO, ObjectKind.HERO)).toThrow();
    expect(() => collide(ObjectKind.HERO, ObjectKind.HERO)).toThrow();
  });
});
