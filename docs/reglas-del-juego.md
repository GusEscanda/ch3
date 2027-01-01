# Chase — reglas, descripción y diseño

> Documento **para desarrolladores**: describe las reglas del juego, cómo estaban implementadas
> en los intentos anteriores y lo que vamos decidiendo para `ch3`. No es el texto de ayuda para el jugador.
>
> Fuentes: código de `chase/` (Python + Brython, el intento "jugable"; copia en [`reference/chase/`](../reference/README.md)),
> `ch2/` (port a JS incompleto), `puzzles.pdf` (capturas de la versión Palm) y las respuestas de Gustavo.
>
> Marcas: ✅ decidido · 💡 propuesta, a discutir · ❓ pendiente (listado en la sección 10; cada ❓ del texto es un link a su pregunta, `[❓](#pN)`).
> Lo que viene de `chase/` describe **cómo se hizo**, no cómo se tiene que hacer: todo es revisable.

## 1. Descripción general

Juego de tablero por turnos. Un héroe está en una grilla rodeado de enemigos
("cy-critters" en la Palm, `Ω` en pantalla) que en cada turno dan un paso hacia él.
El héroe no puede atacarlos directamente: tiene que **moverse para que los enemigos
choquen entre sí** o contra el fuego, y usar algunas herramientas (bombas, teletransportes).

Dos modos, con espíritus opuestos:

- **Libre**: niveles generados al azar, cada vez con más enemigos. Se juega hasta morir. Puntaje = enemigos destruidos.
  Tiene mucho de suerte: es adictivo "tipo tragamonedas", probar y probar para mejorar el high score.
- **Puzzle**: un tablero diseñado a mano, con herramientas limitadas y **cero azar** ✅. Es el "ajedrez" del juego:
  puro cálculo de "si muevo acá ellos quedan así, entonces me teletransporto allá…". Como un laberinto cuyas
  paredes se mueven a medida que jugás. El objetivo es eliminar a todos los enemigos **en la menor cantidad de pasos**.
  Incluye un **editor** para que cualquiera arme puzzles y desafíe a otros.

## 2. Tablero

- Grilla de **22 × 26** celdas.
- **Orientación fija** ✅, la que resulte más cómoda en un **teléfono** (la prioridad es jugar en el celular;
  en computadora o tablet sobra espacio). ✅ (2026-12-14, propuesta de Nico) **Vertical: 26 filas × 22 columnas.**
  - En `chase/` se transponía el tablero según la pantalla. En `ch3` no: si la orientación elegida no coincide con la
    de los presets, **los presets se transponen una sola vez** al incorporarlos.
  - Transponer no cambia la dificultad: el movimiento de los enemigos es simétrico, así que la misma solución
    (transpuesta) sigue funcionando con los mismos pasos.
  - ✅ (2026-12-15, Nico) Excepción: **Wait** no se transpone, se redibujó vertical. Transpuesto, su W quedaba de
    costado. Es la misma W, 4 columnas más angosta para que entre, con el héroe debajo (en la 7.ª fila desde abajo); se sigue resolviendo en 1 paso
    (esperar).
- ✅ (2026-12-17, Nico) **Tamaño en la pantalla**: el tablero ocupa lo que deja el resto, para que todo se vea sin
  scroll, pero **nunca con celdas de menos de 12 px**. Si en una pantalla baja no entra (sobre todo en el editor, con
  sus controles), la página scrollea. La columna del juego es al menos tan ancha como un celular (400 px, o la
  pantalla si es más angosta), con el tablero centrado: si siguiera el ancho del tablero, en una pantalla baja los
  controles se apilaban, ocupaban más alto y el tablero del editor se achicaba hasta desaparecer.
- Los bordes son paredes: ✅ (2026-12-18, Gustavo) si el héroe intenta salir, **la jugada no se hace**: no transcurre
  el turno y no cuenta paso (antes era equivalente a quedarse quieto). Es lo mismo que ir hacia un fuego (sección 3).
  En diagonal contra un borde tampoco se desliza: se queda donde estaba (como en `chase/`). En `chase/` existía
  la opción `DIE_BEYOND_EDGES` (morir al salir), desactivada; ✅ en `ch3` no existe.
- Cada celda contiene como mucho un objeto.

## 3. Objetos del tablero y choques

| Objeto | Símbolo texto | Se mueve | Comentario |
|---|---|---|---|
| Héroe | `·` | lo mueve el jugador | |
| Enemigo | `Ω` | 1 paso por turno hacia el héroe | |
| Fuego | `Ξ` | no | Queda donde chocan dos enemigos o donde explota una bomba grande |
| Héroe muerto | `X` | no | Marca dónde murió. Solo existe al final de la partida |
| Herramienta en el piso | `v`, `b`, `s`, `Θ` | no | Bomba chica, bomba grande, teleport seguro, teleport guiado |

### Reglas de los choques (las del juego)

- El héroe se mete en la celda de un enemigo, o un enemigo llega a la celda del héroe → **muere el héroe**.
- El héroe cae en un fuego (solo puede pasar con el teleport guiado) → **muere el héroe**.
  ✅ (2026-12-13, Nico; desde el 2026-12-18 es regla del motor, Gustavo) **No se puede dar un paso hacia un fuego**,
  para evitar accidentes: la jugada no se hace (no pasa el turno ni cuenta paso), aunque un enemigo esté por llegar a
  ese mismo fuego. La UI hace parpadear el fuego. El teleport guiado sí puede ir a un fuego (y muere), porque ahí la
  celda se elige a propósito. Un paso hacia un enemigo sí se permite.
- Dos enemigos llegan a la misma celda → **mueren los dos** y en su lugar queda un **fuego**.
- Un enemigo llega a un fuego → **muere el enemigo**, el fuego queda.
- El héroe pasa por una herramienta → **se la lleva** (suma 1 al stock).
- Un enemigo pasa por una herramienta → **se la lleva el enemigo** (la herramienta desaparece).
- Puntos: +1 por cada enemigo que muere (un choque entre dos enemigos da +2).

### El turno en que muere el héroe

Cómo era en `chase/`:
- Si el héroe **se mete solo** en un enemigo o en un fuego, muere y **los enemigos no llegan a moverse**.
- Si lo **alcanza un enemigo**, el resto de los enemigos **termina de moverse** en ese turno (y sus choques
  siguen sumando puntos). Recién después se dibuja el héroe muerto, y ahí termina la partida.
- O sea, en la práctica **ningún enemigo choca contra el héroe muerto**: cuando aparece, ya no hay más turnos.

✅ En `ch3` **el turno siempre se completa**, con sus sonidos y animaciones: todos los enemigos dan su paso, también
cuando el héroe se metió solo en un enemigo o cayó en un fuego (se ve mejor y es una sola regla). Los enemigos
que van hacia la celda del héroe **mueren al llegar** y el héroe muerto queda en el tablero. Los choques de ese último turno
**suman puntos** (en puzzle da igual, porque morir es perder).

### Cómo estaba implementado en `chase/`: prioridades

Un truco para no programar cada regla por separado: cada objeto tiene una prioridad
(herramienta 0 < héroe 10 < enemigo 50 < fuego 80 < héroe muerto 90) y cuando dos objetos
terminan en la misma celda **se queda el de mayor prioridad y el otro muere** (con empate gana el que ya estaba).
La única excepción programada aparte es enemigo + enemigo → fuego. Las herramientas, al "morir" por el héroe,
suman al stock.

✅ **En `ch3`: tabla de choques explícita** (reemplaza a las prioridades). Una función `collide(quienEstaba, quienLlega)` que
devuelve el resultado según el par de tipos, armada a partir de una tabla tipo:

