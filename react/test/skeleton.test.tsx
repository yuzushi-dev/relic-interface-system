import { render, screen } from '@testing-library/react';
import { axe } from 'vitest-axe';
import { describe, it, expect } from 'vitest';
import { Skeleton, SkeletonGroup } from '../src/components/Skeleton.js';
describe('Skeleton', () => {
  it('announces loading and hides decoration', async () => {
    const { container, unmount } = render(
      <SkeletonGroup>
        <Skeleton />
      </SkeletonGroup>,
    );
    expect(screen.getByRole('status').getAttribute('aria-busy')).toBeNull();
    expect((await axe(container)).violations).toEqual([]);
    unmount();
  });
});
