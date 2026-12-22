import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { axe } from 'vitest-axe';
import { Breadcrumb } from '../src/components/Breadcrumb.js';
it('provides keyboard links and a current page without accessibility violations', async () => {
  const { container, rerender, unmount } = render(
    <Breadcrumb items={[{ label: 'Home', href: '/' }, { label: 'Here' }]} />,
  );
  await userEvent.tab();
  expect(document.activeElement).toBe(screen.getByRole('link'));
  expect(screen.getByText('Here').getAttribute('aria-current')).toBe('page');
  expect((await axe(container)).violations).toEqual([]);
  rerender(<Breadcrumb items={[]} />);
  expect(screen.queryAllByRole('link')).toHaveLength(0);
  unmount();
});
