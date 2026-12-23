/**
 * Event lanes: what happened, and when, on parallel tracks that share one time axis.
 * One Tab stop: arrows move between events and lanes. Every event is written in words, so color
 * and shape are never the only sign.
 */
import { captureEscape, el, percent } from './dom.js';
import { toTime } from './series.js';
import { momentText, timeText, timeTicks } from './scale.js';
import { nextId, setAttrs } from './svg.js';

export type LaneTone = 'neutral' | 'accent' | 'cyan' | 'green' | 'yellow' | 'red' | 'violet';
export type LaneShape = 'diamond' | 'square' | 'triangle' | 'tick';

export interface LaneEvent {
  /** Keeps the selection on this event when the data is replaced. */
  id?: string | number;
  /** Time in ms. */
  t: number;
  /** End in ms, for something that lasts. */
  end?: number;
  /** What happened, in words. */
  label: string;
  tone?: LaneTone;
  /** Mark of an instant. Default "diamond". */
  shape?: LaneShape;
}

export interface Lane {
  id: string;
  label: string;
  events: readonly LaneEvent[];
}

export interface LaneSelection {
  lane: Lane;
  event: LaneEvent;
}

export interface LanesOptions {
  /** Accessible name. */
  label: string;
  lanes: readonly Lane[];
  /** Visible window in ms. Default: from the first to the last event. */
  start?: number;
  end?: number;
  /** Time of the playhead. Hidden outside the window. */
  now?: number;
  /** Written on the playhead. Default "NOW". */
  nowLabel?: string;
  /** Times count from zero (h:mm:ss) instead of being clock times. */
  elapsed?: boolean;
  /** Text of a time. */
  format?: (t: number) => string;
  /** Written when the window has no events. Default "NO EVENTS". */
  emptyLabel?: string;
  /** Summary under the lanes while nothing is selected. Default "N events". */
  countLabel?: (count: number) => string;
  /** Called with the event, or null when the selection ends. */
  onSelect?: (selection: LaneSelection | null) => void;
}

export interface Lanes {
  readonly root: HTMLElement;
  readonly selected: LaneSelection | null;
  update(options: Partial<LanesOptions>): void;
  destroy(): void;
}

interface Item extends LaneSelection {
  row: number;
  from: number;
  to: number;
  node: HTMLElement;
}

const REACH = 24; // px around the pointer in which an event is caught

