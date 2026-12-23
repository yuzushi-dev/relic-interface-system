import { afterAll, describe, expect, it, vi } from 'vitest';
import { Gesture } from '../src/core/gesture.js';
import { momentText, rangeTicks, roomFor, round, snap, timeText, timeTicks } from '../src/core/scale.js';

const MIN = 60_000;
const HOUR = 60 * MIN;

it('snaps to a reachable step, without float noise', () => {
  expect([snap(0.30000000000000004, 0, 1, 0.1), snap(110, 0, 110, 30), snap(-5, 0, 10, 1), snap(99, 0, 10, 1)]).toEqual([0.3, 90, 0, 10]);
  expect([snap(3.3, 0, 10, 0), snap(3.3, 0, 10, NaN), snap(5, 1, 10, 3)]).toEqual([3.3, 3.3, 4]);
  expect(round(0.3 - 0.1, 0.3, 0.1)).toBe(0.2);
  expect(round(3e-7 + 1e-7, 1e-7)).toBe(4e-7);
});

it('makes ticks only for a range that exists', () => {
  expect(rangeTicks(3, 0, 1)).toEqual([0, 0.5, 1]);
  expect(rangeTicks([5, -1, 11, NaN], 0, 10)).toEqual([5]);
  for (const count of [0, 1, -4, NaN]) expect(rangeTicks(count, 0, 10)).toEqual([]);
  expect(rangeTicks(3, 5, 5)).toEqual([]);
  expect(rangeTicks(1e9, 0, 10).length).toBe(50);
});

it('knows how much room labels need, by their place', () => {
  const row = (n: number, text: string) => Array.from({ length: n }, (_, i) => [i / (n - 1), text] as const);
  expect(roomFor(row(2, '12345'))).toBe(11);
  expect(roomFor(row(3, '123456'))).toBe(20); // 6 + 3 + 1 characters in half of the row
  expect(roomFor([[0.9, 'ab'], [0.5, 'ab'], [0.7, '']])).toBe(8); // in any order, empty ones aside
  expect([roomFor([]), roomFor([[0.5, 'x']]), roomFor([[0.5, 'x'], [0.5, 'y']])]).toEqual([0, 0, 1e4]);
});

describe('time ticks', () => {
  const zone = process.env.TZ;
  afterAll(() => { process.env.TZ = zone; });
  const texts = (from: Date, to: Date, limit: number) => {
    const ticks = timeTicks(from.getTime(), to.getTime(), limit);
    return ticks.values.map((t) => timeText(t, ticks.step));
  };

  it('stays on round local hours when the clock changes', () => {
    process.env.TZ = 'Europe/Rome';
    expect(texts(new Date(2026, 2, 29, 0), new Date(2026, 2, 29, 6), 8)).toEqual(['00:00', '01:00', '03:00', '04:00', '05:00', '06:00']);
    expect(texts(new Date(2026, 9, 25, 0), new Date(2026, 9, 25, 5), 8)).toEqual(['00:00', '01:00', '02:00', '02:00', '03:00', '04:00', '05:00']);
    expect(texts(new Date(2026, 2, 28), new Date(2026, 2, 31), 4)).toEqual(['28/03', '29/03', '30/03', '31/03']);
  });

  it('works where the offset is not a whole hour', () => {
    process.env.TZ = 'Asia/Kathmandu';
    expect(texts(new Date(2026, 0, 5, 8, 10), new Date(2026, 0, 5, 9, 40), 4)).toEqual(['08:30', '09:00', '09:30']);
    expect(texts(new Date(2026, 0, 5, 8), new Date(2026, 0, 5, 11), 4)).toEqual(['08:00', '09:00', '10:00', '11:00']);
  });

  it('never makes more ticks than asked, from seconds to years', () => {
    for (const span of [5000, 90_000, HOUR, 26 * HOUR, 40 * 24 * HOUR, 5 * 365 * 24 * HOUR]) {
      const { values } = timeTicks(1.7e12, 1.7e12 + span, 6);
      expect(values.length).toBeLessThanOrEqual(6);
      expect(values.length).toBeGreaterThan(0);
    }
  });

  it('counts elapsed time from zero', () => {
    const { values, step } = timeTicks(0, 90_000, 4, true);
    expect(values.map((t) => timeText(t, step, true))).toEqual(['00:00', '00:30', '01:00', '01:30']);
    expect([timeText(3_725_000, 1000, true), timeText(-5000, 1000, true)]).toEqual(['1:02:05', '-00:05']);
  });

  it('counts the tick at each end', () => {
    expect(timeTicks(0, MIN, 2, true).values.length).toBeLessThanOrEqual(2);
    expect(timeTicks(0, MIN, 3, true).values).toEqual([0, 30_000, 60_000]);
  });

  it('tells apart the hour that the clock shows twice', () => {
    process.env.TZ = 'Europe/Rome';
    const first = Date.UTC(2026, 9, 25, 0, 30);
    expect([first, first + HOUR, first + 2 * HOUR].map((t) => momentText(t, MIN, false))).toEqual(['02:30 (UTC+2)', '02:30 (UTC+1)', '03:30']);
    expect(momentText(first + 2 * HOUR, MIN, true)).toBe('25/10 03:30');
    process.env.TZ = 'Asia/Kathmandu';
    expect(momentText(first, MIN, false)).not.toContain('UTC');
  });

  it('returns nothing for a window that makes no sense', () => {
    for (const [a, b] of [[5, 5], [9, 1], [NaN, 5], [0, Infinity]] as const) expect(timeTicks(a, b, 5).values).toEqual([]);
  });
});

it('a gesture commits once, only when something changed and nobody cancelled', () => {
  const commit = vi.fn();
  const g = new Gesture<number>(Object.is, commit);
  g.end(5);
  g.begin(1); g.begin(9); g.end(1);
  expect(commit).not.toHaveBeenCalled();
  g.begin(1, 7); g.end(2);
  expect(commit.mock.calls).toEqual([[2, 1]]); // the value, and where it started
  g.begin(2);
  expect(g.cancel()).toBe(2);
  expect([g.active, g.cancelled]).toEqual([false, true]);
  g.end(8);
  expect(commit).toHaveBeenCalledTimes(1);
});