| Está \ Llega | Héroe | Enemigo |
|---|---|---|
| (vacío) | ocupa | ocupa |
| Enemigo | muere el héroe | mueren los dos + fuego |
| Fuego | muere el héroe | muere el enemigo |
| Herramienta | la junta | la destruye |
| Héroe | — | muere el héroe |
| Héroe muerto | — | muere el enemigo |

✅ **Cuando muere el héroe, en esa celda queda el héroe muerto y lo que había ahí desaparece**: si lo mató un enemigo
(porque llegó o porque el héroe se le metió), ese enemigo también muere y suma +1; si el héroe cayó en un fuego,
el héroe muerto reemplaza al fuego. Así se respeta "un objeto por celda" y el primer enemigo no es un caso especial.
Para el motor, el héroe muerto se comporta como un fuego (mata a los enemigos que llegan).

✅ **Cómo se muestra (para la UI)**: conceptualmente, héroe + enemigo → fuego, y el resto de los enemigos muere en ese
fuego; el héroe muerto marca dónde murió. La UI puede mostrar fuego en esa celda mientras van llegando enemigos
(por ejemplo alternándolo con el héroe muerto). El motor da lo necesario: cada evento `foeDied` trae `cause`
(contra qué murió: `foe`, `fire`, `deadHero` o `hero`).

Ventajas frente a las prioridades: cada regla del juego se lee tal cual en el código (y en un test), los casos
especiales dejan de ser excepciones, y agregar un objeto nuevo es agregar una fila/columna en vez de buscarle un
número de prioridad que funcione con todos los demás. Es la misma idea "genérica", pero declarada en vez de emergente.

## 4. El turno

Cada acción del jugador es un turno (o varios, con caminar). **El primero en mover siempre es el héroe**: nunca se
muere sin haber jugado.

1. El héroe hace su jugada: moverse en una de 8 direcciones, quedarse quieto, o usar una herramienta.
2. Todos los demás objetos hacen su paso:
   - Cada enemigo avanza 1 celda hacia el héroe: en fila `sign(heroRow - row)` y en columna `sign(heroCol - col)` (se mueve en diagonal si hace falta). No esquivan nada.
   - Fuegos, herramientas y héroe muerto se quedan quietos.
3. Se resuelven los choques.
4. Si no quedan enemigos: en modo libre **pasa de nivel**; en puzzle, **puzzle resuelto**.
5. Si el héroe murió: se dibuja el héroe muerto, sonido de derrota, fin de la partida.

En `chase/` la grilla se vaciaba al inicio de cada turno y se volvía a llenar a medida que cada objeto daba su paso,
para que los enemigos se movieran "simultáneamente".

### Conteo de pasos ✅

Cada jugada es **1 paso**: moverse, quedarse quieto, usar una bomba o un teleport, y también **caminar**
(sin importar cuántas veces se repita; incentiva a usar ese recurso con ingenio).

### Caminar (botón W de la Palm / Shift / deslizamiento largo)

"W" = *Wait* / *Walk*. Es un modificador del siguiente movimiento: lo **repite cero o más veces, hasta un paso
antes de morir**, así que siempre es seguro usarlo.
- **Caminar en una dirección**: ir hacia algún lado arrastrando a todos detrás.
- **Caminar sin dirección (esperar)**: quedarse en el lugar mientras los enemigos se estrellan, ideal cuando ya
  estás en un "refugio" de fuegos. El puzzle *Wait* se resuelve en 1 paso así.

✅ En `ch3` "un paso antes de morir" es **exacto**: antes de cada repetición el motor simula el paso siguiente y frena
solo si de verdad moriría. Además ✅:
- **Frena siempre al llegar al borde** del tablero **o a un fuego** (el paso siguiente no se puede hacer).
- **Frena siempre cuando no quedan enemigos** (nivel terminado o puzzle resuelto).
- **Frena justo antes de juntar una herramienta** si `Settings.WALK_STOPS_ON_TOOL` (en `src/engine/settings.ts`)
  está en `true`, para que el jugador decida si la toma o no. En `false`, la junta y sigue caminando.

✅ Si caminar no llega a dar ningún paso (ya estás contra el borde o un fuego, el primer paso ya sería mortal o juntaría una herramienta), **no pasa nada**:
no transcurre el turno y no cuenta paso (como en `chase/`).

En `chase/` frenaba si la celda siguiente tenía un enemigo adyacente, si estaba ocupada (incluso por una herramienta)
o si era fuera del tablero. Lo del enemigo adyacente en realidad era exacto: un enemigo pegado a tu celda nueva llega
a ella en un solo paso y nada lo puede frenar antes (si otro enemigo llega primero, igual te mata). Con las herramientas
también frenaba antes, igual que `ch3` con `WALK_STOPS_ON_TOOL` en `true`.
Simular el paso igual es la mejor implementación: es simple y va a seguir siendo exacta si se agregan reglas nuevas.

## 5. Herramientas

| Herramienta | Tecla | Stock inicial (libre) | Efecto |
|---|---|---|---|
| Teleport | `T` | infinito | Lleva al héroe a una celda vacía al azar (puede quedar al lado de un enemigo). |
| Teleport seguro | `S` | 2 | Lleva a una celda vacía al azar **sin enemigos adyacentes**. |
| Teleport guiado | `G` | 2 | El jugador elige la celda destino con una mira (ver sección 8). Puede elegir cualquier celda, incluso peligrosa. |
| Bomba chica | `V` | 2 | Destruye todo lo que hay en las 8 celdas vecinas, **menos el fuego**, incluidas las herramientas del piso ✅ (es parte del costo de usarla). Los enemigos destruidos suman puntos. |
| Bomba grande | `B` | 2 | Igual que la chica, pero **deja un fuego** en cada celda donde había un enemigo. |

- Después de usar cualquier herramienta, **los enemigos dan un paso** (el uso es una jugada y cuenta como 1 paso).
- Stock máximo: 5 por herramienta. Se conserva de un nivel al siguiente.
- ✅ "Celda vacía" (teleports común y seguro) = sin ningún objeto, tampoco una herramienta, y distinta de la del héroe.
  El destino se elige al azar entre **todas** las celdas que cumplen (en `chase/` se probaban celdas al azar hasta
  acertar, y en tableros muy llenos podía terminar en una celda ocupada).
- ✅ El teleport guiado puede ir a cualquier celda, también ocupada: el héroe "llega" y se aplica la tabla de choques
  (junta una herramienta, muere en un enemigo o un fuego). Como en `chase/`.
- ✅ Si no hay ninguna celda candidata (ninguna segura para el teleport seguro, o ninguna vacía), **el teleport no
  se usa**: es como si no se hubiera tocado el botón (no transcurre el turno, no cuenta paso y no se gasta la
  herramienta). La UI debería avisar. Decidido el 2026-12-07 (era P7, provisorio); se descartó que el seguro se
  comportara como un teleport común.
- La interfaz muestra el stock con 5 circulitos (o un símbolo de infinito).

Cómo estaba en `chase/`: el stock era un número por herramienta con dos valores mágicos: `100` = infinito
y `-1` = deshabilitada (el botón se oculta).

✅ **En `ch3`:** el stock es un mapa que **solo tiene las herramientas habilitadas**
(si no está, está deshabilitada) y el infinito es el `Infinity` nativo de JavaScript, que ya se comporta bien:
`Infinity - 1 === Infinity`, `Infinity > 0`. Ejemplo: modo libre
`{ teleport: Infinity, safeTeleport: 2, guidedTeleport: 2, smallBomb: 2, bigBomb: 2 }`,
un puzzle `{ smallBomb: 1, guidedTeleport: 2 }`. Solo hay que cuidar el tope de 5 (no aplicarlo al infinito)
y que `Infinity` no se puede guardar en JSON, lo cual no es problema porque los puzzles nunca tienen infinitos.

