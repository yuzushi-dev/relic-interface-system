/**
 * One edit of a value, from the first key or press to the release. It tells a change in progress
 * from a finished one, which is what a device command, a request or an undo step needs.
 */

const KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown']);

export const isRangeKey = (event: { key: string; altKey: boolean; ctrlKey: boolean; metaKey: boolean }) =>
  KEYS.has(event.key) && !event.altKey && !event.ctrlKey && !event.metaKey;

export class Gesture<T> {
  #start: T | undefined;
  #pointer: number | undefined;
  #cancelled = false;

  constructor(
    private readonly same: (a: T, b: T) => boolean,
    private readonly commit: (value: T, start: T) => void,
    private readonly opened?: () => void,
  ) {}

  /** An edit is in progress and can still be cancelled. */
  get active(): boolean {
    return this.#start !== undefined && !this.#cancelled;
  }
  /** The key or button of a cancelled edit is still down: ignore what it does. */
  get cancelled(): boolean {
    return this.#cancelled;
  }
  get start(): T | undefined {
    return this.#start;
  }
  owns(pointerId: number): boolean {
    return this.#pointer === pointerId;
  }
  get byPointer(): boolean {
    return this.#pointer !== undefined;
  }
  begin(value: T, pointerId?: number) {
    if (this.#start !== undefined) return;
    this.opened?.();
    this.#start = value;
    this.#pointer = pointerId;
  }
  /** Returns the value to go back to. */
  cancel(): T | undefined {
    this.#cancelled = true;
    return this.#start;
  }
  /** Ends the edit; reports it when it was not cancelled and something changed. */
  end(value: T) {
    const start = this.#start;
    const report = this.active && !this.same(start as T, value);
    this.#start = undefined;
    this.#pointer = undefined;
    this.#cancelled = false;
    if (report) this.commit(value, start as T);
  }
}
