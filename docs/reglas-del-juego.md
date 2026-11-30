# Chase — reglas, descripción y diseño

> Reconstruido a partir del código de `chase/` (Python + Brython, el intento "jugable"),
> `ch2/` (port a JS incompleto) y `puzzles.pdf` (capturas de la versión Palm).
> Donde el código y la intención pueden no coincidir, está marcado con **❓** y listado
> al final en "Preguntas abiertas".

## 1. Descripción general

Juego de tablero por turnos. Un héroe está en una grilla rodeado de enemigos
("cy-critters" en la Palm, `Ω` en pantalla) que en cada turno dan un paso hacia él.
El héroe no puede atacarlos directamente: tiene que **moverse para que los enemigos
choquen entre sí** o contra el fuego, y usar algunas herramientas (bombas, teletransportes).

Dos modos:

- **Libre (FREE)**: niveles generados al azar, cada vez con más enemigos. Se juega hasta morir. Puntaje = enemigos destruidos.
- **Puzzle (PUZZLE)**: un tablero diseñado a mano, con herramientas limitadas. El objetivo es eliminar a todos los enemigos **en la menor cantidad de pasos posible** y compararse con el autor (y con otros que lo resolvieron).

Modos previstos en el código pero no implementados: **EDIT** (editor de puzzles) y **REPLAY** (reproducir una solución).

## 2. Tablero

- Grilla de **22 filas × 26 columnas** (`BOARD_DIM = (26, 22)`).
- Si la pantalla es vertical (alto > ancho) se usa **26 filas × 22 columnas**: el tablero se **transpone** (fila↔columna). En modo puzzle las coordenadas del puzzle y las de la solución grabada también se transponen. ❓
- Los bordes son paredes: si el héroe intenta salir, se queda en el borde (y el turno igual transcurre). Existe la opción `DIE_BEYOND_EDGES` (morir al salir) pero está desactivada.
- Cada celda contiene como mucho un objeto.

## 3. Objetos del tablero

| Objeto | Símbolo texto | Prioridad | Se mueve | Comentario |
|---|---|---|---|---|
| Héroe (`Hero`) | `·` | 10 | lo mueve el jugador | |
| Enemigo (`Foe`) | `Ω` | 50 | 1 paso por turno hacia el héroe | |
| Fuego (`Fire`) | `Ξ` | 80 | no | Queda donde chocan dos enemigos o donde explota una bomba grande |
| Héroe muerto (`DeadHero`) | `X` | 90 | no | Marca dónde murió |
| Herramienta en el piso (`BoardTool`) | `v`, `b`, `s`, `Θ` | 0 | no | Bomba chica, bomba grande, teleport seguro, teleport guiado |

### Regla de colisiones (el corazón del motor)

Cuando dos objetos terminan en la misma celda, **se queda el de mayor prioridad y el otro muere**
(con empate, gana el que ya estaba). Con eso salen casi todas las reglas:

- Enemigo llega a la celda del héroe → muere el héroe (fin de la partida).
- Héroe se mete en un fuego → muere el héroe.
- Enemigo choca con fuego → muere el enemigo (+1 punto).
- Héroe pisa una herramienta → la herramienta "muere" y **se suma al stock** del héroe (sonido de herramienta).
- Enemigo pisa una herramienta → la herramienta se destruye (se la "roba").
- **Caso especial**: dos enemigos en la misma celda → **mueren los dos** (+2 puntos) y en su lugar aparece un **fuego**.

## 4. El turno

Cada acción del jugador es un turno (o varios, con movimiento repetido):

1. El héroe hace su paso (moverse en una de 8 direcciones, o quedarse quieto).
2. Todos los demás objetos hacen su paso, en orden:
   - Cada enemigo avanza 1 celda hacia el héroe: en fila `sign(heroRow - row)` y en columna `sign(heroCol - col)` (o sea, se mueve en diagonal si hace falta). No esquivan nada.
   - Fuegos, herramientas y héroe muerto se quedan quietos (pero "se reubican" en la grilla y ahí se resuelven colisiones).
