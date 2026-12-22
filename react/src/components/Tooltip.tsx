'use client';

import React, { forwardRef, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePopup, type PopupPlacement } from '../utils/usePopup.js';

export interface TooltipProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** Supplementary text. */
  content: string;
  /** Delay before showing, in milliseconds. */
  delay?: number;
  /** Popup placement. */
  placement?: PopupPlacement;
}

export const Tooltip = forwardRef<HTMLSpanElement, TooltipProps>(function Tooltip(
  {
    content,
    delay = 400,
    placement = 'top',
    children,
    className = '',
    onMouseEnter,
    onMouseLeave,
    onFocus,
    onBlur,
    ...props
  },
  ref,
) {
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const id = useId();
  const { triggerRef, popupRef, popupStyle } = usePopup({ open, onClose: () => setOpen(false), placement, passive: true });
  const cancel = () => {
    if (timer.current !== undefined) clearTimeout(timer.current);
  };
  const show = () => {
    cancel();
    if (!content.trim()) return;
    timer.current = setTimeout(() => setOpen(true), Math.max(0, delay));
  };
  const hide = () => {
    cancel();
    timer.current = setTimeout(() => setOpen(false), 100);
  };
  useEffect(() => () => cancel(), []);
  const child = React.isValidElement<{ 'aria-describedby'?: string }>(children)
    ? React.cloneElement(children, {
        'aria-describedby':
          [children.props['aria-describedby'], open ? id : undefined].filter(Boolean).join(' ') || undefined,
      })
    : children;
  return (
    <span
      ref={ref}
      className={className}
      {...props}
      onMouseEnter={(e) => {
        if (!e.currentTarget.contains(e.target as Node)) return;
        onMouseEnter?.(e);
        show();
      }}
      onMouseLeave={(e) => {
        if (!e.currentTarget.contains(e.target as Node)) return;
        onMouseLeave?.(e);
        hide();
      }}
      onFocus={(e) => {
        if (!e.currentTarget.contains(e.target as Node)) return;
        onFocus?.(e);
        show();
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.target as Node)) return;
        onBlur?.(e);
        hide();
      }}
    >
      <span
        ref={triggerRef as React.RefObject<HTMLSpanElement>}
        style={{ display: 'inline-flex' }}
        onMouseEnter={() => open && cancel()}
      >
        {child}
      </span>
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <span
            ref={popupRef as React.RefObject<HTMLSpanElement>}
            id={id}
            role="tooltip"
            className="ris-tooltip"
            style={popupStyle}
            onMouseEnter={cancel}
            onMouseLeave={hide}
          >
            {content}
          </span>,
          document.body,
        )}
    </span>
  );
});
