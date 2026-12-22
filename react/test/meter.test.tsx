import { render, screen } from '@testing-library/react';
import { axe } from 'vitest-axe';
import { describe, it, expect } from 'vitest';
import { Meter, SegMeter, Progress } from '../src/components/Meter.js';
describe('meters', () => {
  it('clamps invalid values and handles indeterminate progress', async () => {
    const { container } = render(
      <>
        <Meter label="A" value={NaN} />
        <SegMeter label="B" value={200} segments={4} />
        <Progress label="C" />
      </>,
    );
    expect(screen.getByRole('meter', { name: 'A' }).getAttribute('aria-valuenow')).toBe('0');
    expect(screen.getByRole('meter', { name: 'B' }).getAttribute('aria-valuenow')).toBe('100');
    expect(screen.getByRole('progressbar').hasAttribute('aria-valuenow')).toBe(false);
    expect((await axe(container)).violations).toEqual([]);
  });
});
