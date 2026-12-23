import { StrictMode, createRef, useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { createRange, normalizeRange, type RangeValue } from '../src/core/range.js';
import { defineRisElements, type RisRangeElement } from '../src/core/elements.js';
import { Popover, RangeSlider } from '../src/index.js';

const ends = (root: ParentNode = document) => [...root.querySelectorAll<HTMLInputElement>('.ris-range-input')];
const shown = (root?: ParentNode) => ends(root).map((i) => Number(i.value));
const tick = () => act(() => new Promise((r) => setTimeout(r)));

beforeEach(() => document.body.replaceChildren());

/** jsdom has no layout: a track 100px wide, so 1px is 1 unit of the default range. */
const track = (root: ParentNode = document) => {
  const el = root.querySelector<HTMLElement>('.ris-range-track')!;
  el.getBoundingClientRect = () => ({ left: 0, width: 100, right: 100, top: 0, bottom: 36, height: 36, x: 0, y: 0, toJSON() {} });
  return el;
};
const point = (el: Element, type: string, clientX: number, init: PointerEventInit = {}) => {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, button: 0 });
  Object.defineProperties(event, { pointerId: { value: init.pointerId ?? 1 }, pointerType: { value: 'mouse' } });
  fireEvent(el, event);
};

describe('normalizeRange', () => {
  const base = { label: 'x' };
  it('orders, bounds and repairs what it is given', () => {
    expect(normalizeRange(undefined, base)).toEqual([0, 100]);
    expect(normalizeRange([80, 20], base)).toEqual([20, 80]);
    expect(normalizeRange([-5, 500], base)).toEqual([0, 100]);
    expect(normalizeRange([NaN, NaN], base)).toEqual([0, 100]);
    expect(normalizeRange([null, undefined] as never, base)).toEqual([0, 100]);
    expect(normalizeRange([1, 9], { ...base, min: 10, max: 2 })).toEqual([10, 10]);
    expect(normalizeRange([1.4, 9], { ...base, step: Infinity, minSpan: Infinity })).toEqual([1, 9]);
  });
  it('keeps the shortest selection, also near the end and with a coarse step', () => {
    expect(normalizeRange([50, 51], { ...base, minSpan: 10 })).toEqual([50, 60]);
    expect(normalizeRange([98, 99], { ...base, minSpan: 10 })).toEqual([90, 100]);
    expect(normalizeRange([0, 0], { ...base, minSpan: 10, step: 25 })).toEqual([0, 25]);
    expect(normalizeRange([0, 0], { ...base, minSpan: 1e6 })).toEqual([0, 100]);
    expect(normalizeRange([0.1, 0.1], { ...base, max: 1, step: 0.1, minSpan: 0.3 })).toEqual([0.1, 0.4]);
  });
});

