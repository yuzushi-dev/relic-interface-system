'use client';
import React, { forwardRef, useId, useRef, useState } from 'react';
import { useFormReset } from '../utils/useFormReset.js';

/** The value the browser really uses: inside the range, on a reachable step, without float noise. */
function normalizeRange(value: number, min: number, max: number, step: number): number {
  const bounded = Math.min(max, Math.max(min, value));
  if (!(step > 0)) return bounded;
  const decimals = (n: number) => {
    const [digits = '', exponent = '0'] = String(n).split('e');
    return Math.max(0, (digits.split('.')[1]?.length ?? 0) - Number(exponent));
  };
  const last = Math.floor((max - min) / step + 1e-10);
  const index = Math.min(last, Math.max(0, Math.round((bounded - min) / step)));
  return Number((min + index * step).toFixed(Math.min(20, Math.max(decimals(min), decimals(step)))));
}
export interface SliderProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange'> {
  /** Visible label. */ label: string;
  /** Format the displayed and accessible value. */ formatValue?: (value: number) => string;
  /** Called when the value changes. */ onChange?: (value: number) => void;
}
export const Slider = forwardRef<HTMLInputElement, SliderProps>(function Slider(
  { label, formatValue = String, value, defaultValue, onChange, id, className = '', ...props },
  ref,
) {
  const generated = useId();
  const inputId = id || generated;
  const input = useRef<HTMLInputElement | null>(null);
  useFormReset(() => input.current?.form, () => {
    const initial = Number(defaultValue ?? props.min ?? 0);
    const min = Number(props.min ?? 0);
    const max = Number(props.max ?? 100);
    const step = props.step === 'any' ? 0 : Number(props.step ?? 1);
    const normalized = normalizeRange(initial, min, max, step);
    if (value === undefined) setInternal(normalized);
    else if (input.current) input.current.value = String(normalizeRange(Number(value), min, max, step));
    onChange?.(normalized);
  }, props.form);
  const [internal, setInternal] = useState(Number(defaultValue ?? props.min ?? 0));
  const minimum = Number.isFinite(Number(props.min)) ? Number(props.min ?? 0) : 0;
  const maximum = Number.isFinite(Number(props.max))
    ? Math.max(minimum, Number(props.max ?? 100))
    : Math.max(minimum, 100);
  const raw = Number(value ?? internal);
  const clamped = Math.min(maximum, Math.max(minimum, Number.isFinite(raw) ? raw : minimum));
  const step = props.step === 'any' ? 0 : Number(props.step ?? 1);
  const current = normalizeRange(clamped, minimum, maximum, step);
  const formatted = formatValue(current);
  return (
    <div className="ris-field">
      <div className="ris-row ris-row--between">
        <label className="ris-label" htmlFor={inputId}>
          {label}
        </label>
        <output className="ris-mono" htmlFor={inputId} aria-live="off">
          {formatted}
        </output>
      </div>
      <input
        {...props}
        ref={(node) => {
          input.current = node;
          if (typeof ref === 'function') ref(node);
          else if (ref) ref.current = node;
        }}
        id={inputId}
        type="range"
        min={minimum}
        max={maximum}
        className={`ris-slider ${className}`}
        value={current}
        aria-valuetext={formatted}
        onChange={(event) => {
          const next = Number(event.currentTarget.value);
          if (value === undefined) setInternal(next);
          onChange?.(next);
        }}
      />
    </div>
  );
});
