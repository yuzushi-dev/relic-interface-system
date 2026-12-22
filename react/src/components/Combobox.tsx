'use client';

import React, { forwardRef, useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { normalize } from '../utils/normalize.js';
import { useFormReset } from '../utils/useFormReset.js';
import { usePopup } from '../utils/usePopup.js';

export interface ComboboxOption {
  value: string;
  label: string;
  disabled?: boolean;
}
export interface ComboboxProps extends Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'value' | 'defaultValue' | 'onChange'
> {
  /** Available choices. */ options: ComboboxOption[];
  /** Selected value. */ value?: string;
  /** Initial selection. */ defaultValue?: string;
  /** Called when selection changes. */ onChange?: (value: string) => void;
  label?: string;
  helperText?: string;
  error?: string;
  clearable?: boolean;
  loading?: boolean;
  emptyText?: string;
  loadingText?: string;
  clearLabel?: string;
  invalidText?: string;
}
export const Combobox = forwardRef<HTMLInputElement, ComboboxProps>(function Combobox(
  {
    options,
    value,
    defaultValue = '',
    onChange,
    label,
    helperText,
    error,
    clearable,
    loading,
    emptyText = 'No results',
    loadingText = 'Loading',
    clearLabel = 'Clear selection',
    invalidText = 'Choose an option',
    id,
    name,
    className = '',
    disabled,
    ...props
  },
  ref,
) {
  const generated = useId();
  const inputId = id || generated;
  const listId = `${inputId}-list`;
  const [internal, setInternal] = useState(defaultValue);
  const selected = value ?? internal;
  const [query, setQuery] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [navigated, setNavigated] = useState(false);
  const { triggerRef, popupRef, popupStyle } = usePopup({
    open,
    matchWidth: true,
    maxHeight: 320,
    onClose: () => {
      setOpen(false);
      setNavigated(false);
      setQuery(null);
    },
  });
  const filtered = loading ? [] : options.filter((o) => normalize(o.label).includes(normalize(query ?? '')));
  const firstEnabled = filtered.findIndex((o) => !o.disabled);
  const activeIndex = filtered[active] && !filtered[active]?.disabled ? active : firstEnabled;
  useEffect(() => {
    if (open && activeIndex >= 0)
      document.getElementById(`${listId}-${activeIndex}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [open, activeIndex, listId]);
  const choose = (v: string) => {
    if (value === undefined) setInternal(v);
    onChange?.(v);
    setQuery(null);
    setOpen(false);
    setNavigated(false);
  };
  useEffect(() => {
    const input = triggerRef.current as HTMLInputElement | null;
    input?.setCustomValidity(
      query !== null && query !== '' && !options.some((o) => o.label === query && o.value === selected)
        ? invalidText
        : '',
    );
  }, [query, selected, options, invalidText, triggerRef]);
  useFormReset(() => (triggerRef.current as HTMLInputElement | null)?.form, () => {
    if (value === undefined) setInternal(defaultValue);
    setQuery(null);
    setOpen(false);
    setNavigated(false);
    onChange?.(defaultValue);
  }, props.form);
  const ownDescription = error ? `${inputId}-error` : helperText ? `${inputId}-help` : undefined;
  const description = [props['aria-describedby'], ownDescription].filter(Boolean).join(' ') || undefined;
  return (
    <div className="ris-field" data-invalid={error ? true : undefined}>
      {label && (
        <label className="ris-label" htmlFor={inputId}>
          {label}
        </label>
      )}
      <div className="ris-combobox">
        <input
          {...props}
          ref={(node) => {
            (triggerRef as React.MutableRefObject<HTMLElement | null>).current = node;
            if (typeof ref === 'function') ref(node);
            else if (ref) ref.current = node;
          }}
          id={inputId}
          disabled={disabled}
          className={`ris-input ${className}`}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-activedescendant={open && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={description}
          value={query ?? options.find((o) => o.value === selected)?.label ?? ''}
          onChange={(e) => {
            setQuery(e.target.value);
            setNavigated(false);
            setActive(0);
            setOpen(true);
          }}
          onClick={(e) => {
            props.onClick?.(e);
            if (!disabled && !props.readOnly) {
              // A click to move the caret must not move the highlight of an open list
              if (!open)
                setActive(
                  Math.max(
                    0,
                    filtered.findIndex((o) => o.value === selected && !o.disabled),
                  ),
                );
              setOpen(true);
            }
          }}
          onBlur={(e) => {
            props.onBlur?.(e);
            if (clearable && query === '' && selected) choose('');
            else setQuery(null);
            setOpen(false);
          }}
          onKeyDown={(e) => {
            props.onKeyDown?.(e);
            if (props.readOnly || e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              setNavigated(true);
              if (disabled) return;
              if (!open) {
                const selectedIndex = filtered.findIndex((o) => o.value === selected && !o.disabled);
                setActive(selectedIndex >= 0 ? selectedIndex : Math.max(0, firstEnabled));
                setOpen(true);
                return;
              }
              setActive((i) => {
                const step = e.key === 'ArrowDown' ? 1 : -1;
                let next = i;
                for (let count = 0; count < filtered.length; count++) {
                  next = (next + step + filtered.length) % filtered.length;
                  if (!filtered[next]?.disabled) return next;
                }
                return i;
              });
            } else if (e.key === 'Enter' && open && !e.nativeEvent.isComposing) {
              if (query === '') {
                e.preventDefault();
                if (clearable) choose('');
                else {
                  setQuery(null);
                  setOpen(false);
                }
                return;
              }
              if (query === null && !navigated) return;
              const option = filtered[activeIndex];
              if (option && !option.disabled) {
                e.preventDefault();
                choose(option.value);
              }
            } else if (e.key === 'Escape') {
              setOpen(false);
              setQuery(null);
            }
          }}
        />
        {name && (
          <input
            type="hidden"
            form={props.form}
            name={name}
            value={options.some((o) => o.value === selected) ? selected : ''}
            disabled={disabled}
          />
        )}
        {clearable && selected && (
          <button
            type="button"
            className="ris-combobox-clear"
            disabled={disabled || props.readOnly}
            aria-label={clearLabel}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              choose('');
              triggerRef.current?.focus();
            }}
          >
            ×
          </button>
        )}
        {open &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              ref={popupRef as React.RefObject<HTMLDivElement>}
              style={popupStyle}
              className="ris-combobox-popup"
            >
              <ul id={listId} role="listbox">
                {filtered.map((o, i) => (
                  <li
                    id={`${listId}-${i}`}
                    key={o.value}
                    className="ris-combobox-option"
                    role="option"
                    data-active={i === activeIndex ? true : undefined}
                    aria-selected={o.value === selected}
                    aria-disabled={o.disabled || undefined}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      if (!o.disabled) choose(o.value);
                    }}
                  >
                    {o.label}
                  </li>
                ))}
              </ul>
              {(loading || !filtered.length) && (
                <span className="ris-combobox-status" role="status" onMouseDown={(e) => e.preventDefault()}>
                  {loading ? loadingText : emptyText}
                </span>
              )}
            </div>,
            document.body,
          )}
      </div>
      {error ? (
        <span id={ownDescription} className="ris-field-error" role="alert">
          {error}
        </span>
      ) : helperText ? (
        <span id={ownDescription} className="ris-field-help">
          {helperText}
        </span>
      ) : null}
    </div>
  );
});
