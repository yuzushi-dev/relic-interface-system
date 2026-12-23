/**
 * RIS chart engine: the one behind js/ris-charts.js, <ris-chart> and the React charts.
 *
 * A chart is a persistent <svg>. `update()` redraws what is inside it and keeps the element, the
 * keyboard focus and the inspected point, so it can follow a live source. A missing reading is
 * drawn and announced as missing: it is never a zero and never a line across the gap.
 */
import { captureEscape } from './dom.js';
import { round } from './scale.js';
import { areaPath, domain, linePath, nearestIndex, ratio, stats, toNumber, toTime, trace, type Sample, type Stats } from './series.js';
import { loopWhileVisible, nextId, reducedMotion, setAttrs, svgEl, whenVisible } from './svg.js';

export type { Sample } from './series.js';

export interface ScrubPoint {
  index: number;
  /** NaN when there is no reading at this point: see `missing`. */
  value: number;
  /** True when there is no reading at this point. */
  missing?: boolean;
  /** Timestamp in ms (intraday only). */
  time?: number;
  category?: string;
  formattedValue?: string;
  x: number;
  y: number;
}

export interface BaseChartOptions {
  width?: number;
  height?: number;
  /** Follow the width of the container instead of scaling a fixed drawing. */
  autosize?: boolean;
  color?: string;
  unit?: string;
  categories?: string[];
  interactive?: boolean;
  ambientSweep?: boolean;
  animate?: boolean;
  /** Accessible name. The data summary is added to it. */
  label?: string;
  /** Replaces the generated data summary read by screen readers. */
  summary?: string;
  /** Written where there is no reading. Default "NO DATA". */
  noDataLabel?: string;
  /** Text of a value. Replaces `unit`. */
  format?: (val: number) => string;
  /** Called when the inspected point changes, with null when inspection ends. */
  onScrub?: (point: ScrubPoint | null) => void;
}

export interface LineChartOptions extends BaseChartOptions {
  area?: boolean;
  gridX?: number;
  gridY?: number;
  /** Bottom of the scale. Default: lowest reading. */
  min?: number;
  /** Top of the scale. Default: highest reading. */
  max?: number;
}

export interface BarChartOptions extends BaseChartOptions {
  gap?: number;
  gridY?: number;
  highlight?: number;
}

export interface GaugeChartOptions extends Omit<BaseChartOptions, 'onScrub'> {
  segments?: number;
  caption?: string;
  onScrub?: (value: number | null) => void;
}

export interface EegWaveformOptions extends BaseChartOptions {
  colors?: string[];
}

export interface WaveOptions extends BaseChartOptions {
  freq?: number;
  amp?: number;
}

export interface Band {
  name: string;
  /** From 0 to 1. */
  value: Sample;
  color?: string;
}

export interface IntradayPoint {
  /** Timestamp in ms. */
  t: number;
  v: Sample;
}

export interface IntradayChartOptions extends BaseChartOptions {
  baseline?: { median: number; lo: number; hi: number };
  peakThreshold?: number;
  hourStep?: number;
  /** A silence longer than this many ms is a gap, even when no empty reading was recorded. */
  maxGap?: number;
  /** Visible window in ms, the same as in the lanes. Default: from the first to the last reading. */
  start?: number;
  end?: number;
  min?: number;
  max?: number;
}

/* ----------------------------------------------------------------------------
   Shell: what every chart has in common
   -------------------------------------------------------------------------- */

interface Spot {
  x: number;
  /** NaN when missing. */
  y: number;
  value: number;
  title: string;
  /** Second line of the callout. */
  text: string;
  /** Value alone, for onScrub. */
  formatted: string;
  alert?: string;
  time?: number;
}

/** What a drawing leaves to the shell. */
interface Plot {
  /** A function, so that a new `format` reaches it without a redraw. */
  summary: () => string;
  play?: () => void;
  /** Points to inspect; omit for a chart that is only looked at. */
  count?: number;
  nearest?: (x: number) => number;
  spot?: (i: number) => Spot;
  /** Where a point went after an update. Default: same position. */
  follow?: (spot: Spot, index: number) => number;
  /** Highlights the point; the callout then has no crosshair. */
  mark?: (index: number) => void;
  /** Replaces the default role of the element. A function for the same reason as `summary`. */
  role?: () => Record<string, string | number | undefined>;
  /** Writes again the texts in the drawing that depend on `format`. */
  relabel?: () => void;
  stop?: () => void;
}

interface Canvas {
  w: number;
  h: number;
  /** Under the sweep. */
  back: SVGGElement;
  front: SVGGElement;
  svg: SVGSVGElement;
}

export interface Chart<D = unknown, O = BaseChartOptions> {
  readonly svg: SVGSVGElement;
  /** Redraws in place. Options are merged over the current ones; `undefined` restores a default. */
  update(data: D, options?: Partial<O>): void;
  /** Redraws in place with these options only: the others return to their defaults. */
  reset(data: D, options: O): void;
  /** Changes callbacks and formatting without redrawing. */
  configure(options: Partial<O>): void;
  replay(): void;
  destroy(): void;
}

type Kind<D, O> = {
  name: string;
  size: [number, number];
  color: string;
  defaults?: Partial<O>;
  draw(canvas: Canvas, data: D, options: O & { color: string }): Plot;
};

const NO_DATA = 'NO DATA';
const NUMERIC = new Set(['width', 'height', 'min', 'max', 'gap', 'segments', 'maxGap', 'start', 'end', 'hourStep', 'gridX', 'gridY', 'freq', 'amp']);
const SWEEP_COLOR = 'var(--ris-cyan, #6fb3c9)';
const instances = '_risChart';
type WithChart = Element & { [instances]?: Chart<any, any> };

/** The chart drawn in this <svg>, or in the first chart found inside this element. */
export function chartOf(target: Element | null | undefined): Chart<any, any> | undefined {
  if (!target) return undefined;
  if ((target as WithChart)[instances]) return (target as WithChart)[instances];
  for (const svg of target.querySelectorAll('svg')) {
    if ((svg as WithChart)[instances]) return (svg as WithChart)[instances];
  }
  return undefined;
}

