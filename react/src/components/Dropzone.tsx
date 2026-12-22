'use client';

import React, { forwardRef, useEffect, useId, useRef, useState } from 'react';

export interface RejectedFile {
  file: File;
  reason: 'type' | 'size' | 'count';
}
export interface DropzoneProps extends Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'type' | 'onChange' | 'onDrop'
> {
  /** Visible file selection label. */
  label?: React.ReactNode;
  /** Optional file selection hint. */
  hint?: React.ReactNode;
  /** Maximum file size in bytes. */
  maxSize?: number;
  /** Called with valid files. */
  onFiles: (files: File[]) => void;
  /** Called with invalid files and their reasons. */
  onReject?: (files: RejectedFile[]) => void;
  /** Announcement for rejected files. */
  rejectMessage?: string;
}

function matches(file: File, accept?: string): boolean {
  if (!accept || !accept.trim()) return true;
  return accept.split(',').some((part) => {
    const rule = part.trim().toLowerCase();
    const type = file.type.toLowerCase();
    if (!rule) return false;
    if (rule === '*/*') return true;
    if (rule.startsWith('.')) return file.name.toLowerCase().endsWith(rule);
    if (rule.endsWith('/*')) return type.startsWith(rule.slice(0, -1));
    return type === rule;
  });
}

export const Dropzone = forwardRef<HTMLInputElement, DropzoneProps>(
  (
    {
      label = 'Choose or drop files',
      hint,
      maxSize,
      onFiles,
      onReject,
      rejectMessage = 'Some files were rejected.',
      accept,
      multiple,
      disabled,
      className = '',
      style,
      id,
      'aria-describedby': describedBy,
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const inputRef = useRef<HTMLInputElement | null>(null);
    // Copies, not the FileList: clearing the input empties that list too
    const kept = useRef<File[]>([]);
    const write = (files: File[]) => {
      if (!inputRef.current || typeof DataTransfer === 'undefined') return;
      const transfer = new DataTransfer();
      files.forEach((file) => transfer.items.add(file));
      inputRef.current.files = transfer.files;
    };
    const restore = useRef(() => {});
    restore.current = () => write(kept.current);
    useEffect(() => {
      const input = inputRef.current;
      const onCancel = () => restore.current();
      input?.addEventListener('cancel', onCancel);
      return () => input?.removeEventListener('cancel', onCancel);
    }, []);
    const [drag, setDrag] = useState(false);
    const [error, setError] = useState(false);
    const inputId = id || generatedId;
    const handleFiles = (files: File[], dropped = false) => {
      const accepted: File[] = [];
      const rejected: RejectedFile[] = [];
      files.forEach((file) => {
        const reason = !matches(file, accept)
          ? 'type'
          : maxSize !== undefined && file.size > maxSize
            ? 'size'
            : !multiple && accepted.length > 0
              ? 'count'
              : undefined;
        if (reason) rejected.push({ file, reason });
        else accepted.push(file);
      });
      // Nothing usable: the previous choice stays, and the form never submits a rejected file
      if (accepted.length) {
        if (dropped || rejected.length) write(accepted);
      } else if (!dropped) write(kept.current);
      setError(rejected.length > 0);
      if (accepted.length) onFiles(accepted);
      if (rejected.length) onReject?.(rejected);
    };
    return (
      <div
        className={`ris-dropzone ${className}`.trim()}
        style={{ ...style, position: 'relative' }}
        data-drag={drag || undefined}
        aria-disabled={disabled || undefined}
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setDrag(true);
        }}
        onDragLeave={(event) => {
          event.preventDefault();
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDrag(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDrag(false);
          if (!disabled) handleFiles(Array.from(event.dataTransfer.files), true);
        }}
      >
        <label htmlFor={inputId}>
          <input
            {...props}
            ref={(node) => {
              inputRef.current = node;
              if (typeof ref === 'function') ref(node);
              else if (ref) ref.current = node;
            }}
            id={inputId}
            type="file"
            accept={accept}
            multiple={multiple}
            disabled={disabled}
            aria-describedby={
              [describedBy, hint ? `${inputId}-hint` : undefined, error ? `${inputId}-error` : undefined]
                .filter(Boolean)
                .join(' ') || undefined
            }
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              opacity: 0,
              cursor: disabled ? 'not-allowed' : 'pointer',
            }}
            onClick={(event) => {
              props.onClick?.(event);
              if (event.defaultPrevented) return;
              // Cleared so that choosing the same file again is still a change; put back on cancel
              // (the second click of a double click finds it already empty)
              if (event.detail < 2) kept.current = Array.from(event.currentTarget.files ?? []);
              event.currentTarget.value = '';
            }}
            onChange={(event) => handleFiles(Array.from(event.currentTarget.files ?? []))}
          />
          {label}
        </label>
        {hint && (
          <span className="hint" id={`${inputId}-hint`}>
            {hint}
          </span>
        )}
        {error && (
          <span className="ris-field-error" id={`${inputId}-error`} role="alert">
            {rejectMessage}
          </span>
        )}
      </div>
    );
  },
);
Dropzone.displayName = 'Dropzone';
