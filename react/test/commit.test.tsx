import { Suspense, startTransition, useState, type ReactNode } from 'react';
import { act, fireEvent, render } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { RangeSlider, Slider, type RangeValue } from '../src/index.js';

/** Longer than the wait of `useCommit`. */
const LONG = 300;
/** Outside `act`, which would hold back what React does by itself while the time passes. */
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
/** React 19 leaves a fallback on screen for at least 300 ms. */
const REVEAL = 400;

beforeAll(() => void ((globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false));

/** Something that suspends until it is opened. */
function gate() {
  let ready = false;
  let resolve = () => {};
  const opened = new Promise<void>((r) => (resolve = r));
  return {
    Part: () => {
      if (!ready) throw opened;
      return null;
    },
    open: () => {
      ready = true;
      resolve();
      return wait(REVEAL);
    },
  };
}

type Answer = (next: number, set: (value: number) => void) => void;
const accept: Answer = (next, set) => set(next);
const adjust: Answer = (next, set) => set(next - 2);
const refuse: Answer = () => {};
const inTransition: Answer = (next, set) => startTransition(() => set(next));

describe.each(['Slider', 'RangeSlider'])('%s, when the page is loading', (kind) => {
  /**
   * `after`, `ahead`: the part that loads, after or ahead of the control, is opened together with the answer.
   * `around`: the same, but it contains the control. `before`: opened in a transition already waiting.
   */
  function setup(answer: Answer, loading: 'after' | 'ahead' | 'around' | 'before') {
    const told: number[] = [];
    const { Part, open } = gate();
    const Around = ({ waits, children }: { waits: boolean; children: ReactNode }) => {
      if (waits) Part();
      return children;
    };
    const page = { set: (_: number) => {}, load: () => {}, answer, loads: (_next: number) => loading !== 'before' };
    function App() {
      const [value, set] = useState(20);
      const [loads, load] = useState(false);
      page.set = set;
      page.load = () => load(true);
      const change = (next: number) => {
        page.answer(next, set);
        if (page.loads(next)) load(true);
      };
      const control =
        kind === 'Slider' ? (
          <Slider label="Level" value={value} onChange={change} onCommit={(v) => told.push(v)} />
        ) : (
          <RangeSlider label="Level" value={[value, 90]} onChange={(v: RangeValue) => change(v[0])} onCommit={(v) => told.push(v[0])} />
        );
      return (
        <Suspense fallback="…">
          {loads && loading === 'ahead' && <Part />}
          <Around waits={loads && loading === 'around'}>{control}</Around>
          {loads && (loading === 'after' || loading === 'before') && <Part />}
        </Suspense>
      );
    }
    const { container, unmount } = render(<App />);
    if (loading === 'before') act(() => startTransition(page.load));
    const input = () => container.querySelector('input')!;
    return {
      told,
      open,
      page,
      unmount,
      ask: (value: number) => fireEvent[kind === 'Slider' ? 'change' : 'input'](input(), { target: { value: String(value) } }),
      down: (key: string) => fireEvent.keyDown(input(), { key }),
      up: (key: string) => fireEvent.keyUp(input(), { key }),
      captured: () => !!container.querySelector('[data-captures-escape]'),
      shown: () => Number(input().value),
    };
  }

  describe.each(['after', 'ahead of'] as const)('with the part that loads %s the control', (place) => {
    it.each([
      ['accepted', accept, undefined, 30, [30]],
      ['adjusted', adjust, undefined, 28, [28]],
      ['refused', refuse, undefined, 20, []],
      ['refused, then a value from elsewhere', refuse, 25, 25, []],
    ] as const)('tells a change shown late: %s', async (_, answer, elsewhere, value, told) => {
      const s = setup(answer, place === 'after' ? 'after' : 'ahead');
      s.ask(30);
      await wait(LONG);
      expect(s.told).toEqual([]);
      if (elsewhere) act(() => s.page.set(elsewhere));
      await s.open();
      expect(s.shown()).toBe(value);
      expect(s.told).toEqual(told);
    });
  });

  it.each([
    ['accepted', accept, undefined, 30, [30]],
    ['refused', refuse, undefined, 20, []],
    ['refused, then a value from elsewhere', refuse, 25, 25, []],
  ] as const)('tells only what was asked when all around it is loading: %s', async (_, answer, elsewhere, value, told) => {
    const s = setup(answer, 'around');
    s.ask(30);
    await wait(LONG);
    if (elsewhere) act(() => s.page.set(elsewhere));
    await s.open();
    expect(s.shown()).toBe(value);
    expect(s.told).toEqual(told);
  });

  it.each([
    ['accepted', accept, undefined, 30, [30]],
    ['adjusted', adjust, undefined, 28, [28]],
    ['refused, then a value from elsewhere', refuse, 25, 25, []],
    ['accepted in a transition', inTransition, undefined, 30, [30]],
  ] as const)('does not wait for another transition: %s', async (_, answer, elsewhere, value, told) => {
    const s = setup(answer, 'before');
    s.ask(30);
    await wait(LONG);
    // React 18 holds both transitions back, React 19 can show the second at once: told when it is seen
    expect(s.told).toEqual(s.shown() === 20 ? [] : told);
    if (elsewhere) act(() => s.page.set(elsewhere));
    await s.open();
    expect(s.shown()).toBe(value);
    expect(s.told).toEqual(told);
  });

  it.each([
    ['accepted', accept, 30, [30]],
    ['adjusted', adjust, 28, [28]],
    ['refused', refuse, 20, []],
  ] as const)('ends a gesture that hid the control: %s', async (_, answer, value, told) => {
    const s = setup(answer, 'ahead');
    s.down('ArrowRight');
    s.ask(30);
    await wait(20);
    s.up('ArrowRight');
    await wait(LONG);
    expect(s.captured()).toBe(false);
    await s.open();
    expect(s.shown()).toBe(value);
    expect(s.told).toEqual(told);
  });

  it('tells the last value, not one in between, while React holds the loading view back', async () => {
    // React waits before it shows a second fallback soon after another one
    const other = gate();
    render(<Suspense fallback="…"><other.Part /></Suspense>);
    const s = setup(accept, 'ahead');
    s.page.loads = (next) => next > 40;
    s.down('End');
    s.ask(30);
    s.ask(60);
    s.up('End');
    await wait(LONG);
    expect(s.told).toEqual([]);
    await s.open();
    expect(s.shown()).toBe(60);
    expect(s.told).toEqual([60]);
  });

  it('does not take a value that comes with another transition for an answer', async () => {
    const s = setup(refuse, 'before');
    act(() => startTransition(() => s.page.set(25)));
    s.ask(30);
    await wait(LONG);
    await s.open();
    expect(s.shown()).toBe(25);
    expect(s.told).toEqual([]);
  });

  it('has nothing to tell about a key that asked for nothing', async () => {
    const s = setup(accept, 'before');
    s.ask(30);
    await wait(LONG);
    act(() => s.page.set(0));
    s.down('Home');
    s.up('Home');
    await wait(LONG);
    act(() => s.page.set(30));
    await s.open();
    expect(s.told).toEqual([30]);
  });

  it('keeps waiting for a change when a key asks for nothing', async () => {
    const s = setup(inTransition, 'before');
    act(() => s.page.set(0));
    s.ask(30);
    await wait(LONG);
    if (s.shown() === 0) {
      s.down('Home');
      s.up('Home');
    }
    await s.open();
    expect(s.shown()).toBe(30);
    expect(s.told).toEqual([30]);
  });

  it('forgets a control that is removed while waiting', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const s = setup(inTransition, 'before');
    s.ask(30);
    const told = s.told.length; // React 19 may have shown it already
    s.unmount();
    await wait(LONG);
    expect(s.told.length).toBe(told);
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });
});
