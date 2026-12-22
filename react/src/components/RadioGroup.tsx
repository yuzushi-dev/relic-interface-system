'use client';
import React, { forwardRef, useEffect, useId, useRef, useState } from 'react';
import { useFormReset } from '../utils/useFormReset.js';
export interface RadioOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
}
export interface RadioGroupProps extends Omit<
  React.FieldsetHTMLAttributes<HTMLFieldSetElement>,
  'onChange' | 'defaultValue'
> {
  /** Group legend. */ legend: string;
  /** Available choices. */ options: RadioOption[];
  /** Selected value. */ value?: string;
  /** Initial selection. */ defaultValue?: string;
  /** Selection callback. */ onChange?: (value: string) => void;
  /** Form field name. */ name?: string;
  /** Require a selection. */ required?: boolean;
  /** Helper text. */ helperText?: string;
  /** Validation error. */ error?: string;
}
export const RadioGroup = forwardRef<HTMLFieldSetElement, RadioGroupProps>(function RadioGroup(
  {
    legend,
    options,
    value,
    defaultValue,
    onChange,
    name,
    required,
    helperText,
    error,
    className = '',
    ...props
  },
  ref,
) {
  const id = useId();
  const fieldset = useRef<HTMLFieldSetElement | null>(null);
  useEffect(() => {
    if (name !== undefined) return;
    const form = fieldset.current?.form;
    const removeGeneratedName = (event: Event) => (event as FormDataEvent).formData.delete(id);
    form?.addEventListener('formdata', removeGeneratedName);
    return () => form?.removeEventListener('formdata', removeGeneratedName);
  }, [name, id, props.form]);
  useFormReset(() => fieldset.current?.form, () => {
    if (value === undefined) setInternal(defaultValue);
    else fieldset.current?.querySelectorAll('input[type="radio"]').forEach((node) => {
      const radio = node as HTMLInputElement;
      radio.checked = radio.value === value;
    });
    if (defaultValue !== undefined) onChange?.(defaultValue);
  }, props.form);
  const [internal, setInternal] = useState(defaultValue);
  const selected = value ?? internal;
  const descriptionId = `${id}-help`;
  return (
    <fieldset
      {...props}
      ref={(node) => {
        fieldset.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
      }}
      role="radiogroup"
      className={`ris-fieldset ${className}`.trim()}
      aria-describedby={
        [props['aria-describedby'], error || helperText ? descriptionId : undefined]
          .filter(Boolean)
          .join(' ') || undefined
      }
    >
      <legend className="ris-label">{legend}</legend>
      {options.map((option, index) => (
        <label className="ris-radio" key={option.value}>
          <input
            type="radio"
            name={name ?? id}
            required={required}
            value={option.value}
            disabled={option.disabled}
            checked={selected === option.value}
            aria-describedby={option.description ? `${id}-${index}` : undefined}
            onChange={() => {
              if (value === undefined) setInternal(option.value);
              onChange?.(option.value);
            }}
          />
          <span className="ris-check-label">
            {option.label}
            {option.description && (
              <small className="ris-field-help" id={`${id}-${index}`}>
                {option.description}
              </small>
            )}
          </span>
        </label>
      ))}
      {(error || helperText) && (
        <span
          id={descriptionId}
          className={error ? 'ris-field-error' : 'ris-field-help'}
          role={error ? 'alert' : undefined}
        >
          {error || helperText}
        </span>
      )}
    </fieldset>
  );
});
