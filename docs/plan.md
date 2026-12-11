# Plan y estado

> Dónde estamos y qué sigue. Se actualiza al cerrar cada etapa.

## Dónde quedamos (2026-12-08)

**En pausa hasta que Nico entre al proyecto.** Gustavo decidió tomar las decisiones que faltan junto con él.
- **Hecho:** el motor está completo (salvo P8) y hay un front jugable y provisorio de todo: modo libre, puzzles,
  biblioteca, editor, mejores marcas, deshacer, replay y controles táctiles (deslizar para moverse). Publicado en
  https://gusescanda.github.io/ch3/ y probado en el teléfono.
- **Decisiones pendientes, para tomar con Nico:** P6 (orientación del tablero, issue #23; conviene decidirla
  primero porque afecta todo el diseño) y P8 (respuestas a desafíos, sección 7 de las reglas).
- **Tareas de Nico (issues de GitHub):** #5 es el índice de la UI completa del modo puzzle (#19 biblioteca,
  #20 editor, #21 jugar un puzzle, #22 mira precisa, #23 diseño y orientación); además #1 (sonido) y #27 (pulir
  moverse en el celular). Los fronts provisorios de Gustavo son su punto de partida y su ejemplo de la API del motor.
- **Mientras tanto, Gustavo:** probar el juego publicado y anotar como issues lo que encuentre (UI para Nico, motor
  para Gustavo).
- **Generador de puzzles (2026-12-10, rama `puzzle-generator`):** v1 como script de desarrollo, ver el paso 5.

## Estado (2026-12-08)

