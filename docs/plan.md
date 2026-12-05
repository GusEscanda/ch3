# Plan y estado

> Dónde estamos y qué sigue. Se actualiza al cerrar cada etapa.

## Estado (2026-12-04)

- ✅ Reglas y decisiones de diseño reconstruidas y discutidas: [`reglas-del-juego.md`](reglas-del-juego.md).
  Queda 1 pregunta pendiente (P6, orientación) al final del documento; no bloquea el motor del modo libre.
- ✅ Esqueleto del proyecto: Vite + TypeScript estricto + Vitest, Node vía nvm, repo en GitHub (`GusEscanda/ch3`).
- ✅ Código de `chase/` y capturas de la Palm copiados en [`reference/`](../reference/README.md) para consulta.
- ⏳ Todavía no hay código del motor: `src/engine/` tiene solo `constants.ts` y un test de prueba.
- Nico (front/UI) todavía no empezó a trabajar.

## Próximos pasos

### 1. Motor del modo libre (Gustavo)

Decisiones a aplicar (ver `reglas-del-juego.md`):
- Tabla de choques explícita en vez de prioridades (sección 3) ✅.
- Stock de herramientas como mapa de herramientas habilitadas, con `Infinity` (sección 5) ✅.
- El turno siempre se completa, también cuando muere el héroe, y esos choques suman puntos (sección 3) ✅.
- Caminar exacto: simular el paso siguiente y frenar solo si moriría (sección 4) ✅. Además frena siempre al llegar
  al borde y cuando no quedan enemigos, y al juntar una herramienta según `Settings.WALK_STOPS_ON_TOOL` (ya está en
  `constants.ts`, en `true`) ✅.
- Cada jugada cuenta 1 paso, caminar incluido (sección 4) ✅.
- Azar inyectable (generador con semilla) para tests reproducibles.
- La API devuelve nuevo estado + lista de eventos; nada de DOM ni timers.

Orden sugerido, cada parte con sus tests:
1. Modelo: tablero, objetos, estado de la partida.
2. Choques y turno (movimiento del héroe y de los enemigos).
3. Caminar.
4. Herramientas: bombas, teleports (común, seguro, guiado).
5. Niveles del modo libre: generación, recolección de herramientas, puntaje, seguridad del tablero.

Por eso `constants.ts` tiene que cambiar: hoy todavía tiene `Priority` y `TOOL_INFINITE = 100` / `TOOL_DISABLED = -1`
copiados de `chase/` (y `constants.test.ts` los prueba); se reemplazan por la tabla de choques y el stock con `Infinity`.
Ojo: `Settings` tiene `BOARD_ROWS: 22, BOARD_COLS: 26` (horizontal, como `chase/`); la orientación (P6) sigue abierta,
así que conviene que el motor no dependa de cuál es cuál.

### 2. Front mínimo jugable (Gustavo)

Lo justo para jugar el modo libre en el browser: dibujar el tablero, teclado, botones de herramientas, animación
básica a partir de los eventos. Nico lo pule después.

### 3. Modo puzzle

Formato y codificación de puzzles (JSON → compresión → base64url), carga de presets (transpuestos si hace falta),
verificación por replay, biblioteca en localStorage, tabla de mejores marcas, editor, replay, reiniciar.
Decidido (sección 7): la solución del autor viaja en el link solo para verificar en silencio que el puzzle tiene
solución y nunca se muestra al desafiado; cada puzzle de la biblioteca guarda su `origin` (propio / recibido / preset)
y editar uno recibido o un preset crea una copia borrador sin solución; no hay `editPass`; no hay deshacer por ahora.
