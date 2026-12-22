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
