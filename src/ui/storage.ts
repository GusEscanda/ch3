// What the game keeps in localStorage. It can be unavailable (private mode, blocked site data): the game works anyway.
import { emptyLibrary, parseLibrary, serializeLibrary, type Library } from '../engine/library';

const LIBRARY_KEY = 'chase.library';
const NAME_KEY = 'chase.name'; // the last name used, as an author or in the best scores
const SWIPE_LINE_KEY = 'chase.swipeLine'; // the option of the menu that shows the line of the swipe

export function loadLibrary(): Library {
  try {
    return parseLibrary(localStorage.getItem(LIBRARY_KEY));
  } catch {
    return emptyLibrary();
  }
}

export function saveLibrary(library: Library): void {
  try {
    localStorage.setItem(LIBRARY_KEY, serializeLibrary(library));
  } catch {
    // ignore
  }
}

export function loadName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveName(name: string): void {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    // ignore
  }
}

// The line of the swipe is opt-in: off unless it was turned on
export function loadSwipeLine(): boolean {
  try {
    return localStorage.getItem(SWIPE_LINE_KEY) === 'on';
  } catch {
    return false;
  }
}

export function saveSwipeLine(on: boolean): void {
  try {
    localStorage.setItem(SWIPE_LINE_KEY, on ? 'on' : 'off');
  } catch {
    // ignore
  }
}
