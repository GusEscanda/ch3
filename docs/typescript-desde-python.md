# TypeScript desde Python

Guía para leer el código de `src/engine/` sin adivinar la sintaxis. No es un curso: cada construcción tiene un
ejemplo sacado del motor, su equivalente en Python y la sutileza que conviene saber.

Idea general: **TypeScript = JavaScript + anotaciones de tipos**. Al compilar, los tipos se borran y queda JavaScript
común. Todo lo que dice `type`, `: Tipo`, `as`, `satisfies`, `<T>` existe solo para el chequeo; lo demás se ejecuta.

---

## 1. Construcciones que aparecen en el motor

### Variables: `const` y `let`

```ts
const state: GameState = { rows, cols, /* ... */ };   // game.ts, createGame
if (seed !== undefined) state.rngState = seed | 0;    // ¡se modifica igual!
let current = state;                                  // game.ts, walk
current = next.state;
```

| TS | Python | Ojo |
|---|---|---|
| `const x = ...` | `x = ...` (y no reasignarlo) | `const` impide **reasignar el nombre**, no modificar el objeto. Es como una variable que apunta siempre al mismo dict, pero el dict se puede cambiar. |
| `let x = ...` | `x = ...` | Se usa solo cuando el nombre se reasigna. |

No hay `var` en este código (es la forma vieja; ignorarla si aparece en internet).
El alcance es el bloque `{ }`, no la función como en Python.

### Anotaciones de tipo y parámetros

```ts
function arrive(turn: Turn, grid: Grid, mover: BoardObject, to: Pos, how: 'moved' | 'teleported' = 'moved'): void
```

Igual que los type hints de Python (`def arrive(turn: Turn, ..., how: str = 'moved') -> None`), pero **el compilador
los verifica**. `void` = no devuelve nada (`-> None`). Los parámetros con valor por defecto funcionan igual que en Python.

### Arrow functions y closures

```ts
type HeroPhase = (turn: Turn, grid: Grid, hero: BoardObject) => boolean;   // game.ts

function moveHero(dir: Direction): HeroPhase {
  return (turn, grid, hero) => {
    const target = { row: hero.pos.row + dir.dr, col: hero.pos.col + dir.dc };
    // ...
    return true;
  };
}
```

| TS | Python |
|---|---|
| `(a, b) => a + b` | `lambda a, b: a + b` |
| `(a, b) => { ...; return x; }` | una función anidada con `def` (puede tener varias líneas) |
| `type HeroPhase = (turn: Turn, ...) => boolean` | `HeroPhase = Callable[[Turn, Grid, BoardObject], bool]` |

**`=>` significa dos cosas según dónde aparece:**

- **En código** crea una función: a la derecha va la expresión o el bloque que se ejecuta (`return (turn, grid, hero) => { ... }`).
- **En un tipo** (después de `type X =` o de `:`) describe la firma de una función: a la derecha va el **tipo** de lo
  que devuelve. `HeroPhase` no crea ni calcula nada: es "cualquier función que recibe un `Turn`, un `Grid` y un
  `BoardObject`, y devuelve un `boolean`". Los nombres de los parámetros ahí solo documentan; cuentan el orden y el tipo.

Como `moveHero` declara que devuelve un `HeroPhase`, la función de adentro no necesita anotar sus parámetros: TS
deduce que `turn` es un `Turn`, etc.

- `moveHero(dir)` **devuelve una función** que recuerda `dir` (closure), igual que una función anidada en Python.
  `singleTurn(state, moveHero(action.dir))` le pasa esa función al turno, que la llama en la fase del héroe.
- Con llaves hace falta `return`; sin llaves, devuelve la expresión. Para devolver un objeto literal sin llaves de
  bloque, se envuelve en paréntesis: `(pos) => ({ kind: ObjectKind.FOE, pos })` (`freeMode.ts`).
- `(pos): ObjectSpec => ...` anota el tipo de retorno de la arrow.

### Objetos literales: atajos

```ts
cells.push({ row, col });            // = { row: row, col: col }
[Tool.TELEPORT]: Infinity,           // clave calculada (settings.ts)
```

