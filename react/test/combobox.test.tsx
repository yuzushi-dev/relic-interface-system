import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { Combobox } from '../src/components/Combobox.js';

const options = [
  { value: 'a', label: 'Alpha' },
  { value: 'b', label: 'Beta', disabled: true },
  { value: 'c', label: 'Gamma' },
];

it('filters and selects by keyboard, with accessible markup', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  render(<Combobox label="Choice" options={options} onChange={change} />);
  await user.click(screen.getByRole('combobox'));
  expect((await axe(document.body, { rules: { region: { enabled: false } } })).violations).toEqual([]);
  await user.type(screen.getByRole('combobox'), 'Gam');
  await user.keyboard('{Enter}');
  expect(change).toHaveBeenCalledWith('c');
  expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe('Gamma');
});

it('handles empty, disabled, invalid selection and unmount while open', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  const { rerender, unmount } = render(
    <Combobox label="Choice" options={[]} defaultValue="missing" onChange={change} />,
  );
  await user.click(screen.getByRole('combobox'));
  expect(screen.getByRole('status').textContent).toBe('No results');
  rerender(<Combobox label="Choice" options={[options[1]!]} onChange={change} />);
  await user.keyboard('{Enter}');
  expect(change).not.toHaveBeenCalled();
  unmount();
});

it('returns focus to the input on Escape', async () => {
  const user = userEvent.setup();
  render(<Combobox label="Choice" options={options} />);
  const input = screen.getByRole('combobox');
  await user.click(input);
  await user.keyboard('{Escape}');
  expect(document.activeElement).toBe(input);
  expect(input.getAttribute('aria-expanded')).toBe('false');
});

it('restores uncommitted text on blur and clears an emptied choice', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  render(<Combobox label="Choice" options={options} defaultValue="a" clearable onChange={change} />);
  const input = screen.getByRole('combobox') as HTMLInputElement;
  await user.click(input);
  await user.clear(input);
  await user.type(input, 'Gam');
  await user.tab();
  expect(input.value).toBe('Alpha');
  await user.click(input);
  await user.clear(input);
  await user.tab();
  expect(change).toHaveBeenCalledWith('');
});

it('opens on arrow but not focus, skips disabled and ignores IME', async () => {
  const change = vi.fn();
  render(<Combobox label="Choice" options={[options[1]!, options[2]!]} onChange={change} />);
  const input = screen.getByRole('combobox');
  input.focus();
  expect(input.getAttribute('aria-controls')).toBeNull();
  await userEvent.keyboard('{ArrowDown}');
  expect(document.getElementById(input.getAttribute('aria-activedescendant')!)?.textContent).toBe('Gamma');
  fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
  expect(change).not.toHaveBeenCalled();
  await userEvent.keyboard('{Enter}');
  expect(change).toHaveBeenCalledWith('c');
});

it('filters accents and suppresses choices while loading or disabled', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  const { rerender, unmount } = render(
    <Combobox label="Choice" options={[{ value: 'c', label: 'Café' }]} onChange={change} />,
  );
  const input = screen.getByRole('combobox');
  await user.click(input);
  await user.type(input, 'cafe');
  expect(screen.getByRole('option').textContent).toBe('Café');
  rerender(<Combobox label="Choice" options={[{ value: 'c', label: 'Café' }]} loading onChange={change} />);
  expect(screen.queryAllByRole('option')).toHaveLength(0);
  await user.keyboard('{Enter}');
  expect(change).not.toHaveBeenCalled();
  unmount();
});

it('submits an empty value for an unknown controlled selection', () => {
  render(
    <form data-testid="form">
      <Combobox label="Choice" name="choice" value="missing" options={options} />
    </form>,
  );
  expect(new FormData(screen.getByTestId('form') as HTMLFormElement).get('choice')).toBe('');
});

it('prevents submission of unmatched required text', async () => {
  const user = userEvent.setup();
  render(
    <form>
      <Combobox label="Choice" options={options} required />
    </form>,
  );
  const input = screen.getByRole('combobox') as HTMLInputElement;
  await user.type(input, 'unknown');
  expect(input.checkValidity()).toBe(false);
});

it('does not open a read-only combobox', async () => {
  render(<Combobox label="Choice" options={options} readOnly defaultValue="a" clearable />);
  await userEvent.click(screen.getByRole('combobox'));
  expect(screen.queryByRole('listbox')).toBeNull();
});

it('clears empty text on Enter and returns focus after clearing', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  render(<Combobox label="Choice" options={options} defaultValue="a" clearable onChange={change} />);
  const input = screen.getByRole('combobox') as HTMLInputElement;
  await user.click(input);
  await user.clear(input);
  await user.keyboard('{Enter}');
  expect(change).toHaveBeenLastCalledWith('');
});

it('focuses the input after the clear button is activated', async () => {
  const user = userEvent.setup();
  render(<Combobox label="Choice" options={options} defaultValue="a" clearable />);
  const button = screen.getByRole('button', { name: 'Clear selection' });
  button.focus();
  await user.keyboard('{Enter}');
  expect(document.activeElement).toBe(screen.getByRole('combobox'));
});

