import { renderToString } from 'react-dom/server';
import { fireEvent } from '@testing-library/react';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { defineRisElements, parseData, type RisChartElement } from '../src/core/elements.js';
import { LineChart } from '../src/index.js';

const settle = () => new Promise((r) => setTimeout(r));
const make = (html: string) => {
  document.body.innerHTML = html;
  return document.body.firstElementChild as RisChartElement;
};
const text = (el: Element) => el.querySelector('svg')!.getAttribute('aria-valuetext');

beforeAll(() => {
  // A property set before the definition, as frameworks do
  document.body.innerHTML = '<ris-chart id="early"></ris-chart>';
  (document.getElementById('early') as RisChartElement).data = [1, 2, 3];
  defineRisElements();
  defineRisElements();
  expect(text(document.getElementById('early')!)).toBe('3 points, min 1, max 3, last 3');
});
afterEach(() => vi.restoreAllMocks());

it('reads data written in the page, holes included', () => {
  expect(parseData('60, 62, , 64')).toEqual([60, 62, null, 64]);
  expect(parseData('[60, null, 64]')).toEqual([60, null, 64]);
  expect([parseData(null), parseData('  ')]).toEqual([undefined, undefined]);
  const el = make('<ris-chart label="HR" unit=" bpm" data="60,,64"></ris-chart>');
  expect(text(el)).toBe('3 points, min 60 bpm, max 64 bpm, last 64 bpm, 1 missing');
});

it('reports broken data and an unknown type instead of throwing', () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  expect(make('<ris-chart type="pie" data="[1, 2"></ris-chart>').textContent).toBe('NO DATA');
  expect(error).toHaveBeenCalledTimes(2);
  make('<ris-chart type="constructor" data="1,2"></ris-chart>');
  expect(error).toHaveBeenCalledTimes(3);
});

it('updates in place, once per turn, and forgets a removed attribute', async () => {
  const el = make('<ris-chart unit=" bpm" data="1,2"></ris-chart>');
  const svg = el.querySelector('svg');
  el.setAttribute('data', '1,2,3');
  el.setAttribute('label', 'HR');
  el.removeAttribute('unit');
  await settle();
  expect(el.querySelector('svg')).toBe(svg);
  expect(text(el)).toBe('3 points, min 1, max 3, last 3');
  el.data = [4, 5];
  await settle();
  expect(text(el)).toBe('2 points, min 4, max 5, last 5');
  el.setAttribute('type', 'bars');
  await settle();
  expect(el.querySelectorAll('svg').length).toBe(1);
  expect(el.querySelectorAll('.ris-bar-col').length).toBe(2);
});

it('emits ris-scrub and accepts options an attribute cannot carry', async () => {
  const el = make('<ris-chart data="1,2"></ris-chart>');
  const heard = vi.fn();
  document.body.addEventListener('ris-scrub', (e) => heard((e as CustomEvent).detail), { once: true });
  el.options = { format: (v: number) => `<${v}>` };
  await settle();
  fireEvent.keyDown(el.querySelector('svg')!, { key: 'End' });
  expect(heard).toHaveBeenCalledWith(expect.objectContaining({ index: 1, formattedValue: '<2>' }));
  expect(el.querySelector('.ris-scrubber-text-sub')!.textContent).toBe('VAL: <2>');
});

it('keeps its content, survives a move and cleans up when removed', async () => {
  const el = make('<ris-chart data="1,2"><table></table></ris-chart>');
  const svg = el.querySelector('svg');
  const box = document.body.appendChild(document.createElement('div'));
  box.append(el);
  await settle();
  expect([el.querySelector('svg'), !!el.querySelector('table')]).toEqual([svg, true]);
  el.remove();
  await settle();
  expect(el.querySelector('svg')).toBeNull();
  box.append(el);
  expect(el.querySelectorAll('svg').length).toBe(1);
});

it('draws each type, with a baseline and a single value', () => {
  expect(make('<ris-chart type="gauge" data="0.4" label="Battery"></ris-chart>').querySelector('[role=meter]')!.getAttribute('aria-valuenow')).toBe('40');
  expect(make('<ris-chart type="gauge" label="Battery"></ris-chart>').textContent).toBe('NO DATA');
  const intraday = make(`<ris-chart type="intraday" baseline="1,2,3" data='[{"t":0,"v":2},{"t":60000,"v":4}]'></ris-chart>`);
  fireEvent.keyDown(intraday.querySelector('svg')!, { key: 'End' });
  expect(text(intraday)).toContain('(Δ +2), PEAK ALERT');
  for (const type of ['spark', 'bands', 'eeg']) expect(make(`<ris-chart type="${type}"></ris-chart>`).textContent).toBe('NO DATA');
});

it('renders on a server', () => {
  expect(renderToString(<LineChart points={[1, 2]} label="HR" />)).toContain('ris-chart-line');
});

it('takes null as a missing reading, and undefined as a way back to the attribute', async () => {
  const el = make('<ris-chart type="gauge" data="0.4" label="Battery"></ris-chart>');
  el.data = null;
  await settle();
  expect(el.textContent).toBe('NO DATA');
  el.data = undefined;
  await settle();
  expect(el.querySelector('svg')!.getAttribute('aria-valuenow')).toBe('40');
});

it('draws a wave and an intraday window from attributes', () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  const wave = make('<ris-chart type="wave" freq="0.1" amp="0.4" animate="false" label="Signal"></ris-chart>');
  expect(wave.querySelector('path[d^=M]')).toBeTruthy();
  expect(wave.querySelector('svg')!.getAttribute('aria-label')).toBe('Signal');
  const day = make(`<ris-chart type="intraday" start="0" end="120000" data='[{"t":60000,"v":2}]'></ris-chart>`);
  expect(day.querySelector('.ris-chart-trace')).toBeTruthy();
  expect(error).not.toHaveBeenCalled();
});

it('never repeats an id, also between two copies of the engine', async () => {
  const el = make('<div></div>');
  const { line } = await import('../src/core/charts.js');
  line(el, [1, null, 3, 4]);
  vi.resetModules();
  const copy = await import('../src/core/charts.js');
  expect(copy.line).not.toBe(line);
  copy.line(el, [1, null, 3, 4]);
  const ids = [...el.querySelectorAll('[id]')].map((n) => n.id);
  expect(ids.length).toBeGreaterThan(3);
  expect(new Set(ids).size).toBe(ids.length);
});