- `{ row, col }` es la forma corta de `{ row: row, col: col }`.
- `[expr]: valor` usa el **valor** de `expr` como clave: como `{Tool.TELEPORT: math.inf}` en un dict de Python.
  Sin corchetes, `TELEPORT: ...` sería la clave literal `"TELEPORT"`.
- Un objeto `{ ... }` hace el papel de un dict y a la vez de una instancia con atributos: `pos.row` y `pos['row']`
  son lo mismo.

### Destructuring

```ts
const { value, state } = nextRandom(turn.state.rngState);              // game.ts, random
const [heroPos, ...cells] = rng.sample(allCells, 1 + foes + ...);      // freeMode.ts
const [hero, killer] = mover.kind === ObjectKind.HERO ? [mover, occupant] : [occupant, mover];
[copy[i], copy[j]] = [copy[j]!, copy[i]!];                              // random.ts: swap
export function createGame({ rows, cols, objects, toolStock, score = 0, seed }: NewGame): GameState
```

| TS | Python |
|---|---|
| `const [a, b] = arr` | `a, b = arr` |
| `const [first, ...rest] = arr` | `first, *rest = arr` |
| `const { value, state } = obj` | `value, state = obj['value'], obj['state']` (no hay equivalente directo) |
| `function f({ rows, score = 0 }: NewGame)` | recibir un dict y sacarle las claves, con defaults |

Sutileza: si sobra o falta algo **no hay error**: lo que falta queda `undefined`. Por eso `heroPos` puede ser
`undefined` para el compilador y se usa `heroPos!` más abajo.

### Spread `...`

```ts
const copy = [...items];                                       // random.ts
return { ...state, objects: ..., toolStock: { ...state.toolStock } };   // game.ts, cloneState
return { ...createGame({ ... }), level };                      // freeMode.ts
[...line].forEach(...)                                         // textBoard.ts: string → array de caracteres
```

| TS | Python |
|---|---|
| `[...a, ...b]` | `[*a, *b]` |
| `{ ...obj, x: 1 }` | `{**obj, 'x': 1}` (lo de la derecha pisa) |
| `[...'abc']` | `list('abc')` |

Sutileza: es una **copia superficial** (como `dict.copy()`): los objetos anidados se comparten. Por eso `cloneState`
copia a mano también `objects`, cada `pos` y `toolStock`.

### `?.`, `??` y `!`

```ts
if (obj?.kind === ObjectKind.FOE)                              // game.ts, explode
const cols = lines[0]?.length ?? 0;                            // textBoard.ts
const kind = Object.entries(KIND_CHARS).find(([, c]) => c === char)?.[0];
const current = stock[tool] ?? 0;                              // game.ts, addToStock
heroId: heroes[0]!.id,                                         // game.ts, createGame
```

| TS | Python | Ojo |
|---|---|---|
| `a?.b` | `a.b if a is not None else None` | Si `a` es `null`/`undefined`, da `undefined` sin error. `?.[0]` es lo mismo para índices. |
| `a ?? b` | `a if a is not None else b` | **No** es `a or b`: `0 ?? 5` da `0`. Importa en el stock: un stock en `0` no se reemplaza. |
| `a!` | `cast(T, a)` / `assert a is not None` sin el assert | Le dice al compilador "confiá, no es `undefined`". **No chequea nada al ejecutar.** Si te equivocás, falla más adelante. |

¿Por qué hay tantos `!` en índices de arrays (`cells[i]!`, `floorTools[i]!`)? El proyecto usa
`noUncheckedIndexedAccess` (en `tsconfig.json`): como en JS un índice fuera de rango **devuelve `undefined` en vez de
lanzar `IndexError`**, TS considera que `arr[i]` puede ser `undefined`. El `!` dice "sé que el índice es válido".

### `===` vs `==`

El código usa siempre `===` y `!==`. Equivalen al `==`/`!=` de Python. El `==` de JS convierte tipos
(`0 == ''` es `true`, `null == undefined` es `true`): no usarlo.

Para objetos, `===` compara **identidad** (como `is` en Python), no contenido: `{row: 1} === {row: 1}` es `false`.
Por eso `gridWithout` hace `obj !== excluded` (mismo objeto) y `emptyCells` compara campo por campo.

### Template literals

```ts
throw new Error(`Impossible collision: ${arriving} arriving at ${occupant}`);   // collisions.ts
```

