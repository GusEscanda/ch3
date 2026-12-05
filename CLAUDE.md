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
npm test           # tests en modo watch
npm run test:run   # tests una vez
npm run build      # tsc + build estático en dist/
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

## Commits

- Los commits los hace la persona, no Claude. Claude **sugiere** cuándo hacerlo y propone el mensaje.
- Un commit por **etapa cerrada** (compila, tests en verde, `docs/` al día), no por cada cambio chico ni todo al final.
- Mensaje de **una sola línea**, en inglés. Sin `Co-Authored-By` ni otras líneas de atribución.

## Tareas, ramas y Pull Requests

- Las tareas concretas (bugs, mejoras, observaciones al probar) son **issues de GitHub** en `GusEscanda/ch3`,
  en español, asignados a quien le toque (Gustavo: motor; Nico: UI). `docs/plan.md` queda para el panorama general
  (etapas y estado) y las decisiones de reglas van en `docs/reglas-del-juego.md`.
- Claude crea o modifica issues solo cuando la persona se lo pide.
- **Una rama corta por tarea** (no una por persona), desde `main` actualizado, con nombre en inglés que diga qué
  hace (`sound-click`, `puzzle-format`). Claude propone el nombre; los comandos git que modifican el repo los
  confirma la persona.
- La tarea entra a `main` con un **Pull Request** que el otro mira antes de mergear. Si resuelve un issue, el PR
  dice `Fixes #N` para que se cierre solo.
- `main` siempre funciona: compila, tests en verde y build OK.
- Si un cambio toca la API del motor (`src/engine/`: tipos, acciones, eventos), el PR lo dice explícitamente,
  porque afecta a la UI.
