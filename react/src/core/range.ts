/** Two-ended range: a window over a value or over time, optionally above the data it selects. */
import { chartOf, spark, type Sample } from './charts.js';
import { captureEscape, edge, el, fraction, percent } from './dom.js';
import { Gesture, isRangeKey } from './gesture.js';
import { rangeTicks, roomFor, round, snap } from './scale.js';
import { nextId, setAttrs } from './svg.js';

export type RangeValue = readonly [start: number, end: number];

export interface RangeOptions {
  /** Visible label and accessible name of the group. */
  label: string;
  value?: RangeValue;
  /** Value after a form reset. Default: the first value. */
  defaultValue?: RangeValue;
  min?: number;
  max?: number;
  /** 0 for a continuous range. */
  step?: number;
  /** Shortest selection allowed. */
  minSpan?: number;
  disabled?: boolean;
  /** Text of an end, also for screen readers. */
  format?: (value: number) => string;
  /** Text beside the label. Default "start – end". */
  formatRange?: (value: RangeValue) => string;
  /** Accessible names of the two ends. */
  endLabels?: readonly [start: string, end: string];
  /** Form field names of the two ends. */
  names?: readonly [start: string, end: string];
  /** Labelled marks under the track: how many, or which values. */
  ticks?: number | readonly number[];
  /** Readings drawn behind the track, spread over the whole range. */
  history?: readonly Sample[];
  /** Every change, also while dragging. */
  onChange?: (value: RangeValue) => void;
  /** The finished change: on release, not while dragging. Not called after Escape. */
  onCommit?: (value: RangeValue, start: RangeValue) => void;
  /** @internal Told of every gesture in place of `onCommit`: the owner knows later than us which value stands. */
  owner?: { begin(): void; finish(start: RangeValue): void };
}

export interface Range {
  readonly root: HTMLElement;
  readonly value: RangeValue;
  update(options: Partial<RangeOptions>): void;
  destroy(): void;
}

type Limits = { min: number; max: number; step: number; gap: number };
const same = (a: RangeValue, b: RangeValue) => a[0] === b[0] && a[1] === b[1];
/** px around an end that grab it instead of the selection. */
const reach = (event: PointerEvent) => (event.pointerType === 'touch' ? 22 : 12);

function limits(options: RangeOptions): Limits {
  const min = Number.isFinite(options.min) ? options.min! : 0;
  const max = Math.max(min, Number.isFinite(options.max) ? options.max! : Math.max(min, 100));
  const asked = Number.isFinite(options.step) && options.step! >= 0 ? options.step! : 1;
  const step = Number.isFinite((max - min) / asked) ? asked : 0; // Too fine to count its steps
  const top = snap(max, min, max, step);
  const span = Number.isFinite(options.minSpan) ? Math.max(0, options.minSpan!) : 0;
  const gap = step > 0 ? round(Math.ceil(span / step - 1e-10) * step, step) : span;
  return { min, max, step, gap: Math.min(gap, top - min) };
}

/** Both ends on a step, in order, inside the range and at least `minSpan` apart. */
export function normalizeRange(value: RangeValue | undefined, options: RangeOptions): RangeValue {
  const { min, max, step, gap } = limits(options);
  const top = snap(max, min, max, step);
  const read = (v: unknown, fallback: number) => (Number.isNaN(Number(v ?? NaN)) ? fallback : snap(Number(v), min, max, step));
  let [start, end] = [read(value?.[0], min), read(value?.[1], top)];
  if (start > end) [start, end] = [end, start];
  if (end - start < gap * (1 - 1e-9)) {
    end = snap(Math.min(top, round(start + gap, start, gap)), min, max, step);
    start = snap(Math.min(start, round(end - gap, end, gap)), min, max, step);
  }
  return [start, end];
}

