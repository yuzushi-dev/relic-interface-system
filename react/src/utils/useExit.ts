'use client';

import { createContext, createElement, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactElement, type RefObject } from 'react';

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;
/** True inside a popup that is leaving: what it opened, portalled elsewhere, leaves with it. */
export const Closing = createContext(false);

export function useExit(wanted: boolean, popupRef: RefObject<HTMLElement | null>, node: ReactElement | null): ReactElement | null {
  const closing = useContext(Closing);
  const open = wanted && !closing;
  const [previous, setPrevious] = useState(open);
  const [opening, setOpening] = useState(0);
  const [gone, setGone] = useState(-1);
  const last = useRef<ReactElement | null>(null);
  // Every opening is a new mount: a quick reopen never revives the node that is leaving
  if (open !== previous) {
    setPrevious(open);
    if (open) setOpening(opening + 1);
  }
  useIsomorphicLayoutEffect(() => {
    if (open) last.current = node;
  });
  useIsomorphicLayoutEffect(() => {
    if (open) return;
    const popup = popupRef.current;
    if (!popup) return;
    popup.setAttribute('inert', '');
    popup.setAttribute('data-closing', '');
    const finish = () => setGone((value) => Math.max(value, opening));
    const animation = popup.getAnimations?.().find((item) => 'animationName' in item && item.animationName === 'ris-pop-out');
    if (!animation) { finish(); return; }
    void animation.finished.then(finish, finish);
    const timer = setTimeout(finish, 500); // The page may have paused its animations
    return () => clearTimeout(timer);
  }, [open, opening, popupRef]);
  const shown = open ? node : gone < opening ? last.current : null;
  return shown ? createElement(Closing.Provider, { key: opening, value: !open }, shown) : null;
}
