import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'vitest-axe';
import { describe, expect, it, vi } from 'vitest';
import { CommandPalette, useCommandPaletteHotkey } from '../src/components/CommandPalette.js';

describe('CommandPalette', () => {
  it('filters accents and selects with keyboard', async () => {
    const user = userEvent.setup();
    const select = vi.fn();
    const close = vi.fn();
    render(
      <CommandPalette open onOpenChange={close} items={[{ id: 'a', label: 'Café', onSelect: select }]} />,
    );
    await user.type(screen.getByRole('combobox'), 'cafe');
    await user.keyboard('{Enter}');
    expect(select).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledWith(false);
  });
  it('announces empty results and closes on escape', async () => {
    const user = userEvent.setup();
    const close = vi.fn();
    const { unmount } = render(<CommandPalette open onOpenChange={close} items={[]} />);
    expect(screen.getByRole('status')).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(close).toHaveBeenCalledWith(false);
    unmount();
  });
  it('does not activate disabled commands', async () => {
    const user = userEvent.setup();
    const select = vi.fn();
    render(
      <CommandPalette
        open
        onOpenChange={() => {}}
        items={[{ id: 'a', label: 'Disabled', disabled: true, onSelect: select }]}
      />,
    );
    await user.keyboard('{ArrowDown}{Enter}');
    expect(select).not.toHaveBeenCalled();
  });
  it('has no accessibility violations', async () => {
    const { baseElement } = render(<CommandPalette open onOpenChange={() => {}} items={[]} />);
    expect((await axe(baseElement)).violations).toEqual([]);
  });
});

it('navigates grouped commands in visual order and ignores IME Enter', async () => {
  const select = vi.fn();
  render(
    <CommandPalette
      open
      onOpenChange={() => {}}
      items={[
        { id: 'a', label: 'A', group: 'One', onSelect: () => {} },
        { id: 'b', label: 'B', group: 'Two', onSelect: () => {} },
        { id: 'c', label: 'C', group: 'One', onSelect: select },
      ]}
    />,
  );
  const input = screen.getByRole('combobox');
  await userEvent.keyboard('{ArrowDown}');
  expect(document.getElementById(input.getAttribute('aria-activedescendant')!)?.textContent).toBe('C');
  fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
  expect(select).not.toHaveBeenCalled();
  await userEvent.keyboard('{Enter}');
  expect(select).toHaveBeenCalledOnce();
});

it('resets search on reopening and restores scrolling on unmount', async () => {
  const { rerender, unmount } = render(<CommandPalette open onOpenChange={() => {}} items={[]} />);
  expect(document.body.style.overflow).toBe('hidden');
  await userEvent.type(screen.getByRole('combobox'), 'missing');
  await userEvent.keyboard('{Enter}');
  rerender(<CommandPalette open={false} onOpenChange={() => {}} items={[]} />);
  rerender(<CommandPalette open onOpenChange={() => {}} items={[]} />);
  expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe('');
  unmount();
  expect(document.body.style.overflow).toBe('');
});

it('restores focus, traps Tab and handles Escape from body', () => {
  const close = vi.fn();
  const trigger = document.createElement('button');
  document.body.appendChild(trigger);
  trigger.focus();
  const { unmount } = render(
    <CommandPalette open onOpenChange={close} items={[]}>
      <button>Extra</button>
    </CommandPalette>,
  );
  const input = screen.getByRole('combobox');
  expect(document.activeElement).toBe(input);
  screen.getByText('Extra').focus();
  fireEvent.keyDown(screen.getByText('Extra'), { key: 'Tab' });
  expect(document.activeElement).toBe(input);
  fireEvent.keyDown(input, { key: 'Tab', shiftKey: true });
  expect(document.activeElement).toBe(screen.getByText('Extra'));
  document.body.focus();
  (document.activeElement as HTMLElement).blur();
  fireEvent.keyDown(document.body, { key: 'Escape' });
  expect(close).toHaveBeenCalledWith(false);
  unmount();
  expect(document.activeElement).toBe(trigger);
  trigger.remove();
});

it('limits command keys to input and respects composition and client handler', () => {
  const select = vi.fn();
  const close = vi.fn();
  const key = vi.fn();
  render(
    <CommandPalette
      open
      onOpenChange={close}
      onKeyDown={key}
      escLabel="Exit"
      items={[{ id: 'a', label: 'A', onSelect: select }]}
    >
      <button>Extra</button>
    </CommandPalette>,
  );
  const button = screen.getByText('Extra');
  fireEvent.keyDown(button, { key: 'Enter' });
  expect(select).not.toHaveBeenCalled();
  expect(key).toHaveBeenCalled();
  const input = screen.getByRole('combobox');
  fireEvent.keyDown(input, { key: 'Escape', isComposing: true });
  expect(close).not.toHaveBeenCalled();
  expect(screen.getByText('Exit')).toBeTruthy();
});

it('toggles with the shortcut once and ignores repeats', () => {
  const toggle = vi.fn();
  function Hotkey() {
    useCommandPaletteHotkey(toggle);
    return null;
  }
  render(<Hotkey />);
  fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
  fireEvent.keyDown(document, { key: 'k', ctrlKey: true, repeat: true });
  expect(toggle).toHaveBeenCalledTimes(1);
});

it('hydrates an initially open palette and focuses its input', async () => {
  const { renderToString } = await import('react-dom/server');
  const { hydrateRoot } = await import('react-dom/client');
  const { act } = await import('@testing-library/react');
  const node = document.createElement('div');
  const palette = <CommandPalette open onOpenChange={() => {}} items={[]} />;
  node.innerHTML = renderToString(palette);
  document.body.appendChild(node);
  const errors: unknown[] = [];
  let root: ReturnType<typeof hydrateRoot>;
  await act(async () => {
    root = hydrateRoot(node, palette, { onRecoverableError: (error) => errors.push(error) });
  });
  expect(errors).toEqual([]);
  expect(document.activeElement).toBe(screen.getByRole('combobox'));
  await act(async () => root!.unmount());
  node.remove();
});

it('keeps focus moved by a command and shares the scroll lock', async () => {
  const { lockScroll } = await import('../src/utils/dialog.js');
  const release = lockScroll();
  const other = document.createElement('button');
  document.body.appendChild(other);
  const { unmount } = render(
    <CommandPalette
      open
      onOpenChange={() => {}}
      items={[{ id: 'a', label: 'A', onSelect: () => other.focus() }]}
    />,
  );
  fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' });
  unmount();
  expect(document.activeElement).toBe(other);
  expect(document.body.style.overflow).toBe('hidden');
  release();
  expect(document.body.style.overflow).toBe('');
  other.remove();
});

it('ignores composing arrows and Escape and yields to a higher layer', async () => {
  const { addLayer } = await import('../src/utils/dialog.js');
  const close = vi.fn();
  render(
    <CommandPalette
      open
      onOpenChange={close}
      items={[
        { id: 'a', label: 'A', onSelect: () => {} },
        { id: 'b', label: 'B', onSelect: () => {} },
      ]}
    />,
  );
  const input = screen.getByRole('combobox');
  const active = input.getAttribute('aria-activedescendant');
  fireEvent.keyDown(input, { key: 'ArrowDown', isComposing: true });
  fireEvent.keyDown(input, { key: 'Escape', isComposing: true });
  expect(input.getAttribute('aria-activedescendant')).toBe(active);
  expect(close).not.toHaveBeenCalled();
  const release = addLayer({ contains: () => true, close: () => {} });
  fireEvent.keyDown(input, { key: 'Escape' });
  expect(close).not.toHaveBeenCalled();
  release();
});
