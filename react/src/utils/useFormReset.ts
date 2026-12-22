import { useEffect, useRef } from 'react';

/** Runs `reset` after the form has really been reset, unless a listener cancelled the event. */
export function useFormReset(
  getForm: () => HTMLFormElement | null | undefined,
  reset: () => void,
  formId?: string,
): void {
  const latest = useRef({ getForm, reset });
  latest.current = { getForm, reset };
  useEffect(() => {
    const form = latest.current.getForm();
    let timer: ReturnType<typeof setTimeout> | undefined;
    // A task, not a microtask: on a real click microtasks run between listeners, before React's onReset
    const listener = (event: Event) => {
      timer = setTimeout(() => {
        if (!event.defaultPrevented) latest.current.reset();
      });
    };
    form?.addEventListener('reset', listener);
    return () => {
      clearTimeout(timer);
      form?.removeEventListener('reset', listener);
    };
  }, [formId]);
}
