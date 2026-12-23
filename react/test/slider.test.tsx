import { Suspense, startTransition, useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { Slider } from '../src/components/Slider.js';
it('supports keyboard changes and exposes formatted values', async () => {
  const { container, rerender, unmount } = render(
    <Slider label="Volume" defaultValue={5} max={10} formatValue={(v) => `${v} units`} />,
  );
  await userEvent.tab();
  expect(document.activeElement).toBe(screen.getByRole('slider'));
  await userEvent.keyboard('{ArrowRight}');
  fireEvent.change(screen.getByRole('slider'), { target: { value: '6' } });
  expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toBe('6 units');
  expect((await axe(container)).violations).toEqual([]);
  rerender(<Slider label="Volume" value={NaN} disabled />);
  expect((screen.getByRole('slider') as HTMLInputElement).disabled).toBe(true);
  expect((screen.getByRole('slider') as HTMLInputElement).value).toBe('0');
  unmount();
});

it('displays the same stepped value that the form submits', () => {
  const { container } = render(
    <form>
      <Slider label="Volume" name="volume" step={10} defaultValue={55} />
    </form>,
  );
  expect(screen.getByText('60')).toBeTruthy();
  expect(new FormData(container.querySelector('form')!).get('volume')).toBe('60');
});

it('restores the default on form reset and calls onChange', async () => {
  const change = vi.fn();
  render(
    <form>
      <Slider label="Volume" defaultValue={5} onChange={change} />
      <button type="reset">Reset</button>
    </form>,
  );
  fireEvent.change(screen.getByRole('slider'), { target: { value: '9' } });
  await userEvent.click(screen.getByText('Reset'));
  await act(() => new Promise((r) => setTimeout(r)));
  expect((screen.getByRole('slider') as HTMLInputElement).value).toBe('5');
  expect(change).toHaveBeenLastCalledWith(5);
});

it('reports the normalized default on reset', async () => {
  const change = vi.fn();
  render(
    <form>
      <Slider label="Volume" defaultValue={55} step={10} onChange={change} />
      <button type="reset">Reset</button>
    </form>,
  );
  await userEvent.click(screen.getByText('Reset'));
  await act(() => new Promise((r) => setTimeout(r)));
  expect(change).toHaveBeenLastCalledWith(60);
});

it('calls onChange when the slider changes', () => {
  const change = vi.fn();
  render(<Slider label="Volume" defaultValue={5} onChange={change} />);
  fireEvent.change(screen.getByRole('slider'), { target: { value: '6' } });
  expect(change).toHaveBeenCalledWith(6);
});
it('formats fractional steps without floating point artifacts', () => {
  render(<Slider label="Fraction" min={0} max={1} step={0.1} value={0.3} />);
  expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toBe('0.3');
});
it('shows the last reachable step below max', () => {
  render(<Slider label="Steps" min={0} max={110} step={30} value={110} />);
  expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toBe('90');
});

it('does not reset when the form reset is canceled', async () => {
  const change = vi.fn();
  render(<form onReset={(e) => e.preventDefault()}><Slider label="Volume" defaultValue={5} onChange={change} /><button type="reset">Reset</button></form>);
  fireEvent.change(screen.getByRole('slider'), {target:{value:'9'}});
  change.mockClear();
  await userEvent.click(screen.getByText('Reset'));
  await act(() => new Promise((r) => setTimeout(r)));
  expect((screen.getByRole('slider') as HTMLInputElement).value).toBe('9');
  expect(change).not.toHaveBeenCalled();
});

it('reports each decimal change once and displays the submitted value', () => {
  const change = vi.fn();
  const { container } = render(<form><Slider name="v" label="Fraction" min={0} max={1} step={0.1} defaultValue={0.5} onChange={change} /></form>);
  const input = screen.getByRole('slider') as HTMLInputElement;
  fireEvent.change(input, {target:{value:'0.6'}});
  fireEvent.change(input, {target:{value:'0.7'}});
  expect(change.mock.calls).toEqual([[0.6], [0.7]]);
  expect(input.getAttribute('aria-valuetext')).toBe(new FormData(container.querySelector('form')!).get('v'));
});

/* Commit, cancel and details */
const drag = (el: Element, type: string, init: Partial<PointerEvent> = {}) => {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: init.button ?? 0 });
  Object.defineProperties(event, { pointerId: { value: init.pointerId ?? 1 } });
  fireEvent(el, event);
};
const later = () => act(() => new Promise((r) => setTimeout(r)));

