// Collision rules: what happens when a moving object arrives at an occupied cell.
// See docs/reglas-del-juego.md, section 3.
import { ObjectKind, type MovingKind } from './types';

export const Collision = {
  OCCUPY: 'occupy', // the cell is empty: the arriving object takes it
  PICK_TOOL: 'pickTool', // the hero takes the tool (adds it to the stock) and the cell
  DESTROY_TOOL: 'destroyTool', // the foe destroys the tool and takes the cell
  KILL_HERO: 'killHero', // the hero dies: the dead hero is left in the cell, whatever else was there disappears
  FOES_TO_FIRE: 'foesToFire', // both foes die and a fire is left in the cell
  ARRIVING_DIES: 'arrivingDies', // the arriving foe dies, the occupant stays
} as const;
export type Collision = (typeof Collision)[keyof typeof Collision];

// occupant -> arriving -> result. A missing entry is a collision that can't happen.
const COLLISIONS: Record<ObjectKind, Partial<Record<MovingKind, Collision>>> = {
  [ObjectKind.HERO]: { [ObjectKind.FOE]: Collision.KILL_HERO },
  [ObjectKind.FOE]: { [ObjectKind.HERO]: Collision.KILL_HERO, [ObjectKind.FOE]: Collision.FOES_TO_FIRE },
  [ObjectKind.FIRE]: { [ObjectKind.HERO]: Collision.KILL_HERO, [ObjectKind.FOE]: Collision.ARRIVING_DIES },
  [ObjectKind.DEAD_HERO]: { [ObjectKind.FOE]: Collision.ARRIVING_DIES },
  [ObjectKind.TOOL]: { [ObjectKind.HERO]: Collision.PICK_TOOL, [ObjectKind.FOE]: Collision.DESTROY_TOOL },
};

export function collide(occupant: ObjectKind | undefined, arriving: MovingKind): Collision {
  if (occupant === undefined) return Collision.OCCUPY;
  const result = COLLISIONS[occupant][arriving];
  if (result === undefined) throw new Error(`Impossible collision: ${arriving} arriving at ${occupant}`);
  return result;
}