describe('RangeSlider', () => {
  it('drags an end live and commits once, on release', () => {
    const change = vi.fn();
    const commit = vi.fn();
    render(<RangeSlider label="Window" defaultValue={[20, 60]} onChange={change} onCommit={commit} />);
    const t = track();
    point(t, 'pointerdown', 20);
    for (const x of [22, 30, 41]) point(t, 'pointermove', x);
    expect(change).toHaveBeenLastCalledWith([41, 60]);
    expect(commit).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(ends()[0]);
    point(t, 'pointerup', 41);
    expect(commit.mock.calls).toEqual([[[41, 60]]]);
  });

  it('stops an end against the other one', () => {
    render(<RangeSlider label="Window" defaultValue={[20, 60]} minSpan={5} />);
    const t = track();
    point(t, 'pointerdown', 20);
    point(t, 'pointermove', 95);
    expect(shown()).toEqual([55, 60]);
    expect(ends().map((i) => [i.min, i.max])).toEqual([['0', '55'], ['60', '100']]);
  });

  it('moves the whole selection and keeps its length at the border', () => {
    render(<RangeSlider label="Window" defaultValue={[20, 60]} />);
    const t = track();
    point(t, 'pointerdown', 40);
    point(t, 'pointermove', 30);
    expect(shown()).toEqual([10, 50]);
    point(t, 'pointermove', -900);
    expect(shown()).toEqual([0, 40]);
    point(t, 'pointermove', 900);
    expect(shown()).toEqual([60, 100]);
  });

  it('needs no drag: a click brings the closest end', () => {
    const commit = vi.fn();
    render(<RangeSlider label="Window" defaultValue={[20, 80]} onCommit={commit} />);
    const t = track();
    for (const x of [40, 95]) {
      point(t, 'pointerdown', x);
      point(t, 'pointerup', x);
    }
    expect(commit.mock.calls).toEqual([[[40, 80]], [[40, 95]]]);
  });

  it.each(['Escape', 'pointercancel', 'lostpointercapture'])('goes back on %s, without a commit', (how) => {
    const commit = vi.fn();
    const outer = vi.fn();
    render(<div onKeyDown={outer}><RangeSlider label="Window" defaultValue={[20, 60]} onCommit={commit} /></div>);
    const t = track();
    point(t, 'pointerdown', 20);
    point(t, 'pointermove', 45);
    expect(shown()).toEqual([45, 60]);
    if (how === 'Escape') fireEvent.keyDown(ends()[0]!, { key: 'Escape' });
    else point(t, how, 45);
    expect(shown()).toEqual([20, 60]);
    point(t, 'pointermove', 50);
    point(t, 'pointerup', 50);
    expect(shown()).toEqual([20, 60]);
    expect(commit).not.toHaveBeenCalled();
    expect(outer).not.toHaveBeenCalled();
    fireEvent.keyDown(ends()[0]!, { key: 'Escape' });
    expect(outer).toHaveBeenCalledTimes(1); // Nothing to cancel: a dialog may close
  });

  it('ignores a second finger, another button and a disabled control', () => {
    const { rerender } = render(<RangeSlider label="Window" defaultValue={[20, 60]} />);
    const t = track();
    point(t, 'pointerdown', 20);
    point(t, 'pointerdown', 90, { pointerId: 2 });
    point(t, 'pointermove', 90, { pointerId: 2 });
    expect(shown()).toEqual([20, 60]);
    point(t, 'pointermove', 30);
    rerender(<RangeSlider label="Window" defaultValue={[20, 60]} disabled />);
    expect(shown()).toEqual([20, 60]); // Disabled in the middle of a drag: the drag is cancelled
    point(t, 'pointerdown', 90);
    point(t, 'pointerup', 90);
    expect(shown()).toEqual([20, 60]);
    expect(ends().every((i) => i.disabled)).toBe(true);
  });

  it('commits once for a held key, and at once for a change without keys', () => {
    const commit = vi.fn();
    render(<RangeSlider label="Window" defaultValue={[20, 60]} onCommit={commit} />);
    const start = ends()[0]!;
    for (const value of ['21', '22', '23']) {
      fireEvent.keyDown(start, { key: 'ArrowRight' });
      fireEvent.input(start, { target: { value } });
    }
    expect(commit).not.toHaveBeenCalled();
    fireEvent.keyUp(start, { key: 'ArrowRight' });
    expect(commit.mock.calls).toEqual([[[23, 60]]]);
    fireEvent.input(start, { target: { value: '30' } });
    expect(commit).toHaveBeenLastCalledWith([30, 60]);
    fireEvent.keyDown(start, { key: 'ArrowRight' });
    fireEvent.input(start, { target: { value: '31' } });
    fireEvent.blur(start);
    expect(commit).toHaveBeenCalledTimes(3);
  });

  it('follows its props, and goes back when a controlled value is refused', () => {
    const commit = vi.fn();
    const { rerender } = render(<RangeSlider label="Window" value={[20, 60]} onCommit={commit} />);
    const t = track();
    point(t, 'pointerdown', 20);
    point(t, 'pointermove', 45);
    expect(shown()).toEqual([20, 60]);
    point(t, 'pointerup', 45);
    point(t, 'pointerdown', 40);
    point(t, 'pointerup', 40);
    fireEvent.input(ends()[0]!, { target: { value: '40' } });
    expect(commit).not.toHaveBeenCalled(); // Refused: there is nothing to commit
    rerender(<RangeSlider label="Window" value={[30, 40]} max={35} />);
    expect(shown()).toEqual([30, 35]);
    rerender(<RangeSlider label="Window" value={[1, 2]} />);
    expect(shown()).toEqual([1, 2]);
  });

  it('keeps the uncontrolled value when the parent renders again', () => {
    let render2 = () => {};
    function Parent() {
      const [, set] = useState(0);
      render2 = () => set((n) => n + 1);
      return <RangeSlider label="Window" defaultValue={[20, 60]} format={(v) => `${v} h`} />;
    }
    render(<StrictMode><Parent /></StrictMode>);
    expect(ends().length).toBe(2);
    fireEvent.input(ends()[0]!, { target: { value: '33' } });
    act(() => render2());
    expect(shown()).toEqual([33, 60]);
    expect(ends()[0]!.getAttribute('aria-valuetext')).toBe('33 h');
  });

  it('is submitted and reset with its form', async () => {
    const change = vi.fn();
    const { container } = render(
      <form>
        <RangeSlider label="Window" names={['from', 'to']} defaultValue={[20, 60]} onChange={change} />
      </form>,
    );
    const form = container.querySelector('form')!;
    fireEvent.input(ends()[1]!, { target: { value: '70' } });
    expect(Object.fromEntries(new FormData(form) as never)).toEqual({ from: '20', to: '70' });
    form.reset();
    await tick();
    expect(shown()).toEqual([20, 60]);
    expect(change).toHaveBeenLastCalledWith([20, 60]);
    fireEvent.input(ends()[1]!, { target: { value: '70' } });
    form.addEventListener('reset', (e) => e.preventDefault(), { once: true });
    form.reset();
    await tick();
    expect(shown()).toEqual([20, 70]);
  });

  it('does not close the popover around it when Escape cancels', () => {
    render(<Popover trigger="Open" label="Filter" defaultOpen><RangeSlider label="Window" defaultValue={[20, 60]} /></Popover>);
    const t = track();
    point(t, 'pointerdown', 20);
    point(t, 'pointermove', 40);
    fireEvent.keyDown(ends()[0]!, { key: 'Escape' });
    expect(screen.getByRole('dialog', { name: 'Filter' })).toBeTruthy();
    expect(shown()).toEqual([20, 60]);
    point(t, 'pointerup', 40);
    fireEvent.keyDown(ends()[0]!, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Filter' })?.hasAttribute('data-closing') ?? true).toBe(true);
  });

  it('names its parts, forwards its ref and passes axe', async () => {
    const ref = createRef<HTMLDivElement>();
    const { container } = render(
      <RangeSlider ref={ref} label="Window" id="w" className="mine" endLabels={['from', 'to']} ticks={3} history={[1, null, 3]} format={(v) => `${v} h`} />,
    );
    expect(screen.getByRole('group', { name: 'Window' })).toBeTruthy();
    expect(screen.getByRole('slider', { name: 'Window, from' }).getAttribute('aria-valuetext')).toBe('0 h');
    expect([ref.current!.id, ref.current!.className]).toEqual(['w', 'mine']);
    expect(container.querySelectorAll('.ris-range-scale > span').length).toBe(3);
    expect((await axe(container)).violations).toEqual([]);
  });
});

it('createRange leaves nothing behind', () => {
  const host = document.createElement('div');
  const range = createRange(host, { label: 'x', history: [1, 2], value: [1, 2] });
  range.update({ history: undefined });
  expect(host.querySelector('svg')).toBeNull();
  range.destroy();
  expect(host.childNodes.length).toBe(0);
});

describe('<ris-range>', () => {
  beforeAll(defineRisElements);
  const make = (html: string) => {
    document.body.innerHTML = html;
    return document.body.firstElementChild as RisRangeElement;
  };

  it('works from attributes, broken ones included', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const el = make('<ris-range label="Window" min="0" max="24" step="0.5" value="8, 18" unit=" h" name-start="a" name-end="b" ticks="3"></ris-range>');
    expect(el.value).toEqual([8, 18]);
    expect(el.querySelector('output')!.textContent).toBe('8 h – 18 h');
    expect(ends(el).map((i) => i.name)).toEqual(['a', 'b']);
    expect(make('<ris-range label="x" min="a" value="5"></ris-range>').value).toEqual([0, 100]);
    expect(make('<ris-range label="x" value="[1,"></ris-range>').value).toEqual([0, 100]);
    vi.restoreAllMocks();
  });

  it('tells a change from a commit, and keeps the choice', async () => {
    const el = make('<ris-range label="Window" value="20,60"></ris-range>');
    const heard: [string, RangeValue][] = [];
    for (const type of ['ris-change', 'ris-commit']) document.body.addEventListener(type, (e) => heard.push([type, (e as CustomEvent).detail]));
    fireEvent.input(ends(el)[0]!, { target: { value: '30' } });
    expect(heard).toEqual([['ris-change', [30, 60]], ['ris-commit', [30, 60]]]);
    el.setAttribute('label', 'Hours');
    await tick();
    expect(el.value).toEqual([30, 60]);
    const box = document.body.appendChild(document.createElement('div'));
    el.remove();
    await tick();
    box.append(el);
    expect(el.value).toEqual([30, 60]);
    el.setAttribute('value', '1,2');
    await tick();
    expect(el.value).toEqual([1, 2]);
    el.value = [5, 6];
    expect(shown(el)).toEqual([5, 6]);
  });
});

