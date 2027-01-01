# Plan y estado

> Dónde estamos y qué sigue. Se actualiza al cerrar cada etapa.

## Dónde quedamos (2026-12-08)

**En pausa hasta que Nico entre al proyecto.** Gustavo decidió tomar las decisiones que faltan junto con él.
- **Hecho:** el motor está completo (salvo P8) y hay un front jugable y provisorio de todo: modo libre, puzzles,
  biblioteca, editor, mejores marcas, deshacer, replay y controles táctiles (deslizar para moverse). Publicado en
  https://gusescanda.github.io/ch3/ y probado en el teléfono.
- **Decisiones pendientes, para tomar con Nico:** P6 (orientación del tablero, issue #23; conviene decidirla
  primero porque afecta todo el diseño) y P8 (respuestas a desafíos, sección 7 de las reglas).
- **Tareas de Nico (issues de GitHub):** #5 es el índice de la UI completa del modo puzzle (#70 jugar,
  #71 editar, #74, #40, #42 y #69 biblioteca, #73 replay); además #1 (sonido) y #27 (pulir
  moverse en el celular). Los fronts provisorios de Gustavo son su punto de partida y su ejemplo de la API del motor.
- **Mientras tanto, Gustavo:** probar el juego publicado y anotar como issues lo que encuentre (UI para Nico, motor
  para Gustavo).
- **Generador de puzzles (2026-12-10, rama `puzzle-generator`):** v1 como script de desarrollo, ver el paso 5.

- **Campaña (2026-12-27):** el motor está hecho; los puzzles nuevos, en curso, y falta la UI, ver el paso 6.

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
    mensajes sobre el tablero. `images.ts`: imagen de cada objeto (SVG de `public/assets/img`). El botón W (y la
    tecla W) se sacó el 2026-12-18: ver `docs/reglas-del-juego.md`, sección 8.
  - Teclado: flechas, numpad, Home/End/PgUp/PgDn (diagonales), Espacio/Enter/5 = quieto, Shift + movimiento =
    caminar, T S G V B = herramientas, N = nueva partida, Esc = cancelar mira.
  - Mouse/táctil: moverse es deslizar el dedo (o arrastrar con el mouse) hacia ese lado, en la más cercana de las 8
    direcciones (sectores de 45°): muy corto (menos de 1,5 celdas) o un toque = quedarse quieto; corto = un paso;
    largo (un cuarto del ancho del tablero o más) = caminar. El tablero no deja que la página se desplace. Con G
    activo, el click elige el destino del teleport guiado (sin mira precisa todavía); en el editor, la celda a pintar. Es un arreglo mínimo (2026-12-08, decidido por Gustavo al probarlo en
    el teléfono: buscar la posición del héroe con el dedo no es práctico); pulirlo es de Nico (#27).
  - `sound.ts`: sonidos con Web Audio (cada muerte de enemigo es un click independiente, repartido al azar dentro
    del turno, así muchas muertes suenan a chisporroteo); herramienta, nivel y derrota. Botón y tecla M para
    activarlo/desactivarlo (se recuerda en localStorage). El audio arranca con el primer click o tecla (regla de
    los navegadores).
  - Textos de la UI en inglés, como en `chase/`. Desde el 2026-12-16, en inglés y español (`src/ui/i18n.ts`; ver
    `docs/reglas-del-juego.md`, sección 8).
  - `.claude/launch.json`: configuración `dev` para levantar el servidor desde Claude (usa nvm).
- ✅ Motor de puzzles, etapa A (2026-12-06, rama `puzzle-engine`): `puzzle.ts` con el tipo `Puzzle`,
  `puzzleProblems` (lista de problemas, vacía = válido; un borrador se puede guardar igual), `startPuzzle`,
  `verifySolution` y `puzzleFromState`. El tablero tiene que ser `BOARD_ROWS` × `BOARD_COLS` (por eso el link no
  necesita llevar el tamaño: lo implica la versión del formato).
- ✅ Motor de puzzles, etapa B (2026-12-06, rama `puzzle-engine`): `puzzleCodec.ts` con `encodePuzzle` /
  `decodePuzzle` (async; código `<versión>.<base64url>`, sin el `#p=`, que lo arma la UI) y `encodeActions` /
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
- ✅ Código de nivel (2026-12-17, Nico, motor y UI; sección 6 de las reglas): el botón *Compartir nivel* (al lado de
  *Seguridad*, en el modo libre) arma un link `#l=<código>` que vuelve a armar ese nivel. En el motor, todo agregado:
  `levelStart` en el estado, `startLevel` (`freeMode.ts`) y `encodeLevel` / `decodeLevel` (`levelCode.ts`), con tests.
  **Se sacó el 2026-12-18**, también lo del motor (decidido con Gustavo; su sección de las reglas se borró).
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
  `#p=<código>`. Al abrir un link: `decodePuzzle` y después `verifySolution` con la solución del autor. Desde el
  2026-12-17 el código es la versión 2 del formato (en bits, de la mitad del largo o menos); los de la
  versión 1 ya no abren (2026-12-18).
- `puzzleProblems(puzzle)` dice por qué un puzzle no se puede jugar (para el editor); `puzzleFromState(state)` es
  "guardar el tablero actual" (desde el 2026-12-19 la UI no lo usa: se sacó *Guardar tablero*).
- `PRESETS`: los presets, con su solución como la del autor (la mejor conocida). Desde el 2026-12-27 cada uno es un
  `Preset` (id, clase, textos por idioma, guía y su `puzzle`) y su orden está en `campaign.ts`: ver el paso 6.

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
- #19 **Biblioteca**: presets, propios y recibidos; jugar, editar, borrar y compartir; guardar el tablero actual (se
  sacó el 2026-12-19).
  Hecho (2026-12-17, rama `library-filter`): el filtro de la lista por tipo (sección 7 de las reglas).
  Hecho (2026-12-17, rama `library-screen`), y con eso #19 queda completo (la pantalla propia, con miniaturas y el
  puzzle del día, ya estaba): borrar pide confirmación en un diálogo del juego (`src/ui/dialog.ts`, que sirve para
  reemplazar los otros `confirm()`); compartir abre el menú del sistema en una pantalla táctil y copia el link en la
  computadora, con un diálogo si no se puede; "Enlace copiado" se ve abajo de la pantalla aunque la lista esté
  bajada. No se agregan más datos a cada puzzle. Los links se arman al abrir la biblioteca: el navegador del
  teléfono solo deja compartir o copiar en el momento del toque, y armarlos es asincrónico.
