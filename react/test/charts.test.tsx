import { StrictMode, useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import {
  BandsChart,
  BarChart,
  EegWaveform,
  GaugeChart,
  IntradayChart,
  LineChart,
  RisChartsCore,
  Sparkline,
} from '../src/index.js';
import { linePath, nearestIndex, toNumber, trace } from '../src/core/series.js';

const tracePath = (root: Element) => root.querySelector('.ris-chart-trace')!.getAttribute('d')!;
const strokes = (d: string) => d.split('M').length - 1;
const gapsOf = (root: Element) => root.querySelectorAll('.ris-chart-gap').length;

let host: HTMLDivElement;
beforeEach(() => {
  host = document.body.appendChild(document.createElement('div'));
});
afterEach(() => host.remove());

describe('missing readings', () => {
  for (const [name, hole] of [['null', null], ['undefined', undefined], ['NaN', NaN], ['Infinity', Infinity], ['an empty string', '']] as const) {
    it(`draws ${name} as a gap, not as zero`, () => {
      const svg = RisChartsCore.line(host, [60, 62, hole as null, 64, 65]);
      const d = tracePath(svg);
      expect(d).not.toContain('NaN');
      expect(strokes(d)).toBe(2);
      expect(gapsOf(svg)).toBe(1);
      // 60 is the lowest reading, so it sits on the floor: a zero would have pushed it up
      expect(d).toMatch(/^M6\.0 114\.0/);
      expect(svg.getAttribute('aria-valuetext')).toBe('5 points, min 60, max 65, last 65, 1 missing');
    });
  }

  it('says there is no reading when the gap is inspected', () => {
    const scrub = vi.fn();
    const svg = RisChartsCore.line(host, [60, null, 65], { unit: ' bpm', onScrub: scrub });
    fireEvent.keyDown(svg, { key: 'ArrowRight' });
    fireEvent.keyDown(svg, { key: 'ArrowRight' });
    expect(svg.getAttribute('aria-valuetext')).toBe('PT: 02/3, NO DATA');
    expect(svg.querySelector('.ris-scrubber-text-sub')!.textContent).toBe('NO DATA');
    expect(scrub).toHaveBeenLastCalledWith(expect.objectContaining({ index: 1, value: NaN, missing: true }));
  });

  it('marks gaps at both ends and keeps a lone reading visible', () => {
    const svg = RisChartsCore.line(host, [null, null, 62, null, null]);
    expect(gapsOf(svg)).toBe(2);
    expect(tracePath(svg)).toMatch(/^M\d+\.\d \d+\.\dh2$/);
  });

  it('reads numeric strings as numbers', () => {
    expect(toNumber(' 62.5 ')).toBe(62.5);
    expect([toNumber('62 bpm'), toNumber(true), toNumber({}), toNumber([])]).toEqual([NaN, NaN, NaN, NaN]);
  });

  it('writes NO DATA when there is nothing to draw', () => {
    for (const points of [[], [null, null], undefined as unknown as number[]]) {
      host.replaceChildren();
      const svg = RisChartsCore.line(host, points, { label: 'Heart rate' });
      expect(svg.textContent).toBe('NO DATA');
      expect(svg.getAttribute('role')).toBe('img');
      expect(svg.getAttribute('aria-label')).toBe('Heart rate: no data');
      expect(svg.hasAttribute('tabindex')).toBe(false);
      expect(svg.hasAttribute('aria-valuenow')).toBe(false);
    }
  });

  it('covers bars, gauge, bands and EEG', () => {
    const bars = RisChartsCore.bars(host, [4, null, 8]);
    expect([bars.querySelectorAll('.ris-bar-col').length, gapsOf(bars)]).toEqual([2, 1]);
    const gauge = RisChartsCore.gauge(host, null, { label: 'Battery' });
    expect([gauge.getAttribute('role'), gauge.getAttribute('aria-label')]).toEqual(['img', 'Battery: NO DATA']);
    const bands = RisChartsCore.bands(host, [{ name: 'alpha', value: 0.4 }, { name: 'beta', value: null }], { label: 'Bands' });
    expect(bands.getAttribute('aria-label')).toBe('Bands: alpha 40%, beta no data');
    const eeg = RisChartsCore.eegWaveform(host, [[1, 2, null, 3, 1], [null, null, null, null, null]], { label: 'EEG' });
    expect(eeg.outerHTML).not.toContain('NaN');
    expect(eeg.getAttribute('aria-label')).toBe('EEG: 2 channels, 6 samples missing');
  });
});

describe('scale', () => {
  it('uses the requested bounds and ignores impossible ones', () => {
    expect(tracePath(RisChartsCore.line(host, [50, 50], { min: 0, max: 100 }))).toMatch(/^M6\.0 60\.0/);
    for (const bounds of [{ min: 100, max: 0 }, { min: 9, max: 9 }, { min: NaN }, { max: 40 }]) {
      expect(tracePath(RisChartsCore.line(host, [50, 60], bounds))).toBe('M6.0 114.0L314.0 6.0');
    }
  });

  it('draws a negative bar below zero', () => {
    const svg = RisChartsCore.bars(host, [10, -10]);
    const [up, down] = [...svg.querySelectorAll('.ris-bar-col')].map((b) => [Number(b.getAttribute('y')), Number(b.getAttribute('height'))]);
    expect(up).toEqual([6, 54]);
    expect(down).toEqual([60, 54]);
  });

  it('keeps every bar inside the drawing when there are many', () => {
    const svg = RisChartsCore.bars(host, Array.from({ length: 2000 }, (_, i) => i + 1));
    const last = [...svg.querySelectorAll('.ris-bar-col')].pop()!;
    expect(Number(last.getAttribute('width'))).toBeGreaterThan(0);
    expect(Number(last.getAttribute('x')) + Number(last.getAttribute('width'))).toBeCloseTo(314);
  });
});

describe('long recordings', () => {
  const long = Array.from({ length: 300_000 }, (_, i) => Math.sin(i / 900) * 10);
  long[123_456] = 99;

  it('draws 300,000 samples in a short path that keeps a one-sample spike', () => {
    const svg = RisChartsCore.line(host, long, { width: 600 });
    const d = tracePath(svg);
    expect(d.length).toBeLessThan(80_000);
    expect(d).toMatch(/ 6\.0L/); // the top of the plot
    expect(svg.getAttribute('aria-valuetext')).toContain('max 99,');
  });

  it('thins out without moving the first, last, lowest and highest sample of a column', () => {
    const y = [5, 1, 9, 5, 5, 5, 7, 3];
    const { runs } = trace(y.length, (i) => i / 100, (i) => y[i]!, 0.5);
    expect(runs).toEqual([[0, 5, 0.01, 1, 0.02, 9, 0.07, 3]]);
  });

  it('breaks a thinned trace at every missing reading, also the ones too narrow to hatch', () => {
    const holes = long.map((v, i) => (i > 100_000 && i < 150_000) || i === 7 ? null : v);
    const svg = RisChartsCore.line(host, holes, { width: 600 });
    expect(strokes(tracePath(svg))).toBe(3);
    expect(gapsOf(svg)).toBe(1);
    expect(svg.getAttribute('aria-valuetext')).toContain('50000 missing');
    const thousand = Array.from({ length: 1001 }, (_, i) => (i === 500 ? null : i % 7));
    host.replaceChildren();
    expect(strokes(tracePath(RisChartsCore.line(host, thousand, { width: 320 })))).toBe(2);
  });

  it('stays small when every other reading is missing', () => {
    const holes = Array.from({ length: 200_000 }, (_, i) => (i % 2 ? null : Math.sin(i / 900)));
    const d = tracePath(RisChartsCore.line(host, holes, { width: 600 }));
    expect(d).not.toContain('NaN');
    expect(d.length).toBeLessThan(400_000);
  });

  it('finds the closest point', () => {
    const at = [0, 1, 5, 6];
    expect([-3, 0.4, 2.9, 3.1, 99].map((x) => nearestIndex(4, (i) => at[i]!, x))).toEqual([0, 0, 1, 2, 3]);
    expect(nearestIndex(1, () => 4, 100)).toBe(0);
  });

  it('writes an empty path for no runs', () => expect(linePath([])).toBe(''));
});

describe('live updates', () => {
  it('keeps the element, the focus and the inspected point', () => {
    const { container, rerender } = render(<LineChart points={[60, 62, 61]} label="HR" />);
    const svg = container.querySelector('svg')!;
    act(() => svg.focus());
    fireEvent.keyDown(svg, { key: 'ArrowRight' });
    fireEvent.keyDown(svg, { key: 'ArrowRight' });
    rerender(<LineChart points={[60, 63, 61, 64]} label="HR" />);
    expect(container.querySelector('svg')).toBe(svg);
    expect(document.activeElement).toBe(svg);
    expect(svg.querySelector('.ris-scrubber-text-sub')!.textContent).toBe('VAL: 63');
    expect(svg.classList.contains('is-scrubbing')).toBe(true);
  });

  it('tells the inspected point as it is now', () => {
    const { container, rerender } = render(<LineChart points={[60, 62]} label="HR" />);
    const svg = container.querySelector('svg')!;
    act(() => svg.focus());
    fireEvent.keyDown(svg, { key: 'Home' });
    rerender(<LineChart points={[70, 62]} label="HR" />);
    expect(document.activeElement).toBe(svg);
    expect(svg.getAttribute('aria-valuetext')).toBe('PT: 01/2, VAL: 70');
    fireEvent.keyDown(svg, { key: 'End' });
    expect(svg.getAttribute('aria-valuetext')).toBe('PT: 02/2, VAL: 62');
    act(() => svg.blur());
    expect(svg.getAttribute('aria-valuetext')).toBe('2 points, min 62, max 70, last 62');
  });

  it('does not redraw for new callbacks, but uses them', () => {
    const points = [60, 62];
    const { container, rerender } = render(<LineChart points={points} format={(v) => `${v} a`} />);
    const svg = container.querySelector('svg')!;
    const path = container.querySelector('.ris-chart-trace');
    fireEvent.keyDown(svg, { key: 'Home' });
    rerender(<LineChart points={points} format={(v) => `${v} b`} />);
    expect(container.querySelector('.ris-chart-trace')).toBe(path);
    expect(svg.querySelector('.ris-scrubber-text-sub')!.textContent).toBe('VAL: 60 b');
  });

  it('survives a callback that sets state with inline props', () => {
    let renders = 0;
    function Live() {
      const [, set] = useState<unknown>();
      renders++;
      return <LineChart points={[60, 62]} categories={['a', 'b']} onScrub={(p) => set(p)} />;
    }
    const { container } = render(<Live />);
    fireEvent.keyDown(container.querySelector('svg')!, { key: 'End' });
    expect(renders).toBeLessThan(5);
  });

  it('ends the inspection when the data disappears', () => {
    const scrub = vi.fn();
    const { container, rerender } = render(<LineChart points={[60, 62]} onScrub={scrub} />);
    fireEvent.keyDown(container.querySelector('svg')!, { key: 'End' });
    rerender(<LineChart points={[]} onScrub={scrub} />);
    expect(scrub).toHaveBeenLastCalledWith(null);
    expect(container.querySelector<SVGElement>('.ris-scrubber-group')!.style.display).toBe('none');
  });

  it('stays on the last point when the series gets shorter', () => {
    const svg = RisChartsCore.line(host, [1, 2, 3, 4]);
    fireEvent.keyDown(svg, { key: 'End' });
    RisChartsCore.update(host, [1, 2]);
    expect(svg.getAttribute('aria-valuetext')).toBe('PT: 02/2, VAL: 2');
    expect(svg.getAttribute('aria-valuenow')).toBe('2');
  });

  it('redraws an array changed in place, and merges options', () => {
    const points = [1, 2];
    const svg = RisChartsCore.line(host, points, { unit: ' bpm' });
    points.push(9);
    RisChartsCore.update(svg, points, { label: 'HR' });
    expect(svg.getAttribute('aria-valuetext')).toBe('3 points, min 1 bpm, max 9 bpm, last 9 bpm');
    expect(svg.getAttribute('aria-label')).toBe('HR');
    RisChartsCore.update(null, points);
    RisChartsCore.update(document.body.appendChild(document.createElement('p')), points);
  });

  it('works in StrictMode and removes everything on unmount', () => {
    const { container, unmount } = render(<StrictMode><LineChart points={[1, 2]} /></StrictMode>);
    expect(container.querySelectorAll('svg').length).toBe(1);
    const svg = container.querySelector('svg')!;
    unmount();
    expect(svg.isConnected).toBe(false);
  });
});

describe('keyboard', () => {
  it('moves by one, by a tenth, to the ends, and never past them', () => {
    const svg = RisChartsCore.line(host, Array.from({ length: 50 }, (_, i) => i));
    const at = (key: string, init = {}) => {
      fireEvent.keyDown(svg, { key, ...init });
      return Number(svg.getAttribute('aria-valuenow'));
    };
    expect([at('ArrowLeft'), at('ArrowRight'), at('ArrowLeft'), at('PageUp'), at('Home'), at('ArrowLeft'), at('PageDown'), at('End')]).toEqual([50, 50, 49, 44, 1, 1, 6, 50]);
    expect(at('Home', { ctrlKey: true })).toBe(50);
  });

  it('lets Escape through to a dialog unless a point is inspected', () => {
    const outer = vi.fn();
    host.addEventListener('keydown', outer);
    const svg = RisChartsCore.line(host, [1, 2]);
    fireEvent.keyDown(svg, { key: 'Home' });
    outer.mockClear();
    fireEvent.keyDown(svg, { key: 'Escape' });
    expect(outer).not.toHaveBeenCalled();
    fireEvent.keyDown(svg, { key: 'Escape' });
    expect(outer).toHaveBeenCalledTimes(1);
  });
});

describe('intraday', () => {
  const t0 = new Date(2026, 0, 5, 8).getTime();
  const min = 60_000;

  it('shows a silence as a gap only when asked', () => {
    const points = [0, 10, 20, 200, 210].map((m) => ({ t: t0 + m * min, v: 60 + (m % 7) }));
    expect(gapsOf(RisChartsCore.intraday(host, points))).toBe(0);
    const svg = RisChartsCore.intraday(host, points, { maxGap: 30 * min });
    expect(gapsOf(svg)).toBe(1);
    expect(svg.getAttribute('aria-valuetext')).toMatch(/^08:00 to 11:30, .*, 1 gap$/);
  });

  it('follows the inspected reading while the window slides', () => {
    const all = Array.from({ length: 10 }, (_, i) => ({ t: t0 + i * min, v: i }));
    const svg = RisChartsCore.intraday(host, all.slice(0, 5));
    for (let i = 0; i < 4; i++) fireEvent.keyDown(svg, { key: 'ArrowRight' });
    RisChartsCore.update(svg, all.slice(2, 7));
    expect(svg.querySelector('.ris-scrubber-text-main')!.textContent).toBe('TIME: 08:03');
  });

  it('sorts readings, drops the ones without a time and writes a clean difference', () => {
    const svg = RisChartsCore.intraday(
      host,
      [{ t: t0 + min, v: 0.3 }, { t: NaN, v: 9 }, { t: t0, v: 0.1 }, null as never],
      { baseline: { median: 0.1, lo: 0, hi: 1 } },
    );
    fireEvent.keyDown(svg, { key: 'End' });
    expect(svg.getAttribute('aria-valuetext')).toBe('TIME: 08:01, VAL: 0.3 (Δ +0.2)');
  });

  it('raises an alert only over a threshold or a baseline', () => {
    const flat = [0, 1, 2].map((m) => ({ t: t0 + m * min, v: 60 }));
    const alerts = (opts = {}) => {
      host.replaceChildren();
      const svg = RisChartsCore.intraday(host, flat, opts);
      fireEvent.keyDown(svg, { key: 'End' });
      return [svg.querySelectorAll('.ris-peak-pulse').length, svg.getAttribute('aria-valuetext')!.includes('PEAK ALERT')];
    };
    expect(alerts()).toEqual([0, false]);
    expect(alerts({ peakThreshold: 60 })).toEqual([3, true]);
    expect(alerts({ baseline: { median: 50, lo: 40, hi: 55 } })).toEqual([3, true]);
  });

  it('is not stopped by one reading with a wrong date', () => {
    const svg = RisChartsCore.intraday(host, [{ t: -8e15, v: 1 }, { t: t0, v: 2 }, { t: 8e15, v: 3 }]);
    expect(svg.outerHTML).not.toContain('NaN');
    expect(svg.querySelectorAll('text[y="128"]').length).toBe(0);
  });

  it('shows a single reading, and says so when there is none', () => {
    const one = RisChartsCore.intraday(host, [{ t: t0, v: 1 }], { label: 'HR' });
    expect(tracePath(one)).toMatch(/^M179\.0 \d+\.\dh2$/);
    expect(one.getAttribute('aria-label')).toBe('HR: 08:00 to 08:00, 1 point, min 1, max 1, last 1');
    expect(RisChartsCore.intraday(host, [{ t: t0, v: null }]).textContent).toBe('NO DATA');
  });

  it('draws the window it is given, not the one the readings happen to cover', () => {
    const points = [30, 40, 50].map((m) => ({ t: t0 + m * min, v: m }));
    const window = { start: t0, end: t0 + 60 * min, width: 312 };
    const svg = RisChartsCore.intraday(host, points, { ...window, maxGap: 20 * min });
    expect(tracePath(svg)).toMatch(/^M156\.0 /);
    expect(gapsOf(svg)).toBe(1); // 30 minutes before the first reading, 10 after the last
    expect(svg.getAttribute('aria-valuetext')).toMatch(/^08:00 to 09:00, 3 points, .*, 1 gap$/);
    const zoom = RisChartsCore.intraday(host, points, { start: t0 + 35 * min, end: t0 + 45 * min });
    expect(zoom.getAttribute('aria-label')).toContain('1 point');
    expect(RisChartsCore.intraday(host, points, { start: t0 + 90 * min }).textContent).toBe('NO DATA');
  });
});

describe('gauge', () => {
  it('stays inside its scale and exposes a meter', () => {
    const { rerender } = render(<GaugeChart value={1.7} label="Load" />);
    expect(screen.getByRole('meter', { name: 'Load' }).getAttribute('aria-valuenow')).toBe('100');
    rerender(<GaugeChart value={-3} label="Load" />);
    expect(screen.getByRole('meter').getAttribute('aria-valuetext')).toBe('0%');
    rerender(<GaugeChart value={null} label="Load" />);
    expect(screen.queryByRole('meter')).toBeNull();
    expect(screen.getByRole('img').hasAttribute('aria-valuenow')).toBe(false);
  });
});

it('has no accessibility violation, at rest and while inspecting', async () => {
  const { container } = render(
    <main>
      <LineChart points={[60, null, 62]} label="Heart rate" />
      <BarChart values={[1, 2]} label="Steps" />
      <IntradayChart points={[{ t: 0, v: 1 }, { t: 60_000, v: 2 }]} label="Stress" />
      <GaugeChart value={0.4} label="Battery" />
      <Sparkline points={[1, 2]} label="Trend" />
      <EegWaveform channels={[[1, 2, 1]]} />
      <BandsChart bands={[{ name: 'alpha', value: 0.4 }]} label="Bands" />
      <LineChart points={[]} label="Empty" />
    </main>,
  );
  expect((await axe(container)).violations).toEqual([]);
  container.querySelectorAll('svg').forEach((svg) => fireEvent.keyDown(svg, { key: 'Home' }));
  expect((await axe(container)).violations).toEqual([]);
});

it('gives every drawing the class that the forced colors rules use', () => {
  const { container } = render(<><Sparkline points={[1, 2]} /><GaugeChart value={0.5} /><LineChart points={[]} /></>);
  expect([...container.querySelectorAll('svg')].every((svg) => svg.classList.contains('ris-chart'))).toBe(true);
});

describe('after an update', () => {
  it('keeps position, limits and words on the same point while focused', () => {
    const svg = RisChartsCore.line(host, [1, 2, 3]);
    svg.focus();
    fireEvent.keyDown(svg, { key: 'End' });
    RisChartsCore.update(host, [6, 7]);
    expect(document.activeElement).toBe(svg);
    expect(['aria-valuenow', 'aria-valuemax', 'aria-valuetext'].map((a) => svg.getAttribute(a))).toEqual(['2', '2', 'PT: 02/2, VAL: 7']);
    expect(svg.querySelector('.ris-scrubber-text-sub')!.textContent).toBe('VAL: 7');
  });

  it('waits before repeating the summary to who has the focus', () => {
    vi.useFakeTimers();
    try {
      const svg = RisChartsCore.line(host, [1, 2]);
      svg.focus();
      RisChartsCore.update(host, [1, 9]);
      expect(svg.getAttribute('aria-valuetext')).toContain('max 2');
      vi.advanceTimersByTime(5000);
      expect(svg.getAttribute('aria-valuetext')).toContain('max 9');
    } finally {
      vi.useRealTimers();
    }
  });

  it('tells onScrub when only the time or the place of the point changed', () => {
    const scrub = vi.fn();
    const svg = RisChartsCore.intraday(host, [{ t: 1000, v: 5 }, { t: 2000, v: 5 }], { onScrub: scrub });
    fireEvent.keyDown(svg, { key: 'End' });
    RisChartsCore.update(svg, [{ t: 1000, v: 5 }, { t: 2500, v: 5 }]);
    expect(scrub).toHaveBeenCalledTimes(2);
    expect(scrub).toHaveBeenLastCalledWith(expect.objectContaining({ time: 2500 }));
    RisChartsCore.update(svg, [{ t: 1000, v: 5 }, { t: 2500, v: 5 }]);
    expect(scrub).toHaveBeenCalledTimes(2);
  });

  it('uses a new format everywhere, also without interaction', () => {
    const data = [{ name: 'alpha', value: 0.4 }];
    const points = [1, 2];
    const view = (unit: string) => (
      <>
        <BandsChart bands={data} label="Bands" format={(v) => `${v}${unit}`} />
        <LineChart points={points} label="HR" interactive={false} format={(v) => `${v}${unit}`} />
        <GaugeChart value={0.4} label="Battery" format={(v) => `${v}${unit}`} />
      </>
    );
    const { container, rerender } = render(view(' a'));
    rerender(view(' b'));
    const [bands, line, gauge] = [...container.querySelectorAll('svg')];
    expect(bands!.getAttribute('aria-label')).toBe('Bands: alpha 0.4 b');
    expect(line!.getAttribute('aria-label')).toBe('HR: 2 points, min 1 b, max 2 b, last 2 b');
    expect([gauge!.getAttribute('aria-valuetext'), gauge!.textContent]).toEqual(['0.4 b', 'GAUGE 0.4 b']);
  });

  it('forgets the marked bar when the data goes away', () => {
    const svg = RisChartsCore.bars(host, [1, 2]);
    fireEvent.keyDown(svg, { key: 'End' });
    expect(svg.classList.contains('has-active-bar')).toBe(true);
    RisChartsCore.update(host, []);
    expect(svg.classList.contains('has-active-bar')).toBe(false);
  });

  it('does nothing once destroyed', () => {
    const scrub = vi.fn();
    const svg = RisChartsCore.line(host, [1, 2], { onScrub: scrub });
    RisChartsCore.destroy(svg);
    host.append(svg);
    fireEvent.keyDown(svg, { key: 'End' });
    expect(scrub).not.toHaveBeenCalled();
    expect(svg.getAttribute('aria-valuetext')).toContain('2 points');
  });
});

describe('numbers at the limits', () => {
  it('does not round a reading that is exact', () => {
    const svg = RisChartsCore.line(host, [1000000000001, 1000000000002]);
    expect(svg.getAttribute('aria-valuetext')).toBe('2 points, min 1000000000001, max 1000000000002, last 1000000000002');
  });

  it.each([[[1e18, 1e18]], [[1e308, 1e308]], [[-1.7e308, 1.7e308]], [[5e-324, 0]], [[0, 0]]])('draws %j', (points) => {
    for (const chart of [RisChartsCore.line, RisChartsCore.bars] as const) expect(chart(host, points).outerHTML).not.toMatch(/NaN|Infinity/);
    const timed = RisChartsCore.intraday(host, points.map((v, t) => ({ t, v })));
    expect(timed.outerHTML).not.toMatch(/NaN|Infinity/);
    expect(RisChartsCore.eegWaveform(host, [points]).outerHTML).not.toMatch(/NaN|Infinity/);
  });

  it('fits any number of gauge segments', () => {
    const svg = RisChartsCore.gauge(host, 0.5, { segments: 200 });
    const cells = [...svg.querySelectorAll('rect')].filter((r) => r.getAttribute('height') === String(64 * 0.3));
    expect(cells.length).toBe(200);
    expect(cells.every((c) => Number(c.getAttribute('width')) > 0)).toBe(true);
    expect(Number(cells[199]!.getAttribute('x')) + Number(cells[199]!.getAttribute('width'))).toBeCloseTo(120);
  });
});

it('takes an option that is not a number as not given', () => {
  const plain = RisChartsCore.bars(host, [1, 2]).querySelector('.ris-bar-col')!.outerHTML;
  const odd = RisChartsCore.bars(host, [1, 2], { gap: NaN, width: 'wide' as never, height: -5 });
  expect(odd.querySelector('.ris-bar-col')!.outerHTML).toBe(plain);
  expect(odd.getAttribute('viewBox')).toBe('0 0 320 120');
});

it('draws broken bands and channels without throwing', () => {
  const svg = RisChartsCore.bands(host, [null, { value: 0.5 }, { name: 'beta', value: 1 }] as never, { label: 'B' });
  expect(svg.getAttribute('aria-label')).toBe('B: #1 no data, #2 50%, beta 100%');
  for (const data of [{}, 'x', 5, null]) {
    host.replaceChildren();
    for (const chart of [RisChartsCore.bands, RisChartsCore.eegWaveform, RisChartsCore.intraday]) {
      expect(chart(host, data as never).textContent).toBe('NO DATA');
    }
  }
  expect(tracePath(RisChartsCore.eegWaveform(host, [[null, 4, null]]))).toMatch(/h2$/);
});

it('shows the exact gauge reading under the pointer and the focus', () => {
  const svg = RisChartsCore.gauge(host, 0.456, { caption: 'Battery', segments: 10 });
  expect([svg.getAttribute('tabindex'), svg.classList.contains('ris-chart-interactive')]).toEqual(['0', true]);
  svg.focus();
  expect(svg.textContent).toBe('Battery 45.6% (5/10)');
  svg.blur();
  expect(svg.textContent).toBe('Battery 46%');
  RisChartsCore.update(svg, null);
  expect([svg.getAttribute('tabindex'), svg.classList.contains('ris-chart-interactive')]).toEqual([null, false]);
  fireEvent.pointerEnter(svg);
  expect(svg.textContent).toBe('Battery NO DATA');
});

it('has no sweep without the area', () => {
  const sweep = (opts: object) => {
    host.replaceChildren();
    return !!RisChartsCore.line(host, [1, 2], opts).querySelector('.ris-chart-ambient-sweep');
  };
  expect([sweep({}), sweep({ area: false }), sweep({ ambientSweep: false })]).toEqual([true, false, false]);
});

describe('dense traces', () => {
  it('survives readings far out of a fixed scale', () => {
    const data: (number | null)[] = Array(2000).fill(null);
    [data[0], data[1], data[900]] = [0, 65535, 1e300];
    const start = performance.now();
    const svg = RisChartsCore.line(host, data, { width: 320, height: 300, min: 0, max: 1 });
    expect(performance.now() - start).toBeLessThan(1000);
    expect(tracePath(svg)).not.toMatch(/NaN|Infinity/);
  });

  it('keeps the spikes of every channel of a very tall chart', () => {
    const signal: (number | null)[] = Array(10_001).fill(0);
    [signal[4999], signal[5001], signal[5002], signal[5003]] = [null, null, 100, null];
    const svg = RisChartsCore.eegWaveform(host, Array(64).fill(signal), { width: 1000, height: 5120 });
    const traces = [...svg.querySelectorAll('.ris-chart-trace')].map((p) => p.getAttribute('d')!);
    expect(traces.filter((d) => /M499\.2 [\d.]+h2/.test(d)).length).toBe(64);
  });

  it('keeps a stroke that shows by half at the edge', () => {
    const data: (number | null)[] = Array(10_000).fill(null);
    [data[0], data[2], data[9999]] = [4, 14, 50];
    const d = tracePath(RisChartsCore.line(host, data, { width: 320, height: 112, min: 20, max: 120, area: false }));
    expect(d).toMatch(/M5\.0 122\.0h2M5\.\d 112\.0h2/);
  });

  it('keeps a peak visible when a few readings fall on the same spot', () => {
    const data: (number | null)[] = Array(10_000).fill(null);
    data[0] = data[1] = data[6] = 1;
    data[9999] = 0;
    expect(tracePath(RisChartsCore.line(host, data, { width: 320, area: false }))).toBe('M5.0 6.0h2M313.0 114.0h2');
  });
});

it('keeps the drawing when someone passes children', () => {
  const chart = (text: string) => <LineChart points={[1, 2]} {...({ children: text } as object)} />;
  const { container, rerender } = render(chart('Before'));
  rerender(chart('After'));
  expect(container.querySelectorAll('svg').length).toBe(1);
});

it('counts one stretch without readings once, at the edges of the window too', () => {
  const min = 60_000;
  const at = (rows: [number, number | null][], opts = {}) => {
    host.replaceChildren();
    const svg = RisChartsCore.intraday(host, rows.map(([t, v]) => ({ t: t * min, v })), { start: 0, end: 60 * min, maxGap: 20 * min, ...opts });
    return [gapsOf(svg), /(\d+) gaps?$/.exec(svg.getAttribute('aria-valuetext') ?? svg.getAttribute('aria-label')!)?.[1]];
  };
  expect(at([[30, null], [40, 4], [55, 6]])).toEqual([1, '1']);
  expect(at([[5, 4], [10, 6], [15, null], [30, null]])).toEqual([1, '1']);
  expect(at([[30, 4], [35, null], [40, 6]])).toEqual([2, '2']);
  expect(at([[5, 4], [55, 6]], { maxGap: undefined })).toEqual([0, undefined]);
});

it('keeps the exact gauge reading on screen while it has the focus', () => {
  const svg = RisChartsCore.gauge(host, 0.456, { caption: 'Battery', segments: 10 });
  svg.focus();
  RisChartsCore.update(svg, 0.654);
  expect(svg.textContent).toBe('Battery 65.4% (7/10)');
  fireEvent.pointerEnter(svg);
  fireEvent.pointerLeave(svg);
  expect(svg.textContent).toBe('Battery 65.4% (7/10)');
  svg.blur();
  expect(svg.textContent).toBe('Battery 65%');
});

it('has its words again when the data comes back', () => {
  vi.useFakeTimers();
  try {
    const svg = RisChartsCore.line(host, [1, 2]);
    svg.focus();
    RisChartsCore.update(host, [1, 3]);
    RisChartsCore.update(host, []);
    vi.advanceTimersByTime(6000);
    RisChartsCore.update(host, [1, 4]);
    expect(svg.getAttribute('aria-valuetext')).toContain('max 4');
    RisChartsCore.update(host, [1, 5]);
    vi.advanceTimersByTime(5000);
    expect(svg.getAttribute('aria-valuetext')).toContain('max 5');
  } finally {
    vi.useRealTimers();
  }
});

it('says that a focused gauge has lost its reading, and shows it again', () => {
  const svg = RisChartsCore.gauge(host, 0.52, { caption: 'Battery', noDataLabel: 'Offline', segments: 10 });
  svg.focus();
  RisChartsCore.update(svg, null);
  expect(svg.textContent).toBe('Battery Offline');
  RisChartsCore.update(svg, 0.5);
  expect(svg.textContent).toMatch(/^Battery 50(\.0% \(5\/10\)|%)$/);
});

it('stays quick with separate readings far out of a fixed scale', () => {
  const day = 86_400_000;
  const points = Array.from({ length: 32_000 }, (_, i) => ({ t: (i / 32_000) * day, v: i % 2 ? null : (i * 7919) % 1000 }));
  const start = performance.now();
  RisChartsCore.intraday(host, points, { width: 320, min: 0, max: 1, start: 0, end: day });
  expect(performance.now() - start).toBeLessThan(1500);
});

it('fills nothing under a few readings on the same spot', () => {
  const svg = RisChartsCore.line(host, [...Array(3000).fill(1), null, 0].map((v, i) => (i < 2 || i > 2999 ? v : null)), { width: 320 });
  expect(tracePath(svg)).toMatch(/^M5\.0 6\.0h2/);
  expect([...svg.querySelectorAll('path')].some((p) => p.getAttribute('d')!.endsWith('Z'))).toBe(false);
});