3. Se resuelven colisiones según prioridad (ver arriba).
4. Si no quedan enemigos: en modo libre, **pasa de nivel**; en puzzle, **puzzle resuelto**.
5. Si el héroe murió: se dibuja el héroe muerto, sonido de derrota, fin de la partida.

Implementación: la grilla se vacía al inicio de cada turno y se vuelve a llenar a medida que cada objeto da su paso (así los enemigos se mueven "simultáneamente").

### Movimiento repetido (Shift / swipe largo / doble tap)

Se repite el paso en la misma dirección **mientras la celda siguiente sea vacía y segura** (segura = no hay enemigo en las 8 vecinas, no es fuego ni enemigo, no está fuera del tablero). Es un movimiento "seguro": frena antes del peligro.
Con dirección (0,0) equivale a "esperar hasta que un enemigo quede adyacente" (el puzzle *Wait* se resuelve en 1 paso así).
**Cuenta como 1 paso** para el contador de pasos.

## 5. Herramientas

| Herramienta | Tecla | Stock inicial (libre) | Efecto |
|---|---|---|---|
| Teleport | `T` | infinito | Lleva al héroe a una celda vacía al azar (puede quedar al lado de un enemigo). |
| Teleport seguro | `S` | 2 | Lleva a una celda vacía al azar **sin enemigos adyacentes**. |
| Teleport guiado | `G` | 2 | Activa un modo "mira": el jugador hace click/tap en la celda destino. Se puede elegir cualquier celda (incluso peligrosa). |
| Bomba chica | `V` | 2 | Destruye todo lo que hay en las 8 celdas vecinas, **menos el fuego** (incluye herramientas del piso). Los enemigos destruidos suman puntos. |
| Bomba grande | `B` | 2 | Igual que la chica, pero **deja un fuego** en cada celda donde había un enemigo. |

- Después de usar cualquier herramienta, **los enemigos dan un paso** (el uso cuenta como turno y como 1 paso).
- Stock máximo: 5 por herramienta (`MAX_TOOL_STOCK`). Valor especial "infinito" = 100; `-1` = herramienta deshabilitada (el botón se oculta).
- El stock se conserva de un nivel al siguiente.
- La interfaz muestra el stock con 5 circulitos (o un símbolo de infinito).

## 6. Modo libre

- Nivel `n` → `min(0 + 5·n, 250)` enemigos.
- Héroe, enemigos y herramientas se ubican al azar en celdas vacías. (El héroe se ubica primero; un enemigo puede caer adyacente. ❓)
- Herramientas en el piso por nivel: para cada tipo (V, B, S, G), cantidad = `max(0, int(normal(μ=0, σ=1)))` → ~16% de chance de que aparezca al menos una de cada tipo.
- Al terminar un nivel, las herramientas que quedaron en el piso se **recolectan automáticamente**.
- Puntaje = enemigos destruidos (acumulado). High score en memoria (no se persiste). ❓
- Se muestra también la "seguridad" del tablero: proporción de celdas vacías que son seguras (se usaba para debug y para evitar un loop infinito en el teleport).
- Fin: el héroe muere. Cualquier acción posterior pregunta "¿Nueva partida?".

## 7. Modo puzzle

### Qué es un puzzle

- Posición inicial fija de: héroe (`H`), enemigos (`X`), fuegos (`F`) y herramientas en el piso: bomba chica (`V`), bomba grande (`B`), teleport guiado (`G`). (No hay teleport seguro en el piso.) ❓
- Stock inicial de **bomba chica, bomba grande y teleport guiado**. El teleport normal y el seguro están **deshabilitados**. ❓
- Título, autor, mensaje ("Try this one first...").
- Cantidad de pasos en que lo resolvió el autor.
- El objetivo: eliminar a todos los enemigos sin morir, en la menor cantidad de pasos. **Se gana igual con más pasos**, pero solo con pasos ≤ autor se puede "responder".
- En pantalla, en vez de nivel/puntaje se muestra: enemigos restantes y pasos.