function createChart<D, O extends Omit<BaseChartOptions, 'onScrub'> & { onScrub?: (value: any) => void }>(
  el: Element,
  kind: Kind<D, O>,
  initial: D,
  options: O,
): SVGSVGElement {
  /** An option set to undefined counts as not set, and so does a number that is not one. */
  const settle = (given: Partial<O>) => {
    const set = Object.entries(given)
      .map(([name, v]) => [name, NUMERIC.has(name) && Number.isNaN(toNumber(v)) ? undefined : v] as const)
      .filter(([, v]) => v !== undefined);
    return { ...kind.defaults, ...Object.fromEntries(set) } as O;
  };
  let opts = settle(options);
  let data = initial;
  let plot: Plot = { summary: () => '' };
  /** The object the current drawing reads from. */
  let live = { ...opts, color: '' };
  let active = -1;
  let shown: Spot | undefined;
  let emitted = '';
  let measured = 0;
  let inspectable = false;
  let dead = false;
  let later: ReturnType<typeof setTimeout> | undefined;
  const listeners = new AbortController();

  const svg = svgEl('svg', { class: 'ris-chart', width: '100%', preserveAspectRatio: 'none' });
  svg.style.display = 'block';
  svg.style.overflow = 'hidden';
  const back = svgEl('g');
  const sweep = svgEl('g');
  const front = svgEl('g');
  const callout = createCallout();
  svg.append(back, sweep, front, callout.group);
  el.appendChild(svg);

  const measure = () => {
    const width = Math.round(el.clientWidth - paddingOf(el));
    if (width > 20) measured = width;
  };
  const size = (): [number, number] => [
    (opts.width! > 0 && Number(opts.width)) || (opts.autosize && measured) || kind.size[0],
    (opts.height! > 0 && Number(opts.height)) || kind.size[1],
  ];

  function draw() {
    const [w, h] = size();
    plot.mark?.(-1);
    plot.stop?.();
    back.replaceChildren();
    front.replaceChildren();
    setAttrs(svg, { viewBox: `0 0 ${w} ${h}` });
    drawSweep(sweep, w, h, opts.ambientSweep !== false && (opts as LineChartOptions).area !== false);
    live = { ...opts, color: opts.color || kind.color };
    plot = kind.draw({ w, h, back, front, svg }, data, live);

    inspectable = opts.interactive !== false && !!plot.count;
    svg.classList.toggle('ris-chart-interactive', inspectable || !!plot.role);
    label();

    if (!inspectable) release();
    else if (active >= 0) {
      const next = shown && plot.follow ? plot.follow(shown, active) : active;
      inspect(Math.max(0, Math.min(plot.count! - 1, next)));
    }
    refresh();
  }

  function label() {
    if (inspectable) {
      // The value attributes need a role that supports them. The position moves, the text speaks.
      setAttrs(svg, { role: 'slider', tabindex: 0, 'aria-label': name(), 'aria-valuemin': 1, 'aria-valuemax': plot.count });
      return;
    }
    setAttrs(svg, {
      role: 'img',
      tabindex: undefined,
      'aria-valuemin': undefined,
      'aria-valuemax': undefined,
      'aria-valuenow': undefined,
      'aria-valuetext': undefined,
      ...(plot.role?.() ?? { 'aria-label': [name(), summary()].filter(Boolean).join(': ') }),
    });
  }

  /**
   * After an update the inspected point is always told as it is now. The summary of a live chart
   * changes at every sample: while the chart has the focus it is told again every few seconds.
   */
  function refresh() {
    if (!inspectable) return;
    if (active >= 0 || !svg.matches(':focus') || !svg.hasAttribute('aria-valuetext')) return describe();
    setAttrs(svg, { 'aria-valuenow': plot.count });
    later ??= setTimeout(() => {
      later = undefined;
      if (!dead && inspectable) describe();
    }, 5000);
  }

  const name = () => opts.label || `${kind.name} chart`;
  const summary = () => opts.summary ?? plot.summary();

  /** Text for assistive technology: the inspected point, or the summary when there is none. */
  function describe() {
    clearTimeout(later);
    later = undefined;
    setAttrs(svg, {
      'aria-valuenow': active >= 0 ? active + 1 : plot.count,
      'aria-valuetext':
        active >= 0 && shown
          ? [shown.title, shown.text, shown.alert].filter(Boolean).join(', ')
          : summary(),
    });
  }

  function emit(point: ScrubPoint | null) {
    // A callback may set state and update the chart again: say each thing once.
    const key = point ? JSON.stringify(Object.values(point)) : '';
    if (key === emitted) return;
    emitted = key;
    opts.onScrub?.(point);
  }

  function inspect(index: number) {
    if (!plot.spot) return;
    const spot = plot.spot(index);
    active = index;
    shown = spot;
    const [w, h] = size();
    svg.classList.add('is-scrubbing');
    captureEscape(svg, true);
    plot.mark?.(index);
    callout.show(spot, w, h, opts.color || kind.color, !!plot.mark);
    emit({
      index,
      value: spot.value,
      ...(Number.isNaN(spot.value) && { missing: true }),
      ...(spot.time !== undefined && { time: spot.time }),
      category: spot.title,
      formattedValue: spot.formatted,
      x: spot.x,
      y: spot.y,
    });
  }

  function release() {
    if (active < 0) return;
    active = -1;
    shown = undefined;
    svg.classList.remove('is-scrubbing');
    captureEscape(svg, false);
    plot.mark?.(-1);
    callout.hide();
    emit(null);
  }

  const onPointer = (event: PointerEvent) => {
    if (!inspectable) return;
    const index = plot.nearest!(pointerX(svg, event, size()[0]));
    if (index === active) return;
    inspect(index);
    describe();
  };
  const on = <K extends keyof SVGElementEventMap>(type: K, listener: (event: SVGElementEventMap[K]) => void) =>
    svg.addEventListener(type, listener as EventListener, { signal: listeners.signal });
  on('pointerenter', onPointer);
  on('pointerdown', onPointer);
  on('pointermove', onPointer);
  on('pointerleave', () => {
    if (!inspectable || svg.matches(':focus')) return;
    release();
    describe();
  });
  on('blur', () => {
    release();
    if (inspectable) describe();
  });
  on('keydown', (event) => {
    if (!inspectable) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const last = plot.count! - 1;
    if (event.key === 'Escape') {
      if (active < 0) return; // Nothing to leave: the key belongs to the dialog around the chart
      event.preventDefault();
      event.stopPropagation();
      release();
      describe();
      return;
    }
    const page = Math.max(1, Math.round(plot.count! / 10));
    const step: Record<string, number> = {
      ArrowRight: active < 0 ? 0 : active + 1,
      ArrowDown: active < 0 ? 0 : active + 1,
      ArrowLeft: active < 0 ? last : active - 1,
      ArrowUp: active < 0 ? last : active - 1,
      PageDown: active < 0 ? 0 : active + page,
      PageUp: active < 0 ? last : active - page,
      Home: 0,
      End: last,
    };
    const next = step[event.key];
    if (next === undefined) return;
    event.preventDefault();
    inspect(Math.max(0, Math.min(last, next)));
    describe();
  });

  const replay = () => {
    if (!reducedMotion() && opts.animate !== false) plot.play?.();
  };

  let resize: ResizeObserver | undefined;
  const watch = () => {
    if (!opts.autosize || opts.width || resize || typeof ResizeObserver === 'undefined') return;
    resize = new ResizeObserver(() => {
      if (!svg.isConnected) return resize?.disconnect();
      const before = measured;
      measure();
      if (measured !== before) draw();
    });
    resize.observe(el);
  };

  const chart: Chart<D, O> = {
    svg,
    update(next, more) {
      chart.reset(next, { ...opts, ...more });
    },
    reset(next, all) {
      if (dead) return;
      data = next;
      opts = settle(all);
      if (opts.autosize) measure();
      watch();
      draw();
    },
    configure(more) {
      opts = settle({ ...opts, ...more });
      Object.assign(live, more, { color: opts.color || kind.color });
      plot.relabel?.();
      label();
      if (active >= 0) inspect(active);
      refresh();
    },
    replay,
    destroy() {
      dead = true;
      listeners.abort();
      clearTimeout(later);
      plot.stop?.();
      cancelEntry();
      resize?.disconnect();
      svg.remove();
      delete (svg as WithChart)[instances];
    },
  };
  Object.defineProperty(svg, instances, { value: chart, configurable: true });

  if (opts.autosize) measure();
  draw();
  watch();
  const cancelEntry = opts.animate === false ? () => {} : whenVisible(svg, replay);
  return svg;
}

