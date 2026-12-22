import React from "react";
import { Sheet } from "../src/components/Sheet.js";
import { CommandPalette } from "../src/components/CommandPalette.js";
import { Modal } from "../src/components/Modal.js";
import { Tooltip } from "../src/components/Tooltip.js";
import { Menu } from "../src/components/Menu.js";
import { Combobox } from "../src/components/Combobox.js";
import { DatePicker } from "../src/components/DatePicker.js";
import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { Popover } from '../src/components/Popover.js';

it('keeps the closed popover inert until its exit animation finishes', async () => {
  let finish!: () => void;
  const finished = new Promise<void>((resolve) => { finish = resolve; });
  const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'getAnimations');
  Object.defineProperty(HTMLElement.prototype, 'getAnimations', {
    configurable: true, value: () => [{ animationName: 'ris-pop-out', finished }],
  });
  try {
    const { unmount } = render(<Popover trigger="Open" label="Popup"><span id="child">Content</span></Popover>);
    const trigger = screen.getByRole('button', { name: 'Open' });
    trigger.focus();
    fireEvent.click(trigger);
    const popup = screen.getByRole('dialog');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);
    expect(popup.hasAttribute('data-closing')).toBe(true);
    expect(popup.hasAttribute('inert')).toBe(true);
    expect(popup.hasAttribute('aria-hidden')).toBe(false);
    expect(popup.querySelector('#child')).toBeTruthy();
    expect(popup.hasAttribute('id')).toBe(true);
    await act(async () => finish());
    expect(popup.isConnected).toBe(false);
    unmount();
  } finally {
    if (original) Object.defineProperty(HTMLElement.prototype, 'getAnimations', original);
    else Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations');
    vi.restoreAllMocks();
  }
});

