import { describe, expect, it } from 'vitest';
import { newPuzzle, placeObject, recordSolution, removeObject, setTexts, setToolStock } from './editor';
import {
  addBestScore,
  addPuzzle,
  addReceived,
  emptyLibrary,
  entersBestScores,
  getEntry,
  libraryEntries,
  MAX_BEST_SCORES,
  parseLibrary,
  recordOwnSolution,
  removePuzzle,
  serializeLibrary,
  updatePuzzle,
  type Library,
} from './library';
import { type Puzzle } from './puzzle';
import { decodePuzzle, encodePuzzle } from './puzzleCodec';
import { CAMPAIGN } from './campaign';
import { Settings } from './settings';
import { parseBoard } from './textBoard';
import { ObjectKind, Tool, type Action } from './types';

const STAY: Action = { type: 'move', dir: { dr: 0, dc: 0 } };
const FIRST_PUZZLE = CAMPAIGN[0]!.puzzle;
const FIRST = `preset:${CAMPAIGN[0]!.id}`;

function puzzle(text: string, title = 'Test'): Puzzle {
  return { ...newPuzzle(), title, author: 'Me', objects: parseBoard(text).objects };
}

const TWO_FOES = { ...puzzle('.H.\n...\nF.F'), solution: [STAY] };
// STAY solves it, and TWO_STEPS too
const FAR_FOES = puzzle('.....\n..H..\n.....\n.....\n.F.F.', 'Far');
const TWO_STEPS: Action[] = [{ type: 'move', dir: { dr: 0, dc: 1 } }, STAY];
const DRAFT = puzzle('F.F', 'Draft');

function stored(library: Library) {
  return library.entries.map(({ id, origin, puzzle }) => ({ id, origin, title: puzzle.title }));
}

describe('libraryEntries', () => {
  it('has the own puzzles first, then the received ones, the newest first, and then the presets', () => {
    let { library } = addPuzzle(emptyLibrary(), DRAFT); // 1
    library = addReceived(library, TWO_FOES).library; // 2
    library = addPuzzle(library, TWO_FOES).library; // 3
    library = addReceived(library, setTexts(TWO_FOES, { title: 'Other' })).library; // 4
    const entries = libraryEntries(library);
    expect(entries.slice(0, 4).map(({ id, origin }) => `${id}:${origin}`)).toEqual([
      '3:own',
      '1:own',
      '4:received',
      '2:received',
    ]);
    expect(entries.slice(4).map((entry) => entry.puzzle)).toEqual(CAMPAIGN.map((preset) => preset.puzzle));
    expect(entries[1]).toEqual({ id: '1', origin: 'own', puzzle: DRAFT, solved: false, bestScores: [] });
    expect(entries[4]).toMatchObject({ id: FIRST, origin: 'preset', puzzle: FIRST_PUZZLE, bestScores: [] });
    expect(getEntry(library, '1')?.puzzle).toBe(DRAFT);
    expect(getEntry(library, FIRST)?.puzzle).toBe(FIRST_PUZZLE);
    expect(getEntry(library, '9')).toBeUndefined();
  });
});

describe('whether an entry is solved', () => {
  const solved = (library: Library, id: string) => getEntry(library, id)!.solved;

  it('is so with an own solution or best scores, and not with the solution of another author', () => {
    const { library, id } = addReceived(emptyLibrary(), { ...TWO_FOES, solution: [STAY] });
    for (const entryId of [id, FIRST]) {
      expect(solved(library, entryId)).toBe(false);
      expect(solved(addBestScore(library, entryId, 'Ana', 9), entryId)).toBe(true);
      const actions = getEntry(library, entryId)!.puzzle.solution!;
      expect(solved(recordOwnSolution(library, entryId, actions), entryId)).toBe(true);
    }
  });

  it("is so in an own puzzle with the author's solution: it's the player's", () => {
    const { library, id } = addPuzzle(emptyLibrary(), DRAFT);
    expect(solved(library, id)).toBe(false);
    expect(solved(updatePuzzle(library, id, TWO_FOES), id)).toBe(true);
  });

  it("isn't stored", () => {
    const { library, id } = addReceived(emptyLibrary(), TWO_FOES);
    const played = recordOwnSolution(addBestScore(library, id, 'Ana', 1), id, [STAY]);
    expect(played.entries[0]).not.toHaveProperty('solved');
    expect(serializeLibrary(played)).not.toContain('"solved"');
  });
});