function paddingOf(el: Element): number {
  const style = getComputedStyle(el);
  return (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
}

function pointerX(svg: SVGSVGElement, event: MouseEvent, w: number): number {
  const rect = svg.getBoundingClientRect();
  return rect.width ? ((event.clientX - rect.left) / rect.width) * w : 0;
}

/** Phosphor sweep. It lives outside the drawing, so new data does not restart it. */
function drawSweep(layer: SVGGElement, w: number, h: number, on: boolean) {
  const key = on && !reducedMotion() ? `${w}x${h}` : '';
  if (layer.getAttribute('data-size') === key) return;
  layer.setAttribute('data-size', key);
  layer.replaceChildren();
  if (!key) return;
  const id = nextId('ris-sweep-grad');
  const stop = (offset: string, opacity: string) =>
    svgEl('stop', { offset, 'stop-color': SWEEP_COLOR, 'stop-opacity': opacity });
  const repeat = { dur: '4.5s', repeatCount: 'indefinite' };
  layer.append(
    svgEl('defs', {}, [
      svgEl('linearGradient', { id, x1: '0%', y1: '0%', x2: '100%', y2: '0%' }, [
        stop('0%', '0'),
        stop('75%', '0.35'),
        stop('100%', '0.95'),
      ]),
    ]),
    svgEl('g', { class: 'ris-chart-ambient-sweep' }, [
      svgEl('rect', { x: -40, y: 0, width: 40, height: h, fill: `url(#${id})` }),
      svgEl('line', { x1: 0, y1: 0, x2: 0, y2: h, stroke: SWEEP_COLOR, 'stroke-width': 1.5, opacity: 0.9 }),
      svgEl('animateTransform', { attributeName: 'transform', type: 'translate', from: '-40 0', to: `${w + 40} 0`, ...repeat }),
      svgEl('animate', { attributeName: 'opacity', values: '0; 0.28; 0.28; 0', keyTimes: '0; 0.08; 0.92; 1', ...repeat }),
    ]),
  );
}

function createCallout() {
  const line = svgEl('line', { class: 'ris-scrubber-line', y1: 0, 'stroke-width': 1, 'stroke-dasharray': '2 2' });
  const reticle = svgEl('rect', { class: 'ris-scrubber-reticle', width: 7, height: 7, 'stroke-width': 1.5, fill: 'none' });
  const box = svgEl('rect', { class: 'ris-scrubber-badge-bg', x: 0, y: 0, rx: 2 });
  const main = svgEl('text', { class: 'ris-scrubber-text-main', x: 6, y: 11 });
  const sub = svgEl('text', { class: 'ris-scrubber-text-sub', x: 6, y: 21 });
  const alert = svgEl('text', { class: 'ris-scrubber-text-alert', x: 6, y: 31 });
  const badge = svgEl('g', { class: 'ris-scrubber-badge' }, [box, main, sub, alert]);
  const group = svgEl('g', { class: 'ris-scrubber-group' }, [line, reticle, badge]);
  group.style.display = 'none';
  return {
    group,
    hide() {
      group.style.display = 'none';
    },
    show(spot: Spot, w: number, h: number, color: string, centered: boolean) {
      const missing = Number.isNaN(spot.y);
      const y = missing ? h / 2 : spot.y;
      line.style.display = centered ? 'none' : '';
      reticle.style.display = centered || missing ? 'none' : '';
      setAttrs(line, { x1: spot.x.toFixed(1), x2: spot.x.toFixed(1), y2: h, stroke: color });
      setAttrs(reticle, { x: (spot.x - 3.5).toFixed(1), y: (y - 3.5).toFixed(1), stroke: color });
      main.textContent = spot.title;
      sub.textContent = spot.text;
      alert.textContent = spot.alert ?? '';
      alert.style.display = spot.alert ? '' : 'none';
      const longest = Math.max(spot.title.length, spot.text.length, spot.alert?.length ?? 0);
      const width = Math.max(78, longest * 6.8 + 12);
      const height = spot.alert ? 36 : 26;
      setAttrs(box, { width: width.toFixed(1), height });
      let x = centered ? spot.x - width / 2 : spot.x + 8;
      if (!centered && x + width > w - 4) x = spot.x - width - 8;
      x = Math.max(4, Math.min(x, w - width - 4));
      let top = y - height - (centered ? 4 : 6);
      if (top < 4) top = y + (centered ? 4 : 8);
      top = Math.max(0, Math.min(top, h - height - 4));
      badge.setAttribute('transform', `translate(${x.toFixed(1)}, ${top.toFixed(1)})`);
      group.style.display = '';
    },
  };
}

/* ----------------------------------------------------------------------------
   Drawing helpers
   -------------------------------------------------------------------------- */

const MONO = { 'font-family': 'var(--ris-font-mono)' };

function grid(layer: SVGGElement, w: number, h: number, nx: number, ny: number) {
  const g = svgEl('g', { stroke: 'var(--ris-line-faint)', 'stroke-width': 1 });
  for (let i = 1; i < nx; i++) g.append(svgEl('line', { x1: (w / nx) * i, y1: 0, x2: (w / nx) * i, y2: h }));
  for (let i = 1; i < ny; i++) g.append(svgEl('line', { x1: 0, y1: (h / ny) * i, x2: w, y2: (h / ny) * i }));
  layer.append(g);
}

function glow(layer: SVGGElement, color: string): string {
  const id = nextId('ris-glow');
  layer.append(
    // userSpaceOnUse: a flat line has no height, and a box relative to it would hide the line
    svgEl('filter', { id, filterUnits: 'userSpaceOnUse', x: '-5%', y: '-15%', width: '110%', height: '130%' }, [
      svgEl('feDropShadow', { dx: 0, dy: 0, stdDeviation: 2.2, 'flood-color': color, 'flood-opacity': 0.55 }),
    ]),
  );
  return `url(#${id})`;
}

function message({ front, w, h }: Canvas, text: string) {
  const t = svgEl('text', {
    class: 'ris-chart-empty',
    x: w / 2,
    y: h / 2,
    fill: 'var(--ris-fg3)',
    ...MONO,
    'font-size': 11,
    'text-anchor': 'middle',
    'dominant-baseline': 'middle',
    'letter-spacing': '0.08em',
  });
  t.textContent = text;
  front.append(t);
}

/** Hatched stretches where nothing was recorded, named when there is room for the words. */
function drawGaps(layer: SVGGElement, gaps: [number, number][], y: number, h: number, label: string) {
  if (!gaps.length) return;
  const id = nextId('ris-gap');
  layer.append(
    svgEl('pattern', { id, width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, [
      svgEl('line', { x1: 0, y1: 0, x2: 0, y2: 6, stroke: 'var(--ris-fg3)', 'stroke-width': 1.5, opacity: 0.45 }),
    ]),
  );
  for (const [from, to] of gaps) {
    layer.append(svgEl('rect', { class: 'ris-chart-gap', x: from, y, width: to - from, height: h, fill: `url(#${id})` }));
    if (to - from < label.length * 7.5 + 12 || h < 40) continue;
    const t = svgEl('text', {
      x: (from + to) / 2,
      y: y + 12,
      fill: 'var(--ris-fg2)',
      ...MONO,
      'font-size': 11,
      'text-anchor': 'middle',
      // The words must stay readable over the hatching
      stroke: 'var(--ris-surface-1, var(--ris-bg))',
      'stroke-width': 4,
      'paint-order': 'stroke',
    });
    t.textContent = label;
    layer.append(t);
  }
}

function drawOn(path: SVGPathElement) {
  if (typeof path.animate !== 'function' || typeof path.getTotalLength !== 'function') return;
  const strokeDasharray = String(path.getTotalLength());
  path.animate(
    [
      { strokeDasharray, strokeDashoffset: strokeDasharray },
      { strokeDasharray, strokeDashoffset: '0' },
    ],
    { duration: 750, easing: 'cubic-bezier(.16,1,.3,1)' },
  );
}

/** Drops the noise of floating point sums, 0.1 + 0.2 reads 0.3, and nothing else. */
const clean = (v: number) => String(Number.isInteger(v) ? v : Number(v.toPrecision(15)));

const valueText = (opts: BaseChartOptions, v: number) => (opts.format ? opts.format(v) : `${clean(v)}${opts.unit ?? ''}`);

function summarize(s: Stats, opts: BaseChartOptions, noun = 'points'): string {
  if (s.count === s.missing) return 'no data';
  const text = (v: number) => valueText(opts, v);
  const parts = [`${s.count} ${s.count === 1 ? noun.slice(0, -1) : noun}`, `min ${text(s.min)}`, `max ${text(s.max)}`, `last ${text(s.last)}`];
  if (s.missing) parts.push(`${s.missing} missing`);
  return parts.join(', ');
}

/* ----------------------------------------------------------------------------
   Charts
   -------------------------------------------------------------------------- */

const lineKind: Kind<readonly Sample[], LineChartOptions> = {
  name: 'line',
  size: [320, 120],
  color: 'var(--ris-accent-2)',
  draw(canvas, points, opts) {
    const { back, front, w, h } = canvas;
    const pad = 6;
    const count = points?.length ?? 0;
    const at = (i: number) => toNumber(points[i]);
    const s = stats(count, at);
    grid(back, w, h, opts.gridX ?? 6, opts.gridY ?? 4);
    const noData = opts.noDataLabel ?? NO_DATA;
    if (s.count === s.missing) {
      message(canvas, noData);
      return { summary: () => 'no data' };
    }

    const [lo, hi] = domain(s.min, s.max, opts.min, opts.max);
    const spacing = count > 1 ? (w - 2 * pad) / (count - 1) : 0;
    const x = (i: number) => (count > 1 ? pad + i * spacing : w / 2);
    const yOf = (v: number) => h - pad - ratio(v, lo, hi) * (h - 2 * pad);
    const y = (i: number) => yOf(at(i));
    const { runs, gaps } = trace(count, x, y, w, h);

    drawGaps(front, gaps, pad, h - 2 * pad, noData);
    if (opts.area !== false) front.append(svgEl('path', { d: areaPath(runs, h - pad), fill: opts.color, opacity: 0.1 }));
    const path = svgEl('path', {
      class: 'ris-chart-trace',
      d: linePath(runs),
      fill: 'none',
      stroke: opts.color,
      'stroke-width': 1.75,
      filter: glow(front, opts.color),
    });
    front.append(path);
    // The square marks "now": without a current reading there is nothing to mark
    if (!Number.isNaN(at(count - 1))) {
      front.append(svgEl('rect', { x: x(count - 1) - 2.5, y: y(count - 1) - 2.5, width: 5, height: 5, fill: opts.color }));
    }

    return {
      summary: () => summarize(s, opts),
      play: () => drawOn(path),
      count: count > 1 ? count : 0,
      nearest: (px) => Math.max(0, Math.min(count - 1, Math.round((px - pad) / spacing))),
      spot: (i) => {
        const value = at(i);
        const formatted = Number.isNaN(value) ? noData : valueText(opts, value);
        return {
          x: x(i),
          y: y(i),
          value,
          formatted,
          title: opts.categories?.[i] || `PT: ${String(i + 1).padStart(2, '0')}/${count}`,
          text: Number.isNaN(value) ? noData : `VAL: ${formatted}`,
        };
      },
    };
  },
};

const barsKind: Kind<readonly Sample[], BarChartOptions> = {
  name: 'bar',
  size: [320, 120],
  color: 'var(--ris-accent)',
  draw(canvas, values, opts) {
    const { back, front, svg, w, h } = canvas;
    const pad = 6;
    const count = values?.length ?? 0;
    const at = (i: number) => toNumber(values[i]);
    const s = stats(count, at);
    grid(back, w, h, 1, opts.gridY ?? 4);
    const noData = opts.noDataLabel ?? NO_DATA;
    if (s.count === s.missing) {
      message(canvas, noData);
      return { summary: () => 'no data' };
    }

    // Bars grow from zero, downwards for a negative value
    const [lo, hi] = domain(Math.min(0, s.min), Math.max(0, s.max));
    const yOf = (v: number) => h - pad - ratio(v, lo, hi) * (h - 2 * pad);
    const zero = yOf(0);
    const room = w - 2 * pad;
    const gap = count > 1 ? Math.max(0, Math.min(opts.gap ?? 4, (room / count) * 0.5)) : 0;
    const bw = (room - gap * (count - 1)) / count;
    const left = (i: number) => pad + i * (bw + gap);
    const top = (v: number) => (v < 0 ? zero : Math.min(yOf(v), zero - 2));

    const bars: (SVGRectElement | undefined)[] = [];
    const gaps: [number, number][] = [];
    for (let i = 0; i < count; i++) {
      const v = at(i);
      if (Number.isNaN(v)) {
        gaps.push([left(i), left(i) + bw]);
        bars.push(undefined);
        continue;
      }
      const bar = svgEl('rect', {
        x: left(i),
        y: top(v),
        width: bw,
        height: v < 0 ? Math.max(2, yOf(v) - zero) : zero - top(v),
        fill: opts.color,
        opacity: opts.highlight === i ? 1 : 0.55,
        class: 'ris-bar-col',
        'data-index': i,
      });
      bar.style.transformOrigin = `0 ${zero}px`;
      bars.push(bar);
      front.append(bar);
    }
    drawGaps(front, gaps, pad, h - 2 * pad, noData);

    let marked: SVGRectElement | undefined;
    return {
      summary: () => summarize(s, opts, 'bars'),
      play: () =>
        bars.forEach((bar, i) =>
          bar?.animate?.([{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], {
            duration: 450,
            // The whole entry stays under a second, however many bars there are
            delay: i * Math.min(35, 500 / count),
            easing: 'cubic-bezier(.16,1,.3,1)',
            fill: 'backwards',
          }),
        ),
      count,
      nearest: (px) => Math.max(0, Math.min(count - 1, Math.floor((px - pad + gap / 2) / (bw + gap)))),
      spot: (i) => {
        const value = at(i);
        const formatted = Number.isNaN(value) ? noData : valueText(opts, value);
        return {
          x: left(i) + bw / 2,
          y: Number.isNaN(value) ? NaN : top(value),
          value,
          formatted,
          title: opts.categories?.[i] || `BAR #${String(i + 1).padStart(2, '0')}`,
          text: Number.isNaN(value) ? noData : `VAL: ${formatted}`,
          ...(value === s.max && { alert: '[MAX PEAK]' }),
        };
      },
      mark: (i) => {
        marked?.classList.remove('is-active');
        marked = bars[i];
        marked?.classList.add('is-active');
        svg.classList.toggle('has-active-bar', i >= 0);
      },
    };
  },
};

const gaugeKind: Kind<Sample, GaugeChartOptions> = {
  name: 'gauge',
  size: [120, 64],
  defaults: { ambientSweep: false },
  color: 'var(--ris-accent)',
  draw({ front, svg, w, h }, raw, opts) {
    const segments = Math.max(1, Math.min(200, Math.floor(opts.segments || 16)));
    const value = Math.max(0, Math.min(1, toNumber(raw)));
    const missing = Number.isNaN(value);
    const lit = missing ? 0 : Math.round(value * segments);
    const gap = Math.min(2, (w / segments) * 0.3);
    const sw = (w - (segments - 1) * gap) / segments;
    const cells = Array.from({ length: segments }, (_, i) =>
      svgEl('rect', {
        x: i * (sw + gap),
        y: h * 0.35,
        width: sw,
        height: h * 0.3,
        fill: i < lit ? opts.color : 'var(--ris-surface-3)',
      }),
    );
    if (lit && !reducedMotion()) {
      cells[lit - 1]!.classList.add('ris-gauge-breathing');
      cells[lit - 1]!.append(
        svgEl('animate', { attributeName: 'opacity', values: '1; 0.55; 1', dur: '2s', repeatCount: 'indefinite' }),
      );
    }
    const text = () => missing
      ? (opts.noDataLabel ?? NO_DATA)
      : opts.format
        ? opts.format(value)
        : `${Math.round(value * 100)}${opts.unit ?? '%'}`;
    const caption = svgEl('text', { x: 0, y: h * 0.22, fill: 'var(--ris-fg3)', ...MONO, 'font-size': 11, 'letter-spacing': '0.08em' });
    // Under the pointer or the focus, the exact reading and the lit segments
    let close = svg.matches(':focus') || svg.matches(':hover');
    const write = () => {
      const detail = opts.format ? text() : `${(value * 100).toFixed(1)}${opts.unit ?? '%'}`;
      caption.textContent = `${opts.caption ?? ''} ${close && !missing ? `${detail} (${lit}/${segments})` : text()}`.trim();
      setAttrs(caption, { fill: close && !missing ? opts.color : 'var(--ris-fg3)' });
    };
    write();
    front.append(...cells, caption);
    const meter = !missing && opts.interactive !== false;
    const listeners = new AbortController();
    if (meter) {
      for (const type of ['pointerenter', 'focus', 'pointerleave', 'blur']) {
        svg.addEventListener(
          type,
          () => {
            close = type === 'pointerenter' || svg.matches(':focus') || (type === 'blur' && svg.matches(':hover'));
            write();
          },
          { signal: listeners.signal },
        );
      }
    }
    return {
      summary: text,
      relabel: write,
      stop: () => listeners.abort(),
      play: () =>
        cells.slice(0, lit).forEach((cell, i) =>
          cell.animate?.([{ opacity: 0 }, { opacity: 1 }], {
            duration: 260,
            delay: i * Math.min(20, 320 / segments),
            easing: 'ease-out',
            fill: 'backwards',
          }),
        ),
      // A meter needs a value: without a reading it stays an image that says so
      ...(meter && {
        role: () => ({
          role: 'meter',
          tabindex: 0,
          'aria-label': opts.label || opts.caption || 'gauge',
          'aria-valuenow': Math.round(value * 100),
          'aria-valuemin': 0,
          'aria-valuemax': 100,
          'aria-valuetext': text(),
        }),
      }),
    };
  },
};

const eegKind: Kind<readonly (readonly Sample[])[], EegWaveformOptions> = {
  name: 'eeg',
  size: [360, 160],
  defaults: { ambientSweep: false },
  color: 'var(--ris-cyan)',
  draw(canvas, given, opts) {
    const channels = Array.isArray(given) ? given : [];
    const { back, front, w, h } = canvas;
    const colors = opts.colors?.length
      ? opts.colors
      : ['var(--ris-cyan)', 'var(--ris-amber, var(--ris-yellow))', 'var(--ris-green)', 'var(--ris-violet)'];
    const rows = channels.length || 1;
    const rowH = h / rows;
    grid(back, w, h, 0, rows);
    const noData = opts.noDataLabel ?? NO_DATA;
    let missing = 0;
    let drawn = 0;
    channels.forEach((series, row) => {
      const count = series?.length ?? 0;
      const at = (i: number) => toNumber(series[i]);
      const s = stats(count, at);
      missing += s.missing;
      if (count === s.missing) return;
      drawn++;
      let mean = 0;
      for (let i = 0; i < count; i++) mean += (at(i) || 0) / (count - s.missing);
      const reach = Math.max(s.max / 2 - mean / 2, mean / 2 - s.min / 2) || 1;
      const { runs, gaps } = trace(
        count,
        (i) => (count > 1 ? (i / (count - 1)) * w : w / 2),
        (i) => rowH * (row + 0.5) - ((at(i) / 2 - mean / 2) / reach) * rowH * 0.4,
        w,
        h,
      );
      drawGaps(front, gaps, rowH * (row + 0.1), rowH * 0.8, noData);
      const color = colors[row % colors.length]!;
      front.append(
        svgEl('path', {
          class: 'ris-chart-trace',
          d: linePath(runs),
          fill: 'none',
          stroke: color,
          'stroke-width': 1.25,
          filter: glow(front, color),
        }),
      );
    });
    if (!drawn) {
      message(canvas, noData);
      return { summary: () => 'no data' };
    }
    return { summary: () => `${channels.length} channels${missing ? `, ${missing} samples missing` : ''}` };
  },
};

const bandsKind: Kind<readonly Band[], BaseChartOptions> = {
  name: 'bands',
  size: [320, 0],
  defaults: { ambientSweep: false },
  color: 'var(--ris-accent-2)',
  draw(canvas, given, opts) {
    const bands = Array.isArray(given) ? given.map((band) => ({ ...(band as Band | null) })) : [];
    const { front, svg, w } = canvas;
    const rowH = 22;
    const left = 64;
    const noData = opts.noDataLabel ?? NO_DATA;
    if (!bands.length) {
      setAttrs(svg, { viewBox: `0 0 ${w} ${rowH}` });
      message({ ...canvas, h: rowH }, noData);
      return { summary: () => 'no data' };
    }
    setAttrs(svg, { viewBox: `0 0 ${w} ${bands.length * rowH}` });
    const fills: [SVGRectElement, number][] = [];
    const texts = bands.map((band, i): (() => string) => {
      const y = i * rowH;
      const value = Math.max(0, Math.min(1, toNumber(band.value)));
      const missing = Number.isNaN(value);
      const name = svgEl('text', { x: 0, y: y + rowH * 0.66, fill: 'var(--ris-fg3)', ...MONO, 'font-size': 11, 'letter-spacing': '0.06em' });
      const title = String(band.name ?? `#${i + 1}`);
      name.textContent = title.toUpperCase();
      const slot = { x: left, y: y + rowH * 0.3, height: 7 };
      front.append(
        name,
        svgEl('rect', { ...slot, width: w - left, fill: 'var(--ris-void)', stroke: 'var(--ris-line)', 'stroke-width': 1 }),
      );
      if (missing) {
        drawGaps(front, [[left, w]], slot.y, slot.height, noData);
        return () => `${title} no data`;
      }
      const width = Math.max(2, (w - left) * value);
      const fill = svgEl('rect', { ...slot, width, fill: band.color || opts.color });
      front.append(fill);
      fills.push([fill, width]);
      return () => `${title} ${opts.format ? opts.format(value) : `${Math.round(value * 100)}%`}`;
    });
    return {
      summary: () => texts.map((text) => text()).join(', '),
      play: () =>
        fills.forEach(([fill], i) => {
          fill.style.transformOrigin = `${left}px 0`;
          fill.animate?.([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], {
            duration: 500,
            delay: i * 60,
            easing: 'cubic-bezier(.2,.8,.2,1)',
            fill: 'backwards',
          });
        }),
    };
  },
};

/** Decoration: a synthetic wave, not a reading. For real samples use `eegWaveform`. */
const waveKind: Kind<undefined, WaveOptions> = {
  name: 'wave',
  size: [320, 80],
  defaults: { ambientSweep: false },
  color: 'var(--ris-cyan)',
  draw({ back, front, svg, w, h }, _data, opts) {
    grid(back, w, h, 8, 2);
    const path = svgEl('path', { fill: 'none', stroke: opts.color, 'stroke-width': 1.5, filter: glow(front, opts.color) });
    front.append(path);
    const f = opts.freq || 0.09;
    const amp = (opts.amp || 0.32) * h;
    let t = 2.4;
    const tick = (seconds: number) => {
      t += seconds * 3.6;
      const points: number[] = [];
      for (let x = 0; x <= w; x += 3) {
        const wave =
          Math.sin(x * f + t) * 0.6 + Math.sin(x * f * 2.7 + t * 1.6) * 0.25 + Math.sin(x * f * 6.1 + t * 2.3) * 0.12;
        points.push(x, h / 2 + wave * amp);
      }
      path.setAttribute('d', linePath([points]));
    };
    tick(0);
    return {
      summary: () => '',
      ...(opts.animate !== false && !reducedMotion() && { stop: loopWhileVisible(svg, tick) }),
    };
  },
};

const intradayKind: Kind<readonly IntradayPoint[], IntradayChartOptions> = {
  name: 'intraday',
  size: [360, 132],
  color: 'var(--ris-accent-2)',
  draw(canvas, input, opts) {
    const { back, front, w, h } = canvas;
    const padX = 6;
    const padTop = 12;
    const padBot = 16;
    const noData = opts.noDataLabel ?? NO_DATA;
    // A reading without a time has no place on this axis
    let points = (Array.isArray(input) ? (input as readonly IntradayPoint[]) : []).filter((p) => p && !Number.isNaN(toTime(p.t)));
    if (points.some((p) => typeof p.t !== 'number')) points = points.map((p) => ({ t: toNumber(p.t), v: p.v }));
    if (points.some((p, i) => i > 0 && p.t < points[i - 1]!.t)) points = [...points].sort((a, b) => a.t - b.t);
    const [start, end] = [toTime(opts.start), toTime(opts.end)];
    points = points.filter((p) => !(p.t < start || p.t > end));
    const count = points.length;
    const at = (i: number) => toNumber(points[i]!.v);
    const s = stats(count, at);
    grid(back, w, h, 0, 4);
    if (s.count === s.missing) {
      message(canvas, noData);
      return { summary: () => 'no data' };
    }

    const bl = opts.baseline;
    const t0 = Number.isNaN(start) ? points[0]!.t : start;
    const t1 = Number.isNaN(end) ? points[count - 1]!.t : end;
    const [lo, hi] = domain(bl ? Math.min(s.min, bl.lo) : s.min, bl ? Math.max(s.max, bl.hi) : s.max, opts.min, opts.max);
    const X = (t: number) => (t1 > t0 ? padX + ((t - t0) / (t1 - t0)) * (w - 2 * padX) : w / 2);
    const Y = (v: number) => padTop + (1 - ratio(v, lo, hi)) * (h - padTop - padBot);
    const x = (i: number) => X(points[i]!.t);

    if (bl) {
      front.append(
        svgEl('rect', {
          x: padX,
          y: Y(bl.hi),
          width: w - 2 * padX,
          height: Math.max(1, Y(bl.lo) - Y(bl.hi)),
          fill: opts.color,
          opacity: 0.08,
        }),
        svgEl('line', {
          x1: padX,
          y1: Y(bl.median),
          x2: w - padX,
          y2: Y(bl.median),
          stroke: opts.color,
          'stroke-width': 1,
          opacity: 0.5,
          'stroke-dasharray': '4 4',
        }),
      );
    }

    const step = Math.max(1, Math.min(24, Math.round(opts.hourStep || 3)));
    const hour = new Date(t0);
    hour.setMinutes(0, 0, 0);
    let labelled = -Infinity;
    // Where not even the midnights fit, hours say nothing: one wrong date must not start a walk of years
    const readable = X(t0 + 86_400_000) - X(t0) >= 20 || t1 - t0 <= 86_400_000;
    for (; readable && hour.getTime() <= t1; hour.setHours(hour.getHours() + 1)) {
      const tx = X(hour.getTime());
      // Over several days the labels would pile up: keep the ones that fit
      if (hour.getTime() < t0 || hour.getHours() % step !== 0 || tx - labelled < 20) continue;
      labelled = tx;
      const text = svgEl('text', { x: tx + 2, y: h - 4, fill: 'var(--ris-fg3)', ...MONO, 'font-size': 11 });
      text.textContent = String(hour.getHours()).padStart(2, '0');
      back.append(
        svgEl('line', { x1: tx, y1: padTop, x2: tx, y2: h - padBot, stroke: 'var(--ris-line-faint)', 'stroke-width': 1 }),
        ...(tx < w - 16 ? [text] : []),
      );
    }

    const { maxGap } = opts;
    const silence = (from: number, to: number) => !!maxGap && maxGap > 0 && to - from > maxGap;
    let first = 0;
    while (Number.isNaN(at(first))) first++;
    let last = count - 1;
    while (Number.isNaN(at(last))) last--;
    const { runs, gaps, breaks } = trace(
      last - first + 1,
      (i) => x(first + i),
      (i) => Y(at(first + i)),
      w,
      h,
      maxGap && maxGap > 0 ? (i) => i > 0 && silence(points[first + i - 1]!.t, points[first + i]!.t) : undefined,
    );
    // From the edges of the window to the first and last reading: one stretch each, whatever it is made of
    const edges: [number, number][] = [];
    if (first > 0 || silence(t0, points[first]!.t)) edges.push([X(t0), x(first)]);
    if (last < count - 1 || silence(points[last]!.t, t1)) edges.push([x(last), X(t1)]);
    gaps.push(...edges.filter(([a, b]) => b - a >= 1));
    const silences = breaks + edges.length;
    drawGaps(front, gaps, padTop, h - padTop - padBot, noData);
    const path = svgEl('path', {
      class: 'ris-chart-trace',
      d: linePath(runs),
      fill: 'none',
      stroke: opts.color,
      'stroke-width': 1.75,
      filter: glow(front, opts.color),
    });
    front.append(svgEl('path', { d: areaPath(runs, h - padBot), fill: opts.color, opacity: 0.1 }), path);

    const threshold = opts.peakThreshold ?? bl?.hi ?? Infinity; // The highest reading alone is not an alert
    let marked = -Infinity;
    for (let i = 0; i < count; i++) {
      // One marker per spot: thousands of overlapping animations would say nothing more
      if (!(at(i) >= threshold) || (count > w && x(i) - marked < 3)) continue;
      marked = x(i);
      const peak = svgEl('rect', { x: x(i) - 2.5, y: Y(at(i)) - 2.5, width: 5, height: 5, fill: 'var(--ris-red)', class: 'ris-peak-pulse' });
      if (!reducedMotion()) {
        peak.append(svgEl('animate', { attributeName: 'opacity', values: '1; 0.35; 1', dur: '1.4s', repeatCount: 'indefinite' }));
      }
      front.append(peak);
    }

    const time = (t: number) => {
      const d = new Date(t);
      return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    };
    return {
      summary: () =>
        `${time(t0)} to ${time(t1)}, ${summarize(s, opts)}${silences ? `, ${silences} ${silences > 1 ? 'gaps' : 'gap'}` : ''}`,
      play: () => drawOn(path),
      count: count > 1 ? count : 0,
      nearest: (px) => nearestIndex(count, x, px),
      // In a sliding window the same reading moves: follow its time
      follow: (spot) => nearestIndex(count, (i) => points[i]!.t, spot.time!),
      spot: (i) => {
        const value = at(i);
        const missing = Number.isNaN(value);
        const formatted = missing ? noData : valueText(opts, value);
        const delta = bl && !missing ? round(value - bl.median, value, bl.median) : undefined;
        return {
          x: x(i),
          y: missing ? NaN : Y(value),
          value,
          formatted,
          time: points[i]!.t,
          title: `TIME: ${time(points[i]!.t)}`,
          text: missing
            ? noData
            : `VAL: ${formatted}${delta === undefined ? '' : ` (Δ ${delta > 0 ? '+' : ''}${clean(delta)})`}`,
          ...(value >= threshold && { alert: 'PEAK ALERT' }),
        };
      },
    };
  },
};

/* ----------------------------------------------------------------------------
   Public functions: each draws in `el` and returns the <svg>
   -------------------------------------------------------------------------- */

export const line = (el: Element, points: readonly Sample[], opts: LineChartOptions = {}) =>
  createChart(el, lineKind, points, opts);

export const bars = (el: Element, values: readonly Sample[], opts: BarChartOptions = {}) =>
  createChart(el, barsKind, values, opts);

const sparkKind: typeof lineKind = {
  ...lineKind,
  name: 'sparkline',
  size: [96, 28],
  defaults: { gridX: 0, gridY: 0, area: false, animate: false, interactive: false, ambientSweep: false },
};

export const spark = (el: Element, points: readonly Sample[], opts: LineChartOptions = {}) =>
  createChart(el, sparkKind, points, opts);

export const gauge = (el: Element, value: Sample, opts: GaugeChartOptions = {}) => createChart(el, gaugeKind, value, opts);

export const wave = (el: Element, opts: WaveOptions = {}) =>
  createChart(el, waveKind, undefined, opts);

export const bands = (el: Element, data: readonly Band[], opts: BaseChartOptions = {}) =>
  createChart(el, bandsKind, data, opts);

export const intraday = (el: Element, points: readonly IntradayPoint[], opts: IntradayChartOptions = {}) =>
  createChart(el, intradayKind, points, opts);

export const eegWaveform = (el: Element, channels: readonly (readonly Sample[])[], opts: EegWaveformOptions = {}) =>
  createChart(el, eegKind, channels, opts);

/** Redraws a chart in place, keeping focus and the inspected point. Accepts the <svg> or its container. */
export function update(target: Element | null, data: unknown, opts?: Record<string, unknown>): void {
  chartOf(target)?.update(data, opts);
}

/** Plays the entry animation again on every chart inside `target`. */
export function replay(target: Element | null): void {
  if (!target) return;
  if (chartOf(target)?.svg === target) chartOf(target)!.replay();
  else target.querySelectorAll('svg').forEach((svg) => (svg as WithChart)[instances]?.replay());
}

/** Removes a chart and everything it was watching. */
export function destroy(target: Element | null): void {
  chartOf(target)?.destroy();
}

export const RisCharts = { line, bars, spark, gauge, wave, bands, intraday, eegWaveform, update, replay, destroy };
