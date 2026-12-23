/** Small DOM helpers shared by the charts and the instruments. No framework, safe to import on a server. */

const NS = 'http://www.w3.org/2000/svg';
/** On the page, not in the module: two scripts, or two copies of the package, must not repeat an id. */
const counter = globalThis as { __risUid?: number };

export type Attrs = Record<string, string | number | undefined>;

export function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  children: Node[] = [],
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(NS, tag);
  setAttrs(el, attrs);
  el.append(...children);
  return el;
}

/** `undefined` removes the attribute. An unchanged value is not written: screen readers would repeat it. */
export function setAttrs(el: Element, attrs: Attrs): void {
  for (const [name, value] of Object.entries(attrs)) {
    if (value === undefined) el.removeAttribute(name);
    else if (el.getAttribute(name) !== String(value)) el.setAttribute(name, String(value));
  }
}

export function nextId(prefix: string): string {
  counter.__risUid = (counter.__risUid ?? 0) + 1;
  return `${prefix}-${counter.__risUid}`;
}

export function reducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Runs once, the first time the element is on screen. Returns a cancel function. */
export function whenVisible(el: Element, callback: () => void): () => void {
  if (typeof IntersectionObserver === 'undefined') {
    callback();
    return () => {};
  }
  let done = false;
  const observer = new IntersectionObserver(
    (entries) => {
      if (done || !entries.some((entry) => entry.isIntersecting)) return;
      done = true;
      observer.disconnect();
      callback();
    },
    { threshold: 0.15, rootMargin: '40px' },
  );
  observer.observe(el);
  return () => {
    done = true; // A notification already on its way must not start anything
    observer.disconnect();
  };
}

/**
 * A frame loop that runs only while the element is on screen, and never in a hidden tab
 * (browsers already hold requestAnimationFrame there). `tick` gets the elapsed seconds, so the
 * speed does not depend on the refresh rate of the screen. Returns a stop function.
 */
export function loopWhileVisible(el: Element, tick: (seconds: number) => void): () => void {
  let frame = 0;
  let last = 0;
  let stopped = false;
  const step = (now: number) => {
    // A long pause is not a jump: resume from where the drawing stopped
    tick(last ? Math.min(0.1, Math.max(0, now - last) / 1000) : 0);
    last = now;
    frame = requestAnimationFrame(step);
  };
  const run = (on: boolean) => {
    if (on === frame > 0 || (on && stopped)) return;
    if (on) {
      last = 0;
      frame = requestAnimationFrame(step);
    } else {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  };
  if (typeof IntersectionObserver === 'undefined') {
    run(true);
    return () => {
      stopped = true;
      run(false);
    };
  }
  // Removing the element from the page also counts as leaving the screen
  const observer = new IntersectionObserver((entries) => run(entries[entries.length - 1]!.isIntersecting));
  observer.observe(el);
  return () => {
    stopped = true;
    observer.disconnect();
    run(false);
  };
}
