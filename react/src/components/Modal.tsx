'use client';

import React, { useEffect, useRef, useId, useState } from 'react';
import { Closing } from '../utils/useExit.js';
import { createPortal } from 'react-dom';
import { useDialog } from '../utils/dialog.js';

export interface ModalProps {
  /** Whether the modal is currently open */
  open: boolean;
  /** Callback fired when the modal requests to close (via ESC, backdrop click, or close button) */
  onClose: () => void;
  /** Modal header title */
  title?: React.ReactNode;
  /** Optional secondary subtitle or system ID */
  subtitle?: React.ReactNode;
  /** Optional header actions */
  actions?: React.ReactNode;
  /** Optional footer content rendered inside .ris-modal-foot */
  footer?: React.ReactNode;
  /** Main dialog body content */
  children: React.ReactNode;
  /** Whether pressing Escape key closes the modal (default: true) */
  closeOnEsc?: boolean;
  /** Whether clicking the backdrop closes the modal (default: true) */
  closeOnBackdrop?: boolean;
  /** Whether to render the default tactical close button (default: true) */
  showCloseButton?: boolean;
  /** Accessible name of the close button */
  closeLabel?: string;
  /** Max width tier: sm (420px), md (560px default), lg (840px), full */
  size?: 'sm' | 'md' | 'lg' | 'full';
  /** Optional DOM container to portal the modal into (defaults to document.body) */
  portalContainer?: HTMLElement | null;
  /** Additional CSS class for the modal dialog window */
  className?: string;
  /** Inline styles for the modal dialog window */
  style?: React.CSSProperties;
}

const SIZE_WIDTHS: Record<'sm' | 'md' | 'lg' | 'full', string> = {
  sm: 'min(420px, calc(100vw - 32px))',
  md: 'min(560px, calc(100vw - 32px))',
  lg: 'min(840px, calc(100vw - 32px))',
  full: 'min(1180px, calc(100vw - 32px))',
};

/**
 * Tactical Modal Dialog component (`.ris-modal`).
 * Adheres to tactical micro-motion principles:
 * - 240ms enter animation (`var(--ris-dur-enter)`), scale(0.96) → scale(1)
 * - Centered transform origin
 * - Strictly no ease-in on entrance (uses `--ris-ease-out`)
 * - Robust focus trap with auto-focus and restoration to previous active element
 * - ESC listener and backdrop dismissal
 * - Scroll-locking on body while active
 */
export const Modal: React.FC<ModalProps> = ({
  open: wanted,
  onClose,
  title,
  subtitle,
  actions,
  footer,
  children,
  closeOnEsc = true,
  closeOnBackdrop = true,
  showCloseButton = true,
  closeLabel = 'Close dialog',
  size = 'md',
  portalContainer,
  className = '',
  style,
}) => {
  const closing = React.useContext(Closing);
  const open = wanted && !closing;
  const [mounted, setMounted] = useState(false);
  const [isDismissing, setIsDismissing] = useState(false);
  const modalRef = useRef<HTMLDivElement>(null);
  const generatedId = useId();
  const titleId = `${generatedId}-title`;

  useEffect(() => {
    setMounted(true);
  }, []);

  const handleClose = () => {
    setIsDismissing(true);
    setTimeout(() => {
      setIsDismissing(false);
      onClose();
    }, 140);
  };

  useDialog(modalRef, open, closeOnEsc, handleClose);

  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (closeOnBackdrop && e.target === e.currentTarget) {
      handleClose();
    }
  };

  if (closing || !mounted || (!open && !isDismissing)) {
    return null;
  }

  const targetContainer = portalContainer || (typeof document !== 'undefined' ? document.body : null);
  if (!targetContainer) return null;

  return createPortal(
    <div
      className="ris-modal-backdrop"
      onClick={handleBackdropClick}
      style={{
        opacity: isDismissing ? 0 : 1,
        transition: 'opacity var(--ris-dur-fast, 140ms) var(--ris-ease-snap, cubic-bezier(0.16, 1, 0.3, 1))',
      }}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
        className={`ris-modal ${className}`.trim()}
        style={{
          width: SIZE_WIDTHS[size],
          transform: isDismissing ? 'scale(0.96)' : undefined,
          opacity: isDismissing ? 0 : undefined,
          transition: isDismissing ? 'transform var(--ris-dur-fast, 140ms) var(--ris-ease-snap), opacity var(--ris-dur-fast, 140ms) var(--ris-ease-snap)' : undefined,
          ...style,
        }}
      >
        {(title || actions || showCloseButton) && (
          <header className="ris-modal-head">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
              {title && (
                <span
                  id={titleId}
                  style={{
                    fontFamily: 'var(--ris-font-display)',
                    fontSize: 'var(--ris-text-md, 16px)',
                    fontWeight: 'var(--ris-w-bold, 700)',
                    letterSpacing: 'var(--ris-track-wide, 0.08em)',
                    textTransform: 'uppercase',
                    color: 'var(--ris-fg1)',
                  }}
                >
                  {title}
                </span>
              )}
              {subtitle && (
                <span
                  style={{
                    fontFamily: 'var(--ris-font-mono)',
                    fontSize: 'var(--ris-text-xs, 11px)',
                    color: 'var(--ris-fg3)',
                    letterSpacing: '0.04em',
                  }}
                >
                  {subtitle}
                </span>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--ris-s2, 8px)', marginLeft: 'auto' }}>
              {actions}
              {showCloseButton && (
                <button
                  type="button"
                  onClick={handleClose}
                  aria-label={closeLabel}
                  className="ris-btn ris-btn--ghost ris-btn--icon ris-btn--sm"
                >
                  ✕
                </button>
              )}
            </div>
          </header>
        )}

        <div className="ris-modal-body">
          {children}
        </div>

        {footer && (
          <footer className="ris-modal-foot">
            {footer}
          </footer>
        )}
      </div>
    </div>,
    targetContainer
  );
};

Modal.displayName = 'Modal';
