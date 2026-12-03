# ⚠️ SOLO REFERENCIA — código viejo, no se usa

Esta carpeta guarda copias de intentos anteriores del juego **solo para consultarlos**:
ver cómo se resolvió algo, ya sea para hacerlo igual o para **no** hacerlo igual.

- **No** se compila, **no** se testea, **no** se importa desde `src/`.
- **No** se modifica: es una foto del momento en que se copió.
- No es la fuente de verdad. Las reglas y decisiones vigentes están en
  [`docs/reglas-del-juego.md`](../docs/reglas-del-juego.md). Si el código de acá contradice ese documento, vale el documento.

## `chase/`

Primer intento web (2022): Python corriendo en el browser con [Brython](https://brython.info/), con el front en
HTML/CSS. Es la versión "jugable": el modo libre funciona y el modo puzzle está a medias (se pueden jugar puzzles
por URL; no hay editor ni replay).

- Origen: repo `GusEscanda/chase`, commit `49003f8` ("double tap now is one step").
- Copiado: solo el código fuente y los textos. Los assets (imágenes y sonidos) ya están en `public/assets/`.
  Quedaron afuera `puzzles.pdf` (capturas de la versión Palm, 24 MB, nunca estuvo en el repo) y una carpeta de
  sonidos descartados.

| Archivo | Qué tiene |
|---|---|
| `chase.py` | El motor: `BoardObject` y subclases (`Hero`, `Foe`, `Fire`, herramientas), `Board` (turno, teleports, bombas, niveles, puzzles) y el arranque |
| `constant.py` | Constantes: herramientas, prioridades, métricas del juego, ids de HTML y clases CSS |
| `puzzle.py` | Clase `Puzzle`: parseo/serialización de la URL, integridad MD5, presets |
| `util.py` | Conversión a base 26 (`a`–`z`) y el cifrado de sustitución de los textos |
| `ui.py` | La GUI con Brython: dibujo, animación con timeouts, input (teclado, mouse, touch), tarjetas, sonidos |
| `index.html`, `css/`, `js/` | El front |
| `Puzzles.txt` | Los presets como URLs (formato viejo) con título y pasos del autor |
| `CHANGELOG.md`, `todo.txt` | Notas de trabajo entre Gustavo y Nico |
| `palm/` | Capturas de la versión **Palm** (la original), extraídas de `puzzles.pdf` |

### Capturas de la Palm (`chase/palm/`)

Fotos de la pantalla en modo puzzle. Arriba: título del puzzle, enemigos restantes, puntaje, sonido e info.
Abajo del tablero, los botones: **W** (caminar), **b** (bomba chica), **B** (bomba grande), **X** (teleport guiado),
cada uno con su stock (`-` = 0); después **Ed** (editor), **guardar** y **◀◀** (❓ replay o reiniciar).

| Archivo | Qué muestra |
|---|---|
| `puzzle-message.jpg` | Mensaje al abrir el puzzle *Easy*: descripción, cantidad de enemigos, autor |
| `puzzle-board.jpg` | Tablero de *Easy*: héroe en el centro y 6 enemigos (`Ω`) |
| `puzzle-board-tools.jpg` | Tablero de *Solve this one*: 78 enemigos, 3 bombas grandes en el piso (`B`) y 1 teleport guiado en stock (`X1`) |
| `puzzle-hiscores.jpg` | Tabla de mejores marcas del puzzle (*Solved by / Steps*) |

`ch2` (segundo intento, port a JS) no se copió: quedó a medio traducir y no aporta nada que no esté acá.
