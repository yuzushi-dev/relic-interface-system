/** HTML counterpart of svg.ts. */
import { setAttrs, type Attrs } from './svg.js';

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  children: (Node | string)[] = [],
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  setAttrs(node, attrs);
  for (const child of children) node.append(child); // A spread fails on very long lists
  return node;
}

/** Marks an element that has its own use for Escape: a popover around it stays open. */
export function captureEscape(node: Element, on: boolean): void {
  node.toggleAttribute('data-captures-escape', on);
}

export const fraction = (value: number, min: number, max: number) =>
  max > min ? Number(((value - min) / (max - min)).toFixed(5)) : 0;

/** At the ends a label stays inside the track instead of being centered on its mark. */
export const edge = (f: number) => (f <= 0 ? 'start' : f >= 1 ? 'end' : undefined);

export const percent = (value: number, min: number, max: number) =>
  `${Number((fraction(value, min, max) * 100).toFixed(3))}%`;
