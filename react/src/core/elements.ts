/**
 * Custom elements for pages without React. They draw in the light DOM, so RIS classes, tokens,
 * forms and labels work as in any other markup. The React components do not use them: both call
 * the same functions.
 *
 * Nothing is registered on import, and importing on a server is safe: call `defineRisElements()`.
 */
import * as charts from './charts.js';
import { createLanes, type Lane, type Lanes, type LanesOptions, type LaneSelection } from './lanes.js';
import { createRange, type Range, type RangeOptions, type RangeValue } from './range.js';
import { toNumber, type Sample } from './series.js';

/** Splits "60, 62, , 64" keeping the hole, or reads JSON. */
export function parseData(text: string | null): unknown {
  if (text === null || text.trim() === '') return undefined;
  if (/^\s*[[{]/.test(text)) {
    try {
      return JSON.parse(text);
    } catch {
      console.error('RIS: the data attribute is not valid JSON', text.slice(0, 80));
      return undefined;
    }
  }
  const list = text.split(',').map((part) => (Number.isNaN(toNumber(part)) ? null : toNumber(part)));
  return list;
}

export type ChartType = 'line' | 'bars' | 'spark' | 'gauge' | 'intraday' | 'bands' | 'eeg' | 'wave';

const TYPES: Record<ChartType, (el: Element, data: any, opts: any) => SVGSVGElement> = {
  line: charts.line,
  bars: charts.bars,
  spark: charts.spark,
  gauge: charts.gauge,
  intraday: charts.intraday,
  bands: charts.bands,
  eeg: charts.eegWaveform,
  wave: (el, _data, options) => charts.wave(el, options),
};

/** attribute -> [option, how to read it] */
const text = (value: string) => value;
const number = (value: string) => {
  const n = toNumber(value);
  return Number.isNaN(n) ? undefined : n;
};
const flag = (value: string) => value !== 'false';
const CHART_ATTRIBUTES: Record<string, [string, (value: string) => unknown]> = {
  label: ['label', text],
  summary: ['summary', text],
  unit: ['unit', text],
  color: ['color', text],
  caption: ['caption', text],
  'no-data-label': ['noDataLabel', text],
  width: ['width', number],
  height: ['height', number],
  min: ['min', number],
  max: ['max', number],
  gap: ['gap', number],
  highlight: ['highlight', number],
  segments: ['segments', number],
  'peak-threshold': ['peakThreshold', number],
  'max-gap': ['maxGap', number],
  start: ['start', number],
  end: ['end', number],
  freq: ['freq', number],
  amp: ['amp', number],
  'hour-step': ['hourStep', number],
  area: ['area', flag],
  interactive: ['interactive', flag],
  animate: ['animate', flag],
  'ambient-sweep': ['ambientSweep', flag],
};

/** Properties set before the element was defined would hide the accessors: hand them over. */
function upgrade(el: HTMLElement, names: string[]) {
  for (const name of names) {
    if (!Object.prototype.hasOwnProperty.call(el, name)) continue;
    const value = (el as any)[name];
    delete (el as any)[name];
    (el as any)[name] = value;
  }
}

/** Several changes in the same turn become one redraw. */
abstract class Base extends (globalThis.HTMLElement ?? (class {} as typeof HTMLElement)) {
  #queued = false;
  protected abstract draw(): void;
  protected abstract clear(): void;

  connectedCallback() {
    this.draw();
  }
  disconnectedCallback() {
    // Moving an element disconnects and connects it again in the same turn: keep the drawing then
    queueMicrotask(() => {
      if (!this.isConnected) this.clear();
    });
  }
  attributeChangedCallback() {
    this.changed();
  }
  /** Applies the changes of this turn now, for a setter that depends on them. */
  protected flush() {
    if (this.#queued && this.isConnected) this.draw();
  }
  protected changed() {
    if (this.#queued || !this.isConnected) return;
    this.#queued = true;
    queueMicrotask(() => {
      this.#queued = false;
      if (this.isConnected) this.draw();
    });
  }
}

/**
 * <ris-chart type="line" label="Heart rate" unit=" bpm" data="60, 62, , 64"></ris-chart>
 *
 * Properties: `data` (wins over the attribute) and `options` (anything an attribute cannot carry,
 * such as `format` or `baseline`). Event: `ris-scrub`, detail = the inspected point or null.
 * Content written inside the element stays: it is the place for a table with the same data.
 */
export class RisChartElement extends Base {
  static observedAttributes = ['type', 'data', 'baseline', ...Object.keys(CHART_ATTRIBUTES)];
  #data: unknown;
  #options: Record<string, unknown> = {};
  #svg?: SVGSVGElement;
  #type?: string;

  override connectedCallback() {
    upgrade(this, ['data', 'options']);
    super.connectedCallback();
  }
  get data(): unknown {
    // null is a missing reading; only undefined gives the word back to the attribute
    return this.#data === undefined ? parseData(this.getAttribute('data')) : this.#data;
  }
  set data(value: unknown) {
    this.#data = value;
    this.changed();
  }
  get options(): Record<string, unknown> {
    return this.#options;
  }
  set options(value: Record<string, unknown>) {
    this.#options = value ?? {};
    this.changed();
  }
  replay() {
    charts.replay(this.#svg ?? null);
  }

  protected clear() {
    charts.destroy(this.#svg ?? null);
    this.#svg = undefined;
  }
  protected draw() {
    const wanted = this.getAttribute('type') ?? 'line';
    const type = (Object.hasOwn(TYPES, wanted) ? wanted : 'line') as ChartType;
    if (type !== wanted) console.error(`RIS: <ris-chart type="${wanted}"> does not exist, drawing a line`);

    const options: Record<string, unknown> = {
      autosize: type !== 'gauge' && type !== 'spark',
      ...readAttributes(this, CHART_ATTRIBUTES),
    };
    const baseline = parseData(this.getAttribute('baseline'));
    if (Array.isArray(baseline) && baseline.length === 3 && baseline.every((v) => v !== null)) {
      const [lo, median, hi] = baseline as number[];
      options.baseline = { lo, median, hi };
    }
    Object.assign(options, this.#options);
    const own = this.#options.onScrub as ((point: unknown) => void) | undefined;
    options.onScrub = (detail: unknown) => {
      own?.(detail);
      this.dispatchEvent(new CustomEvent('ris-scrub', { detail, bubbles: true }));
    };

    const given = this.data;
    const data = type === 'gauge' ? (Array.isArray(given) ? given[0] : given) : (given ?? []);
    if (this.#svg && this.#type === type && this.#svg.parentNode === this) {
      charts.chartOf(this.#svg)!.reset(data, options);
      return;
    }
    this.clear();
    this.#type = type;
    this.#svg = TYPES[type](this, data, options);
  }
}

/** Reads only the attributes that are there: the others keep their defaults. */
function readAttributes(el: Element, table: Record<string, [string, (value: string) => unknown]>) {
  const options: Record<string, unknown> = {};
  for (const [attribute, [option, read]] of Object.entries(table)) {
    const value = el.getAttribute(attribute);
    options[option] = value === null ? undefined : read(value);
  }
  return options;
}

const pair = (value: string) => {
  const list = parseData(value);
  return Array.isArray(list) && list.length === 2 ? (list as unknown as RangeValue) : undefined;
};
const RANGE_ATTRIBUTES: Record<string, [string, (value: string) => unknown]> = {
  label: ['label', text],
  min: ['min', number],
  max: ['max', number],
  step: ['step', (value) => (value === 'any' ? 0 : number(value))],
  'min-span': ['minSpan', number],
  disabled: ['disabled', flag],
  history: ['history', (value) => parseData(value) as Sample[] | undefined],
  ticks: ['ticks', (value) => (value.includes(',') ? (parseData(value) as number[]) : number(value))],
};

/**
 * <ris-range label="Window" min="0" max="24" value="8, 18" unit=" h" name-start="from" name-end="to"></ris-range>
 *
 * Properties: `value` ([start, end]) and `options` (`format`, `history`, `endLabels`…).
 * Events, with the value in `detail`: `ris-change` while it moves, `ris-commit` when it is released.
 * The two ends are native inputs: with names, a form submits them.
 */
export class RisRangeElement extends Base {
  static observedAttributes = ['value', 'unit', 'name-start', 'name-end', ...Object.keys(RANGE_ATTRIBUTES)];
  #range?: Range;
  #value?: RangeValue;
  /** The attribute changed after the first drawing: a new starting value. */
  #restart = false;
  #drawn = false;
  #options: Partial<RangeOptions> = {};

  override connectedCallback() {
    upgrade(this, ['value', 'options']);
    super.connectedCallback();
  }
  get value(): RangeValue | undefined {
    return this.#range?.value ?? this.#value ?? pair(this.getAttribute('value') ?? '');
  }
  set value(value: RangeValue | undefined) {
    this.flush();
    this.#value = value;
    this.#range?.update({ value });
  }
  override attributeChangedCallback(name?: string) {
    if (name === 'value' && this.#drawn) {
      this.#value = pair(this.getAttribute('value') ?? '');
      this.#restart = true;
    }
    super.attributeChangedCallback();
  }
  get options(): Partial<RangeOptions> {
    return this.#options;
  }
  set options(value: Partial<RangeOptions>) {
    this.#options = value ?? {};
    this.changed();
  }
  protected clear() {
    if (!this.#restart) this.#value = this.#range?.value; // What the person chose survives a detour out of the page
    this.#range?.destroy();
    this.#range = undefined;
  }
  protected draw() {
    const unit = this.getAttribute('unit');
    const names = [this.getAttribute('name-start'), this.getAttribute('name-end')];
    const own = this.#options;
    const send = (type: string, detail: RangeValue) => this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true }));
    const options: RangeOptions = {
      label: '',
      ...readAttributes(this, RANGE_ATTRIBUTES),
      format: unit === null ? undefined : (v: number) => `${v}${unit}`,
      names: names[0] && names[1] ? [names[0], names[1]] : undefined,
      ...own,
      onChange: (v) => {
        own.onChange?.(v);
        send('ris-change', v);
      },
      onCommit: (v, start) => {
        own.onCommit?.(v, start);
        send('ris-commit', v);
      },
    } as RangeOptions;
    options.label ??= '';
    // Like a native input: the attribute is the value a form reset goes back to, or the whole range without it
    const written = pair(this.getAttribute('value') ?? '');
    options.defaultValue = own.defaultValue ?? written ?? own.value ?? [-Infinity, Infinity];
    const value = this.#restart || !this.#range ? this.#value : undefined;
    this.#restart = false;
    this.#drawn = true;
    if (this.#range) {
      this.#range.update({ ...options, value });
      return;
    }
    this.#range = createRange(this, { ...options, value: value ?? own.value ?? written });
  }
}

const LANES_ATTRIBUTES: Record<string, [string, (value: string) => unknown]> = {
  label: ['label', text],
  start: ['start', number],
  end: ['end', number],
  now: ['now', number],
  'now-label': ['nowLabel', text],
  'empty-label': ['emptyLabel', text],
  elapsed: ['elapsed', flag],
};

/**
 * <ris-lanes label="Night" lanes='[{"id":"hr","label":"Heart","events":[{"t":0,"label":"Peak"}]}]'></ris-lanes>
 *
 * Properties: `lanes` (wins over the attribute) and `options`. Event: `ris-select`, detail = the
 * lane and the event, or null.
 */
export class RisLanesElement extends Base {
  static observedAttributes = ['lanes', ...Object.keys(LANES_ATTRIBUTES)];
  #view?: Lanes;
  #lanes?: readonly Lane[];
  #options: Partial<LanesOptions> = {};

  override connectedCallback() {
    upgrade(this, ['lanes', 'options']);
    super.connectedCallback();
  }
  get lanes(): readonly Lane[] {
    const written = this.#lanes ?? parseData(this.getAttribute('lanes'));
    return Array.isArray(written) ? written : [];
  }
  set lanes(value: readonly Lane[] | undefined) {
    this.#lanes = value;
    this.changed();
  }
  get options(): Partial<LanesOptions> {
    return this.#options;
  }
  set options(value: Partial<LanesOptions>) {
    this.#options = value ?? {};
    this.changed();
  }
  get selected(): LaneSelection | null {
    return this.#view?.selected ?? null;
  }
  protected clear() {
    this.#view?.destroy();
    this.#view = undefined;
  }
  protected draw() {
    const own = this.#options;
    const options = {
      ...readAttributes(this, LANES_ATTRIBUTES),
      ...own,
      lanes: this.lanes,
      onSelect: (detail: LaneSelection | null) => {
        own.onSelect?.(detail);
        this.dispatchEvent(new CustomEvent('ris-select', { detail, bubbles: true }));
      },
    } as LanesOptions;
    options.label ??= '';
    if (this.#view) this.#view.update(options);
    else this.#view = createLanes(this, options);
  }
}

export function defineRisElements(): void {
  if (typeof customElements === 'undefined') return;
  const define = (name: string, element: CustomElementConstructor) => {
    if (!customElements.get(name)) customElements.define(name, element);
  };
  define('ris-chart', RisChartElement);
  define('ris-range', RisRangeElement);
  define('ris-lanes', RisLanesElement);
}

declare global {
  interface HTMLElementTagNameMap {
    'ris-chart': RisChartElement;
    'ris-range': RisRangeElement;
    'ris-lanes': RisLanesElement;
  }
}
