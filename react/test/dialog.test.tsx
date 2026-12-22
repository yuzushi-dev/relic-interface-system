import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode, useState } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { CommandPalette, Modal, Popover, Sheet, Tooltip } from '../src/index.js';
import { lockScroll, tabStops } from '../src/utils/dialog.js';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  document.body.innerHTML = '';
  document.body.style.overflow = '';
});
const settle = () => act(() => void vi.advanceTimersByTime(400));
const key = (init: KeyboardEventInit) => fireEvent.keyDown(document.activeElement ?? document.body, init);

for (const [name, Dialog] of [
  ['Modal', Modal],
  ['Sheet', Sheet],
] as const) {
  function Example({ closeOnEsc = true, empty = false }: { closeOnEsc?: boolean; empty?: boolean }) {
    const [open, setOpen] = useState(false);
    const [, tick] = useState(0);
    return (
      <>
        <button onClick={() => setOpen(true)}>Open</button>
        <Dialog
          open={open}
          onClose={() => setOpen(false)}
          title="Title"
          closeLabel="Chiudi"
          showCloseButton={!empty}
          closeOnEsc={closeOnEsc}
        >
          {empty ? (
            'Nothing to focus'
          ) : (
            <>
              <input type="hidden" name="h" />
              <button onClick={() => tick((n) => n + 1)}>Rerender</button>
              <button>Last</button>
              <input type="hidden" name="h2" />
            </>
          )}
        </Dialog>
      </>
    );
  }
  const openIt = () => {
    const trigger = screen.getByText('Open');
    trigger.focus();
    fireEvent.click(trigger);
    settle();
    return trigger;
  };

  it(`${name}: moves focus in, wraps Tab past hidden inputs, and gives focus back`, () => {
    render(<Example />);
    const trigger = openIt();
    const close = screen.getByRole('button', { name: 'Chiudi' });
    expect(document.activeElement).toBe(close);
    expect(document.body.style.overflow).toBe('hidden');
    screen.getByText('Last').focus();
    key({ key: 'Tab' });
    expect(document.activeElement).toBe(close);
    key({ key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(screen.getByText('Last'));
    key({ key: 'Escape' });
    settle();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(document.body.style.overflow).toBe('');
  });

  it(`${name}: pulls Tab back from outside and keeps focus when the parent renders again`, () => {
    render(<Example />);
    openIt();
    (document.activeElement as HTMLElement).blur();
    key({ key: 'Tab' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Chiudi' }));
    screen.getByText('Rerender').focus();
    fireEvent.click(screen.getByText('Rerender'));
    settle();
    expect(document.activeElement).toBe(screen.getByText('Rerender'));
  });

  it(`${name}: focuses itself when empty, and ignores Escape if told to or while composing`, () => {
    const { rerender } = render(<Example empty closeOnEsc={false} />);
    openIt();
    expect(document.activeElement).toBe(screen.getByRole('dialog'));
    key({ key: 'Tab' });
    expect(document.activeElement).toBe(screen.getByRole('dialog'));
    key({ key: 'Escape' });
    settle();
    expect(screen.getByRole('dialog')).toBeTruthy();
    rerender(<Example empty />);
    key({ key: 'Escape', isComposing: true });
    settle();
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it(`${name}: unmounting while open releases the page, also in StrictMode`, () => {
    const { unmount } = render(
      <StrictMode>
        <Example />
      </StrictMode>,
    );
    openIt();
    expect(document.body.style.overflow).toBe('hidden');
    unmount();
    expect(document.body.style.overflow).toBe('');
  });
}

it('closes one layer per Escape: popover, then palette or sheet below it', () => {
  function Stack() {
    const [sheet, setSheet] = useState(true);
    const [palette, setPalette] = useState(false);
    return (
      <>
        <Sheet open={sheet} onClose={() => setSheet(false)} title="Sheet">
          <Popover label="Filters" trigger="Filter">
            <button onClick={() => setPalette(true)}>Palette</button>
          </Popover>
        </Sheet>
        <CommandPalette
          open={palette}
          onOpenChange={setPalette}
          items={[{ id: 'a', label: 'Alpha', onSelect: () => {} }]}
        />
      </>
    );
  }
  render(<Stack />);
  settle();
  fireEvent.click(screen.getByText('Filter'));
  settle();
  fireEvent.click(screen.getByText('Palette'));
  settle();
  const count = () => document.querySelectorAll('[role="dialog"]').length;
  expect(count()).toBe(3);
  for (const left of [2, 1, 0]) {
    key({ key: 'Escape' });
    settle();
    expect(count()).toBe(left);
  }
  expect(document.body.style.overflow).toBe('');
});

it('a click on empty page returns focus to the trigger, a click on a control does not', () => {
  render(
    <>
      <Popover label="Filters" trigger="Filter">
        <button>Inside</button>
      </Popover>
      <button>Elsewhere</button>
    </>,
  );
  const trigger = screen.getByText('Filter');
  const outside = (target: HTMLElement) => {
    fireEvent.click(trigger);
    settle();
    screen.getByText('Inside').focus();
    fireEvent.pointerDown(target);
    if (target === document.body) (document.activeElement as HTMLElement | null)?.blur();
    else target.focus();
    settle();
    expect(screen.queryByRole('dialog')).toBeNull();
  };
  outside(document.body);
  expect(document.activeElement).toBe(trigger);
  outside(screen.getByText('Elsewhere'));
  expect(document.activeElement).toBe(screen.getByText('Elsewhere'));
});

it('restores the original overflow whatever the release order, once per caller', () => {
  document.body.style.overflow = 'scroll';
  const a = lockScroll();
  const b = lockScroll();
  a();
  a();
  expect(document.body.style.overflow).toBe('hidden');
  b();
  expect(document.body.style.overflow).toBe('scroll');
});

it('lists only real tab stops, with one radio per group', () => {
  document.body.innerHTML = `<div id="r"><a href="#">a</a><button disabled>x</button><input type="hidden">
    <button tabindex="-1">x</button><div hidden><button>x</button></div><div inert><button>x</button></div>
    <input type="radio" name="g" id="r1"><input type="radio" name="g" id="r2" checked>
    <input type="radio" name="k" id="r3"><input type="radio" name="k"><div tabindex="0" id="d"></div></div>`;
  const ids = tabStops(document.getElementById('r') as HTMLElement).map((el) => el.id || el.tagName);
  expect(ids).toEqual(['A', 'r2', 'r3', 'd']);
});

it('works inside a shadow root and gives focus back into it', () => {
  const host = document.body.appendChild(document.createElement('div'));
  const shadow = host.attachShadow({ mode: 'open' });
  const trigger = shadow.appendChild(document.createElement('button'));
  const container = shadow.appendChild(document.createElement('div'));
  const ui = (open: boolean) => (
    <Modal open={open} onClose={() => {}} title="T" portalContainer={container}>
      <button>First</button>
      <button>Last</button>
    </Modal>
  );
  const { rerender } = render(ui(false));
  trigger.focus();
  rerender(ui(true));
  settle();
  const buttons = container.querySelectorAll('button');
  const press = (el: Element, shiftKey = false) => fireEvent.keyDown(el, { key: 'Tab', shiftKey, composed: true });
  expect(shadow.activeElement).toBe(buttons[0]);
  buttons[1]?.focus();
  expect(press(buttons[1] as Element)).toBe(true); // not at the edge: the browser moves focus
  expect(shadow.activeElement).toBe(buttons[1]);
  buttons[2]?.focus();
  press(buttons[2] as Element);
  expect(shadow.activeElement).toBe(buttons[0]);
  rerender(ui(false));
  settle();
  expect(shadow.activeElement).toBe(trigger);
});

it('gives focus back to the opener even when a field inside has autoFocus', () => {
  function Example() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button onClick={() => setOpen(true)}>Open</button>
        <Modal open={open} onClose={() => setOpen(false)} title="T">
          <input autoFocus aria-label="Name" />
        </Modal>
      </>
    );
  }
  render(<Example />);
  screen.getByText('Open').focus();
  fireEvent.click(screen.getByText('Open'));
  settle();
  expect(document.activeElement).toBe(screen.getByLabelText('Name'));
  key({ key: 'Escape' });
  settle();
  expect(document.activeElement).toBe(screen.getByText('Open'));
});

it('leaves Tab alone while focus is in a third-party popup above the dialog', () => {
  render(
    <Modal open onClose={() => {}} title="T">
      <button>Inside</button>
    </Modal>,
  );
  settle();
  const foreign = document.body.appendChild(document.createElement('button'));
  foreign.focus();
  expect(key({ key: 'Tab' })).toBe(true);
  expect(document.activeElement).toBe(foreign);
});

it('an open tooltip does not keep a popover below it open, nor breaks the palette trap', () => {
  const { unmount } = render(
    <>
      <Popover label="Filters" trigger="Filter">
        <button>Inside</button>
      </Popover>
      <Tooltip content="Hint" delay={0}>
        <button>Other</button>
      </Tooltip>
    </>,
  );
  fireEvent.click(screen.getByText('Filter'));
  settle();
  fireEvent.mouseEnter(screen.getByText('Other').parentElement?.parentElement as Element);
  settle();
  expect(screen.getByRole('tooltip')).toBeTruthy();
  fireEvent.pointerDown(screen.getByText('Other'));
  settle();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByRole('tooltip')).toBeTruthy();
  unmount();
  render(
    <CommandPalette open onOpenChange={() => {}} items={[]}>
      <Tooltip content="Hint" delay={0}>
        <button>Docs</button>
      </Tooltip>
    </CommandPalette>,
  );
  act(() => screen.getByText('Docs').focus());
  settle();
  expect(screen.getByRole('tooltip')).toBeTruthy();
  key({ key: 'Tab' });
  expect(document.activeElement).toBe(screen.getByRole('combobox'));
});

it('hydrates an initially open popover without errors and focuses it', () => {
  const ui = (
    <Popover label="Filters" trigger="Filter" defaultOpen>
      <button>Inside</button>
    </Popover>
  );
  const box = document.body.appendChild(document.createElement('div'));
  box.innerHTML = renderToString(ui);
  const onRecoverableError = vi.fn();
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  let root: ReturnType<typeof hydrateRoot> | undefined;
  act(() => {
    root = hydrateRoot(box, ui, { onRecoverableError });
  });
  settle();
  expect(onRecoverableError).not.toHaveBeenCalled();
  expect(error).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(screen.getByText('Inside'));
  act(() => root?.unmount());
  error.mockRestore();
});

for (const first of ['palette', 'sheet', 'modal'] as const)
  it(`gives focus back to the first opener when a ${first} hands over to a modal`, () => {
    function Chain() {
      const [step, setStep] = useState(0);
      const next = () => setStep(2);
      return (
        <>
          <button onClick={() => setStep(1)}>Open</button>
          {first === 'palette' && (
            <CommandPalette
              open={step === 1}
              onOpenChange={(open) => !open && setStep((s) => (s === 1 ? 0 : s))}
              items={[{ id: 'a', label: 'Go', onSelect: next }]}
            />
          )}
          {first === 'sheet' && (
            <Sheet open={step === 1} onClose={() => setStep(0)} title="S">
              <button onClick={next}>Go</button>
            </Sheet>
          )}
          {first === 'modal' && (
            <Modal open={step === 1} onClose={() => setStep(0)} title="M">
              <button onClick={next}>Go</button>
            </Modal>
          )}
          <Modal open={step === 2} onClose={() => setStep(0)} title="Final">
            <button>In</button>
          </Modal>
        </>
      );
    }
    render(<Chain />);
    screen.getByText('Open').focus();
    fireEvent.click(screen.getByText('Open'));
    settle();
    if (first === 'palette') key({ key: 'Enter' });
    else {
      screen.getByText('Go').focus();
      fireEvent.click(screen.getByText('Go'));
    }
    settle();
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
    key({ key: 'Escape' });
    settle();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(screen.getByText('Open'));
  });

it('brings Tab back from the page behind the dialog', () => {
  render(
    <>
      <button>Behind</button>
      <Modal open onClose={() => {}} title="T">
        <button>Inside</button>
      </Modal>
    </>,
  );
  settle();
  screen.getByText('Behind').focus();
  key({ key: 'Tab' });
  expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
});

it('in a shadow root, leaves a popup in the page alone and still brings Tab back from behind', () => {
  // Browsers order nodes of different trees arbitrarily: take the unfavourable order
  const compare = Node.prototype.compareDocumentPosition;
  const spy = vi.spyOn(Node.prototype, 'compareDocumentPosition').mockImplementation(function (this: Node, other: Node) {
    const position = compare.call(this, other);
    return position & Node.DOCUMENT_POSITION_DISCONNECTED
      ? Node.DOCUMENT_POSITION_DISCONNECTED | Node.DOCUMENT_POSITION_PRECEDING
      : position;
  });
  try {
    const behind = document.body.appendChild(document.createElement('button'));
    const shadow = document.body.appendChild(document.createElement('div')).attachShadow({ mode: 'open' });
    const container = shadow.appendChild(document.createElement('div'));
    render(
      <Modal open onClose={() => {}} title="T" portalContainer={container}>
        <button>Inside</button>
      </Modal>,
    );
    settle();
    const popup = document.body.appendChild(document.createElement('button'));
    popup.focus();
    expect(fireEvent.keyDown(popup, { key: 'Tab' })).toBe(true);
    expect(document.activeElement).toBe(popup);
    behind.focus();
    expect(fireEvent.keyDown(behind, { key: 'Tab' })).toBe(false);
    expect(container.contains(shadow.activeElement)).toBe(true);
  } finally {
    spy.mockRestore();
  }
});
