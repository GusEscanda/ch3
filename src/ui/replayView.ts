// The replay's buttons: back to the start, one step back, play/pause, one step forward and exit
import { t } from './i18n';

export type ReplayHandlers = {
  onStart: () => void;
  onBack: () => void;
  onPlay: () => void;
  onForward: () => void;
  onExit: () => void;
};

export class ReplayView {
  private readonly start: HTMLButtonElement;
  private readonly back: HTMLButtonElement;
  private readonly play: HTMLButtonElement;
  private readonly forward: HTMLButtonElement;

  constructor(el: HTMLElement, handlers: ReplayHandlers) {
    // ︎: as text, not as an emoji
    this.start = button(el, ['⏮︎', key(t.keyHome)], t.toStart, handlers.onStart);
    this.back = button(el, ['◀', key('←')], t.stepBack, handlers.onBack);
    this.play = button(el, [], t.playOrPause, handlers.onPlay);
    this.forward = button(el, ['▶', key('→')], t.stepForward, handlers.onForward);
    button(el, [t.replayExit, key('Esc')], t.exitReplay, handlers.onExit);
  }

  // Play is never disabled: at the end, it plays again from the start
  update(index: number, total: number, playing: boolean): void {
    this.start.disabled = index === 0;
    this.back.disabled = index === 0;
    this.forward.disabled = index === total;
    this.play.replaceChildren(playing ? t.replayPause : t.replayPlay, key(t.keySpace));
  }
}

// Its content as text and elements, never as HTML: it's translated text
function button(parent: HTMLElement, content: (string | Node)[], title: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.append(...content);
  b.title = title;
  b.addEventListener('click', onClick);
  parent.append(b);
  return b;
}

// The key that does the same, shown in the button (only with a mouse: see style.css)
function key(name: string): HTMLElement {
  const kbd = document.createElement('kbd');
  kbd.textContent = name;
  return kbd;
}
