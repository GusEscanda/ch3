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
  [ObjectKind.HERO]: img('character.svg'),
  [ObjectKind.DEAD_HERO]: img('character-red.svg'),
  [ObjectKind.FOE]: img('omega.svg'),
  [ObjectKind.FIRE]: img('fire.svg'),
};

export function imageOf(obj: BoardObject): string {
  return obj.kind === ObjectKind.TOOL ? TOOL_IMAGES[obj.tool] : KIND_IMAGES[obj.kind];
}

export const DEAD_HERO_IMAGE = KIND_IMAGES[ObjectKind.DEAD_HERO];
export const SOUND_ON_IMAGE = img('audio.svg');
export const SOUND_OFF_IMAGE = img('audio-off.svg');
