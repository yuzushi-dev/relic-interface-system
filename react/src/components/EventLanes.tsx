'use client';

import React, { forwardRef, useEffect, useRef } from 'react';
import { createLanes, type Lanes, type LanesOptions } from '../core/lanes.js';

export type { Lane, LaneEvent, LaneSelection, LaneShape, LaneTone } from '../core/lanes.js';

export interface EventLanesProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, 'onSelect' | 'children'>,
    LanesOptions {}

/**
 * What happened, and when, on parallel tracks. Give the same window to an IntradayChart to read
 * them together; `--ris-lanes-label` sets the width of the lane names, to line the two up.
 */
export const EventLanes = forwardRef<HTMLDivElement, EventLanesProps>(function EventLanes(
  { label, lanes, start, end, now, nowLabel, elapsed, format, emptyLabel, countLabel, onSelect, className = '', ...rest },
  ref,
) {
  const host = useRef<HTMLDivElement | null>(null);
  const view = useRef<Lanes | undefined>(undefined);
  const drawn = useRef<LanesOptions | undefined>(undefined);
  const options: LanesOptions = { label, lanes, start, end, now, nowLabel, elapsed, format, emptyLabel, countLabel, onSelect };
  const latest = useRef(options);
  latest.current = options;

  useEffect(() => {
    // Through `latest`: a new onSelect on every render is not a reason to draw again
    view.current = createLanes(host.current!, { ...latest.current, onSelect: (s) => latest.current.onSelect?.(s) });
    drawn.current = latest.current;
    return () => {
      view.current?.destroy();
      view.current = undefined;
    };
  }, []);
  useEffect(() => {
    const { onSelect: _new, ...now } = options;
    const before = drawn.current;
    drawn.current = options;
    if (before && Object.entries(now).some(([key, v]) => !Object.is(v, before[key as keyof LanesOptions]))) view.current?.update(now);
  });

  return (
    <div
      {...rest}
      ref={(node) => {
        host.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
      }}
      className={className || undefined}
    />
  );
});
