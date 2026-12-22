'use client';
import React, { forwardRef, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePopup } from '../utils/usePopup.js';

export interface MenuItem {
  /** Unique item identifier. */
  id: string;
  /** Item label used for typeahead. */
  label: string;
  /** Optional decorative icon. */
  icon?: React.ReactNode;
  /** Keyboard shortcut displayed alongside the item. */
  shortcut?: string;
  /** Destructive action styling. */
  danger?: boolean;
  /** Prevent activation while keeping the item focusable. */
  disabled?: boolean;
  /** Render a separator before this item. */
  separator?: boolean;
  /** Action invoked on activation. */
  onSelect?: () => void;
}
export interface MenuProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onSelect'> {
  /** Button label. */
  label: string;
  /** Menu actions. */
  items: MenuItem[];
  /** Controlled open state. */
  open?: boolean;
  /** Initial open state. */
  defaultOpen?: boolean;
  /** Called when the open state changes. */
  onOpenChange?: (open: boolean) => void;
  /** Accessible name of the menu. */
  menuLabel?: string;
}
export const Menu = forwardRef<HTMLButtonElement, MenuProps>(function Menu(
  {
    label,
    items,
    open,
    defaultOpen = false,
    onOpenChange,
    menuLabel,
    className = '',
    onKeyDown,
    onClick,
    ...props
  },
  ref,
) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [internalOpen, setOpen] = useState(defaultOpen);
  const shown = open ?? internalOpen;
  const setShown = (next: boolean) => {
    if (open === undefined) setOpen(next);
    onOpenChange?.(next);
  };
  const popupOptions = { open: shown && mounted, onClose: () => setShown(false), maxHeight: 320 };
  const { triggerRef, popupRef, popupStyle } = usePopup(popupOptions);
  const id = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const initial = useRef(0);
  useEffect(() => {
    if (shown && popupStyle.visibility !== 'hidden') refs.current[initial.current]?.focus();
  }, [shown, mounted, popupStyle.visibility]);
  const activate = (item: MenuItem) => {
    if (item.disabled) return;
    triggerRef.current?.focus();
    item.onSelect?.();
    setShown(false);
  };
  const focus = (index: number) => {
    if (items.length) refs.current[(index + items.length) % items.length]?.focus();
  };
  return (
    <>
      <button
        {...props}
        type={props.type ?? 'button'}
        ref={(el) => {
          (triggerRef as React.MutableRefObject<HTMLElement | null>).current = el;
          if (typeof ref === 'function') ref(el);
          else if (ref) ref.current = el;
        }}
        className={`ris-btn ${className}`.trim()}
        aria-haspopup="menu"
        aria-expanded={shown}
        aria-controls={shown ? id : undefined}
        onClick={(e) => {
          onClick?.(e);
          if (!e.defaultPrevented) {
            initial.current = 0;
            setShown(!shown);
          }
        }}
        onKeyDown={(e) => {
          onKeyDown?.(e);
          if (!e.defaultPrevented && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            initial.current = e.key === 'ArrowUp' ? Math.max(0, items.length - 1) : 0;
            if (shown) focus(initial.current);
            else setShown(true);
          }
        }}
      >
        {label}
      </button>
      {shown &&
        mounted &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            id={id}
            role="menu"
            aria-label={menuLabel ?? label}
            className="ris-menu"
            ref={popupRef as React.RefObject<HTMLDivElement>}
            style={popupStyle}
            onKeyDown={(e) => {
              if (e.defaultPrevented || !e.currentTarget.contains(e.target as Node)) return;
              const index = refs.current.findIndex((el) => el === document.activeElement);
              if (e.key === 'Tab') {
                e.stopPropagation();
                triggerRef.current?.focus();
                setShown(false);
                return;
              }
              if (e.key === 'ArrowDown') focus(index + 1);
              else if (e.key === 'ArrowUp') focus(index - 1);
              else if (e.key === 'Home') focus(0);
              else if (e.key === 'End') focus(items.length - 1);
              else if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) {
                const offset = [...items.slice(index + 1), ...items.slice(0, index + 1)].findIndex((item) =>
                  item.label.toLocaleLowerCase().startsWith(e.key.toLocaleLowerCase()),
                );
                if (offset >= 0) focus((index + 1 + offset) % items.length);
              } else return;
              e.preventDefault();
              e.stopPropagation();
            }}
          >
            {items.map((item, index) => (
              <React.Fragment key={item.id}>
                {item.separator && <div role="separator" className="ris-menu-sep" />}
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  aria-disabled={item.disabled || undefined}
                  className={`ris-menu-item${item.danger ? ' ris-menu-item--danger' : ''}`}
                  ref={(el) => {
                    refs.current[index] = el;
                  }}
                  onClick={() => activate(item)}
                >
                  {item.icon && <span aria-hidden="true">{item.icon}</span>}
                  <span>{item.label}</span>
                  {item.shortcut && <kbd className="ris-kbd ris-menu-shortcut">{item.shortcut}</kbd>}
                </button>
              </React.Fragment>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
});
Menu.displayName = 'Menu';
