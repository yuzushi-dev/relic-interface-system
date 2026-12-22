import { render, screen } from '@testing-library/react';
import { axe } from 'vitest-axe';
import { describe, it, expect } from 'vitest';
import { Stepper } from '../src/components/Stepper.js';
describe('Stepper', () => {
  it('announces states accessibly', async () => {
    const { container } = render(<Stepper steps={['First', 'Second']} currentStep={1} />);
    expect(screen.getByText('Completed')).toBeTruthy();
    expect(screen.getByText('Second').closest('li')?.getAttribute('aria-current')).toBe('step');
    expect((await axe(container)).violations).toEqual([]);
  });
  it('handles empty and invalid steps', () => {
    const { rerender } = render(<Stepper steps={[]} currentStep={9} />);
    expect(screen.getByRole('list').children).toHaveLength(0);
    rerender(<Stepper steps={['One']} currentStep={NaN} />);
    expect(screen.getByText('One').closest('li')?.getAttribute('aria-current')).toBe('step');
  });
});

it('sets the displayed step number on each name', () => {
  render(<Stepper steps={['First', 'Second']} currentStep={0} />);
  expect(screen.getByText('First').getAttribute('data-n')).toBe('01');
  expect(screen.getByText('Second').getAttribute('data-n')).toBe('02');
});