describe('the campaign in the library', () => {
  const open = (library: Library) => libraryEntries(library).flatMap(({ id, campaign }) => (campaign?.open ? [id] : []));
  const ids = CAMPAIGN.map(({ id }) => `preset:${id}`);
  const N = Settings.CAMPAIGN_OPEN_PUZZLES;

  it('says what each preset is, and nothing of the other puzzles', () => {
    const { library, id } = addPuzzle(emptyLibrary(), DRAFT);
    expect(getEntry(library, FIRST)!.campaign).toMatchObject({ kind: CAMPAIGN[0]!.kind, texts: CAMPAIGN[0]!.texts, open: true });
    expect(getEntry(library, id)).not.toHaveProperty('campaign');
  });

  it('numbers the presets in order, from 1', () => {
    const numbers = libraryEntries(emptyLibrary()).map(({ campaign }) => campaign!.number);
    expect(numbers).toEqual(CAMPAIGN.map((_, index) => index + 1));
  });

  it('opens one more when one is solved, with its solution or its best scores', () => {
    expect(open(emptyLibrary())).toEqual(ids.slice(0, N));
    const solved = recordOwnSolution(emptyLibrary(), FIRST, FIRST_PUZZLE.solution!);
    expect(open(solved)).toEqual(ids.slice(0, N + 1));
    expect(open(parseLibrary(serializeLibrary(solved)))).toEqual(ids.slice(0, N + 1));
    // The same puzzle, solved again: only once
    const scored = addBestScore(solved, FIRST, 'Ana', 6);
    expect(open(scored)).toEqual(ids.slice(0, N + 1));
    expect(open(addBestScore(scored, ids[2]!, 'Ana', 9))).toEqual(ids.slice(0, N + 2));
  });
});

describe('addPuzzle', () => {
  it('adds an own puzzle, a draft too, with a new id', () => {
    const first = addPuzzle(emptyLibrary(), DRAFT);
    const second = addPuzzle(first.library, TWO_FOES);
    expect([first.id, second.id]).toEqual(['1', '2']);
    expect(stored(second.library)).toEqual([
      { id: '1', origin: 'own', title: 'Draft' },
      { id: '2', origin: 'own', title: 'Test' },
    ]);
    expect(first.library.entries).toHaveLength(1);
  });

  it("rejects what isn't even a draft", () => {
    expect(() => addPuzzle(emptyLibrary(), puzzle('HFH'))).toThrow('Invalid puzzle');
  });
});

describe('addReceived', () => {
  it('adds a received puzzle', () => {
    const { library, id } = addReceived(emptyLibrary(), TWO_FOES);
    expect(getEntry(library, id)?.origin).toBe('received');
  });

  it("doesn't add it again: the objects may come in another order and the solution may change", async () => {
    const first = addReceived(emptyLibrary(), TWO_FOES);
    const decoded = await decodePuzzle(await encodePuzzle(TWO_FOES));
    const again = addReceived(first.library, { ...decoded, objects: [...decoded.objects].reverse(), solution: [] });
    expect(again).toEqual(first);
  });

  it("doesn't add an own puzzle or a preset", () => {
    const own = addPuzzle(emptyLibrary(), TWO_FOES);
    expect(addReceived(own.library, TWO_FOES)).toEqual(own);
    expect(addReceived(emptyLibrary(), FIRST_PUZZLE)).toEqual({ library: emptyLibrary(), id: FIRST });
  });

  it('knows a preset with its texts in any language, but not with others', () => {
    const { es } = CAMPAIGN[0]!.texts;
    expect(addReceived(emptyLibrary(), setTexts(FIRST_PUZZLE, es)).id).toBe(FIRST);
    expect(addReceived(emptyLibrary(), setTexts(FIRST_PUZZLE, { title: 'Mine' })).id).toBe('1');
  });

  it('adds a different puzzle', () => {
    const first = addReceived(emptyLibrary(), TWO_FOES);
    const other = addReceived(first.library, setTexts(TWO_FOES, { title: 'Other' }));
    expect(other.id).toBe('2');
  });
});

