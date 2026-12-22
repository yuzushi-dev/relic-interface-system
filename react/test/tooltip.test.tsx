import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { Tooltip } from '../src/components/Tooltip.js';
import { Popover } from '../src/components/Popover.js';
import { Menu } from '../src/components/Menu.js';

it('describes the focused trigger and dismisses on Escape', async () => {
  const { container, unmount } = render(
    <Tooltip content="Extra" delay={0}>
      <button>Trigger</button>
    </Tooltip>,
  );
  await userEvent.tab();
  const tooltip = await screen.findByRole('tooltip');
  expect(screen.getByRole('button').getAttribute('aria-describedby')).toBe(tooltip.id);
  expect((await axe(container)).violations).toEqual([]);
  await userEvent.keyboard('{Escape}');
  expect(screen.queryByRole('tooltip')).toBeNull();
  unmount();
});
it('does not open for empty content', async () => {
  const user = userEvent.setup();
  render(
    <Tooltip content="" delay={0}>
      <button>Trigger</button>
    </Tooltip>,
  );
  await user.tab();
  await new Promise((resolve) => setTimeout(resolve, 10));
  expect(screen.queryByRole('tooltip')).toBeNull();
});

it('dismisses only the tooltip on Escape over a popover', async () => {
  const user = userEvent.setup();
  render(
    <Popover trigger="Open" label="Dialog">
      <Tooltip content="Help" delay={0}>
        <button>Target</button>
      </Tooltip>
    </Popover>,
  );
  await user.click(screen.getByRole('button', { name: 'Open' }));
  await screen.findByRole('tooltip');
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('tooltip')).toBeNull();
  expect(screen.getByRole('dialog')).toBeTruthy();
});

it('does not move focus when a mouse tooltip is dismissed', async () => {
  const user = userEvent.setup();
  render(
    <>
      <button>Focused</button>
      <Tooltip content="Help" delay={0}>
        <button>Target</button>
      </Tooltip>
    </>,
  );
  const focused = screen.getByRole('button', { name: 'Focused' });
  focused.focus();
  await user.hover(screen.getByRole('button', { name: 'Target' }));
  await screen.findByRole('tooltip');
  await user.keyboard('{Escape}');
  expect(document.activeElement).toBe(focused);
});

it('cleans up a pending opening on unmount', () => {
  vi.useFakeTimers();
  const { unmount } = render(
    <Tooltip content="Help" delay={500}>
      <button>Target</button>
    </Tooltip>,
  );
  fireEvent.focus(screen.getByRole('button'));
  expect(vi.getTimerCount()).toBe(1);
  unmount();
  expect(vi.getTimerCount()).toBe(0);
  vi.useRealTimers();
});

it('uses a wrapper that measures the full trigger box', () => {
  render(
    <Tooltip content="Help">
      <button>Target</button>
    </Tooltip>,
  );
  expect(screen.getByText('Target').parentElement?.style.display).toBe('inline-flex');
});

it('ignores focus bubbling from a menu portal', async () => {
  const user = userEvent.setup();
  render(
    <Tooltip content="Help" delay={0}>
      <Menu label="Menu" items={[{ id: 'a', label: 'Action' }]} />
    </Tooltip>,
  );
  await user.click(screen.getByRole('button', { name: 'Menu' }));
  await act(() => new Promise((resolve) => setTimeout(resolve, 120)));
  expect(screen.queryByRole('tooltip')).toBeNull();
});