Backticks = f-string: `` `x=${x}` `` es `f'x={x}'`. Pueden ocupar varias líneas (los tests escriben tableros así).

### "Enums" con `as const`

```ts
export const ObjectKind = {
  HERO: 'hero',
  FOE: 'foe',
  ...
} as const;
export type ObjectKind = (typeof ObjectKind)[keyof typeof ObjectKind];   // types.ts
```

Se lee así:

1. `const ObjectKind = {...}` es un **valor** común: un objeto con constantes. `ObjectKind.HERO` vale `'hero'`.
2. `as const` dice: estos valores son literales fijos (`'hero'`, no cualquier `string`) y de solo lectura.
3. `type ObjectKind = ...` declara un **tipo** con el mismo nombre (tipos y valores viven en espacios separados):
   - `typeof ObjectKind` = el tipo del objeto, `{ readonly HERO: 'hero'; readonly FOE: 'foe'; ... }`
   - `keyof (eso)` = `'HERO' | 'FOE' | ...`
   - `(tipo)[claves]` = el tipo de los valores = `'hero' | 'foe' | 'fire' | 'deadHero' | 'tool'`

Resultado: como un `class ObjectKind(StrEnum)` de Python, pero en runtime son strings comunes (se guardan y
serializan sin conversión). `ObjectKind.HERO` en una expresión es el valor; `ObjectKind` en una anotación es el tipo
unión. `typeof ObjectKind.TOOL` es el tipo literal `'tool'`.

Mismo patrón: `Tool`, `GameStatus`, `Collision`.
`FLOOR_TOOLS = [...] as const` (`freeMode.ts`) hace lo mismo con un array: queda como una tupla de solo lectura.

### Tipos unión y uniones discriminadas

```ts
export type Delta = -1 | 0 | 1;                         // types.ts
export type GameEvent =
  | { type: 'moved'; id: number; from: Pos; to: Pos }
  | { type: 'heroDied'; id: number; pos: Pos; cause: ...; causeId: number }
  | { type: 'boardCleared' }
  | ...;
export type ObjectSpec =
  | { kind: Exclude<ObjectKind, typeof ObjectKind.TOOL>; pos: Pos }
  | { kind: typeof ObjectKind.TOOL; pos: Pos; tool: Tool };
```

- `A | B` = `Union[A, B]` / `A | B` en Python. Puede incluir **valores literales**: `Delta` solo acepta -1, 0 o 1
  (como `Literal[-1, 0, 1]`).
- Unión discriminada: cada variante tiene un campo con un literal distinto (`type` en `GameEvent` y `Action`,
  `kind` en `ObjectSpec`). Es el equivalente a varias dataclasses con un campo `tag`.
- El `|` al principio de la primera línea es solo estética.

**Narrowing**: después de comprobar el discriminante, TS sabe qué variante es y deja usar sus campos:

```ts
// textBoard.ts: en la rama TOOL existe obj.tool; en la otra no
return obj.kind === ObjectKind.TOOL ? TOOL_CHARS[obj.tool] : KIND_CHARS[obj.kind];

// freeMode.ts: después del continue, obj es la variante con tool
if (obj.kind !== ObjectKind.TOOL) continue;
addToStock(toolStock, obj.tool);

// game.ts, applyAction: en cada case, action es la variante correspondiente
switch (action.type) {
  case 'useTool':
    ... action.tool ...
}
```

En `arrive` aparecen `if (... ) throw new Error(...)` que parecen redundantes: sirven para que TS haga narrowing
(p. ej. `occupant.kind !== ObjectKind.TOOL` → después puede usar `occupant.tool`) y a la vez chequean en runtime.

`switch`: cada `case` necesita `break` (si no, sigue en el siguiente; el proyecto lo prohíbe con
`noFallthroughCasesInSwitch`, salvo `case` vacíos apilados como `case Tool.SMALL_BOMB: case Tool.BIG_BOMB:`).
Un `case X: { ... }` con llaves es para poder declarar `const` locales a ese case.
`a ? b : c` es `b if a else c`.

### `type` vs valores, e `import type`

