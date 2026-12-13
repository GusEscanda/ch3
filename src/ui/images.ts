// Image of each board object and tool (files in public/assets/img)
import { Tool } from '../engine/constants';
import { ObjectKind, type BoardObject } from '../engine/types';

const img = (file: string) => `${import.meta.env.BASE_URL}assets/img/${file}`;

export const TOOL_IMAGES: Record<Tool, string> = {
  [Tool.TELEPORT]: img('teleport-button.svg'),
  [Tool.SAFE_TELEPORT]: img('safe-teleport.svg'),
  [Tool.GUIDED_TELEPORT]: img('guided-teleport.svg'),
  [Tool.SMALL_BOMB]: img('small-bomb.svg'),
  [Tool.BIG_BOMB]: img('big-bomb.svg'),
};

const KIND_IMAGES: Record<Exclude<ObjectKind, typeof ObjectKind.TOOL>, string> = {
  [ObjectKind.HERO]: img('hero.svg'),
  [ObjectKind.DEAD_HERO]: img('hero-dead.svg'),
  [ObjectKind.FOE]: img('omega.svg'),
  [ObjectKind.FIRE]: img('fire.svg'),
};

export function imageOf(obj: BoardObject): string {
  return obj.kind === ObjectKind.TOOL ? TOOL_IMAGES[obj.tool] : KIND_IMAGES[obj.kind];
}

export const HERO_IMAGE = KIND_IMAGES[ObjectKind.HERO];
export const HERO_MOVING_IMAGE = img('hero-moving.svg'); // while the hero moves or teleports
export const DEAD_HERO_IMAGE = KIND_IMAGES[ObjectKind.DEAD_HERO];
export const FIRE_IMAGE = KIND_IMAGES[ObjectKind.FIRE]; // also the flames of a bomb
export const GUIDED_TARGET_IMAGE = TOOL_IMAGES[Tool.GUIDED_TELEPORT]; // the aim of the guided teleport
export const SOUND_ON_IMAGE = img('audio.svg');
export const SOUND_OFF_IMAGE = img('audio-off.svg');
