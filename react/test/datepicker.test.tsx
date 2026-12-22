import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import userEvent from '@testing-library/user-event';
import { axe } from 'vitest-axe';
import { DatePicker } from '../src/components/DatePicker.js';

describe('DatePicker', () => {
  it('navigates the calendar with the keyboard and selects a date', async () => {
    const user = userEvent.setup();
    render(<DatePicker label="Date" defaultValue="2026-02-10" />);
    await user.click(screen.getByRole('button', { name: 'Choose date' }));
    await user.keyboard('{ArrowRight}{Enter}');
    expect((screen.getByLabelText('Date') as HTMLInputElement).value).toBe('2026-02-11');
  });
  it('rejects invalid dates and unavailable dates', async () => {
    const user = userEvent.setup();
    render(<DatePicker label="Date" min="2026-03-01" />);
    const input = screen.getByLabelText('Date');
    await user.type(input, '2026-02-30');
    expect(input.getAttribute('aria-invalid')).toBeNull();
    await user.tab();
    expect(input.getAttribute('aria-invalid')).toBe('true');
    await user.clear(input);
    await user.type(input, '2026-02-28');
    expect(input.getAttribute('aria-invalid')).toBe('true');
  });
  it('supports empty input and unmounting an open calendar', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<DatePicker label="Date" />);
    await user.click(screen.getByRole('button', { name: 'Choose date' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    unmount();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('has no accessibility violations with the calendar open', async () => {
    const user = userEvent.setup();
    render(
      <main>
        <DatePicker label="Date" defaultValue="2026-02-10" />
      </main>,
    );
    await user.click(screen.getByRole('button', { name: 'Choose date' }));
    await user.click(screen.getByRole('button', { name: 'Next month' }));
    expect(screen.getByRole('grid', { name: 'March 2026' })).toBeTruthy();
    expect((await axe(document.body)).violations).toEqual([]);
  });
  it('uses the specified classes, accessible weekdays and date states', async () => {
    const user = userEvent.setup();
    const { container } = render(<DatePicker label="Date" defaultValue="2026-02-10" />);
    expect(container.querySelector('.ris-datepicker > .ris-input')).toBeTruthy();
    expect(container.querySelector('.ris-datepicker .ris-label')).toBeNull();
    const toggle = screen.getByRole('button', { name: 'Choose date' });
    expect(toggle.className).toBe('ris-btn ris-btn--icon ris-datepicker-toggle');
    expect(
      toggle.querySelector('svg.ris-icon[viewBox="0 0 24 24"][stroke="currentColor"][aria-hidden="true"]'),
    ).toBeTruthy();
    await user.click(toggle);
    const dialog = screen.getByRole('dialog');
    expect(dialog.className).toBe('ris-calendar');
    expect(dialog.querySelector('.ris-calendar-head .ris-calendar-title')).toBeTruthy();
    expect(dialog.querySelector('.ris-calendar-grid .ris-calendar-row')).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Sunday' }).className).toBe('ris-calendar-weekday');
    expect(dialog.querySelector('.ris-calendar-day[data-selected="true"]')?.textContent).toBe('10');
    expect(dialog.querySelector('.ris-calendar-day[data-outside="true"]')).toBeTruthy();
  });
  it('keeps focus on month controls and traps Tab in the portal', async () => {
    const user = userEvent.setup();
    render(<DatePicker label="Date" defaultValue="2026-02-10" />);
    const toggle = screen.getByRole('button', { name: 'Choose date' });
    await user.click(toggle);
    const next = screen.getByRole('button', { name: 'Next month' });
    await user.click(next);
    expect(document.activeElement).toBe(next);
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Tuesday, March 10, 2026' }));
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Previous month' }));
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Tuesday, March 10, 2026' }));
    expect(screen.getByRole('dialog').getAttribute('aria-modal')).toBe('true');
    await user.keyboard('{Escape}');
    expect(document.activeElement).toBe(toggle);
    await user.click(toggle);
    await user.keyboard('{Enter}');
    expect(document.activeElement).toBe(toggle);
  });
  it('shows format errors on blur and updates them while editing, preserving external descriptions', async () => {
    const user = userEvent.setup();
    render(
      <>
        <span id="external">External help</span>
        <DatePicker label="Date" aria-describedby="external" />
      </>,
    );
    const input = screen.getByLabelText('Date');
    await user.type(input, 'bad');
    expect(screen.queryByRole('alert')).toBeNull();
    await user.tab();
    expect(screen.getByRole('alert').textContent).toBe('Enter a valid date as YYYY-MM-DD.');
    expect(input.getAttribute('aria-describedby')).toContain('external');
    await user.clear(input);
    expect(screen.queryByRole('alert')).toBeNull();
    await user.type(input, 'x');
    expect(screen.getByRole('alert')).toBeTruthy();
  });
  it('uses local calendar fields for today and does not read the clock during server render', async () => {
    const clock = vi.spyOn(Date.prototype, 'getFullYear').mockReturnValue(2026);
    const month = vi.spyOn(Date.prototype, 'getMonth').mockReturnValue(1);
    const date = vi.spyOn(Date.prototype, 'getDate').mockReturnValue(10);
    try {
      renderToString(<DatePicker label="Date" />);
      expect(clock).not.toHaveBeenCalled();
      render(<DatePicker label="Date" />);
      await userEvent.click(screen.getByRole('button', { name: 'Choose date' }));
      expect(
        screen.getByRole('button', { name: 'Tuesday, February 10, 2026' }).getAttribute('aria-current'),
      ).toBe('date');
    } finally {
      clock.mockRestore();
      month.mockRestore();
      date.mockRestore();
    }
  });
  it('ignores malformed limits and rejects all dates for inverted limits', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <DatePicker label="Date" defaultValue="2026-02-10" min="wrong" max="wrong" />,
    );
    await user.click(screen.getByRole('button', { name: 'Choose date' }));
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('dialog')).toBeNull();
    rerender(<DatePicker label="Date" defaultValue="2026-02-10" min="2026-03-01" max="2026-01-01" />);
    await user.click(screen.getByRole('button', { name: 'Choose date' }));
    expect(
      screen.getByRole('button', { name: 'Tuesday, February 10, 2026' }).getAttribute('aria-disabled'),
    ).toBe('true');
    await user.keyboard('{Enter}');
    expect(screen.getByRole('dialog')).toBeTruthy();
  });
  it('falls back to English for an invalid locale', async () => {
    render(<DatePicker label="Date" defaultValue="2026-02-10" locale="invalid_locale" />);
    await userEvent.click(screen.getByRole('button', { name: 'Choose date' }));
    expect(screen.getByRole('grid', { name: 'February 2026' })).toBeTruthy();
  });
  it.each([
    ['0001-01-01', 'Previous month', 'January 1'],
    ['9999-12-31', 'Next month', 'December 31'],
  ])('blocks navigation beyond the supported year for %s', async (value, label, date) => {
    const user = userEvent.setup();
    render(<DatePicker label="Date" defaultValue={value} />);
    await user.click(screen.getByRole('button', { name: 'Choose date' }));
    expect((screen.getByRole('button', { name: label }) as HTMLButtonElement).disabled).toBe(true);
    await user.keyboard(value.startsWith('0001') ? '{ArrowLeft}{PageUp}' : '{ArrowRight}{PageDown}');
    expect(document.activeElement?.getAttribute('aria-label')).toContain(date);
  });
  it.each([
    [-1, 'Saturday'],
    [8, 'Monday'],
  ])('normalizes weekStartsOn %s for headers and Home/End', async (start, name) => {
    const user = userEvent.setup();
    render(<DatePicker label="Date" defaultValue="2026-02-10" weekStartsOn={start} />);
    await user.click(screen.getByRole('button', { name: 'Choose date' }));
    expect(screen.getAllByRole('columnheader')[0]?.getAttribute('aria-label')).toBe(name);
    await user.keyboard('{Home}');
    expect(document.activeElement?.getAttribute('aria-label')).toContain(name);
    await user.keyboard('{End}');
    const headers = screen.getAllByRole('columnheader');
    expect(document.activeElement?.getAttribute('aria-label')).toContain(
      headers[6]?.getAttribute('aria-label'),
    );
  });
  it('disables the input and trigger and prevents unavailable selection', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<DatePicker label="Date" disabled />);
    expect((screen.getByLabelText('Date') as HTMLInputElement).disabled).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Choose date' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    rerender(<DatePicker label="Date" defaultValue="2026-02-10" isDateDisabled={() => true} />);
    await user.click(screen.getByRole('button', { name: 'Choose date' }));
    await user.keyboard('{Enter}');
    expect(within(screen.getByRole('dialog')).getByRole('grid')).toBeTruthy();
  });
});