describe('controlled by its parent', () => {
  function Controlled({ accept, ...rest }: { accept: (v: RangeValue) => RangeValue; onCommit: (v: RangeValue) => void; max?: number }) {
    const [value, set] = useState<RangeValue>([20, 80]);
    return <RangeSlider label="Window" {...rest} value={value} onChange={(v) => set(accept(v))} />;
  }

  it('commits what the parent accepted, for a click, a drag and assistive technology', () => {
    const commit = vi.fn();
    render(<Controlled accept={([a, b]) => [Math.min(a, 30), b]} onCommit={commit} />);
    const t = track();
    point(t, 'pointerdown', 40);
    point(t, 'pointerup', 40);
    expect(commit.mock.calls).toEqual([[[30, 80]]]);
    fireEvent.input(ends()[1]!, { target: { value: '70' } });
    expect(commit).toHaveBeenLastCalledWith([30, 70]);
    expect(shown()).toEqual([30, 70]);
  });

  it('goes back inside limits that changed during the gesture', () => {
    const change = vi.fn();
    const commit = vi.fn();
    const props = { label: 'Window', defaultValue: [20, 80] as RangeValue, names: ['a', 'b'] as [string, string], onChange: change, onCommit: commit };
    const { container, rerender } = render(<form><RangeSlider {...props} /></form>);
    const t = track();
    point(t, 'pointerdown', 20);
    point(t, 'pointermove', 30);
    rerender(<form><RangeSlider {...props} max={50} /></form>);
    fireEvent.keyDown(ends()[0]!, { key: 'Escape' });
    const form = new FormData(container.querySelector('form')!);
    expect([form.get('a'), form.get('b')]).toEqual(['20', '50']);
    expect(shown()).toEqual([20, 50]);
    expect(change).toHaveBeenLastCalledWith([20, 50]);
    expect(commit).not.toHaveBeenCalled();
  });
});

