// How to play: a modal over the whole screen with the little that's needed to start playing, and what each tool does
// (with the picture of its button). The keys show only with a mouse (a desktop): see style.css.
import { Tool } from '../engine/constants';
import { TOOL_BUTTONS } from './hud';
import { TOOL_IMAGES } from './images';

const TOOL_TEXTS: Record<Tool, string> = {
  [Tool.TELEPORT]: 'Takes you to a random cell.',
  [Tool.SAFE_TELEPORT]: 'The same, with no foes next to you.',
  [Tool.GUIDED_TELEPORT]: 'You choose where.',
  [Tool.SMALL_BOMB]: 'Destroys everything around you.',
  [Tool.BIG_BOMB]: 'The same, and leaves fire.',
};

const CLOSE_ICON =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

export class HelpView {
  private readonly el: HTMLElement;

  constructor(el: HTMLElement) {
    this.el = el;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'help-title');
    el.innerHTML = `
      <div class="help">
        <header class="help-top">
          <h1 id="help-title">How to play</h1>
          <button type="button" class="icon-button" aria-label="Close" title="Close (Esc)">${CLOSE_ICON}</button>
        </header>
        <p>With every move you make, the foes take a step toward you. Make them crash into each other or into the
          fire. If they touch you, you lose.</p>
        <ul class="help-moves">
          <li><b>Swipe:</b> move</li>
          <li><b>Long swipe:</b> walk</li>
          <li><b>Tap:</b> wait</li>
          <li><b>Double tap:</b> keep waiting</li>
        </ul>
        <p class="keys-only">Keyboard: arrows, Shift to walk, Space to wait.</p>
        <h2>Tools</h2>
        <ul class="help-tools"></ul>
      </div>`;
    el.querySelector('button')!.addEventListener('click', () => this.hide());
    el.querySelector('.help-tools')!.append(
      ...TOOL_BUTTONS.map(({ tool, key, name }) => {
        const item = document.createElement('li');
        item.innerHTML = `<img src="${TOOL_IMAGES[tool]}" alt=""><div><b>${name} <kbd>${key}</kbd></b><span>${TOOL_TEXTS[tool]}</span></div>`;
        return item;
      }),
    );
  }

  get isOpen(): boolean {
    return !this.el.hidden;
  }

  show(): void {
    this.el.hidden = false;
    this.el.scrollTop = 0;
  }

  hide(): void {
    this.el.hidden = true;
  }
}
