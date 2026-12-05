# Chase

A turn-based game where you must escape from an increasing number of enemies by making them crash into each other.
Third attempt (after `chase` and `ch2`). Everything runs in the browser, no backend.

Game rules and design notes: [docs/reglas-del-juego.md](docs/reglas-del-juego.md).

## Stack

- TypeScript
- [Vite](https://vite.dev) (dev server and static build)
- [Vitest](https://vitest.dev) (unit tests)

## Layout

```
src/
  engine/   game rules, pure TypeScript, no DOM (must not import from ui/)
  ui/       rendering, animation, input, dialogs
  main.ts   wires engine and ui
public/
  assets/   images and sounds (copied from chase/)
docs/       game rules and design decisions (source of truth)
reference/  old code from previous attempts, read-only, for reference only
```

## Commands

```bash
nvm install        # once: installs the Node version in .nvmrc (then `nvm use` in each new terminal)
npm install        # once
npm run dev        # dev server with live reload
npm test           # unit tests in watch mode
npm run build      # static build in dist/ (ready for GitHub Pages)
```

To play while developing: run `npm run dev` from the project folder and open http://localhost:5173
(stop it with Ctrl+C). If the terminal says `npm: command not found`, load Node first with `source ~/.nvm/nvm.sh`.