it('resets an uncontrolled selection and notifies the form', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  render(
    <form>
      <Combobox label="Choice" options={options} defaultValue="a" onChange={change} />
      <button type="reset">Reset</button>
    </form>,
  );
  const input = screen.getByRole('combobox') as HTMLInputElement;
  await user.clear(input);
  await user.type(input, 'Gam{Enter}');
  await user.click(screen.getByText('Reset'));
  await act(() => new Promise((r) => setTimeout(r)));
  expect(input.value).toBe('Alpha');
  expect(change).toHaveBeenLastCalledWith('a');
});

it('ignores Enter with IME keyCode 229', async () => {
  const change = vi.fn();
  render(<Combobox label="Choice" options={options} onChange={change} />);
  const input = screen.getByRole('combobox');
  await userEvent.click(input);
  fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 });
  expect(change).not.toHaveBeenCalled();
});

it('keeps filtered active option on click', async () => {
  const user = userEvent.setup();
  render(<Combobox label="Choice" options={options} defaultValue="c" />);
  const input = screen.getByRole('combobox');
  await user.clear(input);
  await user.type(input, 'Gam');
  await user.click(input);
  expect(document.getElementById(input.getAttribute('aria-activedescendant')!)?.textContent).toBe('Gamma');
});

it('keeps the arrow-key highlight when the open field is clicked again', async () => {
  const user = userEvent.setup();
  render(<Combobox label="Choice" options={[1, 2, 3].map((n) => ({ value: `v${n}`, label: `Item ${n}` }))} />);
  const input = screen.getByRole('combobox');
  await user.click(input);
  await user.type(input, 'item', { skipClick: true });
  await user.keyboard('{ArrowDown}{ArrowDown}');
  const active = input.getAttribute('aria-activedescendant');
  expect(active).toMatch(/-2$/);
  await user.click(input);
  expect(input.getAttribute('aria-activedescendant')).toBe(active);
});

it('keeps search on status click and associates hidden input to external form', async () => {
  const user = userEvent.setup();
  render(
    <>
      <form id="external" data-testid="external" />
      <Combobox label="Choice" name="choice" form="external" options={options} defaultValue="a" />
    </>,
  );
  const input = screen.getByRole('combobox') as HTMLInputElement;
  await user.clear(input);
  await user.type(input, 'zzz');
  await user.click(screen.getByRole('status'));
  expect(input.value).toBe('zzz');
  expect(new FormData(screen.getByTestId('external') as HTMLFormElement).get('choice')).toBe('a');
});

it('does not select the first option on Enter without text or arrows', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  render(<Combobox label="Choice" options={options} onChange={change} />);
  await user.click(screen.getByRole('combobox'));
  await user.keyboard('{Enter}');
  expect(change).not.toHaveBeenCalled();
});

it('preserves the caller description', () => {
  render(
    <>
      <span id="hint">Hint</span>
      <Combobox label="Choice" options={options} aria-describedby="hint" />
    </>,
  );
  expect(screen.getByRole('combobox').getAttribute('aria-describedby')).toContain('hint');
});
it('rejects unmatched text even when optional', async () => {
  const user = userEvent.setup();
  render(<Combobox label="Optional" options={options} defaultValue="a" />);
  const input = screen.getByRole('combobox') as HTMLInputElement;
  await user.clear(input);
  await user.type(input, 'zz');
  expect(input.validity.valid).toBe(false);
});
it('describes the input with helper and error text', () => {
  const { rerender } = render(<Combobox label="Choice" options={options} helperText="Help" aria-describedby="external" />);
  const input = screen.getByRole('combobox');
  expect(input.getAttribute('aria-describedby')).toContain(screen.getByText('Help').id);
  rerender(<Combobox label="Choice" options={options} error="Error" aria-describedby="external" />);
  expect(input.getAttribute('aria-describedby')).toContain(screen.getByText('Error').id);
  expect(input.getAttribute('aria-describedby')).toContain('external');
});
it('does not select an option after keyboard selection and clear', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  render(<Combobox label="Choice" options={options} clearable onChange={change} />);
  const input = screen.getByRole('combobox');
  await user.click(input);
  await user.keyboard('{ArrowDown}{Enter}');
  await user.click(screen.getByRole('button', {name:'Clear selection'}));
  change.mockClear();
  await user.click(input);
  await user.keyboard('{Enter}');
  expect(change).not.toHaveBeenCalled();
});
it('keeps selection when form reset is canceled', async () => {
  const user = userEvent.setup();
  render(<form onReset={(e) => e.preventDefault()}><Combobox label="Choice" options={options} defaultValue="a" clearable /><button type="reset">Reset</button></form>);
  await user.click(screen.getByRole('button', {name:'Clear selection'}));
  await user.click(screen.getByRole('button', {name:'Reset'}));
  await act(() => new Promise((r) => setTimeout(r)));
  expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe('');
});