### 💡 Idea estacionada: reacción en cadena

Si una bomba alcanza una bomba que está en el piso (V o B), en vez de destruirla **la hace explotar**
(los teleports del piso simplemente desaparecen). Puede dar jugadas muy interesantes, pero las reglas tienen que ser
**totalmente predecibles**, sobre todo en puzzle. Borrador para cuando la retomemos:
- Las explosiones se resuelven en **oleadas**, todas **antes** de que se muevan los enemigos: la bomba del héroe es la
  oleada 1; las bombas del piso alcanzadas por la oleada N explotan en la oleada N+1.
- Cada bomba encadenada actúa según su tipo (la grande deja fuegos).
- ✅ Si una bomba encadenada explota al lado del héroe, **no lo mata**: el héroe es inmune a las explosiones.
- No va en la primera versión.

## 6. Modo libre

- Nivel `n` → `min(5·n, 250)` enemigos.
- Héroe, enemigos y herramientas se ubican al azar en celdas vacías. **Un enemigo puede caer adyacente al héroe** ✅:
  es parte del azar del modo libre y no es muerte segura, porque el primero en mover es el héroe (puede escapar,
  hacer un teleport, o abrir espacio unos pasos y recién ahí teletransportarse).
- Herramientas en el piso por nivel: para cada tipo (V, B, S, G), cantidad = `max(0, int(normal(μ=0, σ=1)))` →
  ~16% de chance de que aparezca al menos una de cada tipo.
- Al terminar un nivel, las herramientas que quedaron en el piso se **recolectan automáticamente** (respetando el tope
  de 5).
- ✅ En `ch3` el paso de nivel no es automático: el motor deja la partida en `cleared` y la UI llama a `nextLevel`
  cuando terminó de mostrar el fin del nivel. El contador de pasos vuelve a 0 en cada nivel (en modo libre no se muestra).
- ✅ El high score lo guarda la UI (localStorage); el motor solo lleva el puntaje de la partida.
- Puntaje = enemigos destruidos (acumulado). **High score persistido** en el navegador (localStorage) ✅.
- **Seguridad del tablero** ✅ (por ahora se queda): proporción de celdas vacías que son seguras = probabilidad de
  sobrevivir a un teleport común. Sirve para saber qué tan mala suerte tuviste al morir en un teleport, o cuánto
  venís mejorando tus chances mientras "arreás" enemigos. Se saca si molesta en la pantalla o si complica más de lo
  que ayuda. Costo de cálculo: despreciable (572 celdas × 8 vecinas por turno, microsegundos), no afecta el rendimiento.
- 💡 Idea descartada por ahora: "regla de clemencia" (si la probabilidad de morir en un teleport era muy baja,
  no matarte). Complica las reglas y haría que el número de seguridad deje de ser honesto.
- Fin: el héroe muere. Cualquier acción posterior pregunta "¿Nueva partida?".

## 7. Modo puzzle

### Qué es un puzzle

- **Cero azar** ✅. Por eso no existen el teleport común ni el seguro (ni en el stock ni en el piso).
- ✅ El tablero es siempre del tamaño del juego (`BOARD_ROWS` × `BOARD_COLS`, el mismo del modo libre): con esas
  medidas están calibrados la dificultad y los presets. Si algún día cambia, se cambia para todos.
- Posición inicial fija de: héroe, enemigos, fuegos y herramientas en el piso (bomba chica, bomba grande, teleport guiado).
- Stock inicial de **bomba chica, bomba grande y teleport guiado**, entre 0 y `MAX_TOOL_STOCK` de cada una ✅
  (el mismo tope que al juntar herramientas).
- Título, autor, descripción ("Try this one first...").
- Solución del autor. ✅ **Su cantidad de pasos no se declara aparte**: es el largo de la solución (cada jugada es
  un paso), así un link no puede traer pasos que no coincidan con la solución.
- Objetivo: eliminar a todos los enemigos sin morir, en la menor cantidad de pasos. **Se gana igual con más pasos**,
  pero la gracia es igualar o mejorar al autor.
- En pantalla, en vez de nivel/puntaje se muestra: enemigos restantes y pasos.

Al ser todo determinístico, un puzzle + una secuencia de jugadas siempre da el mismo resultado →
**una solución se puede reproducir y verificar** con el motor.

✅ **Deshacer** (volver una jugada atrás, se puede repetir): **solo en el modo puzzle** (en el modo libre permitiría
deshacer una muerte o un teleport con mala suerte). **Descuenta el paso**: deshacer es volver a jugar la lista de
jugadas sin la última, así que los pasos siguen siendo el largo de la solución. No tiene costo en el motor: es
`startPuzzle` + `applyAction` con las jugadas que quedan.

### Jugar y editar, con un botón ✅