- **Desde el 2026-12-19, #70 (pantalla de jugar) y #71 (pantalla de editar) reemplazan a #20 y #21**, con #73 (replay)
  y #74 (menú de la biblioteca). Las decisiones están en la sección 7 de las reglas, "Jugar y editar, con un botón".
  Hecho (2026-12-25, Nico, rama `play-screen`): #70, #71 y #74, con #66 (*Volver a los puzzles*) y #69 (*Sin
  resolver*). Jugando, una fila de seis botones debajo del tablero (G, V, B, deshacer, reiniciar y *Editar*) y, arriba,
  la flecha a la biblioteca y compartir. El editor tiene las dos filas de la sección 7 y pinta arrastrando; *Jugar*
  reemplaza a *probar*, y la solución de un puzzle propio se graba sola si es mejor (desde el editor, el cartel de
  resuelto tiene *Volver al editor* y *Volver a jugar*). Salir con cambios sin guardar
  pregunta *Guardar / Descartar / Cancelar* en un diálogo del juego (el editor ya no usa `confirm()`; solo queda el de
  cambiar el idioma con un juego en curso). En la biblioteca, el menú de cada puzzle es un globo con íconos, sin
  *Jugar* ni *Editar*. Siguen pendientes #40 y #42 (en el menú de la pantalla de jugar) y #73 (replay).
- #20 **Editor** (cerrado): pinceles (pintar arrastrando), goma, relleno al azar, stock, textos, probar y grabar la solución.
  Hecho (2026-12-17, rama `library-filter`): el tablero del editor ya no se achica hasta desaparecer en una pantalla
  baja (tamaño mínimo, sección 2 de las reglas). Los textos son inputs arriba del tablero, los pinceles van en una
  fila, el stock se llama "Empieza con" y se sacó el relleno al azar (sección 7 de las reglas). Falta de #20:
  pintar arrastrando, mostrar por qué un borrador no se puede jugar y diálogos propios en vez de `confirm()` (ya
  está el de `src/ui/dialog.ts`, de #19).
- #21 **Jugar un puzzle** (cerrado): tarjeta de inicio, resuelto, mejores marcas, deshacer y replay.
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
  puzzle y mejores marcas); el id de un preset es `preset:` + su id, que no cambia aunque cambie el título.
- `addPuzzle` / `addReceived` devuelven `{ library, id }`. `addReceived` (al abrir un link) no duplica: si ya hay un
  puzzle igual (propio, recibido o preset; mismo tablero, stock y textos, sin importar la solución), devuelve el id
  que tenía.
