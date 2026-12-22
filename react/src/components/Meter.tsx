'use client';
import { forwardRef, type HTMLAttributes } from 'react';

export interface MeterProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  /** Accessible name. */
  label: string;
  /** Current value. */
  value: number;
  /** Lower bound. */
  min?: number;
  /** Upper bound. */
  max?: number;
}
export interface SegMeterProps extends MeterProps {
  /** Number of segments. */
  segments?: number;
}
export interface ProgressProps extends Omit<MeterProps, 'value'> {
  /** Omit for indeterminate progress. */
  value?: number;
}
function bounds(value: number, min: number, max: number) {
  const lo = Number.isFinite(min) ? min : 0;
  const hi = Number.isFinite(max) && max > lo ? max : lo + 1;
  const current = Number.isFinite(value) ? Math.min(hi, Math.max(lo, value)) : lo;
  return { lo, hi, current, ratio: (current - lo) / (hi - lo) };
}
export const Meter = forwardRef<HTMLDivElement, MeterProps>(function Meter(
  { label, value, min = 0, max = 100, className, ...props },
  ref,
) {
  const { lo, hi, current, ratio } = bounds(value, min, max);
  return (
    <div
      {...props}
      ref={ref}
      className={['ris-meter', className].filter(Boolean).join(' ')}
      role="meter"
      aria-label={label}
      aria-valuemin={lo}
      aria-valuemax={hi}
      aria-valuenow={current}
    >
      <i style={{ width: `${ratio * 100}%` }} />
    </div>
  );
});
export const SegMeter = forwardRef<HTMLDivElement, SegMeterProps>(function SegMeter(
  { label, value, min = 0, max = 100, segments = 10, className, ...props },
  ref,
) {
  const { lo, hi, current, ratio } = bounds(value, min, max);
  const count = Number.isFinite(segments) ? Math.min(1000, Math.max(1, Math.floor(segments))) : 10;
  return (
    <div
      {...props}
      ref={ref}
      className={['ris-segmeter', className].filter(Boolean).join(' ')}
      role="meter"
      aria-label={label}
      aria-valuemin={lo}
      aria-valuemax={hi}
      aria-valuenow={current}
    >
      {Array.from({ length: count }, (_, i) => (
        <i key={i} className={i < Math.round(ratio * count) ? 'on' : undefined} />
      ))}
    </div>
  );
});
export const Progress = forwardRef<HTMLDivElement, ProgressProps>(function Progress(
  { label, value, min = 0, max = 100, className, ...props },
  ref,
) {
  const { lo, hi, current, ratio } = bounds(value ?? min, min, max);
  return (
    <div
      {...props}
      ref={ref}
      className={['ris-progress', value === undefined && 'ris-progress--indeterminate', className]
        .filter(Boolean)
        .join(' ')}
      role="progressbar"
      aria-label={label}
      aria-valuemin={lo}
      aria-valuemax={hi}
      aria-valuenow={value === undefined ? undefined : current}
    >
      <div
        className="bar"
        style={value === undefined ? undefined : { width: `${ratio * 100}%`, transition: 'none' }}
      />
    </div>
  );
});
