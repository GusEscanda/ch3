# Plan y estado

> Dónde estamos y qué sigue. Se actualiza al cerrar cada etapa.

## Estado (2026-12-05)

- ✅ Reglas y decisiones de diseño reconstruidas y discutidas: [`reglas-del-juego.md`](reglas-del-juego.md).
  Queda 1 pregunta pendiente (P6, orientación) al final del documento; no bloquea el motor del modo libre.
- ✅ Esqueleto del proyecto: Vite + TypeScript estricto + Vitest, Node vía nvm, repo en GitHub (`GusEscanda/ch3`).
- ✅ Código de `chase/` y capturas de la Palm copiados en [`reference/`](../reference/README.md) para consulta.
- ✅ Motor, etapa 1 (2026-12-05): modelo, tabla de choques y turno (héroe + enemigos simultáneos), con tests.
  - `types.ts`: estado como datos planos (`GameState`, objetos con `id` estable), acciones y eventos.
  - `collisions.ts`: la tabla de choques de la sección 3.
  - `game.ts`: `createGame` y `applyAction(state, action)` (puro: no muta lo que recibe).
    Acciones: `move` (8 direcciones o quedarse quieto) y `walk` (etapa 2).
  - `textBoard.ts`: tablero como texto (`H F # X v b t s g .`) para tests y depuración.
  - `constants.ts`: sin `Priority` ni `TOOL_INFINITE`/`TOOL_DISABLED`; el stock es `ToolStock` con `Infinity`.
- ✅ Motor, etapa 2 (2026-12-05): caminar (acción `walk`, con `{ dr: 0, dc: 0 }` = esperar).
  `applyAction` devuelve `{ state, turns }`: los eventos de cada turno por separado, para que la UI anime uno por uno.
  Si `turns` está vacío, la acción no hizo nada (no cuenta paso).
- ✅ Motor, etapa 3 (2026-12-05): herramientas (acción `useTool`): bombas chica y grande, teleports común, seguro y
  guiado. `random.ts`: generador con semilla (mulberry32); su estado va en `GameState.rngState` (`createGame({ seed })`),
  y sin semilla los teleports al azar tiran error (puzzle). P7 (teleport seguro sin celdas seguras) quedó con una decisión provisoria: revisarla al tener el juego jugable.
  - Pendiente: `DIE_BEYOND_EDGES` sigue en `Settings` pero no está implementado (está en `false`).
- ✅ Motor, etapa 4 (2026-12-05): niveles del modo libre (`freeMode.ts`: `newFreeGame(seed)`, `nextLevel(state)`,
  `foeCount(level)`) y seguridad del tablero (`boardSafety(state)` en `game.ts`). `GameState.level` solo en modo libre.
  `Rng` en `random.ts` agrega enteros, distribución normal y muestreo sin repetición.
  **El motor del modo libre está completo.**
- ✅ Front mínimo jugable del modo libre (2026-12-05), en `src/ui/`:
  - `app.ts`: controlador (estado, input, llama al motor y reproduce los turnos; bloquea la entrada mientras anima).
  - `boardView.ts`: cada objeto es un `<img>` posicionado; los movimientos son transiciones CSS de 150 ms. En cada
    turno primero se ven los movimientos y después las muertes, fuegos y herramientas juntadas.
  - `hud.ts`: nivel, puntaje, récord (localStorage), seguridad; botones W, herramientas (con stock) y nueva partida;
    mensajes sobre el tablero. `images.ts`: imagen de cada objeto (SVG de `public/assets/img`).
  - Teclado: flechas, numpad, Home/End/PgUp/PgDn (diagonales), Espacio/Enter/5 = quieto, Shift + movimiento =
    caminar, W = caminar en el próximo movimiento, T S G V B = herramientas, N = nueva partida, Esc = cancelar mira.
  - Mouse/táctil: click en una celda = un paso hacia ella (caminando si W está activo); con G activo, el click elige
    el destino del teleport guiado (sin mira precisa todavía).
  - `sound.ts`: sonidos con Web Audio (cada muerte de enemigo es un click independiente, repartido al azar dentro
    del turno, así muchas muertes suenan a chisporroteo); herramienta, nivel y derrota. Botón y tecla M para
    activarlo/desactivarlo (se recuerda en localStorage). El audio arranca con el primer click o tecla (regla de
    los navegadores).
  - Textos de la UI en inglés, como en `chase/`.
  - `.claude/launch.json`: configuración `dev` para levantar el servidor desde Claude (usa nvm).
- ✅ Motor de puzzles, etapa A (2026-12-06, rama `puzzle-engine`): `puzzle.ts` con el tipo `Puzzle`,
  `puzzleProblems` (lista de problemas, vacía = válido; un borrador se puede guardar igual), `startPuzzle`,
  `verifySolution` y `puzzleFromState`. El tablero tiene que ser `BOARD_ROWS` × `BOARD_COLS` (por eso el link no
  necesita llevar el tamaño: lo implica la versión del formato).
- ✅ Motor de puzzles, etapa B (2026-12-06, rama `puzzle-engine`): `puzzleCodec.ts` con `encodePuzzle` /
  `decodePuzzle` (async; código `1.<base64url>`, sin el `#p=`, que lo arma la UI) y `encodeActions` /
  `decodeActions`. `decodePuzzle` valida el puzzle pero no verifica la solución (eso es `verifySolution`).
