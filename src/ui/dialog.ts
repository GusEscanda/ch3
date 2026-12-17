// The game's own dialogs, instead of the browser's confirm() and prompt(): a card like the messages over the board
// (messageCard), in a modal <dialog> over everything. What's under it can't be clicked nor get the focus; Esc (or Back
// on Android) closes it, as Cancel. A tap outside doesn't: on a touch screen the browser sends no click there, and
// closing it on the touch itself would let the click go on to what's under it (a puzzle of the list, that would start).
import { messageCard } from './hud';
import { t } from './i18n';

// A button closes the dialog. One with onClick runs it instead, right in the tap (a browser only lets a page copy or
// share then), and the dialog stays open: onClick closes it when it's done (close).
export type DialogButton = { label: string; danger?: boolean; onClick?: () => void };

export class Dialog {
  private readonly el: HTMLDialogElement;
  private answer: ((value: string) => void) | undefined; // of the dialog showing

  constructor(el: HTMLDialogElement) {
    this.el = el;
    el.addEventListener('cancel', () => this.close()); // Esc, or Back on Android
  }

  // Shows the text (one line per \n), with what goes under it, and waits: the value close() got, '' for a button
  // without onClick, Esc or another dialog. The focus goes to the first field or button.
  show(text: string, buttons: DialogButton[], content: Node[] = []): Promise<string> {
    this.close(); // one at a time
    const close = () => this.close();
    const cardButtons = buttons.map(({ label, danger, onClick = close }) => ({ label, danger, onClick }));
    this.el.replaceChildren(messageCard(text, content, cardButtons));
    this.el.showModal();
    return new Promise((resolve) => (this.answer = resolve));
  }

  // Closes it, if it's open, answering with that value
  close(value = ''): void {
    const answer = this.answer;
    this.answer = undefined;
    if (this.el.open) this.el.close();
    answer?.(value);
  }

  // A question with Cancel and a button that does it, in red: what it asks about can't be undone. True if that one
  // was pressed. Cancel goes first and gets the focus: Enter doesn't do it by mistake.
  async confirm(text: string, ok: string): Promise<boolean> {
    const buttons = [{ label: t.cancel }, { label: ok, danger: true, onClick: () => this.close('ok') }];
    return (await this.show(text, buttons)) === 'ok';
  }
}
