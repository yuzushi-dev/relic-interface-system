'use client';

import React, { forwardRef } from 'react';
import { Panel } from './Panel.js';
import type { PanelProps } from './Panel.js';

export type SignalState = 'live' | 'stale' | 'lost';

export interface SignalPanelProps extends PanelProps {
  /** How much the reading can be trusted; drives the visual interference */
  signal: SignalState;
  /** Written age of the reading, e.g. "Last reading 14 minutes ago". Always shown. */
  age: React.ReactNode;
  /** Written state. Override to translate. */
  signalLabels?: Partial<Record<SignalState, string>>;
}

const LABELS: Record<SignalState, string> = { live: 'Live', stale: 'Stale', lost: 'Signal lost' };

/**
 * Panel whose interference tells how reliable its data is (`data-signal`).
 * The state and the age are always written, so nothing depends on the effect.
 * A change of state is announced; a change of age is not.
 */
export const SignalPanel = forwardRef<HTMLDivElement, SignalPanelProps>(function SignalPanel(
  { signal, age, signalLabels, actions, children, header, ...rest },
  ref,
) {
  // An unknown state from the data source must never look trustworthy
  const state: SignalState = Object.hasOwn(LABELS, signal) ? signal : 'lost';
  const tag = (
    <span className="ris-signal-tag" role="status">
      {signalLabels?.[state] || LABELS[state]}
    </span>
  );
  return (
    <Panel
      ref={ref}
      {...rest}
      header={header}
      data-signal={state}
      actions={
        <>
          {actions}
          {!header && tag}
        </>
      }
    >
      {header && tag}
      {children}
      <div className="ris-small">{age}</div>
    </Panel>
  );
});