Al ser todo determinístico (no hay teleport al azar), un puzzle + una secuencia de jugadas siempre da el mismo resultado → **una solución se puede reproducir y verificar**.

### Cómo se comparte (versión web)

> **El formato no es definitivo.** Lo que sigue describe cómo lo hacía `chase/`, como referencia.
> En `ch3` se va a reemplazar por algo estándar: el puzzle como objeto (JSON) → comprimido →
> codificado en **base64url** (caracteres seguros para URL, ilegible a simple vista), con un número de versión.
> Lo que sí se conserva es la idea: puzzle + soluciones viajan completos en la URL, sin back.

Todo viaja en la URL: `?puzzle=<integridad>/<autor>/<título>/<mensaje>/<solAutor>/<editPass>/<respondedor>/<respuesta>/<solRespuesta>/<herramientas>/<objetos>`

- Textos ofuscados con un cifrado de sustitución (`encode`/`decode`) y url-encoded.
- `integridad` = MD5 del resto (en base 26 con letras a–z), para que no se pueda editar a mano. Existe también una "god password" que salta la verificación.
- `herramientas`: 3 letras (a=0, b=1, …) = stock de V, B, G.
- `objetos`: una letra de tipo (`V B G X H F`) seguida de pares fila/columna, cada coordenada en una letra (a=0…z=25).
- Soluciones: cada jugada son 3 caracteres:
  - `m` + dr + dc (movimiento simple; `j`/`k`/`l` = −1/0/+1) — `M` si es repetido.
  - `G` + fila + col (teleport guiado).
  - `V` / `B` + fila + col (bomba chica/grande en la posición del héroe).
  - Pasos = largo / 3.
  - Ojo: en los presets la "solución del autor" es relleno (`123456...`), solo sirve para que el largo dé la cantidad de pasos. No hay soluciones reales grabadas.

### Flujo implementado en la web

1. Se abre la URL → tarjeta con título, mensaje, autor y "resuelto en N pasos".
2. Se juega. Si muere, se puede reiniciar el puzzle o pasar al modo libre.
3. Al resolverlo:
   - Si pasos > autor: "Good job, you can do better".
   - Si pasos ≤ autor: formulario (nombre + mensaje) → se genera una URL con la respuesta y la solución grabada y se **copia al portapapeles** para mandársela al autor.
4. Si la URL trae una respuesta: tarjeta "También lo resolvió X en N pasos" con botones *Jugar*, *Ver la solución del respondedor* (**no implementado**, solo cierra la tarjeta) y *Modo libre*.

### Lo que tenía la Palm (según `puzzles.pdf`) y falta en la web

- **Tabla de HiScores por puzzle** ("Solved by / Steps", varios resolvedores). En la web solo viaja un respondedor.
- Botón **Ed** (editor de puzzles).
- Botón de **guardar** y botón **◀◀** (replay, supongo).
- Botón **W** (❓ ¿wait/esperar?).
- Lista de puzzles presets: Easy, Wait, Lothlorien/Rucaco, Tronador, Gravity, Snow, Solve this one, Mendieta, Two ways, El Renegau, Taxi!!, Walk (están codificados en `chase/puzzle.py` y `Puzzles.txt`).

## 8. Controles (versión web)

| Acción | Teclado | Táctil / mouse |
|---|---|---|
| Moverse 1 paso | flechas (combinables para diagonal), numpad 1–9, Home/End/PgUp/PgDn (diagonales) | swipe en la dirección (8 direcciones) |
| Quedarse quieto | Espacio, Enter, 5 | tap |
| Movimiento repetido | Shift + movimiento | swipe largo (>15 celdas) o doble tap (<250 ms) |
| Teleport / seguro / guiado | T / S / G | botones |
| Bomba chica / grande | V / B | botones |
| Nueva partida | N | botón |
| Teleport guiado (en modo mira) | — | click/tap en la celda destino |

Otros elementos de UI: pantalla de título ("press any key"), panel de instrucciones, sonido on/off, tarjetas modales (hasta 3 botones), sonidos (fuego, herramienta, subir de nivel, perder). Animación: cada paso dura 150 ms.

