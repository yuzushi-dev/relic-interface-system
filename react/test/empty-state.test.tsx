import { render, screen } from '@testing-library/react';
import { axe } from 'vitest-axe';
import { describe, it, expect } from 'vitest';
import { EmptyState } from '../src/components/EmptyState.js';
describe('EmptyState', () => {
  it('renders a configurable heading and action accessibly', async () => {
    const { container } = render(
      <EmptyState title="No results" headingLevel={3} action={<button>Retry</button>}>
        Try again
      </EmptyState>,
    );
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('No results');
    expect((await axe(container)).violations).toEqual([]);
  });
});
