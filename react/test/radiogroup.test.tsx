import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { RadioGroup } from '../src/components/RadioGroup.js';
it('supports keyboard selection and descriptions', async () => {
  const { container, rerender, unmount } = render(
    <RadioGroup
      legend="Choice"
      options={[
        { value: 'a', label: 'Alpha', description: 'First' },
        { value: 'b', label: 'Beta', disabled: true },
      ]}
      helperText="Help"
    />,
  );
  await userEvent.tab();
  await userEvent.keyboard(' ');
  expect((screen.getByRole('radio', { name: 'Alpha First' }) as HTMLInputElement).checked).toBe(true);
  expect((screen.getByRole('radio', { name: 'Beta' }) as HTMLInputElement).disabled).toBe(true);
  expect((await axe(container)).violations).toEqual([]);
  rerender(<RadioGroup legend="Choice" options={[]} value="missing" error="Invalid" />);
  expect(screen.getByRole('alert').textContent).toBe('Invalid');
  unmount();
});

it('exposes a labelled radiogroup without an invalid group state', () => {
  render(<RadioGroup legend="Choice" options={[]} error="Invalid" className="extra" />);
  const group = screen.getByRole('radiogroup', { name: 'Choice' });
  expect(group.className).toBe('ris-fieldset extra');
  expect(group.hasAttribute('aria-invalid')).toBe(false);
});

it('preserves descriptions and does not submit an unnamed group', () => {
  const { container } = render(
    <form>
      <RadioGroup
        legend="Choice"
        aria-describedby="outside"
        helperText="Help"
        defaultValue="a"
        options={[{ value: 'a', label: 'Alpha' }]}
      />
    </form>,
  );
  expect(screen.getByRole('radiogroup').getAttribute('aria-describedby')).toContain('outside');
  const form = container.querySelector('form')!;
  const data = new FormData(form);
  const event = new Event('formdata');
  Object.defineProperty(event, 'formData', { value: data });
  form.dispatchEvent(event);
  expect([...data.keys()]).toEqual([]);
});

it('restores the default on form reset and calls onChange', async () => {
  const change = vi.fn();
  render(
    <form>
      <RadioGroup
        legend="Choice"
        name="choice"
        defaultValue="a"
        onChange={change}
        options={[
          { value: 'a', label: 'Alpha' },
          { value: 'b', label: 'Beta' },
        ]}
      />
      <button type="reset">Reset</button>
    </form>,
  );
  await userEvent.click(screen.getByLabelText('Beta'));
  await userEvent.click(screen.getByText('Reset'));
  await act(() => new Promise((r) => setTimeout(r)));
  expect((screen.getByLabelText('Alpha') as HTMLInputElement).checked).toBe(true);
  expect(change).toHaveBeenLastCalledWith('a');
});

it('navigates an unnamed group with arrow keys', async () => {
  const change = vi.fn();
  render(
    <RadioGroup
      legend="Choice"
      defaultValue="a"
      onChange={change}
      options={[
        { value: 'a', label: 'Alpha' },
        { value: 'b', label: 'Beta' },
      ]}
    />,
  );
  screen.getByLabelText('Alpha').focus();
  await userEvent.keyboard('{ArrowRight}');
  expect(document.activeElement).toBe(screen.getByLabelText('Beta'));
  expect(change).toHaveBeenLastCalledWith('b');
});
it('groups unnamed required radios natively', () => {
  const { container } = render(<form><RadioGroup legend="Pick" required options={[{value:'a',label:'A'},{value:'b',label:'B'}]} /></form>);
  const inputs = container.querySelectorAll('input');
  expect(inputs[0]!.name).toBeTruthy();
  expect(inputs[0]!.name).toBe(inputs[1]!.name);
  expect(container.querySelector('form')!.checkValidity()).toBe(false);
});

it('keeps a controlled selection after native reset without a default', async () => {
  render(<form><RadioGroup legend="Choice" value="b" options={[{value:'a',label:'Alpha'}, {value:'b',label:'Beta'}]} /><button type="reset">Reset</button></form>);
  await userEvent.click(screen.getByText('Reset'));
  await act(() => new Promise((r) => setTimeout(r)));
  expect((screen.getByLabelText('Beta') as HTMLInputElement).checked).toBe(true);
});

it('does not reset selection when reset is canceled', async () => {
  const change = vi.fn();
  render(<form onReset={(e) => e.preventDefault()}><RadioGroup legend="Choice" defaultValue="a" onChange={change} options={[{value:'a',label:'Alpha'}, {value:'b',label:'Beta'}]} /><button type="reset">Reset</button></form>);
  await userEvent.click(screen.getByLabelText('Beta'));
  change.mockClear();
  await userEvent.click(screen.getByText('Reset'));
  await act(() => new Promise((r) => setTimeout(r)));
  expect((screen.getByLabelText('Beta') as HTMLInputElement).checked).toBe(true);
  expect(change).not.toHaveBeenCalled();
});
