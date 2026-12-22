import { act, fireEvent, render, screen } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { expect, it, vi } from 'vitest';
import { usePopup } from '../src/utils/usePopup.js';

function Example({ matchWidth = false }: { matchWidth?: boolean }) {
  const [open, setOpen] = useState(false);
  const { triggerRef, popupRef, popupStyle } = usePopup({ open, onClose: () => setOpen(false), matchWidth });
  return (
    <>
      <button ref={triggerRef as React.RefObject<HTMLButtonElement>} onClick={() => setOpen(!open)}>
        Trigger
      </button>
      {open && (
        <div ref={popupRef as React.RefObject<HTMLDivElement>} style={popupStyle} role="dialog">
          <button>Inside</button>
        </div>
      )}
    </>
  );
}

it('positions with gap, margin, max height and matching width and responds to resize observation', () => {
  let resize = () => {};
  const disconnect = vi.fn();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(cb: () => void) {
        resize = cb;
      }
      observe() {}
      disconnect = disconnect;
    },
  );
  const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.tagName === 'BUTTON'
      ? DOMRect.fromRect({ x: 20, y: 30, width: 100, height: 20 })
      : DOMRect.fromRect({ width: 50, height: 40 });
  });
  const { unmount } = render(<Example matchWidth />);
  fireEvent.click(screen.getByText('Trigger'));
  const popup = screen.getByRole('dialog');
  expect(popup.style.left).toBe('20px');
  expect(popup.style.top).toBe('54px');
  expect(popup.style.minWidth).toBe('100px');
  expect(popup.style.overflowY).toBe('auto');
  expect(popup.style.maxHeight).toBe(`${window.innerHeight - 8 - 54}px`);
  act(() => resize());
  expect(rect.mock.calls.length).toBeGreaterThanOrEqual(4);
  unmount();
  expect(disconnect).toHaveBeenCalled();
  rect.mockRestore();
  vi.unstubAllGlobals();
});

it('restores focus on Escape only when focus is inside, and does not steal outside focus', () => {
  render(
    <>
      <Example />
      <input aria-label="outside" />
    </>,
  );
  fireEvent.click(screen.getByText('Trigger'));
  screen.getByText('Inside').focus();
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(document.activeElement).toBe(screen.getByText('Trigger'));
  fireEvent.click(screen.getByText('Trigger'));
  const outside = screen.getByLabelText('outside');
  outside.focus();
  fireEvent.pointerDown(outside);
  expect(document.activeElement).toBe(outside);
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('flips above the trigger when there is insufficient space below', () => {
  const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.tagName === 'BUTTON'
      ? DOMRect.fromRect({ x: 20, y: window.innerHeight - 30, width: 100, height: 20 })
      : DOMRect.fromRect({ width: 50, height: 40 });
  });
  render(<Example />);
  fireEvent.click(screen.getByText('Trigger'));
  expect(screen.getByRole('dialog').style.top).toBe(`${window.innerHeight - 74}px`);
  rect.mockRestore();
});

it('never hides the popup, so an effect can focus it on the first open', () => {
  const styles: (string | undefined)[] = [];
  function Focusing() {
    const [open, setOpen] = useState(false);
    const { triggerRef, popupRef, popupStyle } = usePopup({ open, onClose: () => setOpen(false) });
    if (open) styles.push(popupStyle.visibility);
    useEffect(() => {
      if (open) popupRef.current?.focus();
    }, [open, popupRef]);
    return (
      <>
        <button ref={triggerRef as React.RefObject<HTMLButtonElement>} onClick={() => setOpen(!open)}>
          Toggle
        </button>
        {open && (
          <div
            ref={popupRef as React.RefObject<HTMLDivElement>}
            tabIndex={-1}
            style={popupStyle}
            data-testid="popup"
          />
        )}
      </>
    );
  }
  render(<Focusing />);
  fireEvent.click(screen.getByText('Toggle'));
  expect(document.activeElement).toBe(screen.getByTestId('popup'));
  // jsdom focuses hidden elements, browsers do not: check every render, the first included
  expect(styles.length).toBeGreaterThan(0);
  expect(styles).not.toContain('hidden');
});

it('limits a tall popup to the larger space without covering its trigger', () => {
  const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return this.tagName === 'BUTTON'
      ? DOMRect.fromRect({ x: 20, y: 300, width: 100, height: 20 })
      : DOMRect.fromRect({ width: 100, height: 2000 });
  });
  render(<Example />);
  fireEvent.click(screen.getByText('Trigger'));
  const popup = screen.getByRole('dialog');
  expect(popup.style.top).toBe('324px');
  expect(popup.style.maxHeight).toBe(`${window.innerHeight - 332}px`);
  rect.mockRestore();
});

it('does not dismiss on Escape during IME composition', () => {
  render(<Example />);
  fireEvent.click(screen.getByText('Trigger'));
  fireEvent.keyDown(document, { key: 'Escape', isComposing: true });
  expect(screen.getByRole('dialog')).toBeTruthy();
});
