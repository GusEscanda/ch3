// Entry point: wires the engine (src/engine) with the user interface (src/ui).
import './ui/style.css';
import { App } from './ui/app';

new App(document.querySelector<HTMLDivElement>('#app')!);