it('commits once when the pointer is released anywhere', async () => {
  const change = vi.fn();
  const commit = vi.fn();
  render(<Slider label="Volume" defaultValue={5} onChange={change} onCommit={commit} />);
  const s = screen.getByRole('slider');
  drag(s, 'pointerdown');
  for (const value of ['6', '7', '8']) fireEvent.change(s, { target: { value } });
  drag(document.body, 'pointerup', { pointerId: 2 });
  await later();
  expect([change.mock.calls.length, commit.mock.calls.length]).toEqual([3, 0]);
  drag(document.body, 'pointerup');
  await later();
  expect(commit.mock.calls).toEqual([[8]]);
  drag(s, 'pointerdown');
  drag(s, 'pointerup');
  await later();
  expect(commit).toHaveBeenCalledTimes(1);
});

it.each(['Escape', 'pointercancel'])('goes back on %s and ignores the rest of the drag', async (how) => {
  const commit = vi.fn();
  const change = vi.fn();
  const outer = vi.fn();
  render(<div onKeyDown={outer}><Slider label="Volume" defaultValue={5} onChange={change} onCommit={commit} /></div>);
  const s = screen.getByRole('slider') as HTMLInputElement;
  drag(s, 'pointerdown');
  fireEvent.change(s, { target: { value: '9' } });
  // Safari leaves the focus on the page while it drags a slider
  if (how === 'Escape') fireEvent.keyDown(document.body, { key: 'Escape' });
  else drag(document.body, 'pointercancel');
  expect(s.value).toBe('5');
  fireEvent.change(s, { target: { value: '12' } });
  drag(document.body, 'pointerup');
  await later();
  expect(s.value).toBe('5');
  expect(change).toHaveBeenLastCalledWith(5);
  expect(commit).not.toHaveBeenCalled();
  expect(outer).not.toHaveBeenCalled();
  fireEvent.keyDown(s, { key: 'Escape' });
  expect(outer).toHaveBeenCalledTimes(1);
});

it('commits once for a held key, on blur too, and at once without keys', () => {
  const commit = vi.fn();
  const own = vi.fn();
  render(<Slider label="Volume" defaultValue={5} onCommit={commit} onKeyDown={own} onKeyUp={own} onBlur={own} onPointerDown={own} />);
  const s = screen.getByRole('slider');
  const hold = (value: string) => {
    fireEvent.keyDown(s, { key: 'ArrowRight' });
    fireEvent.change(s, { target: { value } });
  };
  hold('6');
  hold('7');
  fireEvent.keyUp(s, { key: 'ArrowRight' });
  hold('8');
  fireEvent.blur(s);
  fireEvent.change(s, { target: { value: '20' } });
  expect(commit.mock.calls).toEqual([[7], [8], [20]]);
  hold('21');
  fireEvent.keyDown(s, { key: 'Escape' });
  expect((s as HTMLInputElement).value).toBe('20');
  fireEvent.keyUp(s, { key: 'ArrowRight' });
  expect(commit).toHaveBeenCalledTimes(3);
  drag(s, 'pointerdown');
  expect(own).toHaveBeenCalledTimes(9);
});

it('writes the difference from the usual value and marks it', async () => {
  const { container, rerender } = render(
    <Slider label="Pulse" min={40} max={90} value={62} baseline={58} ticks={[40, 90, 200]} history={[60, null, 61]} formatValue={(v) => `${v} bpm`} />,
  );
  expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toBe('62 bpm (Δ +4 bpm)');
  expect([...container.querySelectorAll('.ris-slider-scale > span')].map((n) => n.textContent)).toEqual(['40 bpm', '90 bpm', '']);
  expect(container.querySelector('.ris-slider-history svg')).toBeTruthy();
  expect((await axe(container)).violations).toEqual([]);
  rerender(<Slider label="Pulse" max={1} step={0.1} value={0.1} baseline={0.3} />);
  expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toBe('0.1 (Δ -0.2)');
  rerender(<Slider label="Pulse" value={5} baseline={NaN} history={[]} ticks={0} />);
  expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toBe('5');
  expect(container.querySelector('.ris-slider-scale, .ris-slider-history')).toBeNull();
});

it('commits what a controlling parent accepted, and nothing when it refused', async () => {
  const commit = vi.fn();
  const { container, rerender } = render(<form><Slider name="v" label="Volume" value={20} onChange={() => {}} onCommit={commit} /></form>);
  const s = screen.getByRole('slider') as HTMLInputElement;
  fireEvent.change(s, { target: { value: '30' } });
  drag(s, 'pointerdown');
  fireEvent.change(s, { target: { value: '40' } });
  drag(document.body, 'pointerup');
  await later();
  expect(new FormData(container.querySelector('form')!).get('v')).toBe('20');
  expect(commit).not.toHaveBeenCalled();
  function Capped() {
    const [value, set] = useState(20);
    return <Slider label="Volume" value={value} onChange={(v) => set(Math.min(v, 25))} onCommit={commit} />;
  }
  rerender(<Capped />);
  fireEvent.change(screen.getByRole('slider'), { target: { value: '60' } });
  expect(commit.mock.calls).toEqual([[25]]);
});

