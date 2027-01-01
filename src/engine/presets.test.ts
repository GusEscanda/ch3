import { describe, expect, it } from 'vitest';
import { applyAction } from './game';
import { PRESETS } from './presets';
import { puzzleProblems, startPuzzle, transposePuzzle, verifySolution, type Puzzle } from './puzzle';
import { decodeActions } from './puzzleCodec';
import { boardToText } from './textBoard';
import { ObjectKind, Tool } from './types';

describe('the presets', () => {
  it('are the 12 puzzles of chase/, the generated ones, the lessons and the composed ones', () => {
    expect(PRESETS.map((p) => p.id)).toEqual([
      'Easy',
      'Wait',
      'Lothlorien',
      'Tronador',
      'Gravity',
      'Snow',
      'Solve this one',
      'Mendieta',
      'Two ways',
      'El Renegau',
      'Taxi!!',
      'Walk',
      'The fort',
      'warm-up',
      'crowd',
      'stroll',
      'one-way',
      'sixty',
      'long-way',
      'old-friends',
      'not-yet',
      'one-bomb',
      'tight-start',
      'bodyguards',
      'the-plan',
      'beginners-luck',
      'by-chance',
      'deja-vu',
      'once-more',
      'stubborn',
      'riddle',
      'seven-steps',
      'no-way-out',
      'head-scratcher',
      'impossible',
      'the-last-one',
      'row-and-column',
      'shield',
      'walk-and-wait',
      'corner-fort',
      'bombs',
      'save-it',
      'corner-teleport',
      'round-fort',
      'heart',
      'smile',
    ]);
  });

  it('are valid puzzles', () => {
    for (const { id, puzzle } of PRESETS) expect(puzzleProblems(puzzle), id).toEqual([]);
  });

  it('have a title in every language, and a guide only for steps of the solution', () => {
    for (const { id, texts, puzzle, guide = {} } of PRESETS) {
      for (const { title } of Object.values(texts)) expect(title, id).not.toBe('');
      expect(puzzle, id).toMatchObject(texts.en);
      for (const step of Object.keys(guide).map(Number)) {
        expect(step, id).toBeGreaterThanOrEqual(1);
        expect(step, id).toBeLessThanOrEqual(puzzle.solution?.length ?? 0);
      }
    }
  });

  it('are solved by their solutions, in the known steps', () => {
    const steps = Object.fromEntries(
      PRESETS.map(({ id, puzzle: p }) => {
        const verification = p.solution && verifySolution(p, p.solution);
        return [id, verification ? verification.ok && verification.steps : undefined];
      }),
    );
    expect(steps).toEqual({
      Easy: 6,
      Wait: 1,
      Lothlorien: 11,
      Tronador: 9,
      Gravity: 9,
      Snow: 3,
      'Solve this one': 5,
      Mendieta: 3,
      'Two ways': 6,
      'El Renegau': 5,
      'Taxi!!': 6,
      Walk: 1,
      'The fort': 10,
      'warm-up': 11,
      crowd: 10,
      stroll: 11,
      'one-way': 11,
      sixty: 10,
      'long-way': 12,
      'old-friends': 12,
      'not-yet': 11,
      'one-bomb': 10,
      'tight-start': 10,
      bodyguards: 10,
      'the-plan': 12,
      'beginners-luck': 10,
      'by-chance': 10,
      'deja-vu': 12,
      'once-more': 11,
      stubborn: 10,
      riddle: 10,
      'seven-steps': 7,
      'no-way-out': 10,
      'head-scratcher': 10,
      impossible: 10,
      'the-last-one': 12,
      'row-and-column': 10,
      shield: 3,
      'walk-and-wait': 3,
      'corner-fort': 7,
      bombs: 4,
      'save-it': 4,
      'corner-teleport': 2,
      'round-fort': 9,
      heart: 8,
      smile: 1,
    });
  });

  it('draw their figure, the composed ones', () => {
    const figures: Record<string, string[]> = {
      'corner-fort': ['###.', '..H#', '...#', '...#'],
      'round-fort': ['.###.', '#H..#', '#...#', '#...#', '.###.'],
      heart: ['.##.##.', '#..#..#', '#.....#', '.#...#.', '..#.#..', '...#...'],
      smile: ['.##...##.', '.##...##.', '.........', '#.......#', '#.......#', '.#.....#.', '..#####..'],
    };
    for (const [id, figure] of Object.entries(figures)) {
      const { puzzle } = PRESETS.find((p) => p.id === id)!;
      const end = puzzle.solution!.reduce((state, action) => applyAction(state, action).state, startPuzzle(puzzle));
      const lines = boardToText(end).split('\n');
      const isAt = (row: number, col: number) => figure.every((line, i) => lines[row + i]?.startsWith(line, col));
      expect(lines.some((line, row) => [...line].some((_, col) => isAt(row, col))), id).toBe(true);
      expect(end.objects.filter((obj) => obj.kind === ObjectKind.FIRE), id).toHaveLength(figure.join('').split('#').length - 1);
    }
  });

  it("can't be solved with the mistake each lesson warns about", () => {
    const mistakes = { shield: 'S', 'walk-and-wait': 'S', 'corner-fort': 'S', bombs: 'BSVS', 'save-it': '555S', 'corner-teleport': 'S' };
    for (const [id, actions] of Object.entries(mistakes)) {
      const { puzzle } = PRESETS.find((p) => p.id === id)!;
      expect(verifySolution(puzzle, decodeActions(actions)).ok, id).toBe(false);
    }
  });

  it('leave many foes to die on the fort when it is ready', () => {
    const { puzzle } = PRESETS.find((p) => p.id === 'round-fort')!;
    const ready = puzzle.solution!.slice(0, -1).reduce((state, action) => applyAction(state, action).state, startPuzzle(puzzle));
    expect(ready.objects.filter((obj) => obj.kind === ObjectKind.FIRE)).toHaveLength(12);
    expect(ready.objects.filter((obj) => obj.kind === ObjectKind.FOE)).toHaveLength(33);
  });

  it('keep the boards of chase/', () => {
    // chase/ drew them horizontal: transposed back to compare
    const asInChase = (puzzle: Puzzle) => (puzzle.rows > puzzle.cols ? transposePuzzle(puzzle) : puzzle);
    // Easy, as encoded in chase/: hero at ln, foes at gn ng pm po nr mu (a = 0)
    const easy = asInChase(PRESETS[0]!.puzzle);
    expect(easy.objects.find((obj) => obj.kind === ObjectKind.HERO)?.pos).toEqual({ row: 11, col: 13 });
    expect(easy.objects.filter((obj) => obj.kind === ObjectKind.FOE)).toHaveLength(6);
    // Gravity has a small bomb at ml and lm and a big bomb at np on the floor
    const gravity = asInChase(PRESETS[4]!.puzzle);
    expect(gravity.objects.filter((obj) => obj.kind === ObjectKind.TOOL)).toEqual([
      { kind: ObjectKind.TOOL, tool: Tool.SMALL_BOMB, pos: { row: 11, col: 12 } },
      { kind: ObjectKind.TOOL, tool: Tool.SMALL_BOMB, pos: { row: 12, col: 11 } },
      { kind: ObjectKind.TOOL, tool: Tool.BIG_BOMB, pos: { row: 13, col: 15 } },
    ]);
    expect(PRESETS[5]!.puzzle.toolStock).toEqual({ [Tool.SMALL_BOMB]: 0, [Tool.BIG_BOMB]: 0, [Tool.GUIDED_TELEPORT]: 1 });
  });
});