```ts
import type { Brush, PuzzleTexts } from '../engine/editor';            // editorView.ts: solo tipos
import { ObjectKind, type MovingKind } from './types';                  // collisions.ts: mezcla
```

- `type X = ...` es un alias, solo existe para el compilador (como un alias de typing en Python).
- `import type` / `type` delante de un nombre: se importa solo el tipo, la línea desaparece al compilar.
  El proyecto lo exige (`verbatimModuleSyntax`): si un nombre se usa solo en anotaciones, va con `type`.
- `Tool` es a la vez valor y tipo; `type Tool` dentro de un import trae solo el tipo (en `editor.ts` alcanza porque
  ahí `Tool` se usa solo en anotaciones, nunca `Tool.X` como valor).
- `typeof` tiene dos significados: en un tipo (`typeof Tool.SMALL_BOMB`) es "el tipo de este valor"; en código
  ejecutable (`typeof x === 'string'`) es un chequeo en runtime. En el motor aparece solo el primero.
- `A & B` (intersección): `BoardObject = ObjectSpec & { id: number }` = un `ObjectSpec` que además tiene `id`.
- `GameState['toolStock']` (`freeMode.ts`): el tipo del campo `toolStock` de `GameState`.

### Propiedades opcionales

```ts
rngState?: number;   // types.ts: puede faltar
```

Como `NotRequired[int]` en un `TypedDict`. Si falta, leerla da `undefined` (no `KeyError`). Por eso se chequea
`state.rngState === undefined` antes de usarla.

### Genéricos

```ts
sample<T>(items: readonly T[], count: number): T[]     // random.ts
Array<Tool>(count).fill(tool)                          // freeMode.ts
new Array<BoardObject | undefined>(rows * cols)        // game.ts, Grid
```

- `<T>` = `TypeVar('T')`: `sample` recibe una lista de `T` y devuelve una lista de `T`, sea `T` lo que sea.
- `readonly T[]` promete no modificar el array recibido (como aceptar `Sequence[T]` en vez de `list[T]`).
- `T[]` y `Array<T>` son lo mismo. `Array<Tool>(count)` además **crea** un array de `count` huecos vacíos.

### Tipos utilitarios

| TS | Significado | Ejemplo en el motor |
|---|---|---|
| `Record<K, V>` | dict con **todas** las claves `K` y valores `V` | `TOOL_CHARS: Record<Tool, string>` (si falta una herramienta, no compila) |
| `Partial<X>` | todas las claves de `X` opcionales | `ToolStock = Partial<Record<Tool, number>>`: herramienta ausente = deshabilitada |
| `Exclude<U, X>` | la unión `U` sin `X` | `Exclude<ObjectKind, typeof ObjectKind.TOOL>`: todos los tipos de objeto menos herramienta |
| `Extract<U, X>` | las variantes de `U` que encajan con `X` | `Extract<Action, { type: 'useTool' }>` (`useTool` en `game.ts`): solo las acciones de usar herramienta |
| `Pick<X, K>` | `X` con solo las claves `K` | `Pick<GameState, 'rows' \| 'cols'>` (`boardToText`) |

Todos son cálculos sobre tipos; no generan código.

### `satisfies` y `as`

```ts
INIT_TOOL_STOCK: { [Tool.TELEPORT]: Infinity, ... } satisfies ToolStock,   // settings.ts
objects.push({ kind: kind as Exclude<ObjectKind, typeof ObjectKind.TOOL>, pos });   // textBoard.ts
```

- `x satisfies T`: "verificá que `x` encaja en `T`", pero el tipo de `x` sigue siendo el suyo, más preciso.
  Detecta errores de tipeo en las claves sin perder información.
- `x as T`: "tratá `x` como `T`" — un cast, como `typing.cast`. **No verifica nada.** En `parseBoard` es seguro
  porque `kind` sale de las claves de `KIND_CHARS`, pero `Object.entries` devuelve `string` y TS no lo puede deducir.
- `as const` es otra cosa (ver "Enums").

### Clases

```ts
class Grid {
  private readonly cells: (BoardObject | undefined)[];
  private readonly cols: number;

  constructor(rows: number, cols: number) {
    this.cols = cols;
    this.cells = new Array<BoardObject | undefined>(rows * cols);
  }

  get(pos: Pos): BoardObject | undefined {
    return this.cells[pos.row * this.cols + pos.col];
  }
}
```

