/** Steps, ticks and time labels shared by the sliders and the lanes. */

/** The value a native range input would use: inside the range, on a reachable step, without float noise. */
export function snap(value: number, min: number, max: number, step: number): number {
  const bounded = Math.min(max, Math.max(min, value));
  if (!(step > 0 && Number.isFinite((max - min) / step))) return bounded;
  const index = Math.min(lastStep(min, max, step), Math.max(0, Math.round((bounded - min) / step)));
  return round(min + index * step, min, step);
}

const lastStep = (min: number, max: number, step: number) => Math.floor((max - min) / step + 1e-10);

function decimals(n: number): number {
  const [digits = '', exponent = '0'] = String(n).split('e');
  return Math.max(0, (digits.split('.')[1]?.length ?? 0) - Number(exponent));
}

export function round(value: number, ...like: number[]): number {
  return Number(value.toFixed(Math.min(20, Math.max(...like.map(decimals)))));
}

/** `count` evenly spaced values with both ends, or the given values that fall inside the range. */
export function rangeTicks(ticks: number | readonly number[] | undefined, min: number, max: number): number[] {
  if (ticks === undefined || !(max > min)) return [];
  if (typeof ticks !== 'number') return ticks.filter((t) => t >= min && t <= max);
  const count = Math.min(50, Math.floor(ticks));
  if (!(count >= 2)) return [];
  return Array.from({ length: count }, (_, i) => Number((min + ((max - min) * i) / (count - 1)).toPrecision(12)));
}

/**
 * Width, in characters, that a row of labels needs not to overlap. Each one is [position from 0 to 1, text]:
 * centered on its mark, except at the two ends, where it stays inside.
 */
export function roomFor(labels: readonly (readonly [number, string])[]): number {
  const row = labels.filter(([, text]) => text).sort((a, b) => a[0] - b[0]);
  let need = 0;
  row.forEach(([at, text], i) => {
    const next = row[i + 1];
    if (!next) return;
    const right = at <= 0 ? text.length : text.length / 2;
    const left = next[0] >= 1 ? next[1].length : next[1].length / 2;
    need = Math.max(need, (right + left + 1) / (next[0] - at));
  });
  return Number.isFinite(need) ? Math.ceil(need) : 1e4;
}

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const STEPS = [1, 2, 5, 10, 30].map((s) => s * SECOND)
  .concat([1, 2, 5, 10, 15, 30].map((m) => m * MINUTE))
  .concat([1, 2, 3, 6, 12].map((h) => h * HOUR));

export interface TimeTicks {
  step: number;
  values: number[];
}

/**
 * Round times between `start` and `end`, at most `limit` of them. `elapsed` counts from zero;
 * otherwise they are round on the local clock, also across a change to or from daylight saving time.
 */
export function timeTicks(start: number, end: number, limit: number, elapsed = false): TimeTicks {
  const span = end - start;
  if (!(span > 0) || !Number.isFinite(span) || limit < 1) return { step: MINUTE, values: [] };
  // Both ends may fall on a tick: one more than the steps between them
  let step = STEPS.find((s) => Math.floor(span / s) + 1 <= limit);
  const days = Math.max(1, Math.ceil(span / DAY / Math.max(1, limit - 1)));
  step ??= days * DAY;
  const values: number[] = [];
  if (elapsed || step < HOUR) {
    // Offsets are whole quarters of an hour: below one hour the same arithmetic holds for the clock
    const offset = elapsed ? 0 : new Date(start).getTimezoneOffset() * MINUTE;
    for (let t = Math.ceil((start - offset) / step) * step + offset; t <= end; t += step) values.push(t);
  } else {
    const at = new Date(start);
    at.setMinutes(0, 0, 0);
    if (step >= DAY) at.setHours(0);
    const hours = step / HOUR;
    let previous = -Infinity;
    while (at.getTime() <= end) {
      const t = at.getTime();
      if (t >= start && t > previous && (step >= DAY || at.getHours() % hours === 0)) values.push(t);
      previous = t;
      if (step >= DAY) at.setDate(at.getDate() + days);
      else at.setTime(t + HOUR);
    }
  }
  return { step, values };
}

const two = (n: number) => String(n).padStart(2, '0');

/** Clock time (or a date, when ticks are days apart), or time elapsed as h:mm:ss. */
export function timeText(t: number, step: number, elapsed = false): string {
  if (elapsed) {
    const s = Math.round(Math.abs(t) / SECOND);
    const hours = Math.floor(s / 3600);
    const text = `${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
    return `${t < 0 && s ? '-' : ''}${hours ? `${hours}:` : ''}${text}`;
  }
  const d = new Date(t);
  if (step >= DAY) return `${two(d.getDate())}/${two(d.getMonth() + 1)}`;
  return `${two(d.getHours())}:${two(d.getMinutes())}${step < MINUTE ? `:${two(d.getSeconds())}` : ''}`;
}

/** Clock time of an event. The date is added when asked, the offset when the clock shows that time twice. */
export function momentText(t: number, step: number, dated: boolean): string {
  const text = timeText(t, step);
  const twice = timeText(t - HOUR, step) === text || timeText(t + HOUR, step) === text;
  const offset = -new Date(t).getTimezoneOffset();
  const zone = `UTC${offset < 0 ? '-' : '+'}${Math.floor(Math.abs(offset) / 60)}${offset % 60 ? `:${two(Math.abs(offset) % 60)}` : ''}`;
  return `${dated ? `${timeText(t, DAY)} ` : ''}${text}${twice ? ` (${zone})` : ''}`;
}
