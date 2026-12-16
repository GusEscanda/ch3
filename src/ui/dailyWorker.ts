// Makes the puzzle of the day off the main thread, because it takes seconds (see daily.ts). It gets the time of the
// date (a number) and posts the puzzle, or why it couldn't be made.
import { dailyPuzzle } from '../engine/dailyPuzzle';
import type { Puzzle } from '../engine/puzzle';

export type DailyWorkerReply = { puzzle: Puzzle } | { error: string };

addEventListener('message', (event: MessageEvent<number>) => {
  dailyPuzzle(new Date(event.data)).then(
    (puzzle) => postMessage({ puzzle } satisfies DailyWorkerReply),
    (error: unknown) => postMessage({ error: String(error) } satisfies DailyWorkerReply),
  );
});
