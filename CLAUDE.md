# Chase (ch3)

Juego de tablero por turnos para el browser: el héroe escapa de enemigos haciendo que choquen entre sí.
Tiene un modo libre (azar, niveles) y un modo puzzle (cero azar, menor cantidad de pasos, editor de puzzles).
Es el tercer intento; los anteriores fueron una versión para Palm y `chase` (Python + Brython).

Lo trabajan dos personas, cada una con su propio Claude: **Gustavo** (motor, `src/engine/`) y **Nico**, su hijo (front/UI, `src/ui/`).
Lo que se decida tiene que quedar escrito en el repo (no solo en una conversación), para que el otro lo vea.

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
