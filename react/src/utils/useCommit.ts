import { startTransition, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

/** A transition can wait for others, for example a page that is loading: a command must not. */
const PATIENCE = 200;

/** React 19 renders what follows a suspended sibling a moment later. */
const GRACE = 50;

interface Edit<T> {
  start: T;
  /** What the user asked for. The parent can accept it, change it or refuse it. */
  wanted: T;
  /** Transition on screen when the edit ended, and the one that the edit asked for. */
  before: number;
  turn: number;
  /** Last value rendered without a transition: the answer of the parent, also before it is on screen. */
  direct?: { value: T };
  /** Changed value rendered in a transition. It may come from elsewhere: it counts only without a direct one. */
  mixed?: { value: T };
  timer?: ReturnType<typeof setTimeout>;
  /** The parent had its time to answer. From here on any other value comes from elsewhere. */
  closed?: boolean;
}

/**
 * Reports a finished change with the value that the parent accepted.
 *
 * Whether a controlled value was accepted is known only after React has rendered what `onChange` did.
 * A transition is rendered after every update already waiting, so its effect sees the final value.
 * When the transition is held back, an urgent render takes its place.
 *
 * The answer is read while rendering and told once it is on screen: a Suspense boundary can keep it waiting.
 * If the boundary hides the control so that it is not even rendered, nobody can tell an answer from a value
 * that came later from elsewhere: then only the value the user asked for is told, because a command nobody
 * gave is worse than a missing one. A refused change, or a control removed in the meantime, reports nothing.
 */
export function useCommit<T>(value: T, same: (a: T, b: T) => boolean, commit?: (value: T) => void) {
  const pending = useRef<Edit<T> | undefined>(undefined);
  const wanted = useRef<{ value: T } | undefined>(undefined);
  const turns = useRef(0);
  const [turn, take] = useState(0);
  const [late, hurry] = useState<Edit<T> | undefined>(undefined);
  const [, render] = useState(0);
  const shown = useRef({ value, commit, turn });

  const waiting = pending.current;
  if (waiting && !waiting.closed) {
    if (turn === waiting.before) waiting.direct = { value };
    else if (!same(waiting.start, value)) waiting.mixed = { value };
  }

  const [api] = useState(() => {
    /** The parent answered with a value that is not on screen yet. */
    const unseen = ({ start, direct }: Edit<T>) =>
      !!direct && !same(direct.value, start) && !same(direct.value, shown.current.value);
    /** Closes the change that is waiting, if any, and reports the value on screen when it is the answer. */
    const settle = () => {
      const edit = pending.current;
      if (!edit) return;
      clearTimeout(edit.timer);
      pending.current = undefined;
      const now = shown.current.value;
      if (same(edit.start, now) || unseen(edit)) return;
      const changed = edit.direct ? !same(edit.direct.value, edit.start) && edit.direct : edit.mixed;
      if (edit.closed && !same((changed || { value: edit.wanted }).value, now)) return;
      shown.current.commit?.(now);
    };
    return {
      unseen,
      settle,
      /** Call it when a change begins: the one before must not be told with a value of the new one. */
      begin() {
        const edit = pending.current;
        if (edit && !unseen(edit) && !same(edit.start, shown.current.value)) settle();
        wanted.current = undefined;
      },
      /** Call it with every value sent to the parent. It takes the place of a change still waiting. */
      want(next: T) {
        settle();
        wanted.current = { value: next };
      },
      /** Call it when a change ends, with the value it started from. */
      finish(start: T) {
        if (!wanted.current) return; // Nothing was asked
        const edit: Edit<T> = { start, wanted: wanted.current.value, before: shown.current.turn, turn: ++turns.current };
        edit.timer = setTimeout(() => {
          edit.timer = setTimeout(() => (edit.closed = true), GRACE);
          // At once, so that the answer is the one of this moment. In a timer React is never rendering
          flushSync(() => hurry(edit));
        }, PATIENCE);
        pending.current = edit;
        render((n) => n + 1); // The answer may have been rendered before the release
        startTransition(() => take(edit.turn));
      },
    };
  });
  useEffect(() => {
    shown.current = { value, commit, turn };
    const edit = pending.current;
    if (!edit || api.unseen(edit)) return;
    // In the urgent render an unchanged value may still arrive with the transition
    if (turn >= edit.turn || (late === edit && !same(edit.start, value))) api.settle();
  });
  useEffect(
    () => () => {
      clearTimeout(pending.current?.timer);
      pending.current = undefined;
    },
    [],
  );
  return api;
}
