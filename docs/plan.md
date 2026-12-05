# Plan y estado

> Dónde estamos y qué sigue. Se actualiza al cerrar cada etapa.

## Estado (2026-12-04)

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
- Nico (front/UI) todavía no empezó a trabajar.

## Próximos pasos

### 1. Motor del modo libre (Gustavo)

Decisiones a aplicar (ver `reglas-del-juego.md`):
- Tabla de choques explícita en vez de prioridades (sección 3) ✅.
- Stock de herramientas como mapa de herramientas habilitadas, con `Infinity` (sección 5) ✅.
- El turno siempre se completa, también cuando muere el héroe, y esos choques suman puntos (sección 3) ✅.
- Caminar exacto: simular el paso siguiente y frenar solo si moriría (sección 4) ✅. Además frena siempre al llegar
  al borde y cuando no quedan enemigos, y justo antes de juntar una herramienta según `Settings.WALK_STOPS_ON_TOOL` (ya está en
  `constants.ts`, en `true`) ✅.
- Cada jugada cuenta 1 paso, caminar incluido (sección 4) ✅.
- Azar inyectable (generador con semilla) para tests reproducibles.
- La API devuelve nuevo estado + lista de eventos; nada de DOM ni timers.

Orden sugerido, cada parte con sus tests:
1. ✅ Modelo: tablero, objetos, estado de la partida.
2. ✅ Choques y turno (movimiento del héroe y de los enemigos).
3. ✅ Caminar.
4. ✅ Herramientas: bombas, teleports (común, seguro, guiado).
5. ✅ Niveles del modo libre: generación, recolección de herramientas, puntaje, seguridad del tablero.

La orientación (P6) sigue abierta: el motor no depende de ella (el tamaño del tablero viaja en `GameState`).
El azar pasa por el generador con semilla de `random.ts`, cuyo estado se guarda en `GameState`, así `applyAction`
sigue siendo puro y reproducible. Los niveles van a necesitar además una distribución normal (herramientas en el piso).

### 2. Front mínimo jugable (Gustavo)

Lo justo para jugar el modo libre en el browser: dibujar el tablero, teclado, botones de herramientas, animación
básica a partir de los eventos. Nico lo pule después.

Al tenerlo jugable, revisar las decisiones provisorias de `reglas-del-juego.md` (por ahora, P7: teleport seguro sin
celdas seguras).

### 3. Modo puzzle

Formato y codificación de puzzles (JSON → compresión → base64url), carga de presets (transpuestos si hace falta),
verificación por replay, biblioteca en localStorage, tabla de mejores marcas, editor, replay, reiniciar.
Decidido (sección 7): la solución del autor viaja en el link solo para verificar en silencio que el puzzle tiene
solución y nunca se muestra al desafiado; cada puzzle de la biblioteca guarda su `origin` (propio / recibido / preset)
y editar uno recibido o un preset crea una copia borrador sin solución; no hay `editPass`; no hay deshacer por ahora.