it('prevents submission of invalid dates', async () => {
  const user = userEvent.setup();
  render(
    <form>
      <DatePicker label="Date" invalidText="Bad date" />
    </form>,
  );
  const input = screen.getByLabelText('Date') as HTMLInputElement;
  await user.type(input, '2026-02-30');
  expect(input.checkValidity()).toBe(false);
  expect(input.validationMessage).toBe('Bad date');
});

it('does not open a read-only calendar', async () => {
  const user = userEvent.setup();
  render(<DatePicker label="Date" defaultValue="2026-02-10" readOnly />);
  await user.click(screen.getByRole('button', { name: 'Choose date' }));
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('opens on the nearest bound when today is outside the range', async () => {
  const user = userEvent.setup();
  render(<DatePicker label="Date" max="2010-12-31" />);
  await user.click(screen.getByRole('button', { name: 'Choose date' }));
  expect(screen.getByRole('grid', { name: 'December 2010' })).toBeTruthy();
});

it('describes the format, distinguishes range errors, and marks the selected day', async () => {
  const user = userEvent.setup();
  render(<DatePicker label="Date" defaultValue="2026-02-10" min="2026-01-01" />);
  const input = screen.getByLabelText('Date') as HTMLInputElement;
  expect(input.placeholder).toBe('YYYY-MM-DD');
  await user.click(screen.getByRole('button', { name: 'Choose date' }));
  expect(
    screen.getByRole('button', { name: 'Tuesday, February 10, 2026' }).getAttribute('aria-pressed'),
  ).toBe('true');
  await user.click(screen.getByRole('button', { name: 'Choose date' }));
  await user.clear(input);
  await user.type(input, '2025-01-01');
  expect(input.validationMessage).toBe('Date is outside the allowed range.');
});

it('restores the default on form reset and notifies the owner', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(
    <form>
      <DatePicker label="Date" defaultValue="2026-02-10" onChange={onChange} />
      <button type="reset">Reset</button>
    </form>,
  );
  const input = screen.getByLabelText('Date') as HTMLInputElement;
  await user.clear(input);
  await user.click(screen.getByRole('button', { name: 'Reset' }));
  await act(() => new Promise((r) => setTimeout(r)));
  expect(input.value).toBe('2026-02-10');
  expect(onChange).toHaveBeenLastCalledWith('2026-02-10');
});

it('does not reset the date when reset is canceled', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  render(<form onReset={(e) => e.preventDefault()}><DatePicker label="Date" defaultValue="2026-01-01" onChange={change} /><button type="reset">Reset</button></form>);
  const input = screen.getByLabelText('Date') as HTMLInputElement;
  await user.clear(input);
  await user.type(input, '2026-02-02');
  change.mockClear();
  await user.click(screen.getByText('Reset'));
  await act(() => new Promise((r) => setTimeout(r)));
  expect(input.value).toBe('2026-02-02');
  expect(change).not.toHaveBeenCalled();
});
