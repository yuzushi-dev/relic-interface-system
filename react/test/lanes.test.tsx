import { StrictMode } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { defineRisElements, type RisLanesElement } from '../src/core/elements.js';
import { createLanes } from '../src/core/lanes.js';
import { EventLanes, type Lane } from '../src/index.js';

const S = 1000;
const lanes: Lane[] = [
  { id: 'sleep', label: 'Sleep', events: [{ t: 60 * S, end: 120 * S, label: 'Deep', tone: 'violet' }, { t: 0, end: 50 * S, label: 'Light' }] },
  { id: 'none', label: 'Alarms', events: [] },
  { id: 'device', label: 'Device', events: [{ t: 10 * S, label: 'Link lost', tone: 'red' }, { t: 70 * S, label: 'Link back' }] },
];
const props = { label: 'Night', lanes, start: 0, end: 120 * S, elapsed: true };
beforeEach(() => document.body.replaceChildren());
const readout = () => document.querySelector('.ris-lanes-readout')!.textContent;
const box = () => screen.getByRole('listbox');
const press = (...keys: string[]) => keys.forEach((key) => fireEvent.keyDown(box(), { key }));

describe('EventLanes', () => {
  it('writes every event in words, in order of time', () => {
    render(<EventLanes {...props} />);
    expect(screen.getAllByRole('option').map((o) => o.getAttribute('aria-label'))).toEqual([
      'Light, 00:00 – 00:50', 'Deep, 01:00 – 02:00', 'Link lost, 00:10', 'Link back, 01:10',
    ]);
    expect(screen.getAllByRole('group').map((g) => g.getAttribute('aria-label'))).toEqual(['Sleep', 'Device']);
    expect(readout()).toBe('4 events');
  });

  it('moves with the keys, skips empty lanes and stops at the ends', () => {
    const select = vi.fn();
    render(<EventLanes {...props} onSelect={select} />);
    press('ArrowRight', 'ArrowLeft', 'ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'Home', 'ArrowUp', 'End');
    expect(select.mock.calls.map(([s]) => s.event.label)).toEqual(['Light', 'Deep', 'Link back', 'Link lost', 'Light', 'Deep']);
    const active = document.getElementById(box().getAttribute('aria-activedescendant')!)!;
    expect(active.getAttribute('aria-selected')).toBe('true');
    expect(document.querySelectorAll('[aria-selected=true]').length).toBe(1);
    expect(readout()).toBe('Sleep · Deep, 01:00 – 02:00');
  });

  it('uses Escape only when something is selected', () => {
    const outer = vi.fn();
    const select = vi.fn();
    render(<div onKeyDown={outer}><EventLanes {...props} onSelect={select} /></div>);
    press('Home', 'Escape');
    expect(outer).toHaveBeenCalledTimes(1);
    expect(select).toHaveBeenLastCalledWith(null);
    expect(box().hasAttribute('aria-activedescendant')).toBe(false);
    press('Escape');
    expect(outer).toHaveBeenCalledTimes(2);
  });

  it('keeps the selection on the same event when the data is replaced, and ends it when it goes', () => {
    const select = vi.fn();
    const { rerender } = render(<EventLanes {...props} onSelect={select} />);
    press('End');
    select.mockClear();
    const more = lanes.map((l) => ({ ...l, events: [{ t: 5 * S, label: 'New' }, ...l.events.map((e) => ({ ...e }))] }));
    rerender(<EventLanes {...props} lanes={more} onSelect={select} />);
    expect(readout()).toBe('Sleep · Deep, 01:00 – 02:00');
    expect(select).not.toHaveBeenCalled();
    rerender(<EventLanes {...props} lanes={more} end={55 * S} onSelect={select} />);
    expect(select.mock.calls).toEqual([[null]]);
    expect(readout()).toBe('5 events');
  });

  it('does not draw again for a new callback', () => {
    const { rerender } = render(<EventLanes {...props} onSelect={() => {}} />);
    const node = screen.getAllByRole('option')[0];
    const select = vi.fn();
    rerender(<EventLanes {...props} onSelect={select} />);
    expect(screen.getAllByRole('option')[0]).toBe(node);
    press('Home');
    expect(select).toHaveBeenCalledTimes(1);
  });

  it('cuts what goes past the window and leaves out what is outside', () => {
    render(<EventLanes {...props} start={20 * S} end={65 * S} />);
    const all = screen.getAllByRole('option');
    expect(all.map((o) => o.getAttribute('aria-label'))).toEqual(['Light, 00:00 – 00:50', 'Deep, 01:00 – 02:00']);
    expect(all.map((o) => [o.hasAttribute('data-before'), o.hasAttribute('data-after')])).toEqual([[true, false], [false, true]]);
  });

  it('shows the playhead only inside the window', () => {
    const { rerender, container } = render(<EventLanes {...props} now={30 * S} nowLabel="PLAY" />);
    const head = container.querySelector<HTMLElement>('.ris-lanes-now')!;
    expect([head.hidden, head.textContent]).toEqual([false, 'PLAY 00:30']);
    for (const now of [-1, 121 * S, NaN, undefined]) {
      rerender(<EventLanes {...props} now={now} />);
      expect(head.hidden).toBe(true);
    }
  });

  it('says that there are no events, without an invented time axis', async () => {
    for (const empty of [[], [{ id: 'a', label: 'A', events: [] }], [{ id: 'a', label: 'A', events: undefined as never }]]) {
      const { container, unmount } = render(<EventLanes label="Night" lanes={empty} now={5} />);
      expect(readout()).toBe('NO EVENTS');
      expect(screen.queryByRole('listbox')).toBeNull();
      expect(container.querySelector<HTMLElement>('.ris-lanes-axis')!.hidden).toBe(true);
      expect(container.querySelector<HTMLElement>('.ris-lanes-now')!.hidden).toBe(true);
      expect((await axe(container)).violations).toEqual([]);
      unmount();
    }
  });

  it('survives broken events', () => {
    const broken = [{ id: 'a', label: 'A', events: [null, { t: NaN, label: 'x' }, { t: 'x', label: 'x' }, { t: 10 * S, end: 1, label: 'Ends before it starts' }, { t: 20 * S, end: NaN, label: 'No end' }] }];
    render(<EventLanes label="Night" lanes={broken as never} elapsed />);
    expect(screen.getAllByRole('option').map((o) => o.getAttribute('aria-label'))).toEqual(['Ends before it starts, 00:10', 'No end, 00:20']);
    expect(document.body.innerHTML).not.toContain('NaN');
  });

  it('is one element in StrictMode and passes axe', async () => {
    const { container } = render(<StrictMode><EventLanes {...props} now={5} id="n" /></StrictMode>);
    expect(container.querySelectorAll('.ris-lanes').length).toBe(1);
    press('Home');
    expect((await axe(container)).violations).toEqual([]);
  });
});

it('selects the event closest to a click, and nothing far from all', () => {
  const host = document.body.appendChild(document.createElement('div'));
  const view = createLanes(host, props);
  const row = host.querySelectorAll('.ris-lanes-track')[2]!;
  [...row.children].forEach((node, i) => {
    node.getBoundingClientRect = () => ({ left: 100 + i * 30, right: 110 + i * 30 }) as DOMRect;
  });
  fireEvent.click(row, { clientX: 118 });
  expect(view.selected!.event.label).toBe('Link lost');
  fireEvent.click(row, { clientX: 124 });
  expect(view.selected!.event.label).toBe('Link back');
  fireEvent.click(row, { clientX: 400 });
  expect(view.selected).toBeNull();
  view.destroy();
  expect(host.childNodes.length).toBe(0);
});

describe('<ris-lanes>', () => {
  beforeAll(defineRisElements);
  it('reads its attributes, then its property, and reports the selection', async () => {
    document.body.innerHTML = `<ris-lanes label="Night" elapsed lanes='[{"id":"a","label":"A","events":[{"t":0,"label":"One"}]}]'></ris-lanes>`;
    const el = document.body.firstElementChild as RisLanesElement;
    const heard = vi.fn();
    el.addEventListener('ris-select', (e) => heard((e as CustomEvent).detail?.event.label));
    press('Home');
    expect([heard.mock.calls, el.selected!.lane.id]).toEqual([[['One']], 'a']);
    el.lanes = lanes;
    await new Promise((r) => setTimeout(r));
    expect(heard).toHaveBeenLastCalledWith(undefined);
    expect(screen.getAllByRole('option').length).toBe(4);
  });
  it('shows the empty state for broken data', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    document.body.innerHTML = `<ris-lanes label="Night" lanes='{"a":1}'></ris-lanes><ris-lanes label="Night" lanes="[{"></ris-lanes>`;
    expect([...document.querySelectorAll('.ris-lanes-readout')].map((n) => n.textContent)).toEqual(['NO EVENTS', 'NO EVENTS']);
    vi.restoreAllMocks();
  });
});

