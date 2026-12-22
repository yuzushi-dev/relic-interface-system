'use client';

import {
  forwardRef,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type HTMLAttributes,
  type KeyboardEvent,
} from 'react';
import { Closing } from '../utils/useExit.js';
import { createPortal } from 'react-dom';
import { addLayer, isTopLayer, lockScroll, trapTab, type Layer } from '../utils/dialog.js';
import { normalize } from '../utils/normalize.js';

export interface CommandPaletteItem {
  id: string;
  label: string;
  keywords?: string[];
  group?: string;
  disabled?: boolean;
  onSelect: () => void;
}
export interface CommandPaletteProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange'> {
  /** Whether the palette is visible. */
  open: boolean;
  /** Called when visibility should change. */
  onOpenChange: (open: boolean) => void;
  /** Available commands. */
  items: CommandPaletteItem[];
  /** Accessible dialog label. */
  label?: string;
  /** Search input label, also shown as its placeholder. */
  searchLabel?: string;
  /** Empty results message. */
  emptyText?: string;
  /** Label displayed for the Escape key. */
  escLabel?: string;
}
export const CommandPalette = forwardRef<HTMLDivElement, CommandPaletteProps>(function CommandPalette(
  {
    open: wanted,
    onOpenChange,
    items,
    label = 'Command palette',
    searchLabel = 'Search commands',
    emptyText = 'No commands found',
    escLabel = 'ESC',
    onKeyDown,
    className,
    children,
    ...props
  },
  ref,
) {
  const closing = useContext(Closing);
  const open = wanted && !closing;
  const [mounted, setMounted] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef(onOpenChange);
  closeRef.current = onOpenChange;
  useEffect(() => setMounted(true), []);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const id = useId();
  const filtered = items.filter((item) =>
    normalize([item.label, ...(item.keywords ?? [])].join(' ')).includes(normalize(query)),
  );
  const groups = Array.from(new Set(filtered.map((item) => item.group ?? '')));
  const enabled = groups.flatMap((group) =>
    filtered.filter((item) => (item.group ?? '') === group && !item.disabled),
  );
  const current = enabled[Math.min(active, Math.max(0, enabled.length - 1))];
  useEffect(() => {
    if (!open || !mounted) return;
    const previous = document.activeElement as HTMLElement | null;
    const layer: Layer = { contains: () => true, close: () => closeRef.current(false), modal: true };
    const releaseLayer = addLayer(layer);
    const releaseScroll = lockScroll();
    setQuery('');
    setActive(0);
    inputRef.current?.focus();
    const key = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;
      if (dialogRef.current) trapTab(event, dialogRef.current, layer);
      if (event.key === 'Escape' && isTopLayer(layer)) {
        event.preventDefault();
        event.stopPropagation();
        closeRef.current(false);
      }
    };
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('keydown', key);
      releaseLayer();
      releaseScroll();
      if (document.activeElement === document.body || dialogRef.current?.contains(document.activeElement))
        previous?.focus();
    };
  }, [open, mounted]);
  const currentId = current ? `${id}-${filtered.indexOf(current)}` : undefined;
  useEffect(() => {
    if (open && mounted && currentId)
      document.getElementById(currentId)?.scrollIntoView?.({ block: 'nearest' });
  }, [open, mounted, currentId]);
  if (!open || !mounted) return null;
  const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event);
    if (event.defaultPrevented || event.nativeEvent.isComposing || event.target !== inputRef.current) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (enabled.length)
        setActive((active + (event.key === 'ArrowDown' ? 1 : enabled.length - 1)) % enabled.length);
    }
    if (event.key === 'Enter' && current) {
      event.preventDefault();
      current.onSelect();
      onOpenChange(false);
    }
  };
  return createPortal(
    <div
      className="ris-modal-backdrop ris-cmdk-backdrop"
      style={{ zIndex: 300 }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onOpenChange(false);
      }}
    >
      <div
        {...props}
        ref={(el) => {
          dialogRef.current = el;
          if (typeof ref === 'function') ref(el);
          else if (ref) ref.current = el;
        }}
        tabIndex={-1}
        className={['ris-cmdk', className].filter(Boolean).join(' ')}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onKeyDown={keyDown}
      >
        <div className="ris-cmdk-input">
          <input
            ref={inputRef}
            role="combobox"
            aria-label={searchLabel}
            placeholder={searchLabel}
            aria-expanded="true"
            aria-controls={`${id}-list`}
            aria-activedescendant={current ? `${id}-${filtered.indexOf(current)}` : undefined}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
          />
          <span className="ris-kbd" aria-hidden="true">
            {escLabel}
          </span>
        </div>
        <div role="listbox" aria-label={label} id={`${id}-list`} className="ris-cmdk-list">
          {groups.map((group, groupIndex) => (
            <div key={group} role="group" aria-labelledby={`${id}-group-${groupIndex}`}>
              <div className="ris-cmdk-group" id={`${id}-group-${groupIndex}`}>
                {group || label}
              </div>
              {filtered
                .filter((item) => (item.group ?? '') === group)
                .map((item) => (
                  <div
                    key={item.id}
                    id={`${id}-${filtered.indexOf(item)}`}
                    role="option"
                    aria-selected={item === current}
                    aria-disabled={item.disabled || undefined}
                    className="ris-cmdk-item"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      if (!item.disabled) {
                        item.onSelect();
                        onOpenChange(false);
                      }
                    }}
                  >
                    {item.label}
                  </div>
                ))}
            </div>
          ))}
        </div>
        {!filtered.length && (
          <div className="ris-cmdk-empty" role="status">
            {emptyText}
          </div>
        )}
        {children}
      </div>
    </div>,
    document.body,
  );
});
export function useCommandPaletteHotkey(onToggle: () => void): void {
  useEffect(() => {
    const listener = (event: globalThis.KeyboardEvent) => {
      if (!event.repeat && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        onToggle();
      }
    };
    document.addEventListener('keydown', listener);
    return () => document.removeEventListener('keydown', listener);
  }, [onToggle]);
}
