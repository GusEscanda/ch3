# Chase (ch3)

Juego de tablero por turnos para el browser: el héroe escapa de enemigos haciendo que choquen entre sí.
Tiene un modo libre (azar, niveles) y un modo puzzle (cero azar, menor cantidad de pasos, editor de puzzles).
Es el tercer intento; los anteriores fueron una versión para Palm y `chase` (Python + Brython).

Lo trabajan dos personas, cada una con su propio Claude: **Gustavo** (motor, `src/engine/`) y **Nico**, su hijo (front/UI, `src/ui/`).
Lo que se decida tiene que quedar escrito en el repo (no solo en una conversación), para que el otro lo vea.

**Lo que haya que recordar en otra sesión va al repo, no a la memoria personal de Claude** (que no la ve el otro).
Cuando se acuerde algo, anotarlo en el mismo momento, sin esperar a que lo pidan, donde corresponda:
- forma de trabajar (convenciones, commits, qué hace y qué no hace Claude) → este `CLAUDE.md`;
- reglas del juego y decisiones de diseño → `docs/reglas-del-juego.md`;
- estado, próximos pasos y pendientes → `docs/plan.md`.

## Documentos

- [`docs/plan.md`](docs/plan.md): **estado actual y próximos pasos**. Leerlo al empezar una sesión y actualizarlo al cerrar una etapa.
- [`docs/reglas-del-juego.md`](docs/reglas-del-juego.md): **fuente de verdad** de las reglas y las decisiones de diseño.
  Usa marcas ✅ decidido · 💡 propuesta · ❓ pendiente. Las preguntas pendientes están al final.
  - Antes de implementar una regla, leerla ahí. Si algo no está o está como ❓/💡, preguntar en vez de suponer.
  - Cuando se toma una decisión, actualizar el documento (marca ✅) en el mismo cambio.
- [`reference/`](reference/README.md): código de intentos anteriores, **solo para consultar** cómo se hizo algo
  (para repetirlo o para evitarlo). No se importa, no se compila, no se modifica. Si contradice a `docs/`, vale `docs/`.

## Stack y comandos

TypeScript (estricto) + Vite + Vitest. Node vía nvm.

```bash
npm install
npm run dev        # servidor de desarrollo
npm run dev:lan    # servidor de desarrollo accesible desde la red local (p. ej. el celular)
npm test           # tests en modo watch
npm run test:run   # tests una vez
npm run build      # tsc + build estático en dist/
npm run solve -- "<título>" [máx. pasos]   # solución más corta de un preset (scripts/solvePuzzle.ts)
npm run solve -- "<título>" --show         # la solución del preset, paso a paso, en texto
npm run solve -- "<link>" --show           # lo mismo para un puzzle compartido (la solución del autor)
npm run generate -- [opciones]            # puzzles al azar que pasan los filtros (scripts/generatePuzzle.ts; --help)
```

## Arquitectura

- **Sin back.** Todo corre en el browser y se publica como sitio estático (GitHub Pages). Persistencia en `localStorage`.
  Compartir puzzles es por URL. Un back solo se considera si alguna funcionalidad lo exige sí o sí.
- **`src/engine/`: el motor, TypeScript puro.**
  - No usa `window`, `document`, timers, audio ni nada del DOM, y no importa de `src/ui/`.
  - Recibe una acción y devuelve el nuevo estado más una lista de **eventos** (se movió, murió, apareció un fuego,
    juntó una herramienta…). No anima ni muestra nada.
  - El azar pasa por un generador inyectable (para tests reproducibles). El modo puzzle no usa azar.
  - Todo lo del motor lleva tests con Vitest (`*.test.ts` al lado del archivo).
- **`src/ui/`: render, animación, sonido, input, pantallas y diálogos.** Consume el estado y los eventos del motor.
- **`src/main.ts`** conecta las dos partes.
- `public/assets/`: imágenes y sonidos.

El error principal del intento anterior fue que el motor llamaba directamente a la GUI y la animación se resolvía
con timeouts encadenados: motor, animación y diálogos quedaron enredados. No repetirlo.

## Convenciones

- Código, nombres, comentarios y mensajes de commit en **inglés**. Documentación en **español**.
- Respetar el estilo del código existente; cambios mínimos y enfocados.
- No agregar dependencias sin acordarlo.
- **Todo texto nuevo de la interfaz va en todos los idiomas que tenga el juego** (hoy inglés y español neutro, con
  tú). Va en `src/ui/i18n.ts`, nunca escrito directo en el código. Si a un texto le falta un idioma, no compila: el
  español tiene que tener las mismas claves que el inglés. Si se agrega un idioma, se completan todos los textos.
  No se traducen los títulos y descripciones de los puzzles (los escribe cada autor), salvo los de la campaña, que son
  parte del juego.

