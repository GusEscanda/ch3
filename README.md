# Chase

A turn-based game where you must escape from an increasing number of enemies by making them crash into each other.
Third attempt (after `chase` and `ch2`). Everything runs in the browser, no backend.

Play it at **https://gusescanda.github.io/ch3/**: every push to `main` is published there by
[a GitHub Actions workflow](.github/workflows/pages.yml) (tests, build, deploy).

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
scripts/    development tools (not part of the game)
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
npm run solve -- "Snow"          # shortest solution of a preset (optional max steps: npm run solve -- "Snow" 10)
npm run solve -- "Snow" --show   # the preset's solution, step by step, as text boards
npm run solve -- "<puzzle link>" --show   # the same for a shared puzzle (its author's solution)
npm run generate -- --foes 10 --stock 1,0,1   # random puzzles that pass the filters (--help lists the options)
```

`npm run solve` tries every action, one step more at a time, skipping boards already seen: the solution it finds is the
shortest possible. All the presets take a few seconds.

`npm run generate` makes random boards and keeps the ones whose shortest solution is long enough (`--min-steps`), has
few different optimal solutions (`--max-solutions`) and needs every tool in the stock. For each one it prints its seed,
the command that makes it again, the board and a link to play it.

To play while developing: run `npm run dev` from the project folder and open http://localhost:5173
(stop it with Ctrl+C). If the terminal says `npm: command not found`, load Node first with `source ~/.nvm/nvm.sh`.