export function createLanes(host: Element, initial: LanesOptions): Lanes {
  let options = { ...initial };
  let rows: Item[][] = [];
  let active: Item | undefined;
  let width = 0;

  const id = nextId('ris-lanes');
  const list = el('div', { class: 'ris-lanes-list', 'aria-orientation': 'horizontal' });
  const axis = el('div', { class: 'ris-lanes-axis', 'aria-hidden': 'true' });
  const head = el('div', { class: 'ris-lanes-now', 'aria-hidden': 'true' }, [el('span')]);
  const readout = el('div', { class: 'ris-lanes-readout ris-mono' });
  const body = el('div', { class: 'ris-lanes-body' }, [list, el('div', { class: 'ris-lanes-over' }, [head]), axis]);
  const root = el('div', { class: 'ris-lanes' }, [body, readout]);
  host.append(root);

  const lanes = () => (Array.isArray(options.lanes) ? (options.lanes as readonly Lane[]).filter(Boolean) : []);
  const events = (lane: Lane) =>
    (Array.isArray(lane.events) ? (lane.events as readonly LaneEvent[]) : []).filter((e) => e && !Number.isNaN(toTime(e.t)));
  const startOf = (event: LaneEvent) => toTime(event.t);
  const endOf = (event: LaneEvent) => Math.max(startOf(event), toTime(event.end) || startOf(event));

  /** Undefined when the options and the events do not make a stretch of time. */
  function windowOf(): [number, number] | undefined {
    const [first, last] = [toTime(options.start), toTime(options.end)];
    let [lo, hi] = [Infinity, -Infinity];
    if (Number.isNaN(first) || Number.isNaN(last)) {
      for (const lane of lanes()) {
        for (const event of events(lane)) {
          if (startOf(event) < lo) lo = startOf(event);
          if (endOf(event) > hi) hi = endOf(event);
        }
      }
      if (lo > hi) return undefined;
      const pad = (hi - lo) * 0.02 || 30_000; // an event on the edge stays whole
      [lo, hi] = [Math.max(-8.64e15, lo - pad), Math.min(8.64e15, hi + pad)];
      if (options.elapsed) lo = Math.max(0, lo);
    }
    const start = Number.isNaN(first) ? lo : first;
    const end = Number.isNaN(last) ? hi : last;
    return end > start ? [start, end] : undefined;
  }

  /** The same event in new data. An id used twice is not enough: then time and words must match too. */
  function find(old: Item, before: Item[]): Item | undefined {
    const row = rows.flat().filter((item) => item.lane.id === old.lane.id);
    const itself = row.find((item) => item.event === old.event);
    if (itself) return itself;
    const alike = (item: Item) =>
      item.event.id === old.event.id && startOf(item.event) === startOf(old.event) && item.event.label === old.event.label;
    const twins = row.filter(alike);
    if (twins.length) return twins[Math.min(twins.length - 1, before.filter(alike).indexOf(old))];
    if (old.event.id === undefined) return undefined;
    // It moved or was renamed: its id is enough only when no other event has it, also out of the window
    const only = (all: readonly LaneEvent[]) => all.filter((event) => event.id === old.event.id).length === 1;
    if (!only(events(old.lane)) || !lanes().every((lane) => lane.id !== old.lane.id || only(events(lane)))) return undefined;
    return row.find((item) => item.event.id === old.event.id);
  }

  function draw() {
    const shown = windowOf();
    const [start, end] = shown ?? [0, 1];
    const room = width || 600;
    let ticks = timeTicks(start, end, Math.min(12, Math.max(2, Math.floor(room / 48))), options.elapsed);
    // With seconds, or with a text of the caller, labels are longer
    if (options.elapsed || options.format || ticks.step < 60_000) ticks = timeTicks(start, end, Math.min(12, Math.max(2, Math.floor(room / 72))), options.elapsed);
    const px = (t: number) => ((t - start) / (end - start)) * room;
    const fine = Math.min(ticks.step, 60_000);
    const time = (t: number) =>
      options.format?.(t) ?? (options.elapsed ? timeText(t, fine, true) : momentText(t, fine, end - start > 86_400_000));
    let count = 0;
    const previous = rows.flat();

    rows = [];
    const nodes = lanes().map((lane, row) => {
      const items: Item[] = [];
      const trackNode = el('div', { class: 'ris-lanes-track' });
      for (const event of [...events(lane)].sort((a, b) => startOf(a) - startOf(b))) {
        const at = startOf(event);
        const to = endOf(event);
        if (!shown || to < start || at > end) continue;
        const long = to > at;
        const when = long ? `${time(at)} – ${time(to)}` : time(at);
        const node = el(
          'span',
          {
            class: 'ris-lanes-event',
            role: 'option',
            'aria-selected': 'false',
            'aria-label': [event.label, when].filter(Boolean).join(', '),
            'data-tone': event.tone ?? 'neutral',
            'data-shape': long ? 'bar' : (event.shape ?? 'diamond'),
            // The part outside the window is cut: an open side says that it goes on
            'data-before': long && at < start ? '' : undefined,
            'data-after': long && to > end ? '' : undefined,
          },
          long ? [el('span', {}, [event.label ?? ''])] : [],
        );
        const from = Math.max(start, at);
        node.style.setProperty('--_from', percent(from, start, end));
        if (long) node.style.setProperty('--_to', percent(Math.min(end, to), start, end));
        trackNode.append(node);
        items.push({ lane, event, row, from, to: Math.min(end, to), node });
      }
      count += items.length;
      rows.push(items);
      const labelNode = el('span', { class: 'ris-lanes-label', 'aria-hidden': 'true' }, [lane.label ?? '']);
      return el(
        'div',
        // An empty group inside a listbox means nothing to a screen reader
        items.length ? { class: 'ris-lanes-row', role: 'group', 'aria-label': lane.label } : { class: 'ris-lanes-row', 'aria-hidden': 'true' },
        [labelNode, trackNode],
      );
    });

    const empty = !count;
    const emptyLabel = options.emptyLabel ?? 'NO EVENTS';
    list.replaceChildren(...nodes);
    setAttrs(list, {
      role: empty ? 'img' : 'listbox',
      'aria-label': empty ? `${options.label}: ${emptyLabel}` : options.label,
      'aria-orientation': empty ? undefined : 'horizontal',
      tabindex: empty ? undefined : 0,
    });
    axis.replaceChildren(
      ...ticks.values.filter((t) => shown && px(t) < room - 40).map((t) => {
        const tick = el('span', {}, [options.format?.(t) ?? timeText(t, ticks.step, options.elapsed)]);
        tick.style.setProperty('--_from', percent(t, start, end));
        return tick;
      }),
    );
    const now = toTime(options.now);
    axis.hidden = !shown;
    list.hidden = !nodes.length;
    head.hidden = !(shown && now >= start && now <= end);
    if (!head.hidden) {
      head.style.setProperty('--_from', percent(now, start, end));
      head.firstElementChild!.textContent = `${options.nowLabel ?? 'NOW'} ${time(now)}`;
      head.toggleAttribute('data-flip', px(now) > room - head.textContent!.length * 7 - 14);
    }

    const before = active;
    active = before && find(before, previous);
    mark();
    if (!active) {
      readout.textContent = empty
        ? emptyLabel
        : (options.countLabel?.(count) ?? `${count} ${count === 1 ? 'event' : 'events'}`);
      if (before) options.onSelect?.(null);
    }
  }

  /** One fixed id for the selected event: replaced data does not look like a new selection. */
  function mark() {
    captureEscape(list, !!active);
    if (!active) return list.removeAttribute('aria-activedescendant');
    setAttrs(active.node, { id: `${id}-active`, 'aria-selected': 'true' });
    list.setAttribute('aria-activedescendant', `${id}-active`);
    readout.textContent = `${active.lane.label} · ${active.node.getAttribute('aria-label')}`;
  }

  function select(item: Item | undefined) {
    if (item === active) return;
    if (active) {
      active.node.removeAttribute('id');
      active.node.setAttribute('aria-selected', 'false');
    }
    active = item;
    if (item) mark();
    else draw();
    options.onSelect?.(item ? { lane: item.lane, event: item.event } : null);
  }

  list.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const filled = rows.filter((row) => row.length);
    if (!filled.length) return;
    const row = active ? rows[active.row]! : filled[0]!;
    const at = active ? row.indexOf(active) : -1;
    const vertical = (by: 1 | -1) => {
      if (!active) return row[0];
      const next = filled[filled.indexOf(row) + by];
      return next?.reduce((best, item) => (Math.abs(item.from - active!.from) < Math.abs(best.from - active!.from) ? item : best));
    };
    let target: Item | undefined;
    if (event.key === 'ArrowRight') target = row[Math.min(row.length - 1, at + 1)];
    else if (event.key === 'ArrowLeft') target = active ? row[Math.max(0, at - 1)] : row[row.length - 1];
    else if (event.key === 'ArrowDown') target = vertical(1);
    else if (event.key === 'ArrowUp') target = vertical(-1);
    else if (event.key === 'Home') target = row[0];
    else if (event.key === 'End') target = row[row.length - 1];
    else if (event.key === 'Escape') {
      if (!active) return;
      event.stopPropagation();
      event.preventDefault();
      return select(undefined);
    } else return;
    event.preventDefault();
    if (target) select(target);
  });

  // The closest event, not only the pixels of the mark: a small one is still easy to hit
  list.addEventListener('click', (event) => {
    const trackNode = (event.target as Element).closest('.ris-lanes-track');
    const row = trackNode && rows[[...list.children].indexOf(trackNode.parentElement!)];
    if (!row) return;
    const away = row.map((item) => {
      const box = item.node.getBoundingClientRect();
      return Math.max(box.left - event.clientX, event.clientX - box.right, 0);
    });
    const closest = away.reduce((a, b) => Math.min(a, b), Infinity);
    const hits = closest <= REACH ? row.filter((_, i) => away[i] === closest) : [];
    // Events on the same spot: a second click goes to the next one
    const at = active ? hits.indexOf(active) : -1;
    select(at >= 0 ? hits[(at + 1) % hits.length] : (hits.find((item) => item.node === event.target) ?? hits[hits.length - 1]));
  });

  const measure = () => {
    const next = Math.round(axis.clientWidth);
    const changed = Math.abs(next - width) > 1;
    width = next;
    return changed;
  };
  const resize =
    typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(() => { if (measure()) draw(); });
  measure();
  draw();
  resize?.observe(axis);

  return {
    root,
    get selected() {
      return active ? { lane: active.lane, event: active.event } : null;
    },
    update(more) {
      options = { ...options, ...more };
      draw();
    },
    destroy() {
      resize?.disconnect();
      root.remove();
    },
  };
}
