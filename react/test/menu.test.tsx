import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { it, expect, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { Menu } from '../src/components/Menu.js';

it('opens and navigates to disabled and enabled items', async () => {
  const select = vi.fn();
  render(
    <Menu
      label="Actions"
      items={[
        { id: 'a', label: 'Alpha', disabled: true },
        { id: 'b', label: 'Beta', onSelect: select },
      ]}
    />,
  );
  await userEvent.tab();
  await userEvent.keyboard('{ArrowDown}{Enter}');
  expect(select).not.toHaveBeenCalled();
  expect((await axe(screen.getByRole('menu'))).violations).toEqual([]);
  await userEvent.keyboard('{ArrowDown}{Enter}');
  expect(select).toHaveBeenCalledOnce();
  expect(screen.queryByRole('menu')).toBeNull();
});
it('handles an empty menu and unmounts while open', async () => {
  const { unmount } = render(<Menu label="Actions" items={[]} />);
  await userEvent.click(screen.getByRole('button'));
  await userEvent.keyboard('{ArrowDown}{Escape}');
  await userEvent.click(screen.getByRole('button'));
  unmount();
  expect(screen.queryByRole('menu')).toBeNull();
});
it('returns focus before tabbing and renders shortcut styling', async () => {
  const user = userEvent.setup();
  render(
    <>
      <Menu label="Actions" className="extra" items={[{ id: 'a', label: 'Alpha', shortcut: 'A' }]} />
      <button>Next</button>
    </>,
  );
  const trigger = screen.getByRole('button', { name: 'Actions' });
  expect(trigger.classList.contains('ris-btn')).toBe(true);
  await user.click(trigger);
  expect(screen.getByText('A').classList.contains('ris-menu-shortcut')).toBe(true);
  await user.tab();
  expect(screen.queryByRole('menu')).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Next' }));
});

it('supports Home, End and typeahead with disabled items', async () => {
  const user = userEvent.setup();
  const action = vi.fn();
  render(
    <Menu
      label="Actions"
      items={[
        { id: 'a', label: 'Alpha', disabled: true, onSelect: action },
        { id: 'b', label: 'Beta', disabled: true, onSelect: action },
        { id: 'c', label: 'Charlie', disabled: true, onSelect: action },
      ]}
    />,
  );
  await user.click(screen.getByRole('button', { name: 'Actions' }));
  expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Alpha' }));
  await user.keyboard('{End}');
  expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Charlie' }));
  await user.keyboard('{Home}b{Enter}');
  expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Beta' }));
  expect(action).not.toHaveBeenCalled();
});

it('does not steal focus from an action that moves it', async () => {
  const user = userEvent.setup();
  render(
    <>
      <Menu
        label="Actions"
        items={[
          {
            id: 'a',
            label: 'Alpha',
            icon: 'icon',
            shortcut: 'Ctrl+A',
            onSelect: () => document.getElementById('other')?.focus(),
          },
        ]}
      />
      <button id="other">Other</button>
    </>,
  );
  await user.click(screen.getByRole('button', { name: 'Actions' }));
  expect(screen.getByText('Ctrl+A').tagName).toBe('KBD');
  expect(screen.getByText('Ctrl+A').className).toBe('ris-kbd ris-menu-shortcut');
  await user.keyboard('{Enter}');
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Other' }));
});

it('focuses a visible menu item on mouse opening', async () => {
  const user = userEvent.setup();
  let visibility: string | undefined;
  render(
    <div
      onFocus={(event) => {
        if (event.target.getAttribute('role') === 'menuitem')
          visibility = event.target.closest<HTMLElement>('[role=menu]')?.style.visibility;
      }}
    >
      <Menu label="Actions" items={[{ id: 'a', label: 'Alpha' }]} />
    </div>,
  );
  await user.click(screen.getByRole('button', { name: 'Actions' }));
  expect(visibility).not.toBe('hidden');
  expect(document.activeElement).toBe(screen.getByRole('menuitem'));
});

it('hydrates an initially open menu and focuses its first item', async () => {
  const { renderToString } = await import('react-dom/server');
  const { hydrateRoot } = await import('react-dom/client');
  const { act } = await import('@testing-library/react');
  const node = document.createElement('div');
  const menu = <Menu label="Actions" defaultOpen items={[{ id: 'a', label: 'Alpha' }]} />;
  node.innerHTML = renderToString(menu);
  document.body.appendChild(node);
  const errors: unknown[] = [];
  let root: ReturnType<typeof hydrateRoot>;
  await act(async () => {
    root = hydrateRoot(node, menu, { onRecoverableError: (error) => errors.push(error) });
  });
  expect(errors).toEqual([]);
  expect(document.activeElement?.textContent).toBe('Alpha');
  await act(async () => root!.unmount());
  node.remove();
});

it('caps a long menu at 320 pixels', () => {
  render(
    <Menu
      label="Actions"
      defaultOpen
      items={Array.from({ length: 40 }, (_, i) => ({ id: String(i), label: String(i) }))}
    />,
  );
  expect(screen.getByRole('menu').style.maxHeight).toBe('320px');
});
