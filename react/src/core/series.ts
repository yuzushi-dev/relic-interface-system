/** Pure functions that turn samples into coordinates. A missing sample stays missing. */

/** One reading. `null`, `undefined` and `NaN` mean "no reading", never zero. */
export type Sample = number | null | undefined;

/** NaN for anything that is not a finite reading. Numeric strings are read as numbers. */
export function toNumber(value: unknown): number {
  if (typeof value === 'string' && value.trim() !== '') value = Number(value);
  return typeof value === 'number' && Number.isFinite(value) ? value : NaN;
}

/** A time in ms that a calendar can show; NaN for the others. */
export function toTime(value: unknown): number {
  const t = toNumber(value);
  return Math.abs(t) <= 8.64e15 ? t : NaN;
}

export interface Stats {
  count: number;
  missing: number;
  min: number;
  max: number;
  last: number;
}

/** Loops instead of spreading into Math.min: a spread fails on long recordings. */
export function stats(count: number, valueAt: (i: number) => number): Stats {
  let min = Infinity;
  let max = -Infinity;
  let last = NaN;
  let missing = 0;
  for (let i = 0; i < count; i++) {
    const v = valueAt(i);
    if (Number.isNaN(v)) {
      missing++;
      continue;
    }
    if (v < min) min = v;
    if (v > max) max = v;
    last = v;
  }
  return { count, missing, min, max, last };
}

/** Requested bounds win over the data; a pair that makes no sense falls back to the data. */
export function domain(dataMin: number, dataMax: number, min?: number, max?: number): [number, number] {
  const lo = Number.isFinite(min) ? min! : dataMin;
  const hi = Number.isFinite(max) ? max! : dataMax;
  if (lo < hi) return [lo, hi];
  if (dataMin < dataMax) return [dataMin, dataMax];
  // One value: any span above it does, as long as the number can tell the two ends apart
  const step = Math.max(1, Math.abs(dataMin) * 1e-6);
  return Number.isFinite(dataMin + step) ? [dataMin, dataMin + step] : [dataMin - step, dataMin];
}

/** Position of a value between two others, from 0 to 1. Halved when the span is too large for a number. */
export function ratio(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(hi - lo)) return ratio(v / 2, lo / 2, hi / 2);
  // A reading far out of the requested bounds only has to leave the drawing
  return Math.max(-1e5, Math.min(1e5, (v - lo) / (hi - lo)));
}

export interface Trace {
  /** Unbroken stretches, each a flat list x, y, x, y… */
  runs: number[][];
  /** Stretches without readings that are wide enough to be drawn, as [from, to] on the x axis. */
  gaps: [number, number][];
  /** All the stretches without readings, also the ones too narrow to draw. */
  breaks: number;
}

/** A line just outside the drawing still shows part of its stroke and glow. */
const EDGE = 16;

/** Narrower than this a gap cannot be hatched. The line breaks there all the same. */
const MIN_GAP = 1;

/**
 * Splits a series where readings are missing, and thins out a long one without losing its spikes:
 * for each column it keeps the first, lowest, highest and last sample, which gives the same picture
 * as drawing every sample (M4 aggregation: Jugel et al., "M4: A Visualization-Oriented Time Series
 * Data Aggregation", PVLDB 7(10), 2014). The line never crosses a missing reading, however narrow.
 *
 * `width` and `height` are those of the drawing, in user units: what falls outside is not seen.
 * `breakBefore` marks a sample that comes after a silence.
 */