describe('selection and window, unhappy paths', () => {
  it('stays on the right event when an id is used twice', () => {
    const select = vi.fn();
    const twins = [{ id: 'a', label: 'A', events: [{ id: 'x', t: 0, label: 'First' }, { id: 'x', t: 60 * S, label: 'Second' }] }];
    const { rerender } = render(<EventLanes {...props} lanes={twins} onSelect={select} />);
    press('End');
    select.mockClear();
    rerender(<EventLanes {...props} lanes={twins} now={5 * S} onSelect={select} />);
    expect(readout()).toContain('Second');
    rerender(<EventLanes {...props} lanes={structuredClone(twins)} now={6 * S} onSelect={select} />);
    expect(readout()).toContain('Second');
    expect(select).not.toHaveBeenCalled();
  });

  it('follows an event that moved, by its id', () => {
    const at = (t: number) => [{ id: 'a', label: 'A', events: [{ id: 'x', t, label: 'Peak' }, { id: 'y', t: 0, label: 'Start' }] }];
    const { rerender } = render(<EventLanes {...props} lanes={at(50 * S)} />);
    press('End');
    rerender(<EventLanes {...props} lanes={at(70 * S)} />);
    expect(readout()).toBe('A · Peak, 01:10');
  });

  it('is empty for a window that ends before it starts', () => {
    const { container } = render(<EventLanes {...props} start={1000} end={500} />);
    expect(readout()).toBe('NO EVENTS');
    expect(container.querySelector<HTMLElement>('.ris-lanes-axis')!.hidden).toBe(true);
  });

  it('survives lanes that are not lanes', () => {
    render(<EventLanes {...props} lanes={[null, { id: 'b', label: 'B', events: 5 }, { id: 'c', events: [{ t: 1000 }] }] as never} />);
    expect(screen.getAllByRole('option').map((o) => o.getAttribute('aria-label'))).toEqual(['00:01']);
    expect(document.body.innerHTML).not.toContain('undefined');
  });

  it('leaves out a time that no calendar can show', () => {
    render(<EventLanes label="N" lanes={[{ id: 'a', label: 'A', events: [{ t: 1e18, label: 'Never' }, { t: 0, end: 1e300, label: 'Now' }] }]} start={0} end={S} elapsed />);
    expect(screen.getAllByRole('option').map((o) => o.getAttribute('aria-label'))).toEqual(['Now, 00:00']);
  });

  it('goes through events on the same spot, one click after the other', () => {
    const host = document.body.appendChild(document.createElement('div'));
    const view = createLanes(host, { ...props, lanes: [{ id: 'a', label: 'A', events: [{ t: 0, label: 'One' }, { t: 0, label: 'Two' }] }] });
    const row = host.querySelector('.ris-lanes-track')!;
    for (const node of row.children) node.getBoundingClientRect = () => ({ left: 100, right: 110 }) as DOMRect;
    const seen = [0, 1, 2].map(() => {
      fireEvent.click(row, { clientX: 105 });
      return view.selected!.event.label;
    });
    expect(seen).toEqual(['Two', 'One', 'Two']);
    view.destroy();
    host.remove();
  });
});

it('never gives the selection to a namesake', () => {
  const select = vi.fn();
  const twins = [{ id: 'a', label: 'A', events: [{ id: 'x', t: 10 * S, label: 'First' }, { id: 'x', t: 60 * S, label: 'Second' }] }];
  const { rerender } = render(<EventLanes {...props} lanes={twins} onSelect={select} />);
  press('End');
  rerender(<EventLanes {...props} lanes={twins} end={30 * S} onSelect={select} />);
  expect(select).toHaveBeenLastCalledWith(null);
  expect(readout()).toBe('1 event');
});