- ✅ Motor de puzzles, etapa C (2026-12-06, rama `puzzle-engine`): `presets.ts` con los 12 presets de `chase/`, cada
  tablero dibujado como texto (formato de `textBoard.ts`), sin solución todavía; un comentario dice cuántos pasos
  tenía la solución en `chase/`. `transposePuzzle` en `puzzle.ts` (tablero y solución). La conversión se hizo una
  sola vez con un script que no quedó en el repo: de acá en adelante los presets se editan en `presets.ts`.
  **El motor de puzzles está completo** (falta grabar las soluciones de los presets, jugándolos con la UI).
- Nico (front/UI) todavía no empezó a trabajar. Ya puede: hay un front jugable y la API del motor está estable.
  Sus tareas concretas van como issues de GitHub (ver "Tareas, ramas y Pull Requests" en `CLAUDE.md`); la primera
  es el click del sonido. Mientras tanto Gustavo sigue con el modo puzzle (casi todo motor, no se pisan).

## Próximos pasos

### 1. ✅ Motor del modo libre (Gustavo)

Completo (ver "Estado"). Las decisiones están en `reglas-del-juego.md`. La orientación (P6) sigue abierta, pero el
motor no depende de ella porque el tamaño del tablero viaja en `GameState`.

### 2. ✅ Front mínimo jugable (Gustavo)

Lo justo para jugar el modo libre en el browser: dibujar el tablero, teclado, botones de herramientas, animación
básica a partir de los eventos. Nico lo pule después. Pendiente para pulir: mira
precisa del teleport guiado, swipes, orientación (P6: hoy es horizontal y en el teléfono queda chico), diseño.

Al tenerlo jugable, revisar las decisiones provisorias de `reglas-del-juego.md` (por ahora, P7: teleport seguro sin
celdas seguras).

### 3. Modo puzzle (Gustavo): lo próximo

**Cómo arrancar:** en una sesión nueva y en una rama propia desde `main` (por ejemplo `puzzle-engine`), siguiendo
"Tareas, ramas y Pull Requests" de `CLAUDE.md`. Antes de escribir código, leer la sección 7 de las reglas y proponerle
el plan a Gustavo (orden de trabajo y formato del link).

Formato y codificación de puzzles (JSON → compresión → base64url), carga de presets (transpuestos si hace falta),
verificación por replay, biblioteca en localStorage, tabla de mejores marcas, editor, replay, reiniciar.
Decidido (sección 7): la solución del autor viaja en el link solo para verificar en silencio que el puzzle tiene
solución y nunca se muestra al desafiado; cada puzzle de la biblioteca guarda su `origin` (propio / recibido / preset)
y editar uno recibido o un preset crea una copia borrador sin solución; no hay `editPass`; no hay deshacer por ahora.

Lo que el motor ya da y conviene aprovechar:
- Un puzzle se arma con `createGame({ rows, cols, objects, toolStock })` **sin `seed`**. Así, si se intenta usar un
  teleport al azar, el motor tira error, y el cero azar queda garantizado. El stock y las herramientas del piso son solo
  `smallBomb`, `bigBomb` y `guidedTeleport`.
- Cada jugada es una `Action` (`move`, `walk`, `useTool`; el guiado lleva `target`). La solución es la lista de
  jugadas, y verificarla es reproducirla con `applyAction` y comprobar `status === 'cleared'` y `steps`.
- Una jugada que devuelve `turns` vacío no hizo nada: no cuenta paso y no se graba en la solución.
- `steps` ya cuenta 1 por jugada, caminar incluido. `Infinity` no se puede guardar en JSON, pero un puzzle nunca lo
  tiene.

Plan del motor de puzzles (acordado 2026-12-05; formato del link en la sección 7 de las reglas):
- **A. ✅ `puzzle.ts`**: tipo `Puzzle` (título, autor, descripción, tablero, objetos, stock, `solution?: Action[]`);
  `puzzleProblems` (un héroe, al menos un enemigo, sin superposiciones ni héroe muerto, solo herramientas sin azar,
  stock entre 0 y `MAX_TOOL_STOCK`); `startPuzzle`; `verifySolution` (reproduce: ninguna jugada vacía, sin errores,
  nada después de terminar, termina `cleared`; los pasos son el largo de la solución); `puzzleFromState` (para
  "guardar el tablero actual").
- **B. ✅ `puzzleCodec.ts`**: `encodePuzzle` / `decodePuzzle` (async por `CompressionStream`, sin dependencias
  nuevas). La compresión se quedó (ver la sección 7 de las reglas).
- **C. ✅ Presets**: `presets.ts` (convertidos una vez desde `chase/`); `transposePuzzle` (tablero y solución) para
  cuando se decida P6. Las soluciones se graban después, jugándolos con la UI.
- **Presets:** vienen de `reference/chase/puzzle.py`. No tienen soluciones reales (eran relleno), así que hay que
  resolverlos de nuevo. Están en horizontal (22×26): si P6 queda vertical, se transponen.
- **Orden sugerido:**
  1. Motor, con tests: modelo de puzzle, codificar y decodificar, verificación por replay.
  2. Presets.
  3. UI: jugar un puzzle (con enemigos restantes y pasos en vez de nivel y puntaje), reiniciar, biblioteca, mejores
     marcas y compartir por URL.
  4. Editor y "guardar el tablero actual".

  La UI es terreno compartido con Nico: coordinarlo con issues.
