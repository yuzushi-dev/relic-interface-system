'use client';

import React, { forwardRef, useEffect, useRef, useState } from 'react';
import { createRange, normalizeRange, type Range, type RangeOptions, type RangeValue } from '../core/range.js';
import { useCommit } from '../utils/useCommit.js';

export type { RangeValue };

export interface RangeSliderProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, 'onChange' | 'defaultValue' | 'children'>,
    Omit<RangeOptions, 'value' | 'defaultValue' | 'names' | 'onCommit' | 'owner'> {
  /** Controlled value. Without `onChange` that updates it, the ends do not move. */
  value?: RangeValue;
  /** The finished change: on release, not while dragging. Not called after Escape, nor when the parent refused it. */
  onCommit?: (value: RangeValue) => void;
  /** Starting value when uncontrolled, and value after a form reset. Default: the whole range. */
  defaultValue?: RangeValue;
  /** Form field names of the two ends. */
  names?: RangeOptions['names'];
}

/**
 * Two-ended slider: drag an end, or the selection to move it whole. Escape cancels a drag.
 * `history` draws the readings behind the track, which makes it the overview of a longer chart.
 */
export const RangeSlider = forwardRef<HTMLDivElement, RangeSliderProps>(function RangeSlider(
  {
    label,
    value,
    defaultValue,
    min,
    max,
    step,
    minSpan,
    disabled,
    format,
    formatRange,
    endLabels,
    names,
    ticks,
    history,
    onChange,
    onCommit,
    className = '',
    ...rest
  },
  ref,
) {
  const host = useRef<HTMLDivElement | null>(null);
  const range = useRef<Range | undefined>(undefined);
  const [, refresh] = useState(0);
  const commit = useCommit(normalizeRange(value, { label, min, max, step, minSpan }), (a, b) => a[0] === b[0] && a[1] === b[1], onCommit);
  const options: RangeOptions = {
    label,
    min,
    max,
    step,
    minSpan,
    disabled,
    format,
    formatRange,
    endLabels,
    names,
    ticks,
    history,
    onCommit: (next) => onCommit?.(next),
    owner: value === undefined ? undefined : commit,
    // A controlled range without a default has nothing to go back to: a reset leaves it as it is
    defaultValue: defaultValue ?? value,
    onChange: (next) => {
      commit.want(next);
      onChange?.(next);
      // A controlled value that was not accepted goes back on screen too
      if (value !== undefined) refresh((n) => n + 1);
    },
  };
  const latest = useRef(options);
  latest.current = options;
  const initial = useRef(value ?? defaultValue);

  useEffect(() => {
    range.current = createRange(host.current!, { ...latest.current, value: initial.current });
    return () => {
      initial.current = range.current?.value;
      range.current?.destroy();
      range.current = undefined;
    };
  }, []);
  useEffect(() => {
    range.current?.update({ ...options, value });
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