it('has no float noise with a shortest span and no step', () => {
  expect(normalizeRange([0.1, 0.3], { label: 'x', max: 1, step: 0, minSpan: 0.2 })).toEqual([0.1, 0.3]);
  expect(normalizeRange([0.1, 0.1], { label: 'x', max: 1, step: 0, minSpan: 0.2 })).toEqual([0.1, 0.3]);
});

it('<ris-range>: the attribute is the value a reset goes back to, also when set out of the page', async () => {
  defineRisElements();
  document.body.innerHTML = '<form><ris-range label="W" value="10, 20" name-start="a" name-end="b"></ris-range></form>';
  const form = document.querySelector('form')!;
  const el = form.firstElementChild as RisRangeElement;
  el.setAttribute('value', '30, 40');
  await tick();
  expect(el.value).toEqual([30, 40]);
  fireEvent.input(ends()[0]!, { target: { value: '35' } });
  form.reset();
  await tick();
  expect(el.value).toEqual([30, 40]);
  el.remove();
  await tick();
  el.setAttribute('value', '50, 60');
  form.append(el);
  await tick();
  expect(el.value).toEqual([50, 60]);
  expect(shown()).toEqual([50, 60]);
});

describe('commit, when the parent does something else', () => {
  it('does not commit when onChange removes the control', () => {
    const commit = vi.fn();
    function Once() {
      const [on, set] = useState(true);
      return on ? <RangeSlider label="Window" value={[20, 80]} onChange={() => set(false)} onCommit={commit} /> : null;
    }
    for (const how of ['click', 'input']) {
      const { unmount } = render(<Once />);
      if (how === 'input') fireEvent.input(ends()[0]!, { target: { value: '40' } });
      else {
        const t = track();
        point(t, 'pointerdown', 40);
        point(t, 'pointerup', 40);
      }
      expect(ends()).toEqual([]);
      unmount();
    }
    expect(commit).not.toHaveBeenCalled();
  });

  it.each([true, false])('knows the accepted value also for an input sent from an effect (accepted: %s)', (accept) => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const commit = vi.fn();
    function Parent() {
      const [value, set] = useState<RangeValue>([20, 80]);
      useEffect(() => {
        ends()[0]!.value = '40';
        ends()[0]!.dispatchEvent(new Event('input', { bubbles: true }));
      }, []);
      return <RangeSlider label="Window" value={value} onChange={(v) => accept && set(v)} onCommit={commit} />;
    }
    render(<Parent />);
    expect(commit.mock.calls).toEqual(accept ? [[[40, 80]]] : []);
    expect(shown()).toEqual([accept ? 40 : 20, 80]);
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });

  it('may be removed by onCommit', () => {
    const view = render(<RangeSlider label="Window" value={[20, 80]} />);
    view.rerender(<RangeSlider label="Window" defaultValue={[20, 80]} key="b" onCommit={() => view.unmount()} />);
    fireEvent.input(ends()[0]!, { target: { value: '40' } });
    expect(ends()).toEqual([]);
  });

  it('does not commit after destroy', () => {
    const commit = vi.fn();
    const range = createRange(document.body, { label: 'x', onChange: () => range.destroy(), onCommit: commit });
    fireEvent.input(ends()[0]!, { target: { value: '40' } });
    expect(commit).not.toHaveBeenCalled();
  });
});

