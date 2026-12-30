/** Undo history as plain data. `now` is the last recorded state; edits are recorded once they settle. */
export interface Undo<T> { past: T[]; now: T; future: T[] }

const LIMIT = 100;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export const start = <T>(now: T): Undo<T> => ({ past: [], now, future: [] });
export const record = <T>(h: Undo<T>, next: T): Undo<T> =>
  same(h.now, next) ? h : { past: [...h.past, h.now].slice(-LIMIT), now: next, future: [] };
export const undo = <T>(h: Undo<T>): Undo<T> =>
  h.past.length ? { past: h.past.slice(0, -1), now: h.past.at(-1)!, future: [h.now, ...h.future] } : h;
export const redo = <T>(h: Undo<T>): Undo<T> =>
  h.future.length ? { past: [...h.past, h.now], now: h.future[0]!, future: h.future.slice(1) } : h;
