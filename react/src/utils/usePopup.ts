'use client';

import { useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Closing } from './useExit.js';
import { addLayer, closeOutside, isTopLayer, type Layer } from './dialog.js';

export type PopupPlacement = 'bottom' | 'top' | 'right';

interface PopupOptions {
  open: boolean;
  onClose: () => void;
  placement?: PopupPlacement;
  matchWidth?: boolean;
  /** Cap in px, on top of the space available on the chosen side. */
  maxHeight?: number;
  /** A tooltip: pressing its trigger still counts as a click outside the popups below. */
  passive?: boolean;
}

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

// Placed in a layout effect, before paint. Never start from visibility: hidden: React runs a
// component's effects before re-rendering with the position, and hidden elements refuse focus.
const START: CSSProperties = { position: 'fixed', left: 0, top: 0 };

/** Positions a popup and handles dismissal. Render its element in a body portal, only while open. */
export function usePopup({
  open: wanted,
  onClose,
  placement = 'bottom',
  matchWidth = false,
  maxHeight: cap = Infinity,
  passive = false,
}: PopupOptions) {
  const closing = useContext(Closing);
  const open = wanted && !closing;
  const triggerRef = useRef<HTMLElement>(null);
  const popupRef = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [popupStyle, setPopupStyle] = useState(START);

  useIsomorphicLayoutEffect(() => {
    if (!open) {
      setPopupStyle(START);
      return;
    }
    const position = () => {
      const trigger = triggerRef.current;
      const popup = popupRef.current;
      if (!trigger || !popup) return;
      const a = trigger.getBoundingClientRect();
      const b = popup.getBoundingClientRect();
      const width = document.documentElement.clientWidth || window.innerWidth;
      const height = document.documentElement.clientHeight || window.innerHeight;
      const gap = 4;
      const margin = 8;
      // The rect is already limited by the previous maxHeight: ask for the natural height
      const natural = Math.min(
        cap,
        Math.max(b.height, popup.scrollHeight + popup.offsetHeight - popup.clientHeight),
      );
      // Beside the trigger only where it fits, otherwise below: never on top of the trigger
      const fitsRight = a.right + gap + b.width <= width - margin;
      const fitsLeft = a.left - gap - margin >= b.width;
      const side = placement === 'right' && !fitsRight && !fitsLeft ? 'bottom' : placement;
      let left = side === 'right' ? a.right + gap : a.left;
      let top = a.top;
      let from = fitsRight ? '-4px 0' : '4px 0';
      let space = height - 2 * margin;
      if (side !== 'right') {
        const above = Math.max(0, a.top - gap - margin);
        const below = Math.max(0, height - margin - a.bottom - gap);
        const [wanted, other] = side === 'top' ? [above, below] : [below, above];
        const useAbove = (side === 'top') === (wanted >= natural || wanted >= other);
        from = useAbove ? '0 4px' : '0 -4px';
        space = useAbove ? above : below;
        top = useAbove ? a.top - gap - Math.min(natural, space) : a.bottom + gap;
      } else if (!fitsRight) left = a.left - b.width - gap;
      const maxHeight = Math.min(space, cap);
      left = Math.max(margin, Math.min(left, width - margin - b.width));
      if (side === 'right') top = Math.max(margin, Math.min(top, height - margin - Math.min(natural, space)));
      const next: CSSProperties = {
        ...({ '--_pop-from': from } as CSSProperties),
        position: 'fixed',
        left,
        top,
        maxHeight,
        overflowY: 'auto',
        ...(matchWidth ? { minWidth: a.width } : {}),
      };
      Object.assign(popup.style, {
        position: 'fixed',
        left: `${left}px`,
        top: `${top}px`,
        maxHeight: `${maxHeight}px`,
        overflowY: 'auto',
        minWidth: matchWidth ? `${a.width}px` : '',
        visibility: 'visible',
      });
      popup.style.setProperty('--_pop-from', from);
      setPopupStyle(next);
    };
    const restoreFocus = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const focusable = trigger.matches('button, input, select, textarea, a[href], [tabindex]')
        ? trigger
        : trigger.querySelector<HTMLElement>('button, input, select, textarea, a[href], [tabindex]');
      (focusable ?? trigger).focus();
    };
    const layer: Layer = {
      contains: (target) => !!popupRef.current?.contains(target) || !!triggerRef.current?.contains(target),
      close: () => closeRef.current(),
      passes: passive ? (target) => !!triggerRef.current?.contains(target) : undefined,
      restoreFocus,
    };
    const removeLayer = addLayer(layer);
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing || !isTopLayer(layer)) return;
      // Escape first cancels the drag of a slider, or leaves the point inspected on a chart
      if ((event.target as Element | null)?.closest?.('[data-captures-escape]')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const active = document.activeElement;
      const hadFocus = !!active && layer.contains(active);
      layer.close();
      if (hadFocus) restoreFocus();
    };
    const pointer = (event: PointerEvent) => {
      if (isTopLayer(layer)) closeOutside(event.target as Node);
    };
    position();
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(position);
    if (popupRef.current) observer?.observe(popupRef.current);
    if (triggerRef.current) observer?.observe(triggerRef.current);
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    document.addEventListener('keydown', key, true);
    document.addEventListener('pointerdown', pointer, true);
    return () => {
      observer?.disconnect();
      removeLayer();
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
      document.removeEventListener('keydown', key, true);
      document.removeEventListener('pointerdown', pointer, true);
    };
  }, [open, placement, matchWidth, cap, passive]);
  return { triggerRef, popupRef, popupStyle };
}