- ✅ Reglas y decisiones de diseño reconstruidas y discutidas: [`reglas-del-juego.md`](reglas-del-juego.md).
  Quedan 2 preguntas pendientes al final del documento: P6 (orientación, con el diseño de Nico) y P8 (respuestas a
  desafíos, a discutir). Ninguna bloquea el motor.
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
  y sin semilla los teleports al azar tiran error (puzzle). P7 (teleport sin celdas candidatas: no se usa) quedó
  decidida el 2026-12-07.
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
  - Mouse/táctil: moverse es deslizar el dedo (o arrastrar con el mouse) hacia ese lado, en la más cercana de las 8
    direcciones (sectores de 45°): muy corto (menos de 1,5 celdas) o un toque = quedarse quieto; corto = un paso;
    largo (un cuarto del ancho del tablero o más) = caminar. W activo hace caminar el próximo movimiento. El tablero
    no deja que la página se desplace. Con G activo, el click elige el destino del teleport guiado (sin mira precisa
    todavía); en el editor, la celda a pintar. Es un arreglo mínimo (2026-12-08, decidido por Gustavo al probarlo en
    el teléfono: buscar la posición del héroe con el dedo no es práctico); pulirlo es de Nico (#27).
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
  **El motor de puzzles está completo.** Soluciones de los presets: los 12 tienen la **más corta posible**, verificadas
  por un test. Las encontró `scripts/solvePuzzle.ts` (2026-12-06), un buscador por fuerza bruta que prueba todas las
  jugadas paso a paso sin repetir estados; cada preset tarda segundos. Con `--show` muestra la solución de un preset
  paso a paso, como tableros de texto (cómo se corre: `README.md` y `CLAUDE.md`).
  Es una herramienta de desarrollo, no parte del juego (no está en el `tsconfig`, corre con `vite-node`).
- ✅ Publicado en GitHub Pages (2026-12-07): https://gusescanda.github.io/ch3/, con un workflow de GitHub Actions
  (`.github/workflows/pages.yml`) que en cada push a `main` corre los tests, hace el build y lo publica.
- Nico (front/UI) todavía no empezó a trabajar (2026-12-08: todavía no aceptó la invitación como colaborador del
  repo). Ya puede: hay un front jugable y la API del motor está estable.
  Sus tareas concretas van como issues de GitHub (ver "Tareas, ramas y Pull Requests" en `CLAUDE.md`); la primera
  es el click del sonido. Mientras tanto Gustavo hace fronts mínimos y provisorios del modo puzzle (3b) y del editor
  y la biblioteca (3e); la UI completa del modo puzzle (3c) es de Nico.
- ✅ Motor del editor y de la biblioteca (2026-12-07, PR #16): `editor.ts` y `library.ts` (ver 3d).
  **El motor está completo** salvo las respuestas a desafíos (P8, a discutir).
- ✅ Front mínimo del editor y de la biblioteca (2026-12-07, PR #18, ver 3e): biblioteca, guardar el tablero,
  editor, mejores marcas, deshacer y replay. Provisorio, como el 3b.
- ✅ Después de probarlo en el teléfono (2026-12-08): la biblioteca lista primero los propios, después los recibidos
  (los dos del más nuevo al más viejo) y al final los presets (PR #25); moverse en el táctil es deslizar, y tocar es
  quedarse quieto (PRs #26 y #29; decisión en la sección 8 de las reglas, pulido en #27).
- ✅ Front mínimo del modo puzzle (2026-12-06, PR #9; mergeado sin el OK de Nico como excepción, porque todavía no
  había empezado): un modo puzzle
  dentro del mismo `App` (`app.ts`), sin pantalla aparte. Botón y tecla P (lista de presets), R (reiniciar), N
  (vuelve al modo libre); abre links `#p=…` al cargar la página o al cambiar el `#` (un link inválido o sin solución
  muestra "Invalid puzzle link" y deja la partida como estaba). Al resolverlo muestra los pasos y "Restart" (los
  botones "Copy link" y "Copy solution" sirvieron para grabar las soluciones y se sacaron el 2026-12-07: compartir
  vuelve con el editor y la biblioteca). `hud.ts`: los datos de arriba los arma `App`
  (con `textContent`, porque el título viene de un link) y los mensajes aceptan varios botones.

## Próximos pasos

### 1. ✅ Motor del modo libre (Gustavo)

Completo (ver "Estado"). Las decisiones están en `reglas-del-juego.md`. La orientación (P6) sigue abierta, pero el
motor no depende de ella porque el tamaño del tablero viaja en `GameState`.

### 2. ✅ Front mínimo jugable (Gustavo)

Lo justo para jugar el modo libre en el browser: dibujar el tablero, teclado, botones de herramientas, animación
básica a partir de los eventos. Nico lo pule después. Pendiente para pulir: mira
precisa del teleport guiado, los toques y deslizamientos, orientación (P6: hoy es horizontal y en el teléfono queda chico), diseño.

Las decisiones provisorias de `reglas-del-juego.md` se revisaron con el juego jugable (P7 quedó como estaba).

### 3. Modo puzzle

Decidido (sección 7 de las reglas): la solución del autor viaja en el link solo para verificar en silencio que el
puzzle tiene solución y nunca se muestra al desafiado; cada puzzle de la biblioteca guarda su `origin` (propio /
recibido / preset) y editar uno recibido o un preset crea una copia borrador sin solución; no hay `editPass`; hay
deshacer, solo en puzzle, y descuenta el paso.

#### 3a. ✅ Motor de puzzles (Gustavo)

Completo (ver "Estado"): `puzzle.ts`, `puzzleCodec.ts` y `presets.ts`. Lo que da a la UI:
- `startPuzzle(puzzle)` arma la partida **sin `seed`** (cero azar: un teleport al azar tira error). El stock y las
  herramientas del piso son solo `smallBomb`, `bigBomb` y `guidedTeleport`.
- Cada jugada es una `Action` (`move`, `walk`, `useTool`; el guiado lleva `target`). La solución es la lista de
  jugadas que devolvieron `turns` no vacío (una jugada vacía no cuenta paso y no se graba).
- `verifySolution(puzzle, actions)` la reproduce y dice si resuelve el puzzle y en cuántos pasos.
- `encodePuzzle` / `decodePuzzle` (async) pasan de `Puzzle` al código del link y al revés; el link es
  `#p=<código>`. Al abrir un link: `decodePuzzle` y después `verifySolution` con la solución del autor.
- `puzzleProblems(puzzle)` dice por qué un puzzle no se puede jugar (para el editor); `puzzleFromState(state)` es
  "guardar el tablero actual".
- `PRESETS`: los 12 presets; los que tienen solución la traen como la del autor (la mejor conocida).

#### 3b. ✅ Front mínimo del modo puzzle (Gustavo)

Hecho (ver "Estado"). Con él se grabaron las primeras soluciones de los presets (después las mejoró el buscador).

Como el front mínimo del modo libre: **provisorio**, para verlo andar y para **grabar las soluciones de los presets**
(no se pueden grabar sin jugarlos). Nico lo reemplaza o lo rehace (3c); mientras tanto le sirve de ejemplo de cómo
la UI llama al motor de puzzles. Incluye solo:
- Entrar: un botón "Puzzles" con la lista de presets, y abrir un link `#p=…`.
- Jugar con el tablero y los controles del modo libre, mostrando enemigos restantes y pasos en vez de nivel y puntaje;
  reiniciar; volver al modo libre.
- Al resolverlo: mostrar los pasos y reiniciar.

#### 3c. UI completa del modo puzzle (Nico, issue #5)

Las versiones definitivas de lo que los fronts mínimos (3b y 3e) hacen de forma provisoria, más lo que dejaron
afuera (ver la sección 7 de las reglas). La lógica la da el motor (3a y 3d): la UI muestra, recibe los clics y guarda
en localStorage. El issue #5 es el índice; las tareas (2026-12-07):
- #19 **Biblioteca**: presets, propios y recibidos; jugar, editar, borrar y compartir; guardar el tablero actual.
- #20 **Editor**: pinceles (pintar arrastrando), goma, relleno al azar, stock, textos, probar y grabar la solución.
- #21 **Jugar un puzzle**: tarjeta de inicio, resuelto, mejores marcas, deshacer y replay.
- #22 **Mira precisa del teleport guiado** (también sirve para el modo libre).
- #23 **Diseño** de las pantallas y orientación (P6, que afecta a todo: conviene decidirla primero).

#### 3d. ✅ Motor del editor y de la biblioteca (Gustavo)

Completo (2026-12-07, PR #16). El editor es un modo del motor, como el libre y el puzzle: las operaciones son reglas
del juego y van en el motor, con tests; la UI solo las conecta con la pantalla.

**`editor.ts`**: funciones puras, reciben un `Puzzle` y devuelven uno nuevo (no modifican el que reciben).
- `newPuzzle()`: tablero vacío del tamaño del juego, stock en 0, textos vacíos.
- Los pinceles son un `Brush` (un objeto sin posición). `placeObject(puzzle, pincel, pos)`: si la celda está ocupada,
  reemplaza lo que había; el héroe es único (lo saca de donde estaba). `removeObject(puzzle, pos)`: la goma.
- `fillRandom(puzzle, pincel, cantidad, seed)`: en celdas vacías al azar; si no hay lugar para todos, pone los que
  entren. No acepta el héroe.
- `setToolStock(puzzle, herramienta, cantidad)` (entre 0 y `MAX_TOOL_STOCK`) y
  `setTexts(puzzle, { title, author, description })`.
- `recordSolution(puzzle, jugadas)`: la verifica y la guarda solo si es mejor que la que había (en un empate queda
  la vieja); si no, devuelve el mismo puzzle.
- `editCopy(puzzle)`: la copia propia de un recibido o un preset: borrador sin solución, autor vacío (la UI propone
  el último usado) y la descripción empieza con `Based on "Título" by Autor` y un salto de línea.
- Cualquier cambio en el tablero o el stock borra la solución (vuelve a borrador); cambiar los textos no. Un cambio
  que no cambia nada devuelve el mismo puzzle, con su solución.
- Lo que el editor no permite (héroe muerto, herramientas con azar, fuera del tablero, stock fuera de rango) tira
  error: la UI solo ofrece pinceles válidos.

**`library.ts`**: la biblioteca como datos (el motor no puede usar localStorage: la UI guarda y lee el texto).
- `Library` = puzzles guardados (propios y recibidos) + mejores marcas de los presets + `nextId` (los ids no se
  reusan). Los presets no se guardan: vienen con el código. `libraryEntries` da la lista completa: propios,
  recibidos (los dos del más nuevo al más viejo) y presets. `getEntry(library, id)` da una entrada (id, `origin`,
  puzzle y mejores marcas); el id de un preset es `preset:` + su título.
- `addPuzzle` / `addReceived` devuelven `{ library, id }`. `addReceived` (al abrir un link) no duplica: si ya hay un
  puzzle igual (propio, recibido o preset; mismo tablero, stock y textos, sin importar la solución), devuelve el id
  que tenía.
- `updatePuzzle` solo modifica propios (un recibido o un preset se edita con `editCopy`); `removePuzzle` borra
  propios y recibidos. Los dos tiran error con un preset.
- `addBestScore(library, id, nombre, pasos)`: hasta 10, de menos a más pasos; en un empate, primero el que llegó
  antes. `entersBestScores(entrada, pasos)`, para que la UI pida el nombre solo si entra en la tabla.
- `serializeLibrary` / `parseLibrary`: con número de versión; cada puzzle va en el formato del link sin comprimir
  (`puzzleToPayload` / `puzzleFromPayload`, de `puzzleCodec.ts`). `parseLibrary` nunca tira error: deja afuera lo
  dañado y, si el texto no es una biblioteca (o es de otra versión), devuelve una vacía.
- `puzzle.ts`: `draftProblems` es lo que impide que sea siquiera un borrador (lo que el editor nunca arma);
  `puzzleProblems` = `draftProblems` + que falte el héroe o los enemigos.

#### 3e. ✅ Front mínimo del editor y de la biblioteca (Gustavo, rama `editor-front`)

Decidido el 2026-12-07: como el 3b, **provisorio**. Nico todavía no empezó y no va a empezar pronto, y un front que
ya usa todo el motor le sirve de ejemplo de la API y de para qué es cada función; él lo reemplaza o lo mejora en el
3c. Toca `src/ui/` (el área de Nico): mientras él no haya empezado, se mergea sin su OK, como el PR #9.

Alcance (acordado el 2026-12-07):
- **Biblioteca** en localStorage: la lista (presets, propios y recibidos) con jugar, editar, borrar y compartir
  (copiar el link, solo si tiene solución). Abrir un link lo agrega como recibido.
- **Guardar el tablero actual** como borrador, desde cualquier modo.
- **Editor**: pinceles, goma, relleno al azar, stock, título, autor y descripción, probar, grabar la solución al
  resolverlo, guardar.
- **Mejores marcas**: al resolver, pedir el nombre si entra en la tabla; mostrar la tabla.
- **Deshacer** (solo al jugar un puzzle, también al probarlo desde el editor): vuelve una jugada atrás y descuenta
  el paso (`startPuzzle` + las jugadas que quedan).
- **Replay** de tu propia solución (sección 7 de las reglas): al resolver cualquier puzzle, la que acabás de jugar;
  en un puzzle propio, también la solución grabada. Nunca la del autor de un recibido o un preset. Se mira en el
  tablero, avanzando y retrocediendo de a un paso.
- Queda para el 3c (Nico): la mira precisa del teleport guiado y el diseño.

Hecho (2026-12-07), en `src/ui/`:
- `storage.ts`: biblioteca y último nombre usado (autor y mejores marcas) en localStorage.
- `libraryView.ts`: la lista de la biblioteca (tecla y botón P), con Play, Edit, Scores, Replay (propios con
  solución), Share y Delete, y "New puzzle". Editar un recibido o un preset abre la copia (`editCopy`), que entra a
  la biblioteca recién al guardarla. "Save board" guarda el tablero (título tipo "Level 3, step 12").
- `editorView.ts`: la barra del editor. Clic en una celda = pincel o goma; sin arrastrar. "test" juega el puzzle
  (o lista sus problemas) con "back to editor"; al resolverlo graba la solución si es mejor. Cerrar con cambios
  sin guardar pide confirmación.
- Deshacer: tecla y botón U, también después de morir.
- `replayView.ts`: el replay (← →, Espacio = play/pausa, Esc = salir), desde el mensaje de "resuelto" (también al
  probar en el editor) y desde la biblioteca. No toca la partida de abajo: al salir vuelve a lo que había.
- `app.ts` tiene ahora los modos libre, puzzle, editor (y probar) y replay.

### 4. Respuestas a desafíos: pendiente de discutir

Mandarle al autor tu solución (ver "Desafíos y respuestas" en la sección 7 de las reglas y P8). El modelo no está
cerrado; se discute antes de programar nada.

### 5. Generador de puzzles (Gustavo)

Idea (2026-12-10): generar tableros al azar y quedarse con los que el solucionador dice que son interesantes. Es
una herramienta de desarrollo, como el solucionador: no está en el juego, no toca el motor ni la UI. Sirve para ver
si salen puzzles buenos (los mejores pueden terminar como presets) antes de decidir si va al juego.

**v1 (hecha, 2026-12-10):** `npm run generate -- [opciones]` (`scripts/generatePuzzle.ts`).
- El solucionador pasó a `scripts/solver.ts`, que usan los dos scripts. Agrega un tope de esfuerzo (`--budget`,
  jugadas probadas por búsqueda; si lo pasa, el tablero se descarta) y el conteo de soluciones óptimas.
- Parámetros del tablero: enemigos, fuegos, stock y herramientas en el piso (bomba chica, grande, teleport guiado) y
  semilla. Cada candidato usa su propia semilla (`--seed`, `--seed` + 1…): con la semilla y los parámetros se vuelve
  a generar el mismo tablero, **mientras el script no cambie**.
- Se queda con un tablero si: (1) su solución más corta tiene entre `--min-steps` y `--max-steps` pasos; (2) cada
  herramienta del stock hace falta (con una menos no hay solución igual de corta); (3) tiene a lo sumo
  `--max-solutions` soluciones óptimas distintas.
- **Soluciones distintas = caminos de tableros distintos**: dos jugadas que en el mismo paso dejan exactamente el
  mismo tablero son la misma jugada (por ejemplo, quedarse quieto y esperar cuando la espera dura un turno). El orden
  de jugadas intercambiables y los destinos de un teleport que sirven todos igual sí cuentan como soluciones
  distintas: eso es libertad real del jugador (lo planteó Gustavo).
- De cada uno muestra además cuántos tableros distintos pasan las soluciones óptimas en cada paso (por ejemplo
  `1 · 5 · 5 · 1`), para ver si un número alto de soluciones viene de libertad real o de órdenes intercambiables y
  calibrar `--max-solutions`.
- Muestra la semilla, el comando que lo vuelve a generar, el tablero y el link para jugarlo en el sitio publicado.

Primeras corridas (2026-12-10):
- Sin herramientas, 10 enemigos: 3 de cada 14 pasan (5 a 8 pasos); la mayoría no tiene solución (queda un enemigo
  solo, que nunca choca).
- Con bombas (`--stock 1,1,0`, 15 enemigos): pasan casi todos, con 5 pasos y una sola solución óptima.
- Con teleport guiado: casi todos salen **demasiado cortos** (2 a 4 pasos), con 15 o 40 enemigos, y la búsqueda
  tarda segundos por tablero. Al azar no salen puzzles de teleport largos.

**Pendiente:** jugar los que salen y ver si son interesantes. Ideas para una v2, según lo que se vea:
- búsqueda local: tomar un tablero casi bueno, cambiarle una cosa (mover, sacar o agregar un enemigo o una
  herramienta), volver a resolverlo y quedarse con el cambio si mejora (lo que haría una persona a mano);
- otras medidas: que la jugada "obvia" (la que mata más enemigos de entrada) no sea la buena, la proporción de
  primeras jugadas que llevan al óptimo, sacar enemigos de relleno;
- generarlos en el juego (pasarlo al motor, en un Web Worker) y un puzzle del día con la fecha como semilla, sin back.
  Esto es una decisión de reglas y de UI para tomar con Nico.
