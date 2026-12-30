export interface Box { x: number; y: number; w: number; h: number }
export interface Point { x: number; y: number }
export interface Route { points: Point[]; label: Point }

const STUB = 24;
const CLEAR = 22;
const MAX_BOXES = 90;

/** How many steps a line runs through. Lines are horizontal or vertical, so this is a simple overlap test. */
export const crossings = (points: Point[], boxes: Box[]) => boxes.filter((b) => points.slice(1).some((p, i) => {
  const q = points[i]!;
  return Math.max(p.x, q.x) > b.x + 1 && Math.min(p.x, q.x) < b.x + b.w - 1 && Math.max(p.y, q.y) > b.y + 1 && Math.min(p.y, q.y) < b.y + b.h - 1;
})).length;

const length = (ps: Point[]) => ps.slice(1).reduce((n, p, i) => n + Math.abs(p.x - ps[i]!.x) + Math.abs(p.y - ps[i]!.y), 0);

/** Drop repeated points and points in the middle of a straight run. */
function clean(ps: Point[]) {
  const out: Point[] = [];
  for (const p of ps) {
    const a = out.at(-1), b = out.at(-2);
    if (a && a.x === p.x && a.y === p.y) continue;
    if (a && b && ((a.x === b.x && a.x === p.x) || (a.y === b.y && a.y === p.y))) out.pop();
    out.push(p);
  }
  return out;
}

/** Find a line from the bottom of one step to the top of another that goes around the steps in between. */
export function route(from: Point, to: Point, boxes: Box[]): Route {
  const y1 = from.y + STUB, y2 = to.y - STUB;
  const via = (lane: number, a = y1, b = y2) => clean([from, { x: from.x, y: a }, { x: lane, y: a }, { x: lane, y: b }, { x: to.x, y: b }, to]);
  const down = to.y - from.y >= STUB;
  const options = down ? (y2 >= y1 ? [via(to.x, y1), via(from.x, y1, y2)] : [via(to.x, (from.y + to.y) / 2, (from.y + to.y) / 2)]) : [];
  const near = boxes.length <= MAX_BOXES ? boxes : [];
  if (!options.some((o) => !crossings(o, boxes)) || !options.length) {
    for (const b of near) options.push(via(b.x - CLEAR), via(b.x + b.w + CLEAR));
    if (!options.length) options.push(via(Math.min(from.x, to.x) - 140));
  }
  const cost = (ps: Point[]) => crossings(ps, boxes) * 1e5 + length(ps) + ps.length * 15;
  const points = options.reduce((best, o) => (cost(o) < cost(best) ? o : best));
  // The label sits on the first sideways run, or low on a straight line, clear of a sibling's bend.
  const i = points.findIndex((p, n) => n > 0 && p.y === points[n - 1]!.y && Math.abs(p.x - points[n - 1]!.x) > 60);
  const a = points[i - 1] ?? points[0]!, b = points[i] ?? points[1]!;
  return { points, label: i > 0 ? { x: (a.x + b.x) / 2, y: a.y } : { x: a.x, y: a.y + (b.y - a.y) * 0.62 } };
}

/** An SVG path through the points, with rounded corners. */
export function toPath(ps: Point[], radius = 8): string {
  let d = `M${ps[0]!.x} ${ps[0]!.y}`;
  for (let i = 1; i < ps.length - 1; i++) {
    const p = ps[i]!, a = ps[i - 1]!, b = ps[i + 1]!;
    const r = Math.min(radius, (Math.abs(p.x - a.x) + Math.abs(p.y - a.y)) / 2, (Math.abs(p.x - b.x) + Math.abs(p.y - b.y)) / 2);
    const step = (q: Point) => `${p.x + Math.sign(q.x - p.x) * r} ${p.y + Math.sign(q.y - p.y) * r}`;
    d += `L${step(a)}Q${p.x} ${p.y} ${step(b)}`;
  }
  return `${d}L${ps.at(-1)!.x} ${ps.at(-1)!.y}`;
}
