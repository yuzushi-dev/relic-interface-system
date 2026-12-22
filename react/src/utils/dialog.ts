'use client';

import { useEffect, useRef, type RefObject } from 'react';

/** An open overlay. Escape, Tab trapping and outside clicks belong to the top one only. */
export interface Layer {
  /** True when a pointer target belongs to this layer. Modal layers own the whole page. */
  contains: (target: Node) => boolean;
  close: () => void;
  /** Returns focus to where the layer was opened from. */
  restoreFocus?: () => void;
  /** Traps Tab. A popup opened above it does not suspend the trap. */
  modal?: boolean;
  /** Targets that belong to this layer but are still outside the ones below it: a tooltip's trigger. */
  passes?: (target: Node) => boolean;
}
const layers: Layer[] = [];

/** Registers an overlay and returns its release function. */
export function addLayer(layer: Layer): () => void {
  layers.push(layer);
  return () => {
    const index = layers.indexOf(layer);
    if (index >= 0) layers.splice(index, 1);
  };
}
export function isTopLayer(layer: Layer): boolean {
  return layers[layers.length - 1] === layer;
}
/** Closes from the top down every layer the target is outside of. */
export function closeOutside(target: Node): void {
  const active = document.activeElement;
  const outside: Layer[] = [];
  for (let i = layers.length - 1; i >= 0; i--) {
    const layer = layers[i];
    if (!layer) break;
    if (layer.passes?.(target)) continue;
    if (layer.contains(target)) break;
    outside.push(layer);
  }
  const hadFocus = !!active && outside.some((layer) => layer.contains(active));
  outside.forEach((layer) => layer.close());
  // Clicking bare page drops focus on <body>: once the click has settled, bring it back
  if (hadFocus)
    setTimeout(() => {
      if (isFocusLost()) outside[outside.length - 1]?.restoreFocus?.();
    });
}
export function isFocusLost(): boolean {
  return !document.activeElement || document.activeElement === document.body || !!document.activeElement.closest('[inert]');
}
/** The focused element, looking inside open shadow roots. */
function focusedElement(): HTMLElement | null {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  return active as HTMLElement | null;
}
function focusWithin(root: HTMLElement): Element | null {
  const active = (root.getRootNode() as Document | ShadowRoot).activeElement;
  return active && root.contains(active) ? active : null;
}

let locks = 0;
let overflow = '';
/** Locks page scroll until every caller has released it, in any order. */
export function lockScroll(): () => void {
  if (locks++ === 0) {
    overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    if (--locks === 0) document.body.style.overflow = overflow;
  };
}

const TABBABLE =
  'a[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), summary, [tabindex]';

/** The elements Tab really stops at, in DOM order: visible, and one radio per group. */
export function tabStops(root: HTMLElement): HTMLElement[] {
  const all = Array.from(root.querySelectorAll<HTMLElement>(TABBABLE)).filter(
    (el) => el.tabIndex >= 0 && !el.closest('[hidden], [inert]') && (el.checkVisibility?.({ visibilityProperty: true, checkVisibilityCSS: true }) ?? true),
  );
  return all.filter((el) => {
    if (!(el instanceof HTMLInputElement) || el.type !== 'radio' || !el.name) return true;
    const group = all.filter(
      (other): other is HTMLInputElement =>
        other instanceof HTMLInputElement &&
        other.type === 'radio' &&
        other.name === el.name &&
        other.form === el.form,
    );
    return el === (group.find((radio) => radio.checked) ?? group[0]);
  });
}

/** Keeps Tab inside `root` while `layer` is the top modal one. */
export function trapTab(event: KeyboardEvent, root: HTMLElement, layer: Layer): void {
  if (event.key !== 'Tab' || layers.filter((other) => other.modal).pop() !== layer) return;
  const active = focusWithin(root);
  // Compare inside one tree: across shadow roots the order is arbitrary
  let from: Element = root;
  let tree = root.getRootNode() as Document | ShadowRoot;
  while (tree instanceof ShadowRoot && !tree.activeElement) {
    from = tree.host;
    tree = from.getRootNode() as Document | ShadowRoot;
  }
  const focused = tree.activeElement;
  const behind = !!focused && !!(from.compareDocumentPosition(focused) & Node.DOCUMENT_POSITION_PRECEDING);
  // Focus is in something opened above, ours or third party: leave it alone. On the page behind, bring it back
  if (!active && !isFocusLost() && !behind) return;
  const stops = tabStops(root);
  const edge = event.shiftKey ? stops[0] : stops[stops.length - 1];
  if (active && active !== edge && !(event.shiftKey && active === root) && stops.length) return;
  event.preventDefault();
  ((event.shiftKey ? stops[stops.length - 1] : stops[0]) ?? root).focus();
}

/** Modal behaviour shared by Modal and Sheet: scroll lock, focus in and back, Tab trap, Escape. */
export function useDialog(
  ref: RefObject<HTMLElement | null>,
  open: boolean,
  closeOnEsc: boolean,
  onDismiss: () => void,
): void {
  const latest = useRef({ closeOnEsc, onDismiss });
  latest.current = { closeOnEsc, onDismiss };
  // Read while rendering: by the time effects run, an autoFocus field inside has already taken focus
  const opener = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);
  if (open && !wasOpen.current && typeof document !== 'undefined') opener.current = focusedElement();
  wasOpen.current = open;
  useEffect(() => {
    if (!open) return;
    // A layer that closed as this one opened has just given focus back: that is the opener
    const now = focusedElement();
    const previous = now && !isFocusLost() && !ref.current?.contains(now) ? now : opener.current;
    const layer: Layer = { contains: () => true, close: () => latest.current.onDismiss(), modal: true };
    const removeLayer = addLayer(layer);
    const unlock = lockScroll();
    const timer = setTimeout(() => {
      const root = ref.current;
      if (root && isTopLayer(layer) && !focusWithin(root)) (tabStops(root)[0] ?? root).focus();
    }, 50);
    const onKeyDown = (event: KeyboardEvent) => {
      const root = ref.current;
      if (!root || event.defaultPrevented) return;
      if (event.key === 'Escape' && !event.isComposing && isTopLayer(layer) && latest.current.closeOnEsc) {
        event.preventDefault();
        layer.close();
      }
      trapTab(event, root, layer);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
      removeLayer();
      unlock();
      if (isFocusLost() || (ref.current && focusWithin(ref.current))) previous?.focus();
    };
  }, [open, ref]);
}
