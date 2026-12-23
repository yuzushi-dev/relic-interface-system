'use client';
import React, { forwardRef, useEffect, useId, useRef, useState } from 'react';
import type { Sample } from '../core/charts.js';
import { captureEscape, edge, fraction } from '../core/dom.js';
import { Gesture, isRangeKey } from '../core/gesture.js';
import { rangeTicks, roomFor, round, snap as normalizeRange } from '../core/scale.js';
import { useCommit } from '../utils/useCommit.js';
import { useFormReset } from '../utils/useFormReset.js';
import { Sparkline } from './Charts.js';

export interface SliderProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange'> {
  /** Visible label. */ label: string;
  /** Format the displayed and accessible value. */ formatValue?: (value: number) => string;
  /** Called on every change, also while dragging. */ onChange?: (value: number) => void;
  /**
   * Called once when the change is finished: on release, not while dragging or holding a key.
   * Escape before the release goes back to the starting value, and nothing is committed.
   */
  onCommit?: (value: number) => void;
  /** Labelled marks under the track: how many, or which values. */ ticks?: number | readonly number[];
  /** Usual value: marked on the track, with the difference written beside the value. */ baseline?: number;
  /** Recent readings, drawn above the track. */ history?: readonly Sample[];
}
export const Slider = forwardRef<HTMLInputElement, SliderProps>(function Slider(
  { label, formatValue = String, value, defaultValue, onChange, onCommit, ticks, baseline, history, id, className = '', ...props },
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
    // A controlled slider without a default has nothing to go back to: it stays as it is
    if (value === undefined || defaultValue !== undefined) onChange?.(normalized);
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
  const marks = rangeTicks(ticks, minimum, maximum);
  const usual = Number.isFinite(baseline) ? baseline! : undefined;
  const delta = usual === undefined ? 0 : round(current - usual, current, usual);
  const difference = usual === undefined ? '' : ` (Δ ${delta > 0 ? '+' : delta < 0 ? '-' : ''}${formatValue(Math.abs(delta))})`;
  const formatted = formatValue(current);

  const change = (next: number) => {
    commit.want(next);
    if (value === undefined) setInternal(next);
    onChange?.(next);
  };
  const limit = (v: number) => normalizeRange(v, minimum, maximum, step);
  const latest = useRef({ change, limit, current });
  latest.current = { change, limit, current };
  const commit = useCommit(current, Object.is, onCommit);
  // Whether something changed is known after the render: useCommit decides
  const [gesture] = useState(() => new Gesture<number>(() => false, (_, start) => commit.finish(start), commit.begin));
  const release = useRef<(() => void) | undefined>(undefined);
  // Not `input`: React empties it while a Suspense boundary hides the slider, and a gesture can end then too
  const held = useRef<HTMLInputElement | null>(null);
  const begin = (pointerId?: number) => {
    gesture.begin(current, pointerId);
    held.current = input.current ?? held.current;
    if (held.current) captureEscape(held.current, gesture.active);
  };
  const end = () => {
    if (held.current) captureEscape(held.current, false);
    gesture.end(latest.current.current);
  };
  const cancel = () => {
    const start = gesture.cancel();
    // The limits may have changed since the start
    const back = start === undefined ? undefined : latest.current.limit(start);
    if (back !== undefined && back !== latest.current.current) latest.current.change(back);
    if (held.current) captureEscape(held.current, false);
  };
  /** Follows the pointer on the window: the release can happen anywhere. */
  const follow = (pointerId: number) => {
    const done = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      release.current?.();
      if (event.type === 'pointercancel') cancel();
      setTimeout(end); // Firefox moves the thumb once more after pointerup
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !gesture.active) return;
      event.preventDefault();
      event.stopPropagation();
      cancel();
    };
    window.addEventListener('pointerup', done);
    window.addEventListener('pointercancel', done);
    window.addEventListener('keydown', escape, true); // Safari does not focus a slider it drags
    release.current = () => {
      window.removeEventListener('pointerup', done);
      window.removeEventListener('pointercancel', done);
      window.removeEventListener('keydown', escape, true);
      release.current = undefined;
    };
  };
  useEffect(() => () => release.current?.(), []);
  useEffect(() => {
    if (!props.disabled) return;
    release.current?.();
    cancel();
    end();
  }, [props.disabled]);
  return (
    <div className="ris-field">
      <div className="ris-row ris-row--between">
        <label className="ris-label" htmlFor={inputId}>
          {label}
        </label>
        <output className="ris-mono" htmlFor={inputId} aria-live="off">
          {formatted}
          {difference && <span className="ris-slider-delta">{difference}</span>}
        </output>
      </div>
      {!!history?.length && (
        <div className="ris-slider-history" aria-hidden="true">
          <Sparkline points={history} height={32} area autosize color="var(--ris-accent-2)" />
        </div>
      )}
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
        aria-valuetext={formatted + difference}
        onChange={(event) => {
          if (gesture.cancelled) return; // Still held down after Escape: React puts the value back
          const next = Number(event.currentTarget.value);
          if (gesture.active) return change(next);
          // Moved by assistive technology, without keys or pointer: already a finished change
          begin();
          change(next);
          end();
        }}
        onPointerDown={(event) => {
          props.onPointerDown?.(event);
          if (event.button !== 0 || gesture.byPointer || props.disabled) return;
          end(); // A key still held down
          begin(event.pointerId);
          follow(event.pointerId);
        }}
        onKeyDown={(event) => {
          props.onKeyDown?.(event);
          if (event.key === 'Escape' && gesture.active) {
            event.preventDefault();
            event.stopPropagation();
            cancel();
          } else if (isRangeKey(event)) {
            if (gesture.cancelled) event.preventDefault();
            else if (!event.defaultPrevented) begin();
          }
        }}
        onKeyUp={(event) => {
          props.onKeyUp?.(event);
          if (isRangeKey(event) && !gesture.byPointer) end();
        }}
        onBlur={(event) => {
          props.onBlur?.(event);
          if (!gesture.byPointer) end();
        }}
      />
      {(marks.length > 0 || usual !== undefined) && (
        <div
          className="ris-slider-scale"
          aria-hidden="true"
          style={{ '--_need': roomFor(marks.map((mark) => [fraction(mark, minimum, maximum), String(formatValue(mark))])) } as React.CSSProperties}
        >
          {marks.map((mark) => (
            <span
              key={mark}
              data-edge={edge(fraction(mark, minimum, maximum))}
              style={{ '--_f': fraction(mark, minimum, maximum) } as React.CSSProperties}
            >
              {formatValue(mark)}
            </span>
          ))}
          {usual !== undefined && usual >= minimum && usual <= maximum && (
            <span data-baseline="" data-edge={edge(fraction(usual, minimum, maximum))} style={{ '--_f': fraction(usual, minimum, maximum) } as React.CSSProperties}>
              {marks.length ? '' : formatValue(usual)}
            </span>
          )}
        </div>
      )}
    </div>
  );
});