- `updatePuzzle` solo modifica propios (un recibido o un preset se edita con `editCopy`) y, si cambia el tablero o el
  stock, vacía sus mejores marcas (#72); `removePuzzle` borra
  propios y recibidos. Los dos tiran error con un preset.
- `addBestScore(library, id, nombre, pasos)`: hasta 10, de menos a más pasos; en un empate, primero el que llegó
  antes. `entersBestScores(entrada, pasos)`, para que la UI pida el nombre solo si entra en la tabla.
- `recordOwnSolution(library, id, jugadas)` (2026-12-18, #41): guarda la mejor solución propia, en `ownSolution` de la
  entrada (también en los presets). Hay que llamarla siempre al resolver, entre o no en la tabla. La verifica; si no
  resuelve el puzzle o no es más corta, devuelve la misma biblioteca. Falta que la UI la use (#42, Nico).
- `serializeLibrary` / `parseLibrary`: con número de versión; cada puzzle va como JSON, no en el formato del link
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

Jugándolos (Gustavo, 2026-12-10):
- **Con una bomba (`--stock 1,0,0`): no gustaron mucho.** Algunos no salieron, pero muchos se resolvían en más
  pasos que el óptimo, y bajar al óptimo no se siente como desafío ("metiendo un caminar en algún lado me ahorro el
  paso"): una vez resuelto, el óptimo pierde importancia.
- **Sin herramientas y largos: muy buenos**, "sacan una sonrisa" al resolverlos. Con
  `--foes 60 --min-steps 10 --stock 0,0,0 --tries 1000` (hacen falta muchos intentos) y también con 20 enemigos.
  Son puros: resaltan la sensación de resolver un laberinto de paredes invisibles que cambian con cada movimiento.
- Lección: lo que entusiasma es que **cueste resolverlo**, no que cueste llegar al óptimo. La cantidad de soluciones
  óptimas mide lo segundo.

Barrido de enemigos sin herramientas (2026-12-10), para ver con cuántos salen puzzles de 10 pasos o más:
`--stock 0,0,0 --min-steps 10 --max-steps 14 --seed 5000 --tries 200`, sin filtrar por cantidad de soluciones.
"Sin solución" quiere decir sin solución de hasta 14 pasos.

| Enemigos | Aceptados (de 200) | Sin solución | Cortos | Tiempo |
|---:|---:|---:|---:|---:|
| 2 | 0 | 188 | 12 | 263 s |
| 3 | 1 | 171 | 27 | 163 s |
| 4 | 1 | 162 | 36 | 115 s |
| 5 | 0 | 155 | 45 | 80 s |
| 6 | 2 | 154 | 43 | 79 s |
| 8 | 3 | 156 | 40 | 77 s |
| 10 | 5 | 162 | 33 | 59 s |
| 12 | 6 | 157 | 36 | 60 s |
| 15 | 6 | 156 | 38 | 41 s |
| 20 | 5 | 172 | 22 | 45 s |

- Los de 3 y 4 enemigos son **largos por distancia, no por difíciles**: el héroe camina 9 veces en diagonal
  (`1111111113`). Pasar `--min-steps` no alcanza para que sea un buen puzzle; una v2 podría descartar estos casos.
- Desde unos 6 a 8 enemigos aparecen soluciones variadas. Entre 10 y 20 pasa un 2,5 a 3 % y la tasa casi no
  cambia; con menos enemigos se descartan más y cada tablero sin solución tarda más en descartarse.
- Hay pocos datos (200 tableros por cantidad): son tendencias, no números firmes.

- Jugados por Gustavo (2026-12-11), los de 6 y 8 enemigos (semillas 5098, 5196, 5078, 5161, 5194): **no gustaron**.
  Son largos porque la posición de los enemigos impide resolverlos caminando o esperando: hay que avanzar de a un
  paso y frenar antes de donde frenaría el caminar. Muchos pasos, pero no hay que pensar más que en uno de 5.
  **La cantidad de pasos no mide la dificultad.**

Medidas contra la opinión de Gustavo (2026-12-11): `npm run metrics` (`scripts/puzzleMetrics.ts`) calcula medidas
candidatas para los puzzles calificados en `scripts/ratedPuzzles.ts` (17: 8 muy buenos, 4 buenos pero fáciles,
5 que no gustaron). Una jugada es **buena** si después todavía se puede resolver en el óptimo + `--slack` pasos.
- **Ninguna separa bien.** Ni los bits (cuánto hay que adivinar a lo largo de la solución: Σ log2(seguras/buenas)),
  ni los pasos forzados (una sola jugada buena), ni los callejones sin salida (entre 33 % y 98 % en todos), ni la
  jugada obvia (casi siempre mala, en todos).
- Los que no gustaron dan **tanta o más "precisión"** que los buenos: frenar justo antes, de a un paso, es una sola
  jugada buena entre muchas para el solucionador, pero para una persona es obvio porque se ve. Las medidas locales
  miden precisión, no ingenio.
- La que más se acerca es la **cantidad de soluciones óptimas**: 3 de los 5 que no gustaron tienen 240 a 360, y los
  que gustaron entre 2 y 20. Pero los que gustaron se generaron con `--max-solutions 20`, así que eso no prueba que
  la medida funcione: solo que habría descartado esos 3.
- Decisiones (jugadas iguales seguidas cuentan como una) sobre pasos: algo más baja en los que no gustaron (0,58 a
  1), pero también es 1 en dos de ellos.
- Entre "muy buenos" y "buenos pero fáciles" no separa nada.

**Trampas que se ven tarde** (2026-12-11): a lo largo de la solución, las jugadas malas después de las cuales el
héroe todavía puede jugar `--horizon` pasos sin morir. La idea era que los buenos tuvieran **más**; salió **al revés**.
Total a lo largo de la solución, con horizonte 3:

| Nota | Sin herramientas | Con una bomba |
|---|---|---|
| 3 (muy bueno) | 60 enemigos: 7, 1, 4, 14, 12; 20 enemigos: 3 | 28, 22 |
| 2 (fácil) | 20 enemigos: 34, 23, 16, 12 | |
| 1 (no gustó) | 6 y 8 enemigos: 22, 23, 24, 22, 72 | |

- Sin herramientas, **los buenos tienen pocas trampas tardías**: en ellos un error se paga enseguida. En los fáciles
  y en los que no gustaron, muchos errores te dejan sin salida pero seguís vivo un rato: el tablero es un campo
  abierto, no un laberinto. Con horizontes 2 y 5 el orden es parecido.
- Está mezclado con la cantidad de enemigos (con 60 el tablero está lleno y equivocarse mata rápido). Lo único que
  sugiere que no es solo eso: con 20 enemigos, el muy bueno tiene 3 y los fáciles de 12 a 34. Pero es uno solo.
- Con bomba no funciona (28 y 22, y son muy buenos): la bomba sirve para sobrevivir, así que la medida la cuenta
  como escape.
- Son 17 puzzles y la medida se eligió mirándolos: hace falta probarla con puzzles nuevos, a ciegas.

Los de una bomba que no gustaron (2026-12-11), reconstruidos con la biblioteca de Gustavo: 663338261, 262 y 268
(la corrida empezó en 663338261 y Gustavo jugó los 5). Agregados a `ratedPuzzles.ts` (ahora son 20).

| Nota | Semilla | Pasos | Bits | Callejones a 1 paso | Obvia buena | Trampas tardías |
|---|---|---:|---:|---:|---:|---:|
| 3 | 663338267 | 7 | 8,1 | 47 % | 0/1 | 28 |
| 3 | 663338272 | 10 | 13,4 | 27 % | 1/3 | 22 |
| 1 | 663338261 | 5 | 1,8 | 10 % | 8/9 | 3 |
| 1 | 663338262 | 5 | 1,3 | 8 % | 1/1 | 5 |
| 1 | 663338268 | 6 | 6,8 | 57 % | 6/14 | 19 |

- Con bomba, las trampas tardías van **al revés** que sin herramientas: los que no gustaron tienen menos.
- Los que no gustaron son **cortos y perdonan todo**: casi cualquier jugada sigue sirviendo (bits bajos, pocos
  callejones, la jugada obvia es buena). Es lo que contó Gustavo: se resuelven fácil en más pasos.
- Parece haber **dos formas de que un puzzle no guste**: que perdone todo (la miden los bits y los pasos) y que sea
  largo pero mecánico, acercándose de a un paso (los bits no la ven; quizás las trampas tardías o las soluciones
  óptimas). Puede que haga falta combinar medidas, como propuso Gustavo con `--min-steps`.

**Prueba a ciegas de las trampas tardías (2026-12-11): no se confirmó.** `npm run generate` ahora muestra las
trampas tardías de cada puzzle y acepta `--max-late`. Con `--foes 20 --stock 0,0,0 --min-steps 10 --seed 912000000
--count 20` salieron 20 puzzles de 852 candidatos, con entre 1 y 34 trampas tardías. Se eligieron los 4 con menos y
los 4 con más, y Gustavo los jugó mezclados, sin saber cuál era cuál:

| | Semilla | Trampas tardías | Nota | Comentario |
|---|---|---:|---:|---|
| A | 912000819 | 32 | 2 | fácil pero bien |
| B | 912000647 | 3 | 3 | salvar un enemigo ahora para usarlo después |
| C | 912000228 | 34 | 2 | fácil pero no aburrido |
| D | 912000520 | 1 | 2 | muy fácil, casi todos los pasos son obvios (el primer link estaba roto) |
| E | 912000047 | 30 | 3 | lo resolvió casi de casualidad y no pudo repetirlo |
| F | 912000223 | 8 | 2 | hubo que ingeniárselas al final |
| G | 912000571 | 32 | 3 | no encontró la solución |
| H | 912000681 | 2 | 2 | muy fácil, se ve enseguida |

Con pocas: un 3 y tres 2 (dos de ellos, D y H, "muy fáciles"). Con muchas: dos 3 (los dos que no pudo resolver o
repetir) y dos 2. **Al revés de lo que sugerían los primeros 17**, y a favor de la idea original (más trampas
tardías = más difícil). Pero los primeros 17 decían lo contrario, incluso comparando solo los de 20 enemigos, así que
con 8 puzzles no se puede concluir nada: **no se confirmó**. Los 8 calificados se sumaron a `ratedPuzzles.ts`.

`npm run solve` acepta ahora un link de puzzle en vez del título de un preset (con `--show`, muestra la solución del
autor paso a paso).

Cómo diseñaba Gustavo los puzzles a mano, para tener en cuenta (2026-12-11):
- **Teleport:** llenar de enemigos y una solución esquemática: hacer un poco de lugar con lo poco que se puede mover
  al principio, teletransportarse a un lugar estratégico y terminar. El destino era bastante preciso: donde en pocas
  jugadas se arma un "fuerte" de fuegos que protege en horizontal y vertical, casi siempre cerca de una esquina para
  no ser atacado desde muchos lados. El solucionador, en cambio, encontró soluciones en el medio del tablero, en
  lugares milimétricos que justo forman los fuegos necesarios.
- **Cebos:** herramientas en el piso que tientan pero no son la solución. **No pueden ser siempre cebo**: si no, el
  jugador aprende enseguida a no caer.

**Jugador de vista corta (2026-12-11): no separa.** `scripts/player.ts`, en `npm run metrics` (`--look`, `--runs`,
`--calm`): juega 200 veces cada puzzle mirando 1 a 4 pasos adelante, evitando morir; desempata al azar. Se mide qué
porcentaje de las partidas lo resuelve en el óptimo + 4 pasos.
- **Buscando matar enemigos:** resultados ruidosos y no monótonos (mirar más pasos a veces juega peor: 721312657 da
  78 % con 3 y 40 % con 4). Resuelve muy buenos tan seguido como fáciles. Preferir matar lo lleva por mal camino.
- **Solo evitando morir (`--calm`):** casi nunca resuelve nada. Mirando 4 pasos resuelve más los que perdonan todo
  (los de bomba que no gustaron; D, H y F de la prueba a ciegas, 16 a 48 %) que los difíciles (E y G, 0 %). Pero A y
  C, fáciles, también dan 0 %, y los mecánicos que no gustaron dan poco: para un jugador sin la intuición de una
  persona, "acercarse de a un paso" no es fácil.
- Se confirma que hay dos formas de que un puzzle no guste: que perdone todo (la ven los bits, los pasos y el
  jugador tranquilo) y que sea mecánico (no la ve ninguna medida probada).

**Resumen de las medidas (2026-12-11).** Se buscan contra las notas de Gustavo en `scripts/ratedPuzzles.ts` (28
puzzles). Hay dos formas de que un puzzle no guste: que **perdone todo** y que sea **mecánico**.

| Medida | Resultado |
|---|---|
| Mínimo de pasos | Sirve como piso; se engaña con distancia y con acercarse de a un paso |
| Máximo de soluciones óptimas | Descartaría 3 mecánicos (240 a 360), pero los buenos se generaron con el filtro puesto |
| Decisiones (jugadas iguales seguidas = una) | Débil |
| Bits (cuánto hay que acertar) | Ve los que perdonan todo; no los mecánicos |
| Pasos forzados | No separa |
| Callejones sin salida a 1-3 pasos | No separa |
| Jugada obvia (la que más mata) es buena | Solo en los de bomba que perdonan todo |
| Trampas tardías | Contradictoria; la prueba a ciegas no la confirmó |
| Jugador de vista corta que busca matar | No separa; no es monótono |
| Jugador de vista corta tranquilo | Ve los que perdonan todo; no los mecánicos |

**Cambios de dirección** (idea de Gustavo, 2026-12-11; `fewestTurns` en `solver.ts`, columna `turns`): la menor
cantidad de cambios de dirección entre todas las soluciones óptimas (si hay una solución recta, el puzzle no obliga a
pensar). Quedarse quieto, esperar y las herramientas no cortan la línea. Dividido por los pasos - 1:
- No gustaron, sin herramientas (mecánicos): 0,44 · 0,67 · 0,36 · 0,60 · 0,55 (promedio 0,52).
- Fáciles (nota 2): entre 0,60 y 0,78 (promedio 0,68).
- Muy buenos (nota 3), sin herramientas: entre 0,44 y 0,80 (promedio 0,63); los dos más difíciles de la prueba a
  ciegas (E y G) dan 0,44 y 0,56.
- Algo de señal contra los mecánicos (dos de los cinco quedan abajo de todo), pero se superponen, y **no mide
  dificultad**: los fáciles dan más que los muy buenos.

**Enemigos salvados para después** (2026-12-11; `sparedFoes` en `solver.ts`, columna `spared`): enemigos que en
algún paso se pueden matar enseguida, pero matarlos deja el puzzle sin solución, y la solución los deja vivos y
mueren más tarde chocando con otro enemigo. Nació de lo que más le gustó a Gustavo (B y 755796290). **No separa**:
- Con 20 enemigos, los muy buenos dan 9, 8, 5 y 2, y los fáciles 8, 8, 0, 6, 9, 2, 2, 8 y 2.
- Sube con la cantidad de enemigos (los de 60 dan de 6 a 23, los mecánicos de 6 y 8 enemigos, de 2 a 4): en un
  tablero lleno hay muchos enemigos así, sin que el puzzle sea mejor.
- La definición es demasiado amplia: lo que contó Gustavo (hacer que un enemigo esquive un fuego para estrellarlo
  contra otro) es más sutil que "se podía matar antes y muere después".

**Más puzzles calificados con 20 enemigos** (2026-12-11 a 13), para que las medidas no se confundan con la cantidad
de enemigos. 36 puzzles, todos `--foes 20 --stock 0,0,0 --min-steps 10` (máximo de 20 soluciones óptimas): los 12
que sobraron de la prueba a ciegas (`--seed 912000000`) y 24 nuevos (`--seed 913000000 --count 24`, 1133
candidatos). Gustavo los calificó en una página con los links (artifact "Calificar puzzles"). **Los calificó por
dificultad** (3 difícil, 2 más o menos, 1 fácil): 13, 10 y 13. Por eso están aparte, en `DIFFICULTY_RATED`
(`npm run metrics -- --difficulty`). `metrics` ahora muestra además la correlación por rangos (Spearman) de cada
medida con la nota.

Resultado (con 36, una correlación de ±0,33 o más sería significativa si fuera una sola medida; probamos unas 20):

| Medida | Correlación | Promedio fácil · medio · difícil | Mitad 1 · mitad 2 |
|---|---:|---|---|
| Callejones a 3 pasos (`dead3`) | 0,37 | 83 % · 84 % · 90 % | 0,37 · 0,38 |
| Jugador que busca matar, mirando 4 pasos (`look4`) | -0,36 | 70 % · 50 % · 38 % | -0,48 · -0,22 |
| Soluciones óptimas | -0,32 | 10,8 · 8,4 · 6,9 | -0,31 · -0,41 |
| Las demás | entre -0,29 y 0,24 | | |

- **Por primera vez hay medidas que siguen la nota**, con promedios que suben o bajan en orden y la misma dirección
  en las dos mitades (semillas más bajas y más altas). Las tres tienen sentido: los difíciles tienen más jugadas que
  te dejan sin salida a 3 pasos, el jugador de vista corta los resuelve menos y tienen menos soluciones óptimas.
- Son débiles por separado. Combinadas (suma de rangos) dan 0,55, pero esa combinación se eligió mirando estos mismos
  datos: falta confirmarla a ciegas.
- El jugador tranquilo (`--calm`) no sigue la nota (entre -0,13 y 0).

**Prueba a ciegas de la combinación** (2026-12-13 a 18): a favor, sin ser concluyente. 30 puzzles nuevos (`--foes 20 --stock 0,0,0
--min-steps 10 --seed 914000000 --count 30`, 1016 candidatos), medidos con
`npm run metrics -- --unrated 20:<semillas> --depth 3 --look 4 --runs 200`. Puntaje dentro de la tanda: rango de
`dead3` menos rango de `look4` menos rango de soluciones óptimas. Se eligieron los 6 que da más difíciles y los 6 más
fáciles, mezclados en el artifact "Prueba a ciegas" (semillas, en orden: 914000103, 914000358, 914000598, 914000167,
914000072, 914000051, 914000485, 914000692, 914000100, 914000923, 914000147, 914000360). Con el tablero vertical los links del
artifact se rehicieron transpuestos (2026-12-14): mismos puzzles, girados. Notas de Gustavo, por dificultad:
- Los 6 que predijo difíciles (598, 485, 358, 051, 692, 103): 3 · 3 · 2 · 2 · 2 · 1 (promedio 2,17).
- Los 6 que predijo fáciles (167, 360, 923, 147, 100, 072): 2 · 2 · 2 · 1 · 1 · 1 (promedio 1,50).
- Por azar, una diferencia así o mayor sale un 12 % de las veces. Correlación en los 12 (son los extremos de la tanda,
  lo que la infla): `dead3` 0,52, `look4` -0,62, soluciones óptimas 0,09. Las dos primeras se repitieron; **las
  soluciones óptimas no**, así que salen de la combinación.
- **Sirve más para descartar fáciles que para encontrar difíciles.** Con los 48 calificados, quedarse con `look4` de
  25 % o menos deja 18 (2 fáciles, 7 medios, 9 difíciles) y descarta 30 (15, 9 y 6). El corte se eligió mirando estos
  datos, así que puede rendir menos con puzzles nuevos.
- Quedó como filtro opcional del generador: `npm run generate -- --max-look 25`. Descarta unos dos de cada tres.
- **No va todavía al puzzle del día**: se midió con 20 enemigos y el del día usa de 50 a 60, donde el jugador se
  comporta distinto (721312657, de 60 y muy bueno, da 40 %). Antes hay que calificar por dificultad una tanda de 50
  a 60.

**Tanda de 50 a 60 enemigos** (2026-12-18), para ver si `--max-look 25` sirve en el puzzle del día. 24 puzzles con los
filtros del puzzle del día (`--stock 0,0,0 --min-steps 10`), sin filtrar por dificultad, 2 o 3 por cada cantidad de
enemigos. Gustavo los calificó por dificultad sin saber qué daba cada uno: 5 difíciles, 8 más o menos, 11 fáciles
(`DAILY_RATED` en `scripts/ratedPuzzles.ts`; `npm run metrics -- --daily --look 4 --runs 200`).
- **El corte del 25 %, fijado antes de tener las notas, no pasó la prueba.** Lo pasan 8 (3 fáciles, 2 medios, 3
  difíciles; promedio 2,00) y quedan afuera 16 (8, 6, 2; promedio 1,63): p de una cola 0,21, correlación -0,14 (con 20
  enemigos era cerca de -0,4). Además descarta 916052094, uno de los que más gustó (da 100 %). **No va al puzzle del día.**
- **`dead3` (callejones sin salida a 3 pasos) sí se repite**: correlación 0,41 (p de una cola 0,025), parecida a la de
  20 enemigos (0,37, y 0,52 en la prueba a ciegas).
- ✅ Corte `dead3 ≥ 80 %` (va al puzzle del día, ver abajo), elegido mirando las notas: en los 72 calificados pasan 54 (17 fáciles, 18 medios, 19
  difíciles) y quedan afuera 18 (11, 6, 1). Sirve para descartar fáciles, no para asegurar difíciles.
- Difícil y lindo no son lo mismo: dos de los 3 llevan la nota "no es tan difícil, pero me gustó" (el "fuerte", y dejar
  que dos enemigos te acompañen para matarlos después), y varios 1 y 2 son "fácil pero lindo".
- 916052094 quedó como preset, "The fort" (título y descripción provisorios).
- Las soluciones con pasos contra el borde (que valían como quedarse quieto) ya no salen: desde el #61 esa jugada no se
  hace. Las de 8 de los 24 links de la página tenían alguno y ya no abren ("link inválido"; le pasa a cualquier link
  compartido antes del #61 cuya solución tenga uno); los puzzles y sus pasos mínimos son los mismos.

✅ **Cerrada la búsqueda de una medida de dificultad** (2026-12-18, Gustavo). Queda lo que sirvió (`dead3`) y se
acepta que unos días salgan más fáciles y otros más difíciles. Las calificaciones y las medidas de `scripts/` se quedan
(no van al juego), por si se retoma.

Si se retoma, propuestas nunca probadas contra las notas: que cada herramienta haga falta (es filtro del generador),
tableros distintos por paso, enemigos de relleno, soluciones casi óptimas (cuántas hay con el óptimo + 1 o 2).

Después: teleport con muchos enemigos y cebos en el piso.

Ideas para una v2, según lo que se vea:
- búsqueda local: tomar un tablero casi bueno, cambiarle una cosa (mover, sacar o agregar un enemigo o una
  herramienta), volver a resolverlo y quedarse con el cambio si mejora (lo que haría una persona a mano);
- otras medidas: que la jugada "obvia" (la que mata más enemigos de entrada) no sea la buena, la proporción de
  primeras jugadas que llevan al óptimo, sacar enemigos de relleno;
- una tabla precalculada para el puzzle del día, si hace falta (ver abajo).

**Puzzle del día, v1** (2026-12-14, #46; la UI es #47, de Nico). Decisión en `docs/reglas-del-juego.md` (sección 7).
- Al motor: `src/engine/search.ts` (solución más corta y conteo de soluciones, antes en `scripts/solver.ts`),
  `src/engine/randomBoard.ts` (movido de `scripts/`), `src/engine/generator.ts` (`evaluateCandidate`, `findPuzzle`,
  opciones optativas con `GENERATOR_DEFAULTS`) y `src/engine/dailyPuzzle.ts` (`dailyPuzzle`, `dailyKey`).
  `scripts/` los importa de ahí; en `scripts/solver.ts` quedan las medidas.
- Con el tablero vertical (26×22, de Nico), `randomPuzzle` arma el tablero horizontal y lo transpone: cada semilla
  da el mismo puzzle que antes, girado, y las notas de `scripts/ratedPuzzles.ts` siguen valiendo.
- Medido antes de decidir: simulando 40 días en la PC, mediana 6 s, el 90 % menos de 18 s, el peor 29 s; un iPhone
  tardó 0,76 veces lo de la PC. ~60 % del tiempo se va en descartar tableros sin solución en 12 pasos.
- **Filtro de callejones sin salida** (2026-12-18): `minDeadEnds: 80` en `DAILY` (opción del generador, 0 = sin filtro;
  `--min-dead-ends` en `npm run generate`). Calcularlo cuesta poco (0,5 s por día); lo caro es que descarta puzzles y
  hay que buscar otros: solo, subía el promedio 68 %.
- **Para pagarlo, `shortestSolution` busca por niveles** (cada estado se juega una sola vez) en vez de empezar de cero en
  cada profundidad: unas 6 veces más rápida, con la misma solución (1390 de 1391 tableros; el otro antes se pasaba del
  presupuesto). Con las dos cosas, los mismos 40 días (5 procesos a la vez en la PC): promedio de 12,6 a 6,0 s,
  mediana de 10,3 a 3,8, 90 % de 24,5 a 15,8, peor de 57 a 28. No se volvió a medir en un teléfono.
- Cambia el puzzle de casi la mitad de los días (17 de 40).
- UI (2026-12-16, #47, rama `daily-puzzle`): se genera en un Web Worker al abrir la app (`src/ui/dailyWorker.ts`) y
  se guarda en localStorage con tu mejor resultado (`src/ui/daily.ts`, `storage.ts`: una sola entrada, la de hoy).
  Se llega desde el menú, el banner y la primera sección de Puzzles. Probado en Chrome (dev y build): en la PC tardó
  unos 3 s.

### 6. Campaña

Decisiones en `docs/reglas-del-juego.md` (sección 7, "Campaña").

#### 6a. ✅ Motor (Gustavo, 2026-12-27, rama `campaign-engine`)

- **Cambiar el orden**: mover un renglón en `ORDER` (`src/engine/campaign.ts`). Un test avisa si falta o se repite un
  puzzle. Lo que resolvió cada uno no se pierde. El orden de ahora es un borrador.
- **Agregar un puzzle**: en `presets.ts`, con un id nuevo, su clase (`lesson`, `challenge` o `fancy`) y los textos en
  todos los idiomas (si falta uno, no compila), y su id en `ORDER`. El id no se cambia nunca: con él se guarda lo que
  resolvió cada jugador (los 13 que ya estaban conservan el que tenían, así que no se pierde nada).
- **Desbloqueo**: `openPresets`; cuántos sin resolver hay abiertos es `Settings.CAMPAIGN_OPEN_PUZZLES` (4). No se
  guarda: sale de los resueltos (los que tienen solución propia o mejores marcas).
- Lo que da a la UI, en cada entrada de la biblioteca que es un preset (`entry.campaign`):
  - `number`: su lugar en la campaña, desde 1. Cambia si se cambia el orden.
  - `open`: si se puede jugar. El motor no impide jugar uno cerrado; lo hace la UI.
  - `kind`: en los `fancy` no se muestran los pasos del autor.
  - `texts[lang]`: título y descripción. `entry.puzzle` los trae en inglés; para mostrarlos o compartirlo en el idioma
    del jugador, `setTexts(entry.puzzle, entry.campaign.texts[lang])`. Un link con los textos en cualquiera de los
    idiomas se reconoce como el preset.
  - `guide`: los pasos con indicación. `nextHint(entry.puzzle, entry.campaign.guide, jugadas)` da la próxima jugada a
    mostrar (`action`: mover, caminar, esperar, bomba, o teleport guiado con su `target`) y su texto por idioma, si
    tiene; `undefined` si no hay indicación o el jugador se salió del camino. Al deshacer, vuelve.
- Y en cada entrada de la biblioteca, sea o no de la campaña, `entry.solved` (2027-01-01): si el jugador la resolvió. No se
  guarda: sale de la solución propia o de las mejores marcas (o, en un puzzle propio, de que tenga solución). Es mejor que
  mirar solo `bestScores`, como hace hoy la lista: resolver sin anotarse en las marcas también cuenta.
- La UI todavía no usa nada de esto: por ahora solo cambia el orden de la lista. El desbloqueo necesita #42 (si no,
  resolver con *Omitir* no cuenta).

#### 6b. Puzzles nuevos (Gustavo, en curso, rama `campaign-puzzles`)

- ✅ **Compilador de figuras** (2026-12-29): `npm run compose -- <figura>` (`scripts/composePuzzle.ts`). De un dibujo
  hecho con fuegos (en `FIGURES`) calcula por dónde camina el héroe y dónde empiezan los enemigos. Se apoya en que dos
  enemigos solo chocan en la fila o la columna del héroe. Da el tablero y la solución como van en `presets.ts`, y un link
  para probarlo. Con `--seed` da otras versiones.
- ✅ **Fancy**, con todas sus jugadas guiadas: *Carousel* (caminar en círculo arma el fuerte, y después 33
  enemigos se estrellan contra él), *Heart* y *Smile* (se dibuja con una sola caminata, que termina lejos del dibujo).
  Gustavo los jugó; *Heart* quedó como estaba, y los otros dos se rehicieron con sus observaciones.
- ✅ **Lección 1**, con guía: *Row and column*, con el tablero de Gustavo. Sin moverse: dónde chocan dos enemigos (en la
  fila o en la columna del héroe) y que un fuego también los mata. Reemplaza a las dos primeras que se habían hecho.
- ✅ **Las otras 6 lecciones** (2026-12-29), con todas sus jugadas guiadas: *Shield* (ponerse detrás de un fuego), *Walk
  and wait* (una caminata es un solo paso, y se detiene justo antes de morir), *Six bricks* (un fuerte de 6 fuegos), *Two
  bombs* (la chica limpia, la grande deja fuegos), *Save it* (moverse para que un enemigo esquive el fuego, porque hace
  falta para chocar con otro) y *To the corner* (teleport guiado). Las de herramientas van antes del primer desafío que
  las usa. Un test comprueba que el error del que avisa cada una no la resuelve.
- ✅ **23 desafíos** (2027-01-01), de los que Gustavo calificó en `scripts/ratedPuzzles.ts`, sobre todo los que anotó que
  le gustaron. Incluye los dos en que hay que salvar a un enemigo ahora para usarlo después (755796290, *Old friends*, y
  912000647, *Not yet*), que van después de la lección *Save it*. Al final de la lista van, además, 4 que resolvió
  una vez y no pudo repetir (o le costó) y los 7 que no pudo resolver. Títulos y descripciones provisorios. Con ellos la
  campaña tiene 46 puzzles.
- Falta: ordenar la lista jugando.

#### 6c. UI (Nico)

La campaña en la biblioteca con los puzzles cerrados, los textos por idioma, las indicaciones de la guía sobre el
tablero, y el fin de la partida sin tapar el tablero (💡, a acordar).