describe('updatePuzzle', () => {
  const FIRE = { kind: ObjectKind.FIRE };
  const POS = { row: 1, col: 1 };
  const ANA = [{ name: 'Ana', steps: 3 }];

  it('replaces an own puzzle', () => {
    const { library, id } = addPuzzle(emptyLibrary(), TWO_FOES);
    const edited = placeObject(TWO_FOES, FIRE, POS);
    expect(getEntry(updatePuzzle(library, id, edited), id)).toEqual({ id, origin: 'own', puzzle: edited, solved: false, bestScores: [] });
    expect(getEntry(library, id)?.puzzle).toBe(TWO_FOES);
  });

  it('drops the best scores if the board or the stock changes', () => {
    const { library, id } = addPuzzle(emptyLibrary(), TWO_FOES);
    const scored = addBestScore(library, id, 'Ana', 3);
    for (const edited of [placeObject(TWO_FOES, FIRE, POS), setToolStock(TWO_FOES, Tool.SMALL_BOMB, 1)]) {
      expect(getEntry(updatePuzzle(scored, id, edited), id)?.bestScores).toEqual([]);
    }
    expect(getEntry(scored, id)?.bestScores).toEqual(ANA);
  });

  it('keeps the best scores if only the texts or the solution change, or the board ends up the same', () => {
    const { solution: _solution, ...unsolved } = TWO_FOES;
    const { library, id } = addPuzzle(emptyLibrary(), unsolved);
    const scored = addBestScore(library, id, 'Ana', 3);
    const solved = recordSolution(unsolved, [STAY]);
    expect(solved.solution).toEqual([STAY]);
    const foe = { kind: ObjectKind.FOE };
    const redone = placeObject(removeObject(unsolved, { row: 2, col: 0 }), foe, { row: 2, col: 0 }); // in another order
    for (const edited of [setTexts(unsolved, { title: 'Other' }), solved, redone]) {
      expect(getEntry(updatePuzzle(scored, id, edited), id)?.bestScores).toEqual(ANA);
    }
  });

  it("doesn't modify a received puzzle or a preset", () => {
    const { library, id } = addReceived(emptyLibrary(), TWO_FOES);
    expect(() => updatePuzzle(library, id, DRAFT)).toThrow("can't be modified");
    expect(() => updatePuzzle(library, FIRST, DRAFT)).toThrow("can't be modified");
    expect(() => updatePuzzle(library, '9', DRAFT)).toThrow('No puzzle');
  });

  it("rejects what isn't even a draft", () => {
    const { library, id } = addPuzzle(emptyLibrary(), DRAFT);
    expect(() => updatePuzzle(library, id, puzzle('HFH'))).toThrow('Invalid puzzle');
  });
});

describe('removePuzzle', () => {
  it('removes an own or received puzzle, but not a preset', () => {
    const own = addPuzzle(emptyLibrary(), DRAFT);
    const received = addReceived(own.library, TWO_FOES);
    expect(stored(removePuzzle(received.library, own.id))).toEqual([{ id: '2', origin: 'received', title: 'Test' }]);
    expect(stored(removePuzzle(received.library, received.id))).toEqual([{ id: '1', origin: 'own', title: 'Draft' }]);
    expect(() => removePuzzle(received.library, FIRST)).toThrow("can't be modified or removed");
    expect(() => removePuzzle(received.library, '9')).toThrow('No puzzle');
  });

  it('never reuses an id', () => {
    const { library, id } = addPuzzle(emptyLibrary(), DRAFT);
    expect(addPuzzle(removePuzzle(library, id), DRAFT).id).toBe('2');
  });
});