export function trace(
  count: number,
  xAt: (i: number) => number,
  yAt: (i: number) => number,
  width: number,
  height: number,
  breakBefore?: (i: number) => boolean,
): Trace {
  const runs: number[][] = [];
  const gaps: [number, number][] = [];
  const columns = Math.max(1, Math.ceil(width) * 2); // two per unit, for high density screens
  const thin = count > columns * 2;
  // Unit of height. All that is far above the drawing is one place, and so is all that is far below it
  const row = (y: number) => Math.max(-EDGE, Math.min(Math.ceil(height) + EDGE, Math.floor(y)));
  let run: number[] = [];
  let lastX = NaN;
  let missing = false;
  let breaks = 0;

  let column = -1;
  let covered: [number, number][] = []; // heights already drawn by short runs in this column
  let picks: [number, number, number][] = []; // first, low, high, last as [index, x, y]
  const flush = () => {
    let previous = -1;
    for (const [i, x, y] of picks.sort((a, b) => a[0] - b[0])) {
      if (i !== previous) run.push(x, y);
      previous = i;
    }
    picks = [];
    column = -1;
  };
  const close = () => {
    // A run that starts and ends in one column of a long series adds only the height it covers:
    // where every other reading is missing there may be hundreds of them on the same spot
    let fresh = true;
    if (thin && !run.length && picks.length) {
      const [low, high] = [row(picks[1]![2]), row(picks[2]![2])];
      fresh = !covered.some(([a, b]) => a <= low && high <= b);
      // Touching heights become one, so the list stays shorter than the drawing is high
      if (fresh) {
        const [touching, apart] = [covered.filter(([a, b]) => a <= high + 1 && b >= low - 1), covered.filter(([a, b]) => a > high + 1 || b < low - 1)];
        covered = [...apart, [Math.min(low, ...touching.map(([a]) => a)), Math.max(high, ...touching.map(([, b]) => b))]];
      }
    }
    flush();
    if (run.length && fresh) runs.push(run);
    run = [];
  };

  for (let i = 0; i < count; i++) {
    const y = yAt(i);
    if (Number.isNaN(y)) {
      missing = true;
      continue;
    }
    const x = xAt(i);
    const from = Number.isNaN(lastX) ? xAt(0) : lastX;
    if (missing || breakBefore?.(i)) {
      const at = column;
      close();
      column = at;
      breaks++;
      if (x - from >= MIN_GAP) gaps.push([from, x]);
    }
    missing = false;
    lastX = x;
    if (!thin) {
      run.push(x, y);
      continue;
    }
    const at = Math.floor(x * 2);
    if (at !== column || !picks.length) {
      if (at !== column) covered = [];
      flush();
      column = at;
      picks = [[i, x, y], [i, x, y], [i, x, y], [i, x, y]];
    } else {
      if (y < picks[1]![2]) picks[1] = [i, x, y];
      if (y > picks[2]![2]) picks[2] = [i, x, y];
      picks[3] = [i, x, y];
    }
  }
  close();
  if (missing && count > 0) {
    const end = xAt(count - 1);
    const from = Number.isNaN(lastX) ? xAt(0) : lastX;
    breaks++;
    if (end - from >= MIN_GAP) gaps.push([from, end]);
  }
  return { runs, gaps, breaks };
}

const n1 = (v: number) => v.toFixed(1);

const draw = (run: number[]) => {
  let d = '';
  for (let i = 0; i < run.length; i += 2) d += `${i ? 'L' : 'M'}${n1(run[i]!)} ${n1(run[i + 1]!)}`;
  return d;
};

/** All the samples of the run are within one unit. */
const isSpot = (run: number[]) => run.every((v, i) => Math.abs(v - run[i % 2]!) < 1);

/** A lone sample between two gaps, or a few on the same spot, become a short dash: they would not be seen at all. */
export function linePath(runs: number[][]): string {
  return runs.map((run) => (isSpot(run) ? `M${n1(run[0]! - 1)} ${n1(run[1]!)}h2` : draw(run))).join('');
}

export function areaPath(runs: number[][], floor: number): string {
  return runs
    .filter((run) => !isSpot(run))
    .map((run) => `${draw(run)}L${n1(run[run.length - 2]!)} ${n1(floor)}L${n1(run[0]!)} ${n1(floor)}Z`)
    .join('');
}

/** Index of the closest value in an ascending list. */
export function nearestIndex(count: number, at: (i: number) => number, target: number): number {
  let lo = 0;
  let hi = count - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (at(mid) <= target) lo = mid;
    else hi = mid;
  }
  return Math.abs(at(hi) - target) < Math.abs(target - at(lo)) ? hi : lo;
}
