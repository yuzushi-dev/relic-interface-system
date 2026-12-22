import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { axe } from 'vitest-axe';
import { SignalPanel } from '../src/components/SignalPanel.js';
import type { SignalState } from '../src/components/SignalPanel.js';

it('shows the signal with a custom header', () => {
  render(
    <SignalPanel header={<h2>Custom</h2>} signal="lost" age="unknown">
      --
    </SignalPanel>,
  );
  expect(screen.getByRole('status').textContent).toBe('Signal lost');
});

it('always writes the state and the age', async () => {
  const { container, rerender } = render(
    <SignalPanel title="Heart rate" signal="live" age="1 second ago">
      62
    </SignalPanel>,
  );
  expect(screen.getByRole('status').textContent).toBe('Live');
  rerender(
    <SignalPanel title="Heart rate" signal="stale" age="14 minutes ago" signalLabels={{ stale: 'Vecchio' }}>
      62
    </SignalPanel>,
  );
  expect(screen.getByRole('status').textContent).toBe('Vecchio');
  expect(screen.getByText('14 minutes ago')).toBeTruthy();
  expect((await axe(container)).violations).toEqual([]);
});

it('treats an unknown state as lost, and an empty label as missing', () => {
  const { container } = render(
    <SignalPanel signal={'toString' as SignalState} age="unknown" signalLabels={{ lost: '' }}>
      --
    </SignalPanel>,
  );
  expect(container.querySelector('[data-signal="lost"]')).toBeTruthy();
  expect(screen.getByRole('status').textContent).toBe('Signal lost');
});