## Commits

- Los commits los hace la persona, no Claude. Claude **sugiere** cuándo hacerlo y propone el mensaje.
- Un commit por **etapa cerrada** (compila, tests en verde, `docs/` al día), no por cada cambio chico ni todo al final.
- Mensaje de **una sola línea**, en inglés. Sin `Co-Authored-By` ni otras líneas de atribución.

## Tareas, ramas y Pull Requests

- Las tareas concretas (bugs, mejoras, observaciones al probar) son **issues de GitHub** en `GusEscanda/ch3`,
  en español, asignados a quien le toque (Gustavo: motor; Nico: UI). `docs/plan.md` queda para el panorama general
  (etapas y estado) y las decisiones de reglas van en `docs/reglas-del-juego.md`.
- Cada issue lleva un label de **prioridad**: `prioridad: alta` (un bug, o algo que hace perder datos o partidas),
  `prioridad: media` (se nota al jugar) o `prioridad: baja` (detalles). Los índices, como #5, no llevan.
- Si una tarea toca el motor y la UI, son **dos issues**, uno para cada uno. Si uno necesita que el otro esté hecho
  antes, se marca en GitHub ("blocked by") y la primera línea del issue lo dice (`Depende de #N`).
- Claude crea o modifica issues solo cuando la persona se lo pide.
- **Una rama corta por tarea** (no una por persona), desde `main` actualizado, con nombre en inglés que diga qué
  hace (`sound-click`, `puzzle-format`). Claude propone el nombre; los comandos git que modifican el repo los
  confirma la persona.
- La tarea entra a `main` con un **Pull Request**, siempre: aunque nadie lo revise, queda como registro de qué entró
  y por qué, y su descripción le avisa al otro. Si resuelve issues, la descripción del PR dice `Fixes #N` (o
  `Closes` / `Resolves`), **uno por issue** (`Fixes #3`, `Fixes #4`), para que se cierren solos al mergear. Otras
  palabras ("Solved", "Resuelve") o una lista con un solo `Fixes` no los cierran.
- **Cada uno mergea sus propios PRs**, sin esperar al otro: trabajan en partes separadas del código (motor y UI) y
  casi nunca se pisan. **Excepción:** el OK del otro hace falta cuando el cambio lo obliga a tocar su código o le
  cambia algo que se ve en la UI, o cuando el PR toca código del área del otro (`src/ui/` para Gustavo, `src/engine/`
  para Nico, o `src/main.ts`, que conecta las dos partes). Si no, no hace falta, aunque cambie el motor: por ejemplo,
  agregar funciones o tipos nuevos (el PR lo dice igual). El contenido que da el motor (presets, puzzle del día) no
  cuenta como un cambio en la UI.
- `main` siempre funciona: compila, tests en verde y build OK. **Cada push a `main` se publica** en
  https://gusescanda.github.io/ch3/ (`.github/workflows/pages.yml`: tests, build y deploy; si los tests fallan, no
  publica).
- Si un cambio toca la API del motor (`src/engine/`: tipos, acciones, eventos), el PR lo dice explícitamente,
  porque afecta a la UI.

### Decisiones y documentos entre ramas

Las decisiones no pueden quedar encerradas en una rama de código: el otro trabaja desde `main` y no las ve.
- **Las decisiones van a `main` enseguida, separadas del código**: cuando se decide algo en `docs/reglas-del-juego.md`
  o en este `CLAUDE.md`, va en una rama corta solo de docs con su propio PR, que quien lo hizo mergea enseguida.
- **El estado de la tarea en curso** (lo que dice `docs/plan.md` sobre cómo va) puede quedar en la rama y entrar con
  su PR.
- **Al empezar una rama, o si una dura varios días, traer lo nuevo de `main`** (actualizar `main` y mergearlo a la
  rama), para ver las decisiones del otro.
- **Al juntar decisiones, comparar conceptos, no líneas.** Que git mergee sin conflictos no significa que las
  decisiones sean compatibles: dos cambios en párrafos distintos pueden contradecirse (por ejemplo, uno fija el tamaño
  del tablero y el otro supone que es variable). Al mergear `main` a una rama, o al revisar un PR que trae decisiones,
  Claude lee las decisiones que llegan, las compara con las de la rama y con el código que las usa, y señala las
  contradicciones o supuestos rotos. No elige una por su cuenta: la contradicción se le plantea a la persona, y se
  resuelve entre los dos como una decisión nueva (que se anota con ✅).