it('cancels the drag when it is disabled in the middle', async () => {
  const commit = vi.fn();
  const { rerender } = render(<Slider label="Volume" defaultValue={5} onCommit={commit} />);
  const s = screen.getByRole('slider') as HTMLInputElement;
  drag(s, 'pointerdown');
  fireEvent.change(s, { target: { value: '9' } });
  rerender(<Slider label="Volume" defaultValue={5} onCommit={commit} disabled />);
  drag(document.body, 'pointerup');
  await later();
  expect(s.value).toBe('5');
  expect(commit).not.toHaveBeenCalled();
});

it('goes back inside limits that changed during the drag', () => {
  const change = vi.fn();
  const { rerender } = render(<Slider label="Volume" defaultValue={80} onChange={change} />);
  const s = screen.getByRole('slider') as HTMLInputElement;
  drag(s, 'pointerdown');
  fireEvent.change(s, { target: { value: '30' } });
  rerender(<Slider label="Volume" defaultValue={80} max={50} onChange={change} />);
  fireEvent.keyDown(s, { key: 'Escape' });
  expect([s.value, change.mock.lastCall]).toEqual(['50', [50]]);
});

it('keeps a controlled value without a default when the form is reset', async () => {
  const change = vi.fn();
  const { container } = render(<form><Slider name="v" label="Volume" value={20} onChange={change} /></form>);
  container.querySelector('form')!.reset();
  await later();
  expect(new FormData(container.querySelector('form')!).get('v')).toBe('20');
  expect(change).not.toHaveBeenCalled();
});

it('may be removed by onCommit or by onChange', async () => {
  const commit = vi.fn(() => view.unmount());
  const view = render(<Slider label="Volume" defaultValue={20} onCommit={commit} />);
  fireEvent.change(screen.getByRole('slider'), { target: { value: '30' } });
  expect(commit.mock.calls).toEqual([[30]]);
  const other = vi.fn();
  const second = render(<Slider label="Volume" value={20} onChange={() => second.unmount()} onCommit={other} />);
  fireEvent.change(screen.getByRole('slider'), { target: { value: '30' } });
  await later();
  expect(other).not.toHaveBeenCalled();
});

it.each([true, false])('knows the accepted value for an input sent from an effect (accepted: %s)', (accept) => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  const commit = vi.fn();
  function Parent() {
    const [value, set] = useState(20);
    useEffect(() => {
      const s = document.querySelector('input')!;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(s, '30');
      s.dispatchEvent(new Event('input', { bubbles: true }));
    }, []);
    return <Slider label="Volume" value={value} onChange={(v) => accept && set(v)} onCommit={commit} />;
  }
  render(<Parent />);
  expect(commit.mock.calls).toEqual(accept ? [[30]] : []);
  expect(error).not.toHaveBeenCalled();
  error.mockRestore();
});

it('tells a finished change with its own value when the next one starts at once', async () => {
  const commit = vi.fn();
  function Parent() {
    const [value, set] = useState(20);
    return <Slider label="Volume" value={value} onChange={set} onCommit={commit} />;
  }
  render(<Parent />);
  const s = screen.getByRole('slider') as HTMLInputElement;
  act(() => {
    const key = (type: string) => s.dispatchEvent(new KeyboardEvent(type, { key: 'ArrowRight', bubbles: true }));
    const to = (value: string) =>
      flushSync(() => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(s, value);
        s.dispatchEvent(new Event('input', { bubbles: true }));
      });
    key('keydown');
    to('21');
    key('keyup');
    key('keydown');
    to('22');
  });
  fireEvent.keyDown(s, { key: 'Escape' });
  fireEvent.keyUp(s, { key: 'ArrowRight' });
  await later();
  expect(s.value).toBe('21');
  expect(commit.mock.calls).toEqual([[21]]);
});

it('does not wait for a page that is loading in a transition', async () => {
  const commit = vi.fn();
  const never = new Promise<void>(() => {});
  const Page = () => {
    throw never;
  };
  let load = () => {};
  function App() {
    const [value, set] = useState(20);
    const [page, open] = useState(false);
    load = () => startTransition(() => open(true));
    return (
      <Suspense fallback="…">
        <Slider label="Volume" value={value} onChange={set} onCommit={commit} />
        {page && <Page />}
      </Suspense>
    );
  }
  render(<App />);
  act(() => load());
  fireEvent.change(screen.getByRole('slider'), { target: { value: '30' } });
  await act(() => new Promise((r) => setTimeout(r, 260)));
  expect(commit.mock.calls).toEqual([[30]]);
});