describe('addBestScore', () => {
  const { library, id } = addPuzzle(emptyLibrary(), TWO_FOES);
  const names = (lib: Library, entryId = id) => getEntry(lib, entryId)!.bestScores.map((s) => `${s.name}:${s.steps}`);

  it('keeps them from fewer to more steps, a tie after the ones that came earlier', () => {
    let lib = addBestScore(library, id, 'Ana', 5);
    lib = addBestScore(lib, id, 'Beto', 3);
    lib = addBestScore(lib, id, 'Caro', 5);
    lib = addBestScore(lib, id, 'Dani', 3);
    expect(names(lib)).toEqual(['Beto:3', 'Dani:3', 'Ana:5', 'Caro:5']);
    expect(getEntry(library, id)!.bestScores).toEqual([]);
  });

  it(`keeps the best ${MAX_BEST_SCORES}`, () => {
    let lib = library;
    for (let i = 1; i <= MAX_BEST_SCORES; i++) lib = addBestScore(lib, id, `P${i}`, 4);
    expect(entersBestScores(getEntry(lib, id)!, 4)).toBe(false);
    expect(addBestScore(lib, id, 'Late', 4)).toBe(lib);
    expect(entersBestScores(getEntry(lib, id)!, 3)).toBe(true);
    const better = addBestScore(lib, id, 'Best', 3);
    expect(names(better)).toHaveLength(MAX_BEST_SCORES);
    expect(names(better)[0]).toBe('Best:3');
    expect(names(better).at(-1)).toBe('P9:4');
  });

  it('keeps the ones of a preset apart', () => {
    const lib = addBestScore(library, FIRST, 'Ana', 7);
    expect(names(lib, FIRST)).toEqual(['Ana:7']);
    expect(lib.presetScores).toEqual({ [FIRST]: [{ name: 'Ana', steps: 7 }] });
    expect(lib.entries).toBe(library.entries);
  });

  it('rejects invalid steps and an unknown puzzle', () => {
    expect(() => addBestScore(library, id, 'Ana', 0)).toThrow();
    expect(() => addBestScore(library, id, 'Ana', 1.5)).toThrow();
    expect(() => addBestScore(library, '9', 'Ana', 1)).toThrow('No puzzle');
  });
});

describe('recordOwnSolution', () => {
  const { library, id } = addReceived(emptyLibrary(), TWO_FOES);
  const own = (lib: Library, entryId = id) => getEntry(lib, entryId)!.ownSolution;

  it('records it without touching the best scores or the given library', () => {
    const solved = recordOwnSolution(library, id, [STAY]);
    expect(own(solved)).toEqual([STAY]);
    expect(getEntry(solved, id)!.bestScores).toEqual([]);
    expect(own(library)).toBeUndefined();
  });

  it('keeps the shortest one, and the old one on a tie', () => {
    const far = addPuzzle(emptyLibrary(), FAR_FOES);
    const long = recordOwnSolution(far.library, far.id, TWO_STEPS);
    expect(own(long, far.id)).toEqual(TWO_STEPS);
    const otherTwoSteps: Action[] = [{ type: 'move', dir: { dr: 0, dc: -1 } }, STAY];
    expect(recordOwnSolution(long, far.id, otherTwoSteps)).toBe(long);
    const short = recordOwnSolution(long, far.id, [STAY]);
    expect(own(short, far.id)).toEqual([STAY]);
    expect(recordOwnSolution(short, far.id, TWO_STEPS)).toBe(short);
  });

  it("ignores what doesn't solve the puzzle", () => {
    expect(recordOwnSolution(library, id, [])).toBe(library);
    expect(recordOwnSolution(library, id, [STAY, STAY])).toBe(library);
  });

  it('keeps the ones of the presets apart', () => {
    const solution = FIRST_PUZZLE.solution!;
    const solved = recordOwnSolution(library, FIRST, solution);
    expect(own(solved, FIRST)).toEqual(solution);
    expect(solved.presetSolutions).toEqual({ [FIRST]: solution });
    expect(solved.entries).toBe(library.entries);
  });

  it("doesn't count the solution recorded in the editor", () => {
    const added = addPuzzle(emptyLibrary(), TWO_FOES);
    expect(own(added.library, added.id)).toBeUndefined();
  });

  it('rejects an unknown puzzle', () => {
    expect(() => recordOwnSolution(library, '9', [STAY])).toThrow('No puzzle');
  });

  it('after editing the puzzle, stays only if it still solves it', () => {
    const added = addPuzzle(emptyLibrary(), TWO_FOES);
    const solved = recordOwnSolution(added.library, added.id, [STAY]);
    const renamed = updatePuzzle(solved, added.id, setTexts(TWO_FOES, { title: 'Other' }));
    expect(own(renamed, added.id)).toEqual([STAY]);
    const harder = placeObject(TWO_FOES, { kind: ObjectKind.FOE }, { row: 9, col: 9 });
    expect(getEntry(updatePuzzle(solved, added.id, harder), added.id)).not.toHaveProperty('ownSolution');
  });
});