(2026-12-19, Gustavo y Nico; issues #70 y #71.) **Jugar un puzzle es siempre lo mismo**, sea predefinido, recibido, el
del día o uno que se está creando: no hay un modo *Probar* aparte. De jugar a editar, y al revés, se pasa con un botón.

- **Los botones van debajo del tablero**, en seis columnas. G, V y B, y el botón que cambia de modo, quedan en la misma
  columna en los dos modos:
  - Jugando: `[G] [V] [B] [deshacer] [reiniciar] [Editar]`.
  - Editando: `[G] [V] [B] [vacío] [guardar] [Jugar]` y, en una segunda fila,
    `[héroe] [enemigo] [fuego] [goma] [−] [+]`.
  - Arriba del tablero: volver a la biblioteca, compartir (solo jugando, y si se puede) y el menú.
  - ✅ (2026-12-25, Nico) Cada botón de la fila de G, V y B lleva su ícono y, debajo, el stock (G, V y B) o un nombre
    corto (*Deshacer*, *Reiniciar*, *Editar*, *Guardar*, *Jugar*). Los de la segunda fila del editor (pinceles, goma,
    [−] y [+]) llevan solo el ícono.
  - ✅ (2026-12-25, Nico) Volver a la biblioteca es una **flecha ←**, con el nombre del botón (#66) como descripción
    (al pasar el mouse y para el lector de pantalla).
  - ✅ (2026-12-25, Nico) **La flecha vuelve a donde se abrió el puzzle**: si se abrió desde el juego libre (el puzzle
    del día desde el banner, el menú o `D`), vuelve al inicio, un juego libre nuevo como el logo, y su descripción es
    *Volver al inicio*; si no, a la biblioteca. En el editor va siempre a la biblioteca.
  - ✅ (2026-12-25, Nico) **Jugando desde el editor** (un puzzle que se está creando o editando), *Editar* dice
    **Volver**: vuelve al editor con los cambios. Al resolverlo, un cartel dice en cuántos pasos, con dos botones:
    **Volver al editor** y **Volver a jugar** (la solución se graba sola si es mejor). Desde el editor no se pide el nombre para las mejores
    marcas: se pide al jugarlo desde la biblioteca.
- **Editar** está en todos los puzzles y los abre en el **paso 0**, no con el tablero como está en ese momento. Uno que
  no es propio se edita como una copia (ver "Editar un puzzle ajeno").
- **Jugar** empieza desde el paso 0, sin necesidad de guardar. Si se abrió una copia y no se cambió nada, vuelve al
  puzzle original.
- Se va y se vuelve entre los dos modos **sin perder los cambios**. Al salir a otra parte (la biblioteca, el logo, un
  juego nuevo, el puzzle del día, un link, el idioma) con cambios sin guardar, desde cualquiera de los dos, pregunta
  *Guardar / Descartar / Cancelar*. Una copia en la que no se cambió nada no pregunta.
- Después de salir del editor a la biblioteca, la flecha para volver lleva a un juego libre nuevo.

### Biblioteca de puzzles ✅

- Un único lugar donde están los **presets** (marcados como solo lectura) y los **puzzles del usuario**.
- ✅ **Al modo puzzle se entra desde la biblioteca** (un botón o menú en la pantalla), para jugar un preset, uno
  propio o uno recibido. Abrir un link es la otra entrada: juega ese puzzle y lo agrega a la biblioteca como recibido.
- Acciones: cargar, jugar, editar, guardar, borrar, **compartir** (mandar el link, por ejemplo por WhatsApp).
  - ✅ (2026-12-17, Nico) **Compartir**: en una pantalla táctil (el teléfono) abre el menú de compartir del sistema
    (WhatsApp, etc.) con un mensaje de dos renglones: el nombre del puzzle y el del juego ("Mi primer puzzle ·
    Chase", o solo "Chase" si no tiene título) y el link, que se toca para abrirlo. En la computadora (con mouse)
    copia solo el link al portapapeles y avisa "Enlace copiado" abajo de la pantalla. Si no se puede ninguna de las dos
    (por ejemplo, en una página sin https), un diálogo del juego muestra el link seleccionado, con *Copiar* si el
    navegador puede copiar.
  - ✅ (2026-12-17, Nico) **El link apunta a la página donde corre el juego**, no a una dirección fija: en el sitio
    publicado, al sitio publicado; en el servidor de desarrollo, a ese servidor (así se prueba lo que todavía no está
    publicado). Desde el teléfono en la red local la dirección es `192.168…`, que WhatsApp no convierte en un link
    para tocar.
  - ✅ (2026-12-17, Nico) **Borrar** pide confirmación en un diálogo del juego, no en el del navegador: "¿Borrar
    "Título"? No se puede deshacer.", con *Cancelar* y *Borrar* (en rojo). Esc también cancela; tocar afuera no lo
    cierra.
  - ✅ (2026-12-17, Nico) Cada puzzle de la lista muestra su miniatura, el título, una línea (la descripción o el
    autor, y la mejor marca o los pasos del autor) y su estado. Alcanza: no se agregan más datos (por ejemplo, la
    cantidad de enemigos o con qué empieza).
  - ✅ (2026-12-19, Gustavo; issue #74) **En el menú de cada puzzle** quedan las mejores marcas, el replay, compartir y
    borrar. Jugar es tocar el puzzle, y editar, el botón de la pantalla de jugar. Tocar un borrador que no se puede
    jugar (le falta el héroe o los enemigos) abre el editor.
  - ✅ (2026-12-25, Nico) Ese menú es un **globo que flota sobre el puzzle**, apuntando a su ⋯, **solo con íconos**
    (cada uno con su nombre como descripción, al pasar el mouse y para el lector de pantalla). Muestra solo las
    acciones que le corresponden a ese puzzle. Tocar afuera lo cierra.
- Se guarda en el navegador (localStorage). Sin back ✅: es un hobby, no se paga una base de datos.
  Si algún día hay muchos usuarios, se reevalúa.
- **Se puede guardar siempre**, con o sin solución (un borrador). **Solo se puede compartir si tiene solución.**
- **Tabla de mejores marcas local por puzzle** ✅ (como la de la Palm: "Solved by / Steps"): al resolverlo te pide
  el nombre para agregarte, o "cancelar" para no registrarte. ✅ Hasta **10 entradas** por puzzle, de menos a más
  pasos; en un empate queda primero el que llegó antes. La de los presets también se guarda (el preset no).
  ✅ Se puede **ver siempre**, aunque no hayas resuelto el puzzle (si nadie lo resolvió, aparece vacía).
  - ✅ (2026-12-19, Gustavo; issue #72) **Si en un puzzle propio cambia el tablero o el stock, la tabla se vacía**: esas
    marcas eran de otro puzzle. Cambiar solo los textos o la solución la conserva.
  - ✅ (2026-12-19, Gustavo y Nico) En un puzzle propio, el nombre se pide solo si está guardado y sin cambios
    pendientes: la tabla es del puzzle guardado.
- ✅ (2026-12-17, Nico) **Filtro de la lista**: debajo del puzzle del día, una barra de botones unidos para ver
  todos (*Todos*, el que arranca elegido) o un solo tipo: *Míos*, *Recibidos* (los que llegaron por link) o
  *Predefinidos*. Se elige uno a la vez.
  - Solo aparecen los tipos que tienen puzzles. Si hay uno solo, no hay barra: no habría nada que filtrar. Si el
    tipo elegido se queda sin puzzles (por ejemplo, al borrar el último), vuelve a *Todos*.
  - Se recuerda mientras la app está abierta (al cerrar y volver a abrir la lista); al cargar la página vuelve a
    *Todos*.
  - Con un solo tipo elegido, su sección conserva el título, igual que con *Todos*.
- Los presets pasan a ser una **campaña**, en orden y con desbloqueo: ver "Campaña".
- Presets conocidos: Easy, Wait, Lothlorien/Rucaco, Tronador, Gravity, Snow, Solve this one, Mendieta, Two ways,
  El Renegau, Taxi!!, Walk (codificados en `chase/puzzle.py` y `Puzzles.txt`).

### Campaña

(2026-12-27, Gustavo; la idea del orden y el desbloqueo es de Nico, 2026-12-18.) Los presets pasan a ser la
**campaña** ("Campaign" en inglés): una lista ordenada de más fácil a más difícil, con puzzles nuevos.

- ✅ **Tres clases de puzzles**: *lecciones* (enseñan un truco), *desafíos* (para resolver) y *fancy* (para divertirse
  con lo que se puede armar: un fuerte que se cierra al caminar en círculo, fuegos que dibujan un corazón o una carita).
- ✅ **Lecciones**: hacer chocar a dos enemigos; el fuego de un choque sale siempre en la fila o la columna del héroe;
  usar un fuego de escudo; caminar y esperar; no matar a un enemigo que después sirve; armar un fuerte; bombas;
  teleport guiado cerca de una esquina.
  - Dato útil para armar puzzles (2026-12-29, comprobado simulando 128.000 choques): **dos enemigos solo pueden chocar
    si ya comparten fila o columna**. Cuando un enemigo llega a la fila o la columna del héroe, ya no la deja. Por eso
    un fuego contra un borde casi no sirve: solo mata mientras el héroe está sobre ese mismo borde.
- ✅ **El orden lo deciden Gustavo y Nico jugando** (las medidas solo sirven para un borrador) y se cambia en un solo
  lugar del código, moviendo un renglón.
- ✅ **Desbloqueo**: se pueden jugar todos los que ya se resolvieron alguna vez y, además, los primeros `n` de la lista
  que nunca se resolvieron. Así, si uno no sale, se puede seguir con otros y volver después. 💡 `n` = 4.
- ✅ **Jugadas guiadas**: un puzzle de la campaña puede indicar en pantalla algunas de sus jugadas o todas, como un
  tutorial: moverse, caminar, esperar, bombas y teleport guiado (con su celda). Son **sugeridas, no obligatorias**: si
  el jugador se sale del camino la indicación desaparece, y si deshace vuelve. Es una excepción a la regla de no
  mostrar la solución del autor (ver "Replay"), solo para los puzzles con guía.
- ✅ **Títulos, descripciones y textos de la guía en todos los idiomas** del juego: los de la campaña son parte del
  juego. Los que escriben los usuarios siguen sin traducirse.
- ✅ **En los fancy no se muestra en cuántos pasos lo hizo el autor**: suelen tener un camino más corto que no muestra
  la figura, y no son una competencia.
- 💡 Los fancy van intercalados en la lista, como recreo entre desafíos.
- 💡 (2027-01-01, Gustavo; a acordar con Nico) **Marca discreta en las lecciones y los fancy** (una etiqueta chica o un
  ícono), en la lista y al abrir el puzzle, para saber antes de empezar si es para aprender, pensar o mirar. Los
  desafíos, sin marca: son lo normal. Todo en una sola lista, sin separar por clases. Las jugadas guiadas no alcanzan
  para distinguir una lección, porque los fancy también las tienen.
- 💡 **Fin de la partida sin tapar el tablero** (UI, a acordar con Nico): hoy el cartel de "resuelto" tapa el último
  tablero, y en los fancy no se ve la figura. Propuesta: que el resultado y las opciones (replay, reiniciar, siguiente,
  volver) ocupen el lugar de los botones de debajo del tablero, que al terminar no se usan. Lo mismo al perder, también
  en el modo libre.

### Editor de puzzles ✅

Como en la Palm, funciona como un programa de dibujo:
- Todos los objetos del tablero se ofrecen como **"pinceles"**: elegís uno y lo vas poniendo en las celdas que quieras.
- ✅ Poner un objeto en una celda ocupada **reemplaza** lo que había.
- Una **goma** para quitar un objeto.
- El **héroe es único**: al ponerlo en una celda se quita de donde estaba.
- ✅ (2026-12-19, Gustavo y Nico) Los pinceles y la goma van **en dos filas**, todos del mismo ancho (la goma, con un
  ícono): ver "Jugar y editar, con un botón". Antes iban en una sola.
- ✅ (2026-12-19, Gustavo y Nico) Se puede **pintar arrastrando**.
- ✅ (2026-12-17, Nico) **Sin relleno al azar.** Antes se podía pedir que se colocaran X objetos de un tipo en celdas
  vacías al azar; se sacó del editor. El motor lo sigue usando para generar puzzles.
- **Stock de herramientas** del puzzle (bomba chica, bomba grande, teleport guiado): con las que empieza el héroe. No
  es lo mismo que ponerlas en el tablero, para que el héroe las junte. ✅ (2026-12-19, Gustavo y Nico) **Cada
  herramienta aparece una sola vez**, igual que al jugar, con su stock debajo del ícono. Al elegirla, tocar el tablero
  pone una, y los botones **[−]** y **[+]** cambian su stock. Con otro pincel están deshabilitados. Reemplaza a la fila
  *Empieza con* (2026-12-17).
- **Jugarlo** en cualquier momento (ver "Jugar y editar, con un botón").
- **Título y descripción.** ✅ El **autor** es un texto más del puzzle: la UI recuerda el último nombre usado y lo
  propone. ✅ (2026-12-17, Nico) Los tres se escriben **en inputs arriba del tablero**, sin un formulario aparte: el
  título y el autor en un renglón (el título más ancho), y la descripción debajo, en una línea. Al salir de un campo se le
  sacan los espacios de los costados.
- ✅ **El editor solo arma tableros válidos** por construcción: un único héroe, un objeto por celda, solo herramientas
  sin azar y stock entre 0 y `MAX_TOOL_STOCK`. Lo que sí puede faltar mientras se edita (el héroe o los enemigos) deja
  al puzzle como borrador: se guarda, pero no se juega ni se comparte. El motor igual valida todo
  (`puzzleProblems`), para defenderse de un link armado a mano o de un error nuestro al guardar.
- ✅ (2026-12-19, Gustavo y Nico) **En un puzzle propio, tu solución es la del autor**: se graba sola cada vez que lo
  resolvés, si es mejor que la que tenía. Si el puzzle está guardado y sin cambios pendientes, se actualiza en la
  biblioteca; si no, queda con los cambios pendientes, hasta guardarlos. Antes (2026-12-17) había un botón *Grabar
  solución*. Se acepta que ya no se pueda dejar a propósito una solución más larga que la mejor que encontraste.
- ✅ Si después se modifica el tablero **o el stock**, esa solución deja de valer y el puzzle vuelve a ser borrador
  hasta resolverlo de nuevo. Cambiar el título, el autor o la descripción no la borra.

✅ (2026-12-19, Nico) **Sin Guardar tablero.** Antes, desde cualquier modo, se podía guardar el tablero con el stock
de herramientas como un puzzle borrador en la biblioteca (el botón de la Palm). El 2026-12-18 quedó anotado que quizás
se sacaba más adelante; se sacó porque sobraba. En el motor queda `puzzleFromState`, que ya no usa la UI.

**Editar un puzzle ajeno** ✅: no hay `editPass` (en `chase/` era para que solo el autor pudiera editar). Sin back no
se puede hacer cumplir, y tampoco protege nada: el puzzle del autor vive en su navegador y en su link, y editarlo en
otro navegador nunca lo modifica. En cambio, cada puzzle de la biblioteca guarda **de dónde vino** (un campo tipo
`origin: 'own' | 'received' | 'preset'`, solo en localStorage, no viaja en el link):
- **Propio** (creado en el editor o guardado desde una partida): se edita directo.
- **Recibido** (entró por un link) o **preset**: es de solo lectura. "Editar" crea una **copia propia**
  ("basado en *Título* de *Autor*") como **borrador sin solución**, y el original queda intacto. Así la copia no
  sirve para ver la solución del autor. ✅ El "basado en…" va al principio de la **descripción** (texto editable, que
  viaja en el link sin cambiar el formato).
- Caso borde aceptado: si el autor abre su propio link en otro dispositivo, se lo trata como recibido (sin back no
  hay forma de saber que es la misma persona); a lo sumo tiene que volver a resolverlo.

### Replay ✅

- Ver **tu propia solución** después de resolver un puzzle.
- ✅ **Tu mejor solución queda guardada** en la biblioteca, una por puzzle (también en los presets), aunque no te
  anotes en la tabla de mejores marcas. Así se sabe si resolviste el puzzle en este navegador y en cuántos pasos, y
  se puede ver su replay en cualquier momento. Queda la más corta; en un empate, la anterior. Si se edita el puzzle y
  esa solución ya no lo resuelve, se descarta (cambiar solo los textos no la borra).
- ✅ (2026-12-19, Gustavo y Nico) **En un puzzle propio, tu solución es la del autor** (el autor también es jugador): si
  la tiene, está resuelto, y el replay muestra esa. No se guarda otra aparte, para no tener dos que mantener iguales.
  Reemplaza a la decisión del 2026-12-18, que solo contaba lo que se jugaba desde la biblioteca.
- ✅ (2026-12-19, Gustavo; issue #73) En el replay, un botón vuelve al paso 0, y *play* al final empieza de nuevo.
- Si se mantienen los desafíos: el autor puede ver la solución de quien le respondió. El desafiado **nunca** ve la
  solución del autor.

### Reiniciar ✅

El botón **◀◀** de la Palm (abajo a la derecha en las capturas de modo puzzle de `puzzles.pdf`, junto a **Ed** y al
de guardar) era **reiniciar el puzzle**, para hacer otro intento si te ves perdido. Es lo mismo que morir a propósito
y aceptar "volver a intentar", pero más directo: **se mantiene**.

### Desafíos y respuestas (modelo revisable) [❓](#p8)

La idea de `chase/`: alguien crea un puzzle y desafía a otro mandándole el link; el que lo resuelve en ≤ pasos que
el autor puede "responder" mandando otro link con su nombre, un mensaje y su solución, que el autor puede
reproducir. El modelo de interacción **no está cerrado** y puede cambiar.

✅ **Por ahora, solo recibir un puzzle por link**: abrir el link juega el puzzle (y, con la biblioteca, lo guarda como
recibido). Las respuestas (mandarle al autor tu solución) quedan para más adelante.

Flujo implementado en `chase/`, como referencia:
1. Se abre la URL → tarjeta con título, mensaje, autor y "resuelto en N pasos".
2. Se juega. Si muere, se puede reiniciar el puzzle o pasar al modo libre.
3. Al resolverlo:
   - Si pasos > autor: "Good job, you can do better".
   - Si pasos ≤ autor: formulario (nombre + mensaje) → URL con la respuesta y la solución grabada, copiada al portapapeles.
4. Si la URL trae una respuesta: "También lo resolvió X en N pasos", con *Jugar*, *Ver la solución* (no implementado) y *Modo libre*.

### Formato para compartir y verificación ✅

- El puzzle → **empaquetado en bits** → **base64url** (caracteres seguros para URL), con un número de versión.
  Puzzle + soluciones viajan completos en la URL, sin back.
  - ✅ El link va en el fragmento (`#p=<versión>.<código>`), que no llega al servidor.
  - ✅ **Versión 2 (2026-12-17, Nico, con el OK de Gustavo en el PR): links más cortos, empaquetados en bits.** Cada
    dato ocupa solo los bits que necesita (el detalle, en `src/engine/puzzleCodec.ts`):
    - las celdas se numeran fila por fila; los objetos de cada tipo van ordenados y cada uno se guarda como la
      distancia al anterior (código de Rice): un enemigo de un puzzle del día ocupa unos 5 bits;
    - cada jugada ocupa 5 bits, más la celda de destino en el teleport guiado;
    - el stock, las cantidades y los largos usan un código corto para números chicos (Elias gamma);
    - título, autor y descripción van en UTF-8.

    El código queda en la mitad o menos. Con los 36 caracteres fijos de `https://gusescanda.github.io/ch3/#p=`, el
    link de un puzzle del día pasa de ~260 a ~135 caracteres, y el de uno de ~100 objetos, de ~330 a ~140.
  - ✅ (2026-12-18, Gustavo) **Por ahora no se mantiene compatibilidad con links viejos**: el juego lo usamos solo
    nosotros dos. Si cambia el formato, sube el número de versión y los links de antes dejan de abrir (con un aviso).
    Los de la versión 1 (JSON comprimido, hasta el 2026-12-17) ya no abren. Cuando haya otros jugadores se revisa.
  - ✅ **La biblioteca del navegador no usa el formato del link**: guarda cada puzzle como JSON, así que cambiar el
    formato del link no pierde puzzles guardados. Dentro del JSON, objetos y jugadas van
    compactos: una letra por coordenada (`a`=0 … `z`=25), los objetos agrupados por tipo; un carácter por
    `move`/`walk`, dispuestos como el teclado numérico (`move`: `789`/`456`/`123`, `5` = quieto; `walk`:
    `QWE`/`ASD`/`ZXC`, `S` = esperar), `V`/`B` para las bombas y `G` + fila + columna para el teleport guiado.
  - ✅ El tamaño del tablero no viaja en el link: es siempre el del juego. Si cambiara, sería una versión nueva del
    formato. Excepción (2026-12-14, Gustavo): al pasar a vertical (P6) se mantuvo la versión 1 y **los links
    horizontales de antes dejaron de abrir**; se aceptó porque estábamos en desarrollo y casi no había links
    compartidos (los generados se rehacen desde su semilla).
  - ✅ Las respuestas a desafíos todavía **no** entran al formato (el modelo no está cerrado). El formato en bits no admite
    campos opcionales: cuando se agreguen, será una versión nueva.
  - ✅ El código no se comprime: con tan pocos datos, comprimir casi no achica.
- **Verificación**: al recibir una respuesta, el motor **reproduce la solución**; si no elimina a todos los enemigos
  en la cantidad de pasos declarada, no vale. Reemplaza al MD5 de `chase/`.
- **La solución del autor viaja solo para verificar** ✅: al abrir un desafío, el motor la reproduce en silencio y,
  si no resuelve el puzzle en los pasos declarados, el link se rechaza. Así nadie puede desafiar a otro con un puzzle
  sin solución armando un link a mano. La interfaz **nunca** se la muestra al desafiado (no hay replay de la solución
  del autor y la copia del editor sale sin solución). Espiarla exige decodificar el link a mano; se acepta, porque
  solo perjudica al que espía, mientras que un puzzle sin solución perjudicaría al que lo recibe.
- **Ofuscación liviana**: alcanza con que la solución no se pueda leer mirando la URL. El empaquetado en bits +
  base64url ya lo logra (una jugada son 5 bits y una letra de la URL, 6, así que no hay una letra por jugada); no
  hace falta un cifrado propio. Si algún día hay miles de jugadores desafiándose por dinero, se refuerza.

Referencia de cómo era en `chase/`:
`?puzzle=<integridad>/<autor>/<título>/<mensaje>/<solAutor>/<editPass>/<respondedor>/<respuesta>/<solRespuesta>/<herramientas>/<objetos>`
- Textos ofuscados con un cifrado de sustitución y url-encoded; `integridad` = MD5 del resto (con una "god password" que salta la verificación).
- `herramientas`: 3 letras (a=0, b=1, …) = stock de V, B, G.
- `objetos`: una letra de tipo (`V B G X H F`) seguida de pares fila/columna, una letra por coordenada (a=0…z=25).
- Soluciones: 3 caracteres por jugada: `m`/`M` (simple/caminar) + dr + dc (`j`/`k`/`l` = −1/0/+1);
  `G` + fila + col (teleport guiado); `V`/`B` + fila + col (bombas). Pasos = largo / 3.
- En los presets la "solución del autor" es relleno (`123456...`) que solo sirve para que el largo dé la cantidad
  de pasos: no hay soluciones reales grabadas. Al incorporarlos a `ch3` habrá que volver a resolverlos para tener
  la solución real.

### Puzzle del día ✅

Decidido por Gustavo (2026-12-14); issues #46 (motor) y #47 (UI).

- **El mismo puzzle para todos en la misma fecha** (la fecha local de cada uno), sin back: **lo genera el motor en el
  navegador** con el generador (tablero al azar → solucionador → filtros).
- **La UI no maneja semillas**: le pasa la fecha a `dailyPuzzle(date)` y el motor hace el resto. El motor no lee el
  reloj. Cada día tiene su **propia secuencia de candidatos**, sacada de un hash de la fecha: con "fecha + 1, + 2…"
  los días vecinos compartirían candidatos y repetirían puzzle.
- **v1: entre 50 y 60 enemigos** (al azar según el día), **sin herramientas**, solución más corta de al menos 10
  pasos y como mucho 20 soluciones óptimas. ✅ (2026-12-18, Gustavo) Además, **al menos 80 % de callejones
  sin salida** a 3 pasos (estados desde los que ya no se resuelve en el óptimo + 4 pasos): descarta parte de los
  fáciles, no asegura que sea difícil. La diversidad (herramientas, otras cantidades) se agrega cuando esté más
  claro qué hace interesante a un puzzle (ver `docs/plan.md`, etapa 5).
- **Tarda unos segundos** (en un iPhone, con el generador de antes del 2026-12-18 y simulando 40 días: mediana ~4,5 s,
  el 90 % de los días menos de 14 s, el peor 22 s; ahora tarda más o menos la mitad, medido en la PC): la UI lo genera en un Web Worker al abrir la app y lo guarda por fecha.
- **Se acepta que, mientras se genere en el navegador, cambiar los filtros cambia el puzzle de todos los días**,
  pasados incluidos. Si hace falta evitarlo (o usar filtros más caros), `dailyPuzzle` puede buscar primero en una
  tabla precalculada, sin cambiar la API.
- ✅ (2026-12-16, Nico) **Cómo se llega a él** (UI, #47):
  - Desde el menú (**Puzzle of the Day**, tecla `D`).
  - Desde un **banner** sobre el tablero que lo recomienda al abrir la app. Se cierra con ×, y no vuelve hasta el día
    siguiente. También se va al primer movimiento del modo libre (taparía el tablero) y no aparece si el de hoy ya se
    resolvió.
  - Desde **Puzzles**: arriba de todo, en su propia sección "Puzzle of the Day", con cómo te fue.
  - Si todavía se está generando, un relojito espera (se puede cancelar).
- ✅ (2026-12-16, Nico) **No entra a la biblioteca** como un puzzle más: se guarda aparte. Hasta el 2026-12-19 se
  podía guardar una copia con *Save board*. ✅ (2026-12-19, Gustavo y Nico) En su lugar, el botón *Editar* abre una
  copia sin solución, que se puede guardar como un puzzle propio.
- ✅ (2026-12-16, Nico) **Sin tabla de mejores marcas**: se guarda tu mejor resultado del día (en pasos) y se muestra
  contra el **mejor posible** (el largo de la solución que trae). Se guarda junto con el puzzle, no solo la fecha.
- ✅ (2026-12-16, Nico) **Solo el de hoy**: los de días anteriores no se juegan (lo guardado de un día se reemplaza al
  generar el del siguiente).
- La solución que trae el puzzle no se muestra (como la del autor): el replay es solo el de tu solución.

## 8. Controles y experiencia

**En discusión** ✅. Abajo, cómo estaban en `chase/` como punto de partida (una crítica pendiente de resolver:
hay demasiadas formas de hacer lo mismo).

| Acción | Teclado | Táctil / mouse |
|---|---|---|
| Moverse 1 paso | flechas (combinables para diagonal), numpad 1–9, Home/End/PgUp/PgDn (diagonales) | swipe en la dirección (8 direcciones) |
| Quedarse quieto | Espacio, Enter, 5 | tap |
| Caminar | Shift + movimiento | swipe largo (>15 celdas) o doble tap (<250 ms) |
| Teleport / seguro / guiado | T / S / G | botones |
| Bomba chica / grande | V / B | botones |
| Nueva partida | N | botón |

Falta un **botón W** visible (como en la Palm): en el celular no hay Shift y el swipe largo / doble tap no se descubren solos.

✅ **Táctil y mouse en `ch3`** (2026-12-08, decidido por Gustavo al probar el juego en el teléfono): moverse es
**solo deslizar** el dedo (o arrastrar con el mouse), en la más cercana de las 8 direcciones (sectores de 45°). No se
toca una celda para ir hacia ella: buscar la posición del héroe con el dedo no es práctico, y en el teléfono las
celdas son muy chicas.

| Gesto | Efecto |
|---|---|
| Tocar, o deslizar muy poco (menos de 1,5 celdas) | quedarse quieto |
| Deslizar | un paso en esa dirección |
| Deslizar largo (un cuarto del ancho del tablero o más) | caminar en esa dirección |

Sin doble toque. Con el teleport guiado activo, tocar una celda la elige como destino (ver la mira, abajo). Los
números (1,5 celdas, un cuarto del tablero) son provisorios: se ajustan probando (issue #27).

✅ (2026-12-18, Nico) **Sin botón W.** Antes había un botón W (y la tecla W) que hacía caminar el próximo movimiento
(W + tocar = esperar); se sacó porque sobraba. Caminar es deslizar largo, o Shift + movimiento con el teclado; caminar
en el lugar (esperar mientras sea seguro) es el doble toque (abajo), o Shift + Espacio. Los gestos se descubren con la
pista que se ve mientras se juega y con "Cómo jugar", que era para lo que hacía falta el botón en `chase/`.

✅ (2026-12-18, Nico) La **pista** muestra los gestos en una pantalla táctil y las teclas con mouse (la computadora):
Espacio, Shift + Espacio, flecha (dos juntas: diagonal) y Shift + flecha.

✅ **Mientras se desliza** (decidido por Nico, 2026-12-13; rediseñado el 2026-12-17): dos líneas salen del centro de la
celda del héroe.
- Una **blanca tenue** hace el mismo recorrido que el dedo (misma dirección y largo). Aparece en cuanto el dedo se
  desliza más que un toque.
- Una **flecha verde** muestra lo que va a hacer el gesto: va en la más cercana de las 8 direcciones (la que va a tomar
  el héroe) y crece siguiendo al dedo, sin saltos, hasta el centro de la **tercera celda**: ahí se queda, aunque el
  dedo siga. Tampoco sale del tablero. Tiene **una punta** si es un paso y **tres puntas seguidas** (como velocidad) si
  camina. Mientras el gesto es demasiado corto para mover, no aparece. Un paso mueve una sola celda aunque la flecha
  llegue más lejos.

Al soltar desaparecen. Es **opcional y viene apagada** (opt-in): se prende en el menú, con "Swipe line", y queda
guardado en el navegador.

💡 **Propuesta de Nico (2026-12-13), cambia el "deslizar muy poco = quedarse quieto" de la tabla; a acordar con
Gustavo:** deslizar muy poco (menos de 1,5 celdas) **no hace nada**. Así, si se está viendo la flecha y se prefiere no
moverse, se cancela achicándola hasta que no se vea y soltando, aunque el dedo vuelva al punto de partida (una vez que
se deslizó ya no cuenta como toque). Tocar sin deslizar sigue siendo quedarse quieto. Implementada en la rama de la
línea (#27) para probarla.

💡 **Propuesta de Nico (2026-12-13), cambia el "sin doble toque" de arriba; a acordar con Gustavo:** tocar dos
veces seguidas (o doble click) = **caminar en el lugar** (esperar mientras sea seguro). Costo: para distinguirlo, un
toque simple espera 250 ms antes de hacer "esperar". Implementada en la rama del front nuevo para probarla. Sin el
botón W (2026-12-18) es la única forma de caminar en el lugar con el dedo: si no se acepta, hace falta otra.

### Colores de los objetos ✅

✅ (2026-12-25, Gustavo) **Cada tipo de objeto tiene su propio color, y ninguno se repite**, para que en una celda
chica no se confundan. Hasta ahora casi todo era del mismo verde que el héroe, y el héroe (un círculo verde lleno) se
confundía con el teleport guiado (un círculo verde con mira): moverse mal por eso es perder la partida.
- El **héroe** queda verde, el color de acento de la interfaz.
- El **enemigo** queda rojo.
- El **fuego**, amarillo o naranja. También las llamas de las bombas, que usan la misma imagen.
- Las **herramientas**, de un color propio, distinto de los tres de arriba (por ejemplo celeste o violeta). Del mismo
  color en el tablero, en la barra y en los pinceles del editor: el ícono que se junta es el que se usa abajo.

Los tonos y el color de la mira del teleport guiado (que hoy usa la imagen de la herramienta) los elige Nico (#68).

### Mira del teleport guiado ✅ (requisito)

En la Palm se apuntaba con el lápiz; con el dedo una celda de error es la diferencia entre vivir y morir.
El teleport guiado necesita una **mira precisa**. 💡 Opciones:
- La mira aparece desplazada por encima del dedo (como la lupa de selección de texto) y se confirma al soltar.
- Un toque ubica la mira, se ajusta arrastrando o con las flechas, y se confirma con un botón.
- Mostrar resaltadas las celdas que serían mortales.

### Sonido ✅ (requisito)

Es una de las cosas lindas del juego. Cada enemigo que muere hace un **click agudo y muy corto**; cuando mueren
decenas en el mismo paso, los clicks seguidos se convierten en una especie de **chisporroteo**.
Nota técnica: para que los clicks se superpongan hay que usar la Web Audio API (cada click es un sonido
independiente). Con un único elemento `<audio>`, como en `chase/`, volver a darle *play* reinicia el mismo sonido
y no se superponen.

Otros elementos de UI de `chase/`: pantalla de título, panel de instrucciones, sonido on/off, tarjetas modales
(hasta 3 botones), sonidos (fuego, herramienta, subir de nivel, perder). Animación: cada paso dura 150 ms.

✅ (2026-12-16, Nico) **Instrucciones**: *How to play*, el anteúltimo ítem del menú (tecla `H`), abre un modal de
pantalla completa. Es **breve**, solo para poder jugar: el objetivo en tres frases, los gestos (deslizar, deslizar
largo, tocar, doble toque) y, debajo, el ícono de cada herramienta con lo que hace en una línea. Se cierra con ×,
Esc o `H`.

✅ (2026-12-17, Nico) **El logo vuelve al inicio**: tocar *Chase.* (arriba a la izquierda) empieza un juego libre
nuevo, lo mismo que se ve al abrir el juego, desde cualquier modo (un puzzle, el editor, una repetición). Si hay un juego
libre en curso (ya se movió y no terminó), primero pregunta en un diálogo del juego ("¿Empezar un juego nuevo? Se
pierde el que estás jugando."), porque el logo es fácil de tocar sin querer. Con cambios
sin guardar en un puzzle, pregunta *Guardar / Descartar / Cancelar* (sección 7).

✅ (2026-12-17, Nico) **Cómo se explican los puzzles**: no hay una ayuda aparte para los puzzles. *How to play* dice,
en una frase después del objetivo, que hay dos formas de jugar (la libre, nivel tras nivel, y los *Puzzles*, tableros
fijos para resolver en la menor cantidad de pasos). Y la tarjeta que presenta un puzzle al empezarlo (de la
biblioteca, de un link o el del día) dice el objetivo debajo, más chico, **solo la primera vez** que se juega un
puzzle en ese navegador: "Elimina a todos los enemigos en la menor cantidad de pasos." Se recuerda en
`localStorage`; si no se puede guardar, aparece siempre.

✅ (2026-12-17, Nico) **Ayuda del editor**: en el editor, un botón **?** al lado de *Solución* abre otro modal de
pantalla completa, *Cómo usar el editor*. También **breve**: una frase de qué se hace (dibujar, resolver, guardar), qué
hacen los pinceles, el stock, *Jugar* y *Guardar*, y que cambiar el tablero o el stock borra la solución
grabada. Se cierra con ×, Esc o `H`.

✅ (2026-12-16, Nico) **Las teclas solo se muestran con mouse** (en la computadora): en una pantalla táctil no hay
teclado, así que en el celular no aparecen en ningún lado (menú, botones de herramientas, replay, *How to play*).

✅ (2026-12-16, Nico) **Idiomas: inglés y español.**
- Se usa el idioma del navegador: el primero de sus idiomas preferidos que sea español o inglés; si no hay ninguno,
  inglés. El país no se puede saber sin un servidor (habría que preguntarle a un servicio externo por la IP), y el
  idioma del navegador es más preciso: es el que eligió cada uno.
- El último ítem del menú cambia al otro idioma (dice "Español" o "English") y queda guardado. Recarga la página, así
  que antes pregunta si se perdería algo (el juego en curso o cambios sin guardar en el editor).
- Español **neutro, con tú**.
- Se traduce toda la interfaz (también los textos de la campaña, sección 7), menos lo que escribe cada autor
  (títulos y descripciones de los puzzles) y los mensajes
  de error del motor que muestra el editor (vienen de `src/engine/`). Todo texto nuevo va en los dos idiomas: ver
  `CLAUDE.md`, "Convenciones".
- La fecha del puzzle del día va con el mes abreviado ("Dec 16", "16 dic"): con el mes entero no entraba arriba.

✅ (2026-12-17, Nico) **Ícono y vista previa de los links: el Ω rojo de los enemigos.** El ícono de la pestaña es el
mismo dibujo que el enemigo del tablero (`omega.svg`); en la pantalla de inicio del iPhone, sobre el fondo oscuro del
juego. La vista previa de un link (WhatsApp, etc.) es un Ω grande sobre la grilla del tablero, con el título *Chase*,
sin descripción (tendría que estar en un solo idioma). La idea: **todo link del juego que se comparta tiene el nombre y
el logo**, también uno copiado en la computadora. Como es la misma página para todos los puzzles, todos los links
muestran la misma vista previa: el nombre de cada puzzle va en el mensaje de *Compartir* (sección 7). Que la vista
previa dijera el nombre del puzzle necesitaría un servidor que arme la página de cada link, y el puzzle va en el `#`
justamente para que no llegue al servidor.

## 9. Diseño del código (según `chase/`)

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

Para conservar:
- Resolver los choques de forma **genérica** (en `ch3`, con la tabla de la sección 3 ✅).
- Movimiento simultáneo de los enemigos.
- La solución como **lista de jugadas** → reproducible y verificable.

Para cambiar:
- **El motor llamaba directamente a la GUI** (`gui.draw`, `translate`, `sndFire`, `showCard`...) y la GUI encadenaba
  `set_timeout` para animar. En `ch3` el motor no conoce la UI: recibe una acción y devuelve el nuevo estado y una
  lista de eventos que la UI anima.
- La lógica de "en qué pantalla estoy" (título, tarjeta, instrucciones, jugando) estaba dispersa en binds/unbinds de eventos.
- Bug: `Board.__init__` usaba la variable global `puzzle` en vez de `self.puzzle` (funcionaba de casualidad).

## 10. Preguntas pendientes

Las anclas `pN` son fijas: al resolver una pregunta se borra de la lista sin renumerar las demás, y una pregunta
nueva usa el número siguiente al más alto que se haya usado (aunque queden huecos).

- <a id="p9"></a>**P9 · Rendirse**: un botón "I give up" que muestre la solución del autor. Contradice la regla ✅ de
  que el desafiado nunca la ve (sección 7, "Replay"). Si se hace, el puzzle queda marcado como no resuelto y no se
  puede registrar una solución propia ni entrar en la tabla. Sin back se esquiva borrando el puzzle y volviendo a
  abrir el link (solo se engaña uno mismo). Alternativa más suave: una pista (las primeras jugadas del autor).
  Para considerar más adelante; no bloquea nada.
- <a id="p8"></a>**P8 · Respuestas a desafíos**: cómo le manda el desafiado su solución al autor (y si se mantiene
  la idea de `chase/`). Ver "Desafíos y respuestas" en la sección 7. Pendiente de discutir; no bloquea nada.
- <a id="p6"></a>**P6 · Orientación**: ✅ resuelta (2026-12-14): vertical, 26 filas × 22 columnas (ver sección 2).