it('<ris-range> without its attribute goes back to the whole range', async () => {
  document.body.innerHTML = '<form><ris-range label="Window"></ris-range></form>';
  const form = document.querySelector('form')!;
  const el = form.firstElementChild as RisRangeElement;
  el.setAttribute('value', '30,40');
  await tick();
  el.removeAttribute('value');
  await tick();
  el.value = [70, 80];
  form.reset();
  await tick();
  expect(el.value).toEqual([0, 100]);
});

it('commits also when a late render of the old value arrives just before the release', () => {
  const commit = vi.fn();
  function Late() {
    const [value, set] = useState<RangeValue>([20, 80]);
    const [held, hold] = useState<RangeValue>([20, 80]);
    return (
      <div onPointerUpCapture={() => set(held)}>
        <RangeSlider label="Window" value={value} onChange={hold} onCommit={commit} />
      </div>
    );
  }
  render(<Late />);
  const t = track();
  point(t, 'pointerdown', 20);
  point(t, 'pointermove', 40);
  expect(shown()).toEqual([20, 80]);
  point(t, 'pointerup', 40);
  expect(shown()).toEqual([40, 80]);
  expect(commit.mock.calls).toEqual([[[40, 80]]]);
});

it('tells a finished change with its own value, also when the next one starts at once', async () => {
  const commit = vi.fn();
  function Parent() {
    const [value, set] = useState<RangeValue>([20, 80]);
    return <RangeSlider label="Window" value={value} onChange={set} onCommit={commit} />;
  }
  render(<Parent />);
  const start = ends()[0]!;
  // One act: the transition of the first change has no time to render
  act(() => {
    const send = (type: string, key: string) => start.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, cancelable: true }));
    const to = (value: string) => {
      flushSync(() => {
        start.value = value;
        start.dispatchEvent(new Event('input', { bubbles: true }));
      });
    };
    send('keydown', 'ArrowRight');
    to('21');
    send('keyup', 'ArrowRight');
    send('keydown', 'ArrowRight');
    to('22');
  });
  fireEvent.keyDown(start, { key: 'Escape' });
  fireEvent.keyUp(start, { key: 'ArrowRight' });
  expect(shown()).toEqual([21, 80]);
  expect(commit.mock.calls).toEqual([[[21, 80]]]);
});

it('stays where it is when it is hidden during a drag', () => {
  const commit = vi.fn();
  render(<RangeSlider label="Window" defaultValue={[20, 80]} onCommit={commit} />);
  const t = track();
  point(t, 'pointerdown', 20);
  point(t, 'pointermove', 40);
  const rail = document.querySelector<HTMLElement>('.ris-range-track')!;
  rail.getBoundingClientRect = () => DOMRect.fromRect({ width: 0 });
  point(t, 'pointermove', 60);
  point(t, 'pointerup', 60);
  expect(shown()).toEqual([40, 80]);
  expect(commit.mock.calls).toEqual([[[40, 80]]]);
});