| TS | Python |
|---|---|
| `constructor(...)` | `__init__` |
| `this.cols` | `self.cols` — pero `this` **no** se declara como parámetro |
| campos declarados arriba (`cols: number;`) | anotaciones de clase / dataclass |
| `private` | `_cols` por convención, pero acá lo controla el compilador (solo en compilación) |
| `readonly` | se asigna en el constructor y no más (no impide modificar el contenido del array) |
| `new Grid(r, c)` | `Grid(r, c)` — sin `new` es un error |

`Rng` (`random.ts`) es otra clase, con `state` público y mutable.

### Arrays: métodos

| TS | Python | Ejemplo |
|---|---|---|
| `a.map(f)` | `[f(x) for x in a]` | `cells.map((row) => row.join(''))` |
| `a.filter(f)` | `[x for x in a if f(x)]` | `state.objects.filter((obj) => !turn.removed.has(obj.id))` |
| `a.flatMap(f)` | `[y for x in a for y in f(x)]` | `FLOOR_TOOLS.flatMap((tool) => ...)` (`freeMode.ts`) |
| `a.some(f)` | `any(f(x) for x in a)` | `next.events.some((event) => event.type === 'toolPicked')` |
| `a.every(f)` | `all(f(x) for x in a)` | `neighbors(...).every((n) => grid.get(n)?.kind !== ObjectKind.FOE)` |
| `a.find(f)` | `next((x for x in a if f(x)), None)` | `state.objects.find((obj) => obj.id === state.heroId)` — da `undefined` si no hay |
| `a.forEach(f)` | `for x in a: f(x)` | `lines.forEach((line, row) => ...)` |
| `a.slice(i, j)` | `a[i:j]` | `cells.slice(0, foes)` |
| `a.push(x)` | `a.append(x)` | |
| `a.length` | `len(a)` | |
| `a.join('')` / `s.split('\n')` | `''.join(a)` / `s.split('\n')` | |
| `Array.from({ length: n }, () => ...)` | `[... for _ in range(n)]` | `boardToText`: una fila nueva por cada vuelta |
| `Array(n).fill(x)` | `[x] * n` | |
| `Object.entries(o)` | `list(d.items())` | `parseBoard` |
| `new Set()`, `.add`, `.has` | `set()`, `.add`, `in` | `turn.removed` |

Sutilezas:

- El callback recibe también el índice: `(pos, i) => ...` es `for i, pos in enumerate(...)`.
- `([, c]) => ...` destructura el par `[clave, valor]` ignorando la clave (`for _, c in ...`).
- Dentro de `forEach`, `return` equivale a `continue` (sale del callback, no de la función externa).
- `Array(n).fill(x)` y `Array.from` difieren como `[[]] * n` y `[[] for _ in range(n)]`: `fill` mete **el mismo**
  objeto en todas las posiciones. Por eso `boardToText` crea cada fila con `Array.from`.
- `map`, `filter`, `slice` devuelven arrays nuevos; `push`, `fill` y `sort` modifican el original.

### Bucles

```ts
for (const obj of state.objects) { ... }             // for obj in state.objects:
for (let row = 0; row < rows; row++) { ... }         // for row in range(rows):
while (current.status === GameStatus.PLAYING) { ... }
```

**No confundir** `for (x of arr)` (valores, lo que se usa acá) con `for (x in arr)` (claves/índices como strings).
`i++` incrementa; `turn.state.nextId++` devuelve el valor **anterior** y después incrementa (`createFire`).

### Varios

| TS | Python |
|---|---|
| `throw new Error('...')` | `raise ValueError('...')` |
| `&&`, `\|\|`, `!` | `and`, `or`, `not` |
| `Infinity` | `math.inf` |
| `Math.min`, `Math.max`, `Math.sqrt` | `min`, `max`, `math.sqrt` |
| `Math.sign(x)` | el signo: -1, 0 o 1 (en Python no hay uno directo) |
| `export function f` | función pública del módulo (sin `export`, no se puede importar) |
| `x \| 0`, `>>>`, `^`, `Math.imul` (`random.ts`) | operaciones de bits que fuerzan enteros de 32 bits; solo en el generador aleatorio |

