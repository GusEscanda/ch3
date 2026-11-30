// Entry point: wires the engine (src/engine) with the user interface (src/ui).
import './ui/style.css';
import { Settings } from './engine/constants';

const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <h1>Chase</h1>
  <p>Board: ${Settings.BOARD_ROWS} x ${Settings.BOARD_COLS}</p>
`;