describe('serializeLibrary and parseLibrary', () => {
  function sample(): Library {
    let { library } = addPuzzle(emptyLibrary(), DRAFT);
    const received = addReceived(library, { ...TWO_FOES, toolStock: { ...TWO_FOES.toolStock, [Tool.BIG_BOMB]: 2 } });
    library = addBestScore(received.library, received.id, 'Ana', 1);
    library = addBestScore(library, FIRST, 'Beto', 6);
    library = recordOwnSolution(library, received.id, [STAY]);
    library = recordOwnSolution(library, FIRST, FIRST_PUZZLE.solution!);
    return removePuzzle(addPuzzle(library, DRAFT).library, '3');
  }

  it('gets back the same library', () => {
    const library = sample();
    expect(parseLibrary(serializeLibrary(library))).toEqual(library);
    expect(parseLibrary(serializeLibrary(library)).nextId).toBe(4);
    expect(getEntry(library, '2')!.ownSolution).toEqual([STAY]);
    expect(getEntry(library, FIRST)!.ownSolution).toEqual(FIRST_PUZZLE.solution);
  });

  it('reads a library stored before the own solutions', () => {
    const data = JSON.parse(serializeLibrary(sample()));
    delete data.presetSolutions;
    delete data.entries[1].ownSolution;
    const library = parseLibrary(JSON.stringify(data));
    expect(stored(library)).toEqual(stored(sample()));
    expect(getEntry(library, '2')).not.toHaveProperty('ownSolution');
    expect(library.presetSolutions).toEqual({});
    expect(library.presetScores).toEqual(sample().presetScores);
  });

  it("leaves out only the own solution if it's damaged or doesn't solve the puzzle", () => {
    for (const bad of ['', '55', '?', 7, null]) {
      const data = JSON.parse(serializeLibrary(sample()));
      data.entries[1].ownSolution = bad;
      data.presetSolutions = { [FIRST]: bad, 'preset:Gone': '5' };
      const library = parseLibrary(JSON.stringify(data));
      expect(getEntry(library, '2')).not.toHaveProperty('ownSolution');
      expect(getEntry(library, '2')!.bestScores).toEqual([{ name: 'Ana', steps: 1 }]);
      expect(library.presetSolutions).toEqual({});
    }
  });

  it('gives an empty library for no text, damaged text or another version', () => {
    expect(parseLibrary(null)).toEqual(emptyLibrary());
    expect(parseLibrary('')).toEqual(emptyLibrary());
    expect(parseLibrary('{"version":1,')).toEqual(emptyLibrary());
    expect(parseLibrary('[1]')).toEqual(emptyLibrary());
    expect(parseLibrary(serializeLibrary(sample()).replace('"version":1', '"version":2'))).toEqual(emptyLibrary());
  });

  it('leaves out the damaged parts', () => {
    const data = JSON.parse(serializeLibrary(sample()));
    data.entries.push(
      { id: '7', origin: 'own', puzzle: { t: 'No stock' }, bestScores: [] },
      { id: '8', origin: 'own', puzzle: { ...data.entries[0].puzzle, o: { H: 'aaab' } }, bestScores: [] }, // 2 heroes
      { id: '9', origin: 'preset', puzzle: data.entries[0].puzzle, bestScores: [] },
      { id: FIRST, origin: 'own', puzzle: data.entries[0].puzzle, bestScores: [] },
      { id: '1', origin: 'own', puzzle: data.entries[0].puzzle, bestScores: [] }, // a repeated id
      'garbage',
    );
    data.entries[1].bestScores.push({ name: 'Zoe', steps: 0 }, { name: 3, steps: 2 }, { name: 'Ok', steps: 1 }, null);
    data.presetScores['preset:Gone'] = [{ name: 'Ana', steps: 1 }];
    data.presetScores[FIRST].unshift({ name: 'Unsorted', steps: 9 });
    data.nextId = 'x';
    const library = parseLibrary(JSON.stringify(data));
    expect(stored(library)).toEqual([
      { id: '1', origin: 'own', title: 'Draft' },
      { id: '2', origin: 'received', title: 'Test' },
    ]);
    expect(getEntry(library, '2')!.bestScores).toEqual([
      { name: 'Ana', steps: 1 },
      { name: 'Ok', steps: 1 },
    ]);
    expect(library.presetScores).toEqual({
      [FIRST]: [
        { name: 'Beto', steps: 6 },
        { name: 'Unsorted', steps: 9 },
      ],
    });
    expect(library.nextId).toBe(3);
  });
});