it('restores IDs on reopening and ignores the old animation', async () => {
  let finish!: () => void;
  const finished = new Promise<void>((resolve) => { finish = resolve; });
  Object.defineProperty(HTMLElement.prototype, 'getAnimations', { configurable: true, value: () => [{ animationName: 'ris-pop-out', finished }] });
  try {
    const { unmount } = render(<Popover trigger="Open" label="Popup"><span id="child">Content</span></Popover>);
    const trigger = screen.getByRole('button', { name: 'Open' });
    fireEvent.click(trigger);
    const popup = screen.getByRole('dialog');
    const id = popup.id;
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(trigger);
    const reopened = screen.getByRole('dialog');
    expect(reopened).not.toBe(popup);
    expect(reopened.id).toBe(id);
    expect(reopened.querySelector('#child')).toBeTruthy();
    expect(reopened.hasAttribute('inert')).toBe(false);
    await act(async () => finish());
    expect(reopened.isConnected).toBe(true);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(reopened.isConnected).toBe(true);
    expect(reopened.hasAttribute('data-closing')).toBe(true);
    unmount();
  } finally { Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations'); }
});

it.each(['other', 'absent'])('unmounts immediately when exit animation is %s', (kind) => {
  if (kind === 'other') Object.defineProperty(HTMLElement.prototype, 'getAnimations', { configurable: true, value: () => [{ animationName: 'other', finished: new Promise(() => {}) }] });
  try {
    const { unmount } = render(<Popover trigger="Open" label="Popup">Content</Popover>);
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    const popup = screen.getByRole('dialog');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(popup.isConnected).toBe(false);
    unmount();
  } finally { Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations'); }
});

it('unmounts after a rejected animation and handles StrictMode unmount', async () => {
  let reject!: (reason?: unknown) => void;
  const finished = new Promise<void>((_, fail) => { reject = fail; });
  Object.defineProperty(HTMLElement.prototype, 'getAnimations', { configurable: true, value: () => [{ animationName: 'ris-pop-out', finished }] });
  try {
    const { unmount } = render(<React.StrictMode><Popover trigger="Open" label="Popup">Content</Popover></React.StrictMode>);
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    const popup = screen.getByRole('dialog');
    fireEvent.keyDown(document, { key: 'Escape' });
    await act(async () => reject(new Error('cancelled')));
    expect(popup.isConnected).toBe(false);
    unmount();
  } finally { Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations'); }
});

it.each([
  ['Menu', <Menu label="Actions" items={[{ id: 'a', label: 'Alpha' }]} />, 'button', 'menu'],
  ['Combobox', <Combobox label="Choice" options={[{ value: 'a', label: 'Alpha' }]} />, 'combobox', 'listbox'],
  ['DatePicker', <DatePicker label="Date" />, 'button', 'dialog'],
] as const)('%s keeps its popup inert while exiting', async (_name, component, triggerRole, popupRole) => {
  let finish!: () => void;
  const finished = new Promise<void>((resolve) => { finish = resolve; });
  Object.defineProperty(HTMLElement.prototype, 'getAnimations', { configurable: true, value: () => [{ animationName: 'ris-pop-out', finished }] });
  try {
    const { unmount } = render(component);
    const trigger = screen.getByRole(triggerRole, _name === 'DatePicker' ? { name: 'Choose date' } : undefined);
    trigger.focus();
    fireEvent.click(trigger);
    const element = screen.getByRole(popupRole);
    const popup = _name === 'Combobox' ? element.parentElement! : element;
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);
    expect(popup.hasAttribute('data-closing')).toBe(true);
    expect(popup.hasAttribute('inert')).toBe(true);
    await act(async () => finish());
    expect(popup.isConnected).toBe(false);
    unmount();
  } finally { Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations'); }
});

it('freezes filtered combobox content during exit', () => {
  const finished = new Promise<void>(() => {});
  Object.defineProperty(HTMLElement.prototype, 'getAnimations', { configurable: true, value: () => [{ animationName: 'ris-pop-out', finished }] });
  try {
    const { unmount } = render(<Combobox label="Choice" options={[{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }]} />);
    const input = screen.getByRole('combobox');
    fireEvent.click(input);
    fireEvent.change(input, { target: { value: 'Al' } });
    const popup = screen.getByRole('listbox').parentElement!;
    expect(popup.textContent).toContain('Alpha');
    expect(popup.textContent).not.toContain('Beta');
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(popup.textContent).not.toContain('Beta');
    unmount();
  } finally { Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations'); }
});

it('dismisses the layer underneath while a popup exits', () => {
  const finished = new Promise<void>(() => {});
  Object.defineProperty(HTMLElement.prototype, 'getAnimations', { configurable: true, value: () => [{ animationName: 'ris-pop-out', finished }] });
  try {
    const close = vi.fn();
    const { unmount } = render(<Modal open onClose={close} title="Modal"><Popover trigger="Open" label="Popup">Content</Popover></Modal>);
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(close).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByRole('dialog', { name: 'Modal' }).style.opacity).toBe('0');
    unmount();
  } finally { Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations'); }
});

it('keeps a tooltip inert during its exit', async () => {
  let finish!: () => void;
  const finished = new Promise<void>((resolve) => { finish = resolve; });
  Object.defineProperty(HTMLElement.prototype, 'getAnimations', { configurable: true, value: () => [{ animationName: 'ris-pop-out', finished }] });
  try {
    const { unmount } = render(<Tooltip content="Help" delay={0}><button>Target</button></Tooltip>);
    const trigger = screen.getByRole('button');
    fireEvent.focus(trigger);
    const popup = await screen.findByRole('tooltip');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(trigger.hasAttribute('aria-describedby')).toBe(false);
    expect(popup.hasAttribute('data-closing')).toBe(true);
    expect(popup.hasAttribute('inert')).toBe(true);
    await act(async () => finish());
    expect(popup.isConnected).toBe(false);
    unmount();
  } finally { Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations'); }
});

it.each([
  ['bottom', 100, '0 -4px'],
  ['top', 100, '0 4px'],
  ['right', 100, '-4px 0'],
  ['right', 980, '4px 0'],
] as const)('sets the entry direction for %s at x=%s', (placement, x, expected) => {
  const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return this.tagName === 'BUTTON'
      ? DOMRect.fromRect({ x, y: 100, width: 40, height: 20 })
      : DOMRect.fromRect({ width: 50, height: 40 });
  });
  try {
    const { unmount } = render(<Popover trigger="Open" label="Popup" placement={placement}>Content</Popover>);
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(screen.getByRole('dialog').style.getPropertyValue('--_pop-from')).toBe(expected);
    unmount();
  } finally { rect.mockRestore(); }
});

it('does not update after unmount during an exit in StrictMode', async () => {
  let finish!: () => void;
  const finished = new Promise<void>((resolve) => { finish = resolve; });
  Object.defineProperty(HTMLElement.prototype, 'getAnimations', { configurable: true, value: () => [{ animationName: 'ris-pop-out', finished }] });
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const { unmount } = render(<React.StrictMode><Popover trigger="Open" label="Popup">Content</Popover></React.StrictMode>);
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    const popup = screen.getByRole('dialog');
    fireEvent.keyDown(document, { key: 'Escape' });
    unmount();
    expect(popup.isConnected).toBe(false);
    await act(async () => finish());
    expect(error).not.toHaveBeenCalled();
  } finally { error.mockRestore(); Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations'); }
});

it('bounds a paused exit animation to 500 ms', () => {
  vi.useFakeTimers();
  Object.defineProperty(HTMLElement.prototype, 'getAnimations', { configurable: true, value: () => [{ animationName: 'ris-pop-out', finished: new Promise(() => {}) }] });
  try {
    const { unmount } = render(<Popover trigger="Open" label="Popup">Content</Popover>);
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    const popup = screen.getByRole('dialog');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(popup.isConnected).toBe(true);
    act(() => vi.advanceTimersByTime(500));
    expect(popup.isConnected).toBe(false);
    unmount();
  } finally { vi.useRealTimers(); Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations'); }
});


it.each(['Modal', 'Sheet', 'CommandPalette'])('releases nested %s when its parent exits', (kind) => {
  Object.defineProperty(HTMLElement.prototype, 'getAnimations', { configurable: true, value: () => [{ animationName: 'ris-pop-out', finished: new Promise(() => {}) }] });
  const select = vi.fn();
  const child = kind === 'Modal' ? <Modal open onClose={select} title="Child"><button onClick={select}>Confirm</button></Modal>
    : kind === 'Sheet' ? <Sheet open onClose={select} title="Child"><button onClick={select}>Confirm</button></Sheet>
    : <CommandPalette open onOpenChange={select} items={[{ id: 'a', label: 'Confirm', onSelect: select }]} />;
  try {
    const view = render(<Popover open trigger="Parent" label="Parent popup">{child}</Popover>);
    expect(document.body.style.overflow).toBe('hidden');
    const target = screen.getByText('Confirm');
    view.rerender(<Popover open={false} trigger="Parent" label="Parent popup">{child}</Popover>);
    expect(target.isConnected).toBe(false);
    expect(document.body.style.overflow).toBe('');
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.keyDown(document, { key: 'Enter' });
    expect(select).not.toHaveBeenCalled();
    view.unmount();
  } finally { Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations'); }
});

it('restores focus after a touch outside leaves focus in an inert popup', () => {
  vi.useFakeTimers();
  Object.defineProperty(HTMLElement.prototype, 'getAnimations', { configurable: true, value: () => [{ animationName: 'ris-pop-out', finished: new Promise(() => {}) }] });
  try {
    const view = render(<><Popover trigger="Open" label="Popup"><button>Inside</button></Popover><div data-testid="outside">Outside</div></>);
    const trigger = screen.getByRole('button', { name: 'Open' });
    fireEvent.click(trigger);
    screen.getByRole('button', { name: 'Inside' }).focus();
    fireEvent.pointerDown(screen.getByTestId('outside'), { pointerType: 'touch' });
    act(() => vi.runOnlyPendingTimers());
    expect(document.activeElement).toBe(trigger);
    view.unmount();
  } finally { vi.useRealTimers(); Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations'); }
});

it('keeps unique combobox IDs through a quick reopen', () => {
  Object.defineProperty(HTMLElement.prototype, 'getAnimations', { configurable: true, value: () => [{ animationName: 'ris-pop-out', finished: new Promise(() => {}) }] });
  try {
    const view = render(<Combobox label="Choice" options={[{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }]} />);
    const input = screen.getByRole('combobox');
    fireEvent.click(input);
    fireEvent.change(input, { target: { value: 'a' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    const ids = Array.from(document.querySelectorAll('[id]'), (element) => element.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(document.getElementById(input.getAttribute('aria-activedescendant')!)).toBeTruthy();
    view.unmount();
  } finally { Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations'); }
});

it.each(['Popover', 'Menu'])('makes nested %s inert when its parent exits', (kind) => {
  Object.defineProperty(HTMLElement.prototype, 'getAnimations', { configurable: true, value: () => [{ animationName: 'ris-pop-out', finished: new Promise(() => {}) }] });
  const select = vi.fn();
  try {
    const child = kind === 'Popover' ? <Popover trigger="Child" label="Child popup"><button onClick={select}>Confirm</button></Popover>
      : <Menu label="Child" items={[{ id: 'confirm', label: 'Confirm', onSelect: select }]} />;
    const view = render(<Popover open trigger="Parent" label="Parent popup">{child}</Popover>);
    fireEvent.click(screen.getByRole('button', { name: 'Child' }));
    const target = screen.getByText('Confirm');
    view.rerender(<Popover open={false} trigger="Parent" label="Parent popup">{child}</Popover>);
    expect(!target.isConnected || !!target.closest('[inert]')).toBe(true);
    fireEvent.keyDown(document, { key: 'Enter' });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(select).not.toHaveBeenCalled();
    view.unmount();
  } finally { Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations'); }
});

it('hands Escape to the dialog below while a parent and its nested popup exit', () => {
  Object.defineProperty(HTMLElement.prototype, 'getAnimations', { configurable: true, value: () => [{ animationName: 'ris-pop-out', finished: new Promise(() => {}) }] });
  vi.useFakeTimers();
  const closed = vi.fn();
  const tree = (open: boolean) => <Modal open onClose={closed} title="Below">
    <Popover open={open} trigger="Parent" label="Parent popup"><Popover defaultOpen trigger="Child" label="Child popup">Deep</Popover></Popover>
  </Modal>;
  try {
    const view = render(tree(true));
    expect(screen.getByText('Deep').isConnected).toBe(true);
    view.rerender(tree(false));
    expect(screen.getByText('Deep').closest('[inert]')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    act(() => { vi.advanceTimersByTime(200); });
    expect(closed).toHaveBeenCalledTimes(1);
    view.unmount();
  } finally { vi.useRealTimers(); Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations'); }
});

it('drops a nested Modal that is already dismissing when its parent exits', () => {
  Object.defineProperty(HTMLElement.prototype, 'getAnimations', { configurable: true, value: () => [{ animationName: 'ris-pop-out', finished: new Promise(() => {}) }] });
  vi.useFakeTimers();
  const tree = (open: boolean) => <Popover open={open} trigger="Parent" label="Parent popup"><Modal open onClose={() => {}} title="Child">Deep</Modal></Popover>;
  try {
    const view = render(tree(true));
    fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }));
    expect(screen.getByText('Deep').isConnected).toBe(true);
    view.rerender(tree(false));
    expect(screen.queryByText('Deep')).toBeNull();
    view.unmount();
  } finally { vi.useRealTimers(); Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations'); }
});
