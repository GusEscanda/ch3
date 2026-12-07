// The replay's buttons: one step back, play/pause, one step forward and exit
export type ReplayHandlers = {
  onBack: () => void;
  onPlay: () => void;
  onForward: () => void;
  onExit: () => void;
};

export class ReplayView {
  private readonly back: HTMLButtonElement;
  private readonly play: HTMLButtonElement;
  private readonly forward: HTMLButtonElement;

  constructor(el: HTMLElement, handlers: ReplayHandlers) {
    this.back = button(el, '◀ <kbd>←</kbd>', 'One step back', handlers.onBack);
    this.play = button(el, '', 'Play or pause', handlers.onPlay);
    this.forward = button(el, '▶ <kbd>→</kbd>', 'One step forward', handlers.onForward);
    button(el, 'exit <kbd>Esc</kbd>', 'Exit the replay', handlers.onExit);
  }

  update(index: number, total: number, playing: boolean): void {
    this.back.disabled = index === 0;
    this.forward.disabled = index === total;
    this.play.innerHTML = playing ? 'pause <kbd>Space</kbd>' : 'play <kbd>Space</kbd>';
    this.play.disabled = !playing && index === total;
  }
}

function button(parent: HTMLElement, html: string, title: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.innerHTML = html;
  b.title = title;
  b.addEventListener('click', onClick);
  parent.append(b);
  return b;
}
