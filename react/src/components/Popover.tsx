'use client';

import React, { forwardRef, useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePopup, type PopupPlacement } from '../utils/usePopup.js';
import { tabStops } from '../utils/dialog.js';

export interface PopoverProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  /** Button text. */
  trigger: React.ReactNode;
  /** Accessible dialog name. */
  label: string;
  /** Extra class for the trigger button. */
  triggerClassName?: string;
  /** Popup placement. */
  placement?: PopupPlacement;
  /** Controlled open state. */
  open?: boolean;
  /** Initial open state. */
  defaultOpen?: boolean;
  /** Reports open state changes. */
  onOpenChange?: (open: boolean) => void;
}

export const Popover = forwardRef<HTMLDivElement, PopoverProps>(function Popover(
  {
    trigger,
    label,
    placement,
    triggerClassName = '',
    open,
    defaultOpen = false,
    onOpenChange,
    children,
    className = '',
    style,
    ...props
  },
  ref,
) {
  // Portals cannot be hydrated: an initially open popup appears after mounting
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [internal, setInternal] = useState(defaultOpen);
  const visible = open ?? internal;
  const setOpen = (next: boolean) => {
    if (open === undefined) setInternal(next);
    onOpenChange?.(next);
  };
  const { triggerRef, popupRef, popupStyle } = usePopup({
    open: visible && mounted,
    onClose: () => setOpen(false),
    placement,
  });
  const id = useId();
  useEffect(() => {
    if (visible && popupStyle.visibility !== 'hidden')
      (popupRef.current ? tabStops(popupRef.current)[0] ?? popupRef.current : null)?.focus();
  }, [visible, mounted, popupRef, popupStyle.visibility]);
  return (
    <div ref={ref} className={className} style={style} {...props}>
      <button
        ref={triggerRef as React.RefObject<HTMLButtonElement>}
        type="button"
        className={`ris-btn ${triggerClassName}`.trim()}
        aria-haspopup="dialog"
        aria-expanded={visible}
        aria-controls={visible ? id : undefined}
        onClick={() => setOpen(!visible)}
      >
        {trigger}
      </button>
      {visible &&
        mounted &&
        createPortal(
          <div
            ref={popupRef as React.RefObject<HTMLDivElement>}
            id={id}
            role="dialog"
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key !== 'Tab' || event.defaultPrevented || !event.currentTarget.contains(event.target as Node)) return;
              const elements = tabStops(event.currentTarget);
              const first = elements[0];
              const last = elements[elements.length - 1];
              if (document.activeElement === event.currentTarget && !event.shiftKey && first) {
                event.preventDefault();
                event.stopPropagation();
                first.focus();
                return;
              }
              if (
                !first ||
                (event.shiftKey && document.activeElement === event.currentTarget) ||
                (event.shiftKey && document.activeElement === first) ||
                (!event.shiftKey && document.activeElement === last)
              ) {
                event.preventDefault();
                event.stopPropagation();
                triggerRef.current?.focus();
                setOpen(false);
              }
            }}
            aria-label={label}
            className="ris-popover"
            style={popupStyle}
          >
            {children}
          </div>,
          document.body,
        )}
    </div>
  );
});
