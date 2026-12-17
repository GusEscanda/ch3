// A help over the whole screen: a title, a close button and what it explains. There are two: How to play, with the
// little that's needed to start playing and what each tool does (with the picture of its button), and How to use the
// editor. The keys show only with a mouse (a desktop): see style.css.
// A <dialog> shown as modal: what's under it can't be clicked nor get the focus (Space would press a button of the
// game), and Esc closes it.
import { icon, ICONS, TOOL_BUTTONS } from './hud';
import { t } from './i18n';
import { TOOL_IMAGES } from './images';

export class HelpView {
  private readonly el: HTMLDialogElement;

  constructor(el: HTMLDialogElement, title: string, content: Node[]) {
    this.el = el;
    el.setAttribute('aria-label', title);
    el.tabIndex = -1; // it takes the focus itself, so that Space scrolls it (on the close button, it would close it)
    el.innerHTML = `
      <div class="help">
        <header class="help-top">
          <h1></h1>
          <button type="button" class="icon-button">${icon(ICONS.close)}</button>
        </header>
      </div>`;
    el.querySelector('h1')!.textContent = title;
    const close = el.querySelector('button')!;
    close.setAttribute('aria-label', t.close);
    close.title = `${t.close} (Esc)`;
    close.addEventListener('click', () => this.hide());
    el.querySelector('.help')!.append(...content);
    // H closes it too, as it opens it (Esc does by itself). Handled: the game's keys, under it, leave it alone.
    el.addEventListener('keydown', (event) => {
      if (event.code !== 'KeyH' || event.ctrlKey || event.altKey || event.metaKey) return;
      event.preventDefault();
      this.hide();
    });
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

// What How to play says: the goal, the two ways to play, the moves, the keys and the tools
export function howToPlay(): Node[] {
  const tools = document.createElement('ul');
  tools.className = 'help-tools';
  tools.append(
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
  const toolsTitle = document.createElement('h2');
  toolsTitle.textContent = t.toolsTitle;
  return [
    paragraph(t.helpIntro),
    paragraph(t.helpModes),
    termList(t.helpMoves),
    paragraph(t.helpKeyboard, 'keys-only'),
    toolsTitle,
    tools,
  ];
}

// What How to use the editor says: the brushes, what the hero starts with, testing and saving
export function editorHelp(): Node[] {
  return [paragraph(t.editorHelpIntro), termList(t.editorHelpItems), paragraph(t.editorHelpNote)];
}

function paragraph(text: string, className?: string): HTMLElement {
  const p = document.createElement('p');
  if (className) p.className = className;
  p.textContent = text;
  return p;
}

// A list of terms in bold, each with what it does
function termList(items: [term: string, text: string][]): HTMLElement {
  const list = document.createElement('ul');
  list.className = 'help-list';
  list.append(
    ...items.map(([term, text]) => {
      const item = document.createElement('li');
      const b = document.createElement('b');
      b.textContent = `${term}:`;
      item.append(b, ` ${text}`);
      return item;
    }),
  );
  return list;
}
