// How to play: a modal over the whole screen with the little that's needed to start playing, and what each tool does
// (with the picture of its button). The keys show only with a mouse (a desktop): see style.css.
// A <dialog> shown as modal: what's under it can't be clicked nor get the focus (Space would press a button of the
// game), and Esc closes it.
import { icon, ICONS, TOOL_BUTTONS } from './hud';
import { t } from './i18n';
import { TOOL_IMAGES } from './images';

export class HelpView {
  private readonly el: HTMLDialogElement;

  constructor(el: HTMLDialogElement) {
    this.el = el;
    el.setAttribute('aria-labelledby', 'help-title');
    el.tabIndex = -1; // it takes the focus itself, so that Space scrolls it (on the close button, it would close it)
    el.innerHTML = `
      <div class="help">
        <header class="help-top">
          <h1 id="help-title"></h1>
          <button type="button" class="icon-button">${icon(ICONS.close)}</button>
        </header>
        <p class="help-intro"></p>
        <ul class="help-moves"></ul>
        <p class="keys-only"></p>
        <h2></h2>
        <ul class="help-tools"></ul>
      </div>`;
    const $ = (selector: string) => el.querySelector<HTMLElement>(selector)!;
    $('h1').textContent = t.howToPlay;
    const close = $('.help-top button');
    close.setAttribute('aria-label', t.close);
    close.title = `${t.close} (Esc)`;
    close.addEventListener('click', () => this.hide());
    $('.help-intro').textContent = t.helpIntro;
    $('.help-moves').append(
      ...t.helpMoves.map(([gesture, effect]) => {
        const item = document.createElement('li');
        const b = document.createElement('b');
        b.textContent = `${gesture}:`;
        item.append(b, ` ${effect}`);
        return item;
      }),
    );
    $('.keys-only').textContent = t.helpKeyboard;
    $('h2').textContent = t.toolsTitle;
    $('.help-tools').append(
      ...TOOL_BUTTONS.map(({ tool, key }) => {
        const { name, text } = t.tools[tool];
        const item = document.createElement('li');
        item.innerHTML = `<img src="${TOOL_IMAGES[tool]}" alt=""><div><b></b><span></span></div>`;
        const kbd = document.createElement('kbd');
        kbd.textContent = key;
        item.querySelector('b')!.append(`${name} `, kbd);
        item.querySelector('span')!.textContent = text;
        return item;
      }),
    );
  }

  get isOpen(): boolean {
    return this.el.open;
  }

  show(): void {
    if (this.el.open) return;
    this.el.showModal();
    this.el.scrollTop = 0;
    this.el.focus();
  }

  hide(): void {
    this.el.close();
  }
}