---

## 2. Trampas para pythonistas

| Trampa | Detalle | Dónde importa en el motor |
|---|---|---|
| **Todos los números son float** | No hay `int`: `0` y `0.0` son el mismo valor, `7 / 2` da `3.5`, no hay `//`. Enteros exactos hasta 2⁵³. `number` es el único tipo numérico. | `Math.floor(this.next() * n)` (`Rng.int`) para sacar un entero; `seed \| 0` para forzar entero de 32 bits. |
| **`undefined` y `null`** | Dos "None". `undefined` = "no hay valor" (variable sin asignar, clave ausente, índice fuera de rango, función sin `return`). `null` = "vacío a propósito". | El motor usa solo `undefined`. `?.` y `??` tratan a los dos igual. |
| **Accesos que no fallan** | `obj.noExiste` y `arr[99]` devuelven `undefined` en vez de `KeyError`/`IndexError`. El error aparece después, lejos de la causa. | Por eso los chequeos `=== undefined` y los `!` justificados. |
| **Truthiness distinta** | Falsy: `false`, `0`, `NaN`, `''`, `null`, `undefined`. **`[]` y `{}` son truthy** (en Python son falsy). | `if (!hero)` y `if (grid.get(pos))` son seguros porque comparan objeto vs `undefined`. Para saber si un array está vacío: `arr.length === 0`. Para números, `??` en vez de `\|\|` (un stock `0` no es "ausente"). |
| **Objetos y arrays por referencia** | Igual que en Python: asignar o pasar no copia. `{ ...x }` es copia superficial. | El motor promete no modificar el estado recibido (la UI y el historial lo usan). `playTurn` trabaja sobre `cloneState(previous)` y después muta esa copia libremente (`mover.pos = to`, `hero.kind = ...`). Si `cloneState` no copiara `pos`, mover un objeto también lo movería en el estado anterior. |
| **Los tipos se borran** | En runtime no queda nada: no hay `isinstance` contra un `type`, y un `as` o `!` equivocado no avisa. Datos que vienen de afuera (`localStorage`, URL) no se validan solos. | Los `throw` de `createGame`, `arrive`, etc. son los chequeos reales en runtime. |
| **`this`** | Es como `self`, pero implícito y lo decide **cómo se llama** el método: `rng.next()` funciona; `const f = rng.next; f()` pierde `this` y falla. Las arrow functions no tienen `this` propio (usan el de afuera). | Solo en las clases `Rng` y `Grid`; el resto del motor son funciones sueltas. |
| **`Math.trunc` vs `Math.floor`** | Con negativos difieren: `Math.trunc(-1.5)` = `-1` (como `int()` de Python), `Math.floor(-1.5)` = `-2` (como `math.floor` o `//`). | `freeMode.ts` usa `Math.trunc(rng.normal(...))` para replicar el `int(normal)` del Python original; el `Math.max(0, ...)` descarta los negativos. |
| **`%` con negativos** | `-1 % 3` es `-1` en JS y `2` en Python. | No aparece todavía; tenerlo en cuenta si se agrega aritmética circular. |
| **`sort()`** | Sin función de comparación ordena **como strings**: `[10, 9, 1].sort()` da `[1, 10, 9]`. Además modifica el array. | No aparece todavía; usar `arr.sort((a, b) => a - b)`. |
| **Comparar objetos** | `===` es identidad (`is`). No hay `__eq__`: hay que comparar campos. | `emptyCells` compara `row` y `col`; `gridWithout` compara identidad a propósito. |

---

## 3. Preguntas puntuales

Para dudas de sintaxis o de "por qué está escrito así", conviene **una sesión de Claude dedicada al aprendizaje**,
separada de las de desarrollo:

- Así las sesiones de desarrollo no se llenan de explicaciones, y en la de aprendizaje se puede preguntar sin apuro.
- Al abrirla, pedirle que lea esta guía y el archivo en cuestión, y preguntar citando archivo y línea
  (p. ej. "`game.ts:224`, ¿qué hace este destructuring con el ternario?").
- Pedir siempre la analogía en Python y la sutileza, como en esta guía.
- Si una respuesta sirve en general, pedir que la agregue acá, para que también le sirva a Nico.