## 9. Diseño del código (tu idea, según `chase/`)

```
BoardObject            row, col, priority, alive, id, step(), die(killer)
 ├─ Hero               step(dr, dc)
 ├─ Foe                step(heroRow, heroCol); choque Foe-Foe → Fire; die() suma puntos
 ├─ Fire
 ├─ DeadHero
 └─ BoardTool          die(killer=Hero) → suma al stock
     ├─ SmallBomb, BigBomb, SafeTeleport, GuidedTeleport

Board (motor)          grid, boardObjectList, hero, level, score, steps, toolStock, mode, puzzle
                       newGame, newLevel, move(dr, dc, repeat), teleport(safe, guided, coords),
                       bomb(big), notSafe, notEmpty, calculateSafeness, placeBoardObjects, loadPuzzle
Puzzle                 parseo/serialización de la URL, integridad, presets
GUI                    dibujar/mover/borrar objetos, input, tarjetas, sonidos
```

Lo bueno, que vale la pena conservar:
- La jerarquía de `BoardObject` con **prioridades** resolviendo colisiones de forma genérica.
- La grilla reconstruida en cada turno (movimiento simultáneo).
- El formato de solución como lista de jugadas → reproducible.

Lo que te complicó la vida (y conviene cambiar):
- **El motor llama directamente a la GUI** (`self.gui.draw`, `translate`, `sndFire`, `showCard`...) y la GUI programa todo con `set_timeout` acumulando tiempos de animación. Motor, animación y diálogos quedaron enredados → difícil de testear y de que otra persona (tu hijo) toque el front sin romper el motor.
- La lógica de "en qué pantalla estoy" (título, tarjeta, instrucciones, jugando) está dispersa en binds/unbinds de eventos.

### Bugs/rarezas encontradas

- `Board.__init__` usa la variable global `puzzle` en vez de `self.puzzle` (funciona de casualidad).
- `ch2` es una traducción a medias: mezcla sintaxis Python y JS, no corre.

## 10. Preguntas abiertas (lo que está "en tu cabeza")

1. **Editor de puzzles**: ¿cómo debería funcionar? ¿Colocar objetos con click, elegir el stock de herramientas, escribir título/mensaje, y luego *jugarlo* para grabar la solución del autor (y así probar que tiene solución)? ¿Para qué era el `editPass`?
2. **HiScores**: ¿volvemos a la tabla de la Palm (varios resolvedores por puzzle)? ¿Dónde se guarda: en la URL (se va encadenando), en el navegador (localStorage) o en un servidor?
3. **Replay**: ¿"ver la solución" es una reproducción animada paso a paso?
4. **Lista de puzzles**: ¿cómo elige el jugador un puzzle? ¿Menú con los presets? ¿Puzzles "desbloqueables"?
5. **Herramientas en puzzle**: ¿está bien que solo existan V, B y G (sin teleport normal ni seguro, que son al azar)? Supongo que sí porque rompen el determinismo, pero confirmalo.
6. **Conteo de pasos**: ¿usar una bomba o un teleport cuenta 1 paso? ¿Un movimiento repetido cuenta 1? (hoy: sí y sí)
7. **Anti-trampa**: el MD5 + cifrado se puede saltear desde el navegador. Propuesta: **verificar la respuesta reproduciendo la solución** con el motor (si la solución no elimina a todos, no vale). ¿Te sirve? ¿Hace falta seguir ofuscando los textos?
8. **Orientación**: ¿seguimos transponiendo el tablero en vertical, o tablero fijo y que escale?
9. **Modo libre**: ¿el héroe debería arrancar siempre en una celda segura? ¿Persistimos el high score?
10. **Bomba chica**: ¿está bien que destruya las herramientas del piso vecinas?
11. **Palm**: ¿qué era el botón **W**? ¿Había alguna regla en la Palm que no esté en la versión web (tamaño de tablero, puntaje, otras herramientas)?
12. ¿Algo más del modo puzzle que te guste y no esté acá?
