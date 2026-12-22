'use client';
import React, { forwardRef, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useFormReset } from '../utils/useFormReset.js';
import { usePopup } from '../utils/usePopup.js';

export interface DatePickerProps extends Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'value' | 'defaultValue' | 'onChange' | 'min' | 'max'
> {
  /** Selected ISO date. */ value?: string;
  /** Initial ISO date. */ defaultValue?: string;
  /** Called when the text changes. */ onChange?: (value: string) => void;
  /** Earliest selectable ISO date. */ min?: string;
  /** Latest selectable ISO date. */ max?: string;
  /** Unavailable date predicate. */ isDateDisabled?: (date: string) => boolean;
  /** Calendar locale. */ locale?: string;
  /** First weekday, Sunday = 0. */ weekStartsOn?: number;
  /** Input label. */ label?: string;
  /** Input help. */ helperText?: string;
  /** Validation message. */ error?: string;
  /** Invalid date message. */ invalidText?: string;
  /** Out-of-range date message. */ rangeText?: string;
  /** Calendar button label. */ calendarLabel?: string;
  /** Previous month button label. */ previousMonthLabel?: string;
  /** Next month button label. */ nextMonthLabel?: string;
}
function parse(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
}
function iso(date: Date): string {
  return date.toISOString().slice(0, 10);
}
function inRange(date: Date): boolean {
  return date.getUTCFullYear() >= 1 && date.getUTCFullYear() <= 9999;
}
function addDays(date: Date, count: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + count);
  return next;
}
function addMonths(date: Date, count: number): Date {
  const next = new Date(date);
  const day = next.getUTCDate();
  next.setUTCDate(1);
  next.setUTCMonth(next.getUTCMonth() + count);
  const last = new Date(next);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  next.setUTCDate(Math.min(day, last.getUTCDate()));
  return next;
}
function localToday(): Date {
  const now = new Date();
  const date = new Date(0);
  date.setUTCFullYear(now.getFullYear(), now.getMonth(), now.getDate());
  date.setUTCHours(0, 0, 0, 0);
  return date;
}
export const DatePicker = forwardRef<HTMLInputElement, DatePickerProps>(function DatePicker(
  {
    value,
    defaultValue = '',
    onChange,
    min,
    max,
    isDateDisabled,
    locale = 'en',
    weekStartsOn = 0,
    label,
    helperText,
    error,
    invalidText = 'Enter a valid date as YYYY-MM-DD.',
    rangeText = 'Date is outside the allowed range.',
    readOnly,
    placeholder = 'YYYY-MM-DD',
    calendarLabel = 'Choose date',
    previousMonthLabel = 'Previous month',
    nextMonthLabel = 'Next month',
    id,
    className = '',
    disabled,
    onBlur,
    'aria-describedby': describedBy,
    ...props
  },
  ref,
) {
  const generated = useId();
  const inputId = id || generated;
  const [internal, setInternal] = useState(defaultValue);
  const current = value ?? internal;
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState<Date | null>(() => parse(current));
  const [today, setToday] = useState<string>();
  const [touched, setTouched] = useState(false);
  const focusDay = useRef(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const popup = usePopup({ open, onClose: () => setOpen(false) });
  const startWeek = Number.isFinite(weekStartsOn) ? ((Math.trunc(weekStartsOn) % 7) + 7) % 7 : 0;
  const validMin = min && parse(min) ? min : undefined;
  const validMax = max && parse(max) ? max : undefined;
  const unavailable = (s: string) =>
    Boolean((validMin && s < validMin) || (validMax && s > validMax) || isDateDisabled?.(s));
  const invalid = Boolean(current && (!parse(current) || unavailable(current)));
  const validationText = invalid ? (parse(current) ? rangeText : invalidText) : '';
  const message = error || (touched ? validationText : '');
  useEffect(() => {
    inputRef.current?.setCustomValidity(validationText);
  }, [validationText]);
  const change = (next: string) => {
    if (value === undefined) setInternal(next);
    onChange?.(next);
  };
  useFormReset(() => inputRef.current?.form, () => {
    if (value === undefined) setInternal(defaultValue);
    else if (inputRef.current) inputRef.current.value = value;
    onChange?.(defaultValue);
    setTouched(false);
  }, props.form);
  useEffect(() => {
    if (open && day && focusDay.current) {
      document.getElementById(`${inputId}-${iso(day)}`)?.focus();
      focusDay.current = false;
    }
  }, [open, inputId, day]);
  let safeLocale = locale;
  try {
    new Intl.DateTimeFormat(safeLocale);
  } catch (e) {
    if (!(e instanceof RangeError)) throw e;
    safeLocale = 'en';
  }
  const formatter = new Intl.DateTimeFormat(safeLocale, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const weekdayShort = new Intl.DateTimeFormat(safeLocale, { weekday: 'short', timeZone: 'UTC' });
  const weekdayLong = new Intl.DateTimeFormat(safeLocale, { weekday: 'long', timeZone: 'UTC' });
  const fullDate = new Intl.DateTimeFormat(safeLocale, { dateStyle: 'full', timeZone: 'UTC' });
  const first = day && new Date(day);
  first?.setUTCDate(1);
  const start = first && addDays(first, -((first.getUTCDay() - startWeek + 7) % 7));
  const move = (next: Date, focus: boolean) => {
    if (inRange(next)) {
      focusDay.current = focus;
      setDay(next);
    }
  };
  const select = (date: Date) => {
    const next = iso(date);
    if (!unavailable(next)) {
      change(next);
      setOpen(false);
      popup.triggerRef.current?.focus();
    }
  };
  return (
    <div className="ris-field" data-invalid={message ? true : undefined}>
      {label && (
        <label className="ris-label" htmlFor={inputId}>
          {label}
        </label>
      )}
      <div className="ris-datepicker">
        <input
          {...props}
          ref={(node) => {
            inputRef.current = node;
            if (typeof ref === 'function') ref(node);
            else if (ref) ref.current = node;
          }}
          id={inputId}
          readOnly={readOnly}
          placeholder={placeholder}
          value={current}
          disabled={disabled}
          className={`ris-input ${className}`}
          aria-invalid={message ? true : undefined}
          aria-describedby={
            [describedBy, message || helperText ? `${inputId}-help` : undefined].filter(Boolean).join(' ') ||
            undefined
          }
          onBlur={(event) => {
            setTouched(true);
            onBlur?.(event);
          }}
          onChange={(event) => change(event.target.value)}
        />
        <button
          ref={popup.triggerRef as React.Ref<HTMLButtonElement>}
          type="button"
          disabled={disabled || readOnly}
          className="ris-btn ris-btn--icon ris-datepicker-toggle"
          aria-label={calendarLabel}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => {
            if (!open) {
              const now = localToday();
              setToday(iso(now));
              focusDay.current = true;
              const initial = parse(current) ?? now;
              const initialIso = iso(initial);
              setDay(
                (!parse(current) && validMin && initialIso < validMin
                  ? parse(validMin)
                  : !parse(current) && validMax && initialIso > validMax
                    ? parse(validMax)
                    : initial) ?? initial,
              );
            }
            setOpen(!open);
          }}
        >
          <svg viewBox="0 0 24 24" stroke="currentColor" fill="none" className="ris-icon" aria-hidden="true">
            <rect x="3" y="5" width="18" height="16" />
            <path d="M3 10h18M8 3v4M16 3v4" />
          </svg>
        </button>
      </div>
      {(message || helperText) && (
        <span
          id={`${inputId}-help`}
          role={message ? 'alert' : undefined}
          className={message ? 'ris-field-error' : 'ris-field-help'}
        >
          {message || helperText}
        </span>
      )}
      {open &&
        day &&
        start &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popup.popupRef as React.Ref<HTMLDivElement>}
            style={popup.popupStyle}
            className="ris-calendar"
            role="dialog"
            aria-modal="true"
            aria-label={calendarLabel}
            onKeyDown={(event) => {
              if (event.key !== 'Tab') return;
              const buttons = Array.from(
                event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'),
              ).filter((button) => button.tabIndex >= 0);
              const firstButton = buttons[0];
              const lastButton = buttons[buttons.length - 1];
              if (event.shiftKey && document.activeElement === firstButton) {
                event.preventDefault();
                lastButton?.focus();
              } else if (!event.shiftKey && document.activeElement === lastButton) {
                event.preventDefault();
                firstButton?.focus();
              }
            }}
          >
            <div className="ris-calendar-head">
              <button
                type="button"
                className="ris-btn ris-btn--icon ris-btn--sm"
                aria-label={previousMonthLabel}
                disabled={!inRange(addMonths(day, -1))}
                onClick={() => move(addMonths(day, -1), false)}
              >
                ‹
              </button>
              <span className="ris-calendar-title" aria-live="polite">
                {formatter.format(day)}
              </span>
              <button
                type="button"
                className="ris-btn ris-btn--icon ris-btn--sm"
                aria-label={nextMonthLabel}
                disabled={!inRange(addMonths(day, 1))}
                onClick={() => move(addMonths(day, 1), false)}
              >
                ›
              </button>
            </div>
            <div
              className="ris-calendar-grid"
              role="grid"
              aria-label={formatter.format(day)}
              onKeyDown={(event) => {
                let next: Date | null = null;
                if (event.key === 'ArrowLeft') next = addDays(day, -1);
                if (event.key === 'ArrowRight') next = addDays(day, 1);
                if (event.key === 'ArrowUp') next = addDays(day, -7);
                if (event.key === 'ArrowDown') next = addDays(day, 7);
                if (event.key === 'Home') next = addDays(day, -((day.getUTCDay() - startWeek + 7) % 7));
                if (event.key === 'End') next = addDays(day, 6 - ((day.getUTCDay() - startWeek + 7) % 7));
                if (event.key === 'PageUp') next = addMonths(day, event.shiftKey ? -12 : -1);
                if (event.key === 'PageDown') next = addMonths(day, event.shiftKey ? 12 : 1);
                if (next) {
                  event.preventDefault();
                  move(next, true);
                }
              }}
            >
              <div className="ris-calendar-row" role="row" style={{ gridColumn: '1 / -1' }}>
                {Array.from({ length: 7 }, (_, index) => {
                  const date = addDays(start, index);
                  return (
                    <div
                      className="ris-calendar-weekday"
                      role="columnheader"
                      aria-label={weekdayLong.format(date)}
                      key={index}
                    >
                      {weekdayShort.format(date)}
                    </div>
                  );
                })}
              </div>
              {Array.from({ length: 6 }, (_, week) => (
                <div className="ris-calendar-row" role="row" key={week} style={{ gridColumn: '1 / -1' }}>
                  {Array.from({ length: 7 }, (_, index) => {
                    const date = addDays(start, week * 7 + index);
                    if (!inRange(date)) return <div role="gridcell" key={index} />;
                    const s = iso(date);
                    return (
                      <div role="gridcell" key={s} aria-selected={s === current}>
                        <button
                          id={`${inputId}-${s}`}
                          type="button"
                          className="ris-calendar-day"
                          data-outside={date.getUTCMonth() !== day.getUTCMonth() ? 'true' : undefined}
                          data-selected={s === current ? 'true' : undefined}
                          aria-pressed={s === current}
                          aria-current={s === today ? 'date' : undefined}
                          tabIndex={s === iso(day) ? 0 : -1}
                          aria-disabled={unavailable(s) || undefined}
                          aria-label={fullDate.format(date)}
                          onClick={() => select(date)}
                        >
                          {date.getUTCDate()}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
});
