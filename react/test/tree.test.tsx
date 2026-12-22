import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { Tree } from '../src/components/Tree.js';

it('navigates, expands, and selects with the keyboard', async () => {
  const change = vi.fn();
  const { container } = render(
    <Tree
      aria-label="Files"
      onChange={change}
      items={[{ id: 'a', label: 'Alpha', children: [{ id: 'b', label: 'Beta' }] }]}
    />,
  );
  await userEvent.tab();
  await userEvent.keyboard('{ArrowRight}{ArrowDown}{Enter}');
  expect(change).toHaveBeenCalledWith('b');
  expect((await axe(container)).violations).toEqual([]);
});
it('handles empty trees and disabled nodes', async () => {
  const change = vi.fn();
  const { rerender } = render(<Tree aria-label="Files" items={[]} />);
  await userEvent.keyboard('{ArrowDown}{Enter}');
  rerender(
    <Tree
      aria-label="Files"
      value="missing"
      onChange={change}
      items={[{ id: 'a', label: 'Alpha', disabled: true }]}
    />,
  );
  screen.getByRole('treeitem').focus();
  await userEvent.keyboard('{Enter}');
  expect(change).not.toHaveBeenCalled();
});

it('separates toggle clicks from selection and names expanded nodes by their own label', async () => {
  const change = vi.fn();
  const { container } = render(
    <Tree
      aria-label="Files"
      onChange={change}
      items={[{ id: 'a', label: 'Alpha', children: [{ id: 'b', label: 'Beta' }] }]}
    />,
  );
  const alpha = screen.getByRole('treeitem', { name: 'Alpha' });
  const toggle = alpha.querySelector('.ris-tree-toggle') as HTMLElement;
  await userEvent.click(toggle);
  expect(change).not.toHaveBeenCalled();
  expect(alpha.getAttribute('aria-expanded')).toBe('true');
  expect(screen.getByRole('treeitem', { name: 'Alpha' })).toBe(alpha);
  expect(
    screen
      .getByRole('treeitem', { name: 'Beta' })
      .querySelector('.ris-tree-toggle')
      ?.hasAttribute('data-leaf'),
  ).toBe(true);
  expect((await axe(container)).violations).toEqual([]);
  await userEvent.click(alpha.querySelector('.ris-tree-label') as HTMLElement);
  expect(change).toHaveBeenCalledWith('a');
  await userEvent.click(toggle);
  expect(alpha.getAttribute('aria-expanded')).toBe('false');
});

it('opens enabled siblings with * and ignores unknown expanded ids', async () => {
  render(
    <Tree
      aria-label="Files"
      defaultExpanded={['missing']}
      items={[
        { id: 'a', label: 'Alpha', children: [{ id: 'x', label: 'X' }] },
        { id: 'b', label: 'Beta', children: [{ id: 'y', label: 'Y' }] },
        { id: 'c', label: 'Disabled', disabled: true, children: [{ id: 'z', label: 'Z' }] },
      ]}
    />,
  );
  await userEvent.tab();
  await userEvent.keyboard('*');
  expect(screen.getByRole('treeitem', { name: 'X' })).toBeTruthy();
  expect(screen.getByRole('treeitem', { name: 'Y' })).toBeTruthy();
  expect(screen.queryByRole('treeitem', { name: 'Z' })).toBeNull();
});

it('navigates through an expanded disabled branch without changing its expansion', async () => {
  const expandedChange = vi.fn();
  render(
    <Tree
      aria-label="Files"
      defaultExpanded={['parent', 'disabled']}
      onExpandedChange={expandedChange}
      items={[
        {
          id: 'parent',
          label: 'Parent',
          children: [
            {
              id: 'disabled',
              label: 'Disabled',
              disabled: true,
              children: [{ id: 'child', label: 'Child' }],
            },
          ],
        },
      ]}
    />,
  );
  screen.getByRole('treeitem', { name: 'Disabled' }).focus();
  await userEvent.keyboard('{ArrowRight}');
  expect(document.activeElement).toBe(screen.getByRole('treeitem', { name: 'Child' }));
  screen.getByRole('treeitem', { name: 'Disabled' }).focus();
  await userEvent.keyboard('{ArrowLeft}');
  expect(document.activeElement).toBe(screen.getByRole('treeitem', { name: 'Parent' }));
  expect(expandedChange).not.toHaveBeenCalled();
});

it('moves from a leaf listed as expanded to its parent and preserves modified arrows', async () => {
  render(
    <Tree
      aria-label="Files"
      defaultExpanded={['a', 'b']}
      items={[{ id: 'a', label: 'Alpha', children: [{ id: 'b', label: 'Beta' }] }]}
    />,
  );
  const leaf = screen.getByRole('treeitem', { name: 'Beta' });
  leaf.focus();
  const event = new KeyboardEvent('keydown', {
    key: 'ArrowLeft',
    altKey: true,
    bubbles: true,
    cancelable: true,
  });
  leaf.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(false);
  await userEvent.keyboard('{ArrowLeft}');
  expect(document.activeElement).toBe(screen.getByRole('treeitem', { name: 'Alpha' }));
});

it('focuses the next item matching a typed letter', async () => {
  render(
    <Tree
      aria-label="Files"
      items={[
        { id: 'a', label: 'Alpha' },
        { id: 'b', label: 'Beta' },
      ]}
    />,
  );
  screen.getByRole('treeitem', { name: 'Alpha' }).focus();
  await userEvent.keyboard('b');
  expect(document.activeElement).toBe(screen.getByRole('treeitem', { name: 'Beta' }));
});
