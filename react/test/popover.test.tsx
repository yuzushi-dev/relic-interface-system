import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { Popover } from '../src/components/Popover.js';

it('closes only the innermost popup on Escape', async () => {
  const { baseElement, unmount } = render(
    <Popover trigger="Outer" label="Outer dialog">
      <Popover trigger="Inner" label="Inner dialog">
        Content
      </Popover>
    </Popover>,
  );
  await userEvent.click(screen.getByRole('button', { name: 'Outer' }));
  await userEvent.click(screen.getByRole('button', { name: 'Inner' }));
  expect((await axe(baseElement)).violations).toEqual([]);
  await userEvent.keyboard('{Escape}');
  expect(screen.queryByRole('dialog', { name: 'Inner dialog' })).toBeNull();
  expect(screen.getByRole('dialog', { name: 'Outer dialog' })).toBeTruthy();
  unmount();
});

it('repositions on resize and scroll, retains outer popup on child clicks, and restores focus', async () => {
  const { unmount } = render(
    <Popover trigger="Outer" label="Outer dialog">
      <Popover trigger="Inner" label="Inner dialog">
        <button>Child action</button>
      </Popover>
    </Popover>,
  );
  await userEvent.click(screen.getByRole('button', { name: 'Outer' }));
  const outer = screen.getByRole('dialog', { name: 'Outer dialog' });
  expect(outer.style.position).toBe('fixed');
  fireEvent.resize(window);
  fireEvent.scroll(window);
  await userEvent.click(screen.getByRole('button', { name: 'Inner' }));
  await userEvent.click(screen.getByRole('button', { name: 'Child action' }));
  expect(screen.getByRole('dialog', { name: 'Outer dialog' })).toBeTruthy();
  await userEvent.keyboard('{Escape}');
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Inner' }));
  unmount();
  fireEvent.resize(window);
  fireEvent.scroll(window);
});

it('dismisses on outside click and can unmount while open', async () => {
  const { unmount } = render(
    <Popover trigger="Open" label="Dialog">
      Body
    </Popover>,
  );
  await userEvent.click(screen.getByRole('button', { name: 'Open' }));
  await userEvent.click(document.body);
  expect(screen.queryByRole('dialog')).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Open' }));
  unmount();
  fireEvent.keyDown(document, { key: 'Escape' });
});

it('flips above the trigger and clamps to the viewport', async () => {
  const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    const dialog = this.getAttribute('role') === 'dialog';
    return {
      x: 0,
      y: 0,
      left: dialog ? 0 : 10000,
      right: dialog ? 100 : 10020,
      top: dialog ? 0 : 700,
      bottom: dialog ? 100 : 720,
      width: 100,
      height: 100,
      toJSON: () => ({}),
    };
  });
  try {
    render(
      <Popover trigger="Open" label="Dialog">
        Body
      </Popover>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog.style.top).toBe('596px');
    expect(parseFloat(dialog.style.left)).toBeLessThan(10000);
  } finally {
    rect.mockRestore();
  }
});

it('closes nested popovers on an outside click without stealing input focus', async () => {
  const user = userEvent.setup();
  render(
    <>
      <Popover trigger="Outer" label="Outer">
        <Popover trigger="Inner" label="Inner">
          Body
        </Popover>
      </Popover>
      <input aria-label="Outside" />
    </>,
  );
  await user.click(screen.getByRole('button', { name: 'Outer' }));
  await user.click(screen.getByRole('button', { name: 'Inner' }));
  const input = screen.getByRole('textbox', { name: 'Outside' });
  await user.click(input);
  expect(screen.queryAllByRole('dialog')).toHaveLength(0);
  expect(document.activeElement).toBe(input);
});

it('focuses visible content on opening and returns to trigger at tab boundaries', async () => {
  const user = userEvent.setup();
  const focus = vi.fn((event: React.FocusEvent<HTMLButtonElement>) => {
    expect(event.currentTarget.closest('[role=dialog]')?.getAttribute('style')).not.toContain(
      'visibility: hidden',
    );
  });
  render(
    <Popover trigger="Open" label="Dialog" triggerClassName="extra">
      <button onFocus={focus}>Action</button>
    </Popover>,
  );
  const trigger = screen.getByRole('button', { name: 'Open' });
  expect(trigger.classList.contains('ris-btn')).toBe(true);
  expect(trigger.classList.contains('extra')).toBe(true);
  await user.click(trigger);
  expect(focus).toHaveBeenCalled();
  await user.tab({ shift: true });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(trigger);
});

it('closes at the forward tab boundary and focuses the trigger', async () => {
  const user = userEvent.setup();
  render(
    <Popover trigger="Open" label="Dialog">
      <button>Action</button>
    </Popover>,
  );
  const trigger = screen.getByRole('button', { name: 'Open' });
  await user.click(trigger);
  await user.tab();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(trigger);
});

it('handles Tab from the dialog itself and ignores hidden controls', async () => {
  const user = userEvent.setup();
  render(<Popover trigger="Open" label="Dialog"><button>First</button><input type="hidden" /></Popover>);
  await user.click(screen.getByText('Open'));
  const dialog = screen.getByRole('dialog');
  dialog.focus();
  fireEvent.keyDown(dialog, { key: 'Tab' });
  expect(document.activeElement).toBe(screen.getByText('First'));
  dialog.focus();
  fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true });
  expect(document.activeElement).toBe(screen.getByText('Open'));
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('notifies open state changes', async () => {
  const change = vi.fn();
  render(<Popover trigger="Open" label="Dialog" onOpenChange={change}>Body</Popover>);
  await userEvent.click(screen.getByText('Open'));
  await userEvent.keyboard('{Escape}');
  expect(change.mock.calls).toEqual([[true], [false]]);
});

it('keeps the outer popover open when Tab closes the inner one', async () => {
  const user = userEvent.setup();
  render(<Popover trigger="Outer" label="Outer dialog"><Popover trigger="Inner" label="Inner dialog"><button>Action</button></Popover></Popover>);
  await user.click(screen.getByText('Outer'));
  await user.click(screen.getByText('Inner'));
  await user.tab();
  expect(screen.queryByRole('dialog', { name: 'Inner dialog' })).toBeNull();
  expect(screen.getByRole('dialog', { name: 'Outer dialog' })).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByText('Inner'));
});