export function createRange(host: Element, initial: RangeOptions): Range {
  let options = { ...initial };
  let value = normalizeRange(options.value, options);
  const first = value;
  const labelId = nextId('ris-range');

  const label = el('span', { class: 'ris-label', id: labelId });
  const output = el('output', { class: 'ris-mono', 'aria-live': 'off' });
  const history = el('div', { class: 'ris-range-history', 'aria-hidden': 'true' });
  const fill = el('i', { class: 'ris-range-fill' });
  const inputs = [0, 1].map(() => el('input', { class: 'ris-range-input', type: 'range' })) as [HTMLInputElement, HTMLInputElement];
  const track = el('div', { class: 'ris-range-track' }, [
    fill,
    ...inputs.flatMap((input, i) => [input, el('i', { class: 'ris-range-handle', 'data-end': i ? 'end' : 'start' })]),
  ]);
  const control = el('div', { class: 'ris-range-control' }, [history, track]);
  const scale = el('div', { class: 'ris-range-scale', 'aria-hidden': 'true' });
  const root = el('div', { class: 'ris-range', role: 'group', 'aria-labelledby': labelId }, [
    el('div', { class: 'ris-row ris-row--between' }, [label, output]),
    control,
    scale,
  ]);
  host.append(root);

  const gesture = new Gesture<RangeValue>(
    (a, b) => !options.owner && same(a, b),
    (v, start) => {
      if (destroyed) return;
      if (options.owner) options.owner.finish(start);
      else options.onCommit?.(v, start);
    },
    () => options.owner?.begin(),
  );
  let destroyed = false;
  /** What the pointer holds: an end, or the whole selection. */
  let hold: { part: 0 | 1 | 'both'; from: number; value: RangeValue; moved: boolean } | undefined;

  function draw() {
    const { min, max, step, gap } = limits(options);
    const text = options.format ?? String;
    const names = options.endLabels ?? ['start', 'end'];
    label.textContent = options.label;
    output.textContent = options.formatRange?.(value) ?? `${text(value[0])} – ${text(value[1])}`;
    root.style.setProperty('--_start', percent(value[0], min, max));
    root.style.setProperty('--_end', percent(value[1], min, max));
    root.toggleAttribute('data-disabled', !!options.disabled);
    root.toggleAttribute('data-active', gesture.active);
    captureEscape(root, gesture.active);
    inputs.forEach((input, i) => {
      // Each end stops where the other one starts, and says so to screen readers. Bounds first:
      // the browser clamps the value to them.
      setAttrs(input, {
        min: i ? snap(value[0] + gap, min, max, step) : min,
        max: i ? max : snap(value[1] - gap, min, max, step),
        step: step || 'any',
        name: options.names?.[i],
        'aria-label': `${options.label}, ${names[i]}`,
        'aria-valuetext': text(value[i]!),
      });
      input.disabled = !!options.disabled;
      input.value = String(value[i]);
    });
  }

  function drawScale() {
    const { min, max } = limits(options);
    const text = options.format ?? String;
    const labels = rangeTicks(options.ticks, min, max).map((t) => [fraction(t, min, max), text(t)] as const);
    scale.replaceChildren(
      ...labels.map(([at, words]) => {
        const tick = el('span', { 'data-edge': edge(at) }, [words]);
        tick.style.setProperty('--_f', String(at));
        return tick;
      }),
    );
    scale.style.setProperty('--_need', String(roomFor(labels)));
    scale.hidden = !scale.childElementCount;
  }

  function drawHistory() {
    const data = options.history;
    history.hidden = !data?.length;
    if (!data?.length) return chartOf(history)?.destroy();
    const chart = chartOf(history);
    if (chart) chart.update(data);
    else spark(history, data, { autosize: true, height: 44, area: true, color: 'var(--ris-accent-2)' });
  }

  function change(next: RangeValue) {
    if (same(next, value)) return;
    value = next;
    draw();
    options.onChange?.(value);
  }

  /** Moves one end; it stops against the other. */
  function move(part: 0 | 1, to: number) {
    const { min, max, step, gap } = limits(options);
    const at = snap(to, min, max, step);
    change(
      part === 0
        ? [Math.min(at, snap(value[1] - gap, min, max, step)), value[1]]
        : [value[0], Math.max(at, snap(value[0] + gap, min, max, step))],
    );
  }

  /** Moves the selection without changing its length. */
  function slide(from: RangeValue, by: number) {
    const { min, max, step } = limits(options);
    const top = snap(max, min, max, step);
    const start = snap(Math.min(from[0] + by, top - (from[1] - from[0])), min, max, step);
    change([start, snap(start + (from[1] - from[0]), min, max, step)]);
  }

  function finish() {
    hold = undefined;
    gesture.end(value);
    draw();
  }

  function cancel() {
    const start = gesture.cancel();
    // The limits may have changed since the start
    if (start) change(normalizeRange(start, options));
    draw();
  }

  const valueAt = (event: PointerEvent) => {
    const { min, max } = limits(options);
    const box = track.getBoundingClientRect();
    return min + (box.width ? (event.clientX - box.left) / box.width : 0) * (max - min);
  };

  control.addEventListener('pointerdown', (event) => {
    if (options.disabled || event.button !== 0 || gesture.byPointer) return;
    event.preventDefault(); // Keeps the focus where it is put below
    gesture.end(value); // A key still held down
    const { min, max } = limits(options);
    const box = track.getBoundingClientRect();
    const px = (v: number) => (max > min ? ((v - min) / (max - min)) * box.width : 0);
    const x = event.clientX - box.left;
    const [toStart, toEnd] = [Math.abs(x - px(value[0])), Math.abs(x - px(value[1]))];
    const at = valueAt(event);
    const near = Math.min(toStart, toEnd) <= reach(event);
    // The handles stand on the outer sides: with a short selection the side tells which one is meant
    let part: 0 | 1 | 'both' = near && x <= px(value[0]) ? 0 : near && x >= px(value[1]) ? 1 : toStart <= toEnd ? 0 : 1;
    if (!near && at > value[0] && at < value[1]) part = 'both';
    gesture.begin(value, event.pointerId);
    control.setPointerCapture?.(event.pointerId);
    hold = { part, from: at, value, moved: false };
    inputs[part === 1 ? 1 : 0].focus({ preventScroll: true });
    if (part !== 'both' && !near) move(part, at);
    draw();
  });
  control.addEventListener('pointermove', (event) => {
    if (!hold || !gesture.owns(event.pointerId) || gesture.cancelled) return;
    const at = valueAt(event);
    const box = track.getBoundingClientRect();
    if (!box.width) return; // Hidden during the drag: the pointer has no place on it
    const { min, max } = limits(options);
    if (Math.abs(((at - hold.from) / (max - min || 1)) * box.width) > 3) hold.moved = true;
    if (!hold.moved) return;
    if (hold.part === 'both') slide(hold.value, at - hold.from);
    else move(hold.part, at);
  });
  control.addEventListener('pointerup', (event) => {
    if (!hold || !gesture.owns(event.pointerId)) return;
    if (hold.part === 'both' && !hold.moved && !gesture.cancelled) {
      // A click inside the selection brings the closest end there: no drag is ever required
      const part = hold.from - value[0] <= value[1] - hold.from ? 0 : 1;
      inputs[part].focus({ preventScroll: true });
      move(part, hold.from);
    }
    finish();
  });
  const lost = (event: PointerEvent) => {
    if (!gesture.owns(event.pointerId)) return;
    cancel();
    finish();
  };
  control.addEventListener('pointercancel', lost);
  control.addEventListener('lostpointercapture', lost);

  inputs.forEach((input, i) => {
    input.addEventListener('input', () => {
      const next = Number(input.value);
      if (gesture.cancelled || gesture.byPointer) return draw();
      if (gesture.active) return move(i as 0 | 1, next);
      // Moved by assistive technology, without keys: each change is a finished one
      gesture.begin(value);
      move(i as 0 | 1, next);
      finish();
    });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && gesture.active) {
        event.preventDefault();
        event.stopPropagation();
        cancel();
      } else if (isRangeKey(event)) {
        if (gesture.byPointer || gesture.cancelled) event.preventDefault();
        else gesture.begin(value);
        draw();
      }
    });
    input.addEventListener('keyup', (event) => {
      if (isRangeKey(event) && !gesture.byPointer) finish();
    });
    input.addEventListener('blur', () => {
      if (!gesture.byPointer) finish();
    });
  });

  const onReset = (event: Event) => {
    if (event.target !== inputs[0].form) return;
    // After the form has really been reset, unless a listener cancelled it
    setTimeout(() => {
      if (event.defaultPrevented || !root.isConnected) return;
      gesture.cancel();
      finish();
      value = normalizeRange(value, options);
      change(normalizeRange(options.defaultValue ?? first, options));
      draw(); // The browser has put its own values in the inputs
    });
  };
  const page = root.ownerDocument;
  page.addEventListener('reset', onReset);

  draw();
  drawScale();
  drawHistory();

  return {
    root,
    get value() {
      return value;
    },
    update(more) {
      const before = options;
      options = { ...options, ...more };
      if (options.disabled && (gesture.active || gesture.byPointer)) {
        cancel();
        finish();
      }
      value = normalizeRange(more.value ?? value, options);
      draw();
      if (before.ticks !== options.ticks || before.format !== options.format || before.min !== options.min || before.max !== options.max) drawScale();
      if (before.history !== options.history) drawHistory();
    },
    destroy() {
      destroyed = true; // onChange may be what removes it
      page.removeEventListener('reset', onReset);
      chartOf(history)?.destroy();
      root.remove();
    },
  };
}
