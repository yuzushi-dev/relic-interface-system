import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { axe } from 'vitest-axe';
import { Tabs } from '../src/components/Tabs.js';

const items = [
  { id: 'a', label: 'Alpha', content: 'A body' },
  { id: 'b', label: 'Beta', content: 'B body', disabled: true },
  { id: 'c', label: 'Gamma', content: 'C body' },
];

it('moves with the arrow keys and skips disabled tabs', async () => {
  const { container } = render(<Tabs items={items} aria-label="Demo" />);
  await userEvent.tab();
  await userEvent.keyboard('{ArrowRight}');
  expect(screen.getByRole('tab', { name: 'Gamma' }).getAttribute('aria-selected')).toBe('true');
  expect((await axe(container)).violations).toEqual([]);
});
