import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { Dropzone } from '../src/components/Dropzone.js';

it('supports keyboard focus and file selection without accessibility violations', async () => {
  const onFiles = vi.fn();
  const { container } = render(<Dropzone onFiles={onFiles} />);
  await userEvent.tab();
  expect(document.activeElement).toBe(screen.getByLabelText('Choose or drop files'));
  const file = new File(['x'], 'a.txt', { type: 'text/plain' });
  await userEvent.upload(screen.getByLabelText('Choose or drop files'), file);
  expect(onFiles).toHaveBeenCalledWith([file]);
  expect((await axe(container)).violations).toEqual([]);
});

it('validates dropped types, sizes, and counts, and ignores disabled drops', () => {
  const onFiles = vi.fn();
  const onReject = vi.fn();
  const { container, rerender, unmount } = render(
    <Dropzone onFiles={onFiles} onReject={onReject} accept="image/*,.txt" maxSize={2} multiple />,
  );
  const files = [
    new File(['a'], 'a.txt'),
    new File(['a'], 'a.pdf', { type: 'application/pdf' }),
    new File(['abc'], 'a.png', { type: 'image/png' }),
  ];
  fireEvent.drop(container.firstChild!, { dataTransfer: { files } });
  expect(onFiles).toHaveBeenCalledWith([files[0]]);
  expect(onReject.mock.calls[0]?.[0].map((item: { reason: string }) => item.reason)).toEqual([
    'type',
    'size',
  ]);
  expect(screen.getByRole('alert')).toBeTruthy();
  rerender(<Dropzone onFiles={onFiles} onReject={onReject} />);
  fireEvent.drop(container.firstChild!, { dataTransfer: { files } });
  expect(onReject.mock.calls[1]?.[0][0].reason).toBe('count');
  rerender(<Dropzone onFiles={onFiles} disabled />);
  fireEvent.dragOver(container.firstChild!);
  fireEvent.drop(container.firstChild!, { dataTransfer: { files } });
  expect(onFiles).toHaveBeenCalledTimes(2);
  unmount();
});

it('describes the input with the hint, external description and error', () => {
  const { container } = render(
    <>
      <span id="external">External</span>
      <Dropzone onFiles={() => {}} accept="image/*" hint="Images only" aria-describedby="external" />
    </>,
  );
  const input = screen.getByLabelText('Choose or drop files');
  expect(input.getAttribute('aria-describedby')).toContain('external');
  expect(input.getAttribute('aria-describedby')).toContain(screen.getByText('Images only').id);
  fireEvent.drop(container.querySelector('.ris-dropzone')!, {
    dataTransfer: { files: [new File(['x'], 'a.txt', { type: 'text/plain' })] },
  });
  expect(input.getAttribute('aria-describedby')).toContain(screen.getByRole('alert').id);
});

it('prevents disabled drops without calling callbacks', () => {
  const onFiles = vi.fn();
  const onReject = vi.fn();
  const { container } = render(<Dropzone onFiles={onFiles} onReject={onReject} disabled />);
  const zone = container.querySelector('.ris-dropzone')!;
  const event = new Event('drop', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'dataTransfer', { value: { files: [new File(['x'], 'a.txt')] } });
  fireEvent(zone, event);
  expect(event.defaultPrevented).toBe(true);
  expect(zone.getAttribute('aria-disabled')).toBe('true');
  expect(onFiles).not.toHaveBeenCalled();
  expect(onReject).not.toHaveBeenCalled();
});

it('accepts the first valid file after a rejected file in single mode', () => {
  const onFiles = vi.fn();
  const onReject = vi.fn();
  const { container } = render(<Dropzone onFiles={onFiles} onReject={onReject} accept="image/*" />);
  const invalid = new File(['x'], 'a.txt', { type: 'text/plain' });
  const valid = new File(['x'], 'b.png', { type: 'image/png' });
  fireEvent.drop(container.firstChild!, { dataTransfer: { files: [invalid, valid] } });
  expect(onFiles).toHaveBeenCalledWith([valid]);
  expect(onReject).toHaveBeenCalledWith([{ file: invalid, reason: 'type' }]);
});

it('accepts all file types with wildcard accept', () => {
  const onFiles = vi.fn();
  const { container } = render(<Dropzone onFiles={onFiles} accept="*/*" />);
  const file = new File(['x'], 'a.txt', { type: 'text/plain' });
  fireEvent.drop(container.firstChild!, { dataTransfer: { files: [file] } });
  expect(onFiles).toHaveBeenCalledWith([file]);
});

it('retains the chosen file for required named form submission', async () => {
  const user = userEvent.setup();
  render(
    <form>
      <Dropzone onFiles={() => {}} name="upload" required />
    </form>,
  );
  const input = screen.getByLabelText('Choose or drop files') as HTMLInputElement;
  const file = new File(['x'], 'a.txt', { type: 'text/plain' });
  await user.upload(input, file);
  expect(input.files?.[0]).toBe(file);
  expect(input.name).toBe('upload');
  expect(input.required).toBe(true);
});
it('preserves selected files after an empty drop', async () => {
  const user = userEvent.setup();
  const onFiles = vi.fn();
  const {container} = render(<form><Dropzone name="upload" onFiles={onFiles} /></form>);
  const input = container.querySelector('input')!;
  const file = new File(['x'], 'x.txt', {type:'text/plain'});
  await user.upload(input, file);
  fireEvent.drop(container.querySelector('.ris-dropzone')!, {dataTransfer:{files:[]}});
  expect(input.files?.[0]).toBe(file);
});

it('notifies again when the same file is selected twice', async () => {
  const user = userEvent.setup();
  const onFiles = vi.fn();
  render(<Dropzone onFiles={onFiles} name="file" />);
  const input = screen.getByLabelText('Choose or drop files') as HTMLInputElement;
  const file = new File(['x'], 'a.txt', { type: 'text/plain' });
  await user.upload(input, file);
  await user.upload(input, file);
  expect(onFiles).toHaveBeenCalledTimes(2);
  expect(input.files?.[0]).toBe(file);
});

it('does not replace the input files on a drop with no acceptable files', async () => {
  const user = userEvent.setup();
  const onFiles = vi.fn();
  const {container} = render(<Dropzone onFiles={onFiles} accept="image/*" />);
  const input = screen.getByLabelText('Choose or drop files') as HTMLInputElement;
  const file = new File(['x'], 'image.png', {type:'image/png'});
  await user.upload(input, file);
  const existing = input.files;
  const replace = vi.fn();
  Object.defineProperty(input, 'files', { configurable: true, get: () => existing, set: replace });
  vi.stubGlobal('DataTransfer', class { items = { add: vi.fn() }; files = []; });
  try {
    fireEvent.drop(container.querySelector('.ris-dropzone')!, {dataTransfer:{files:[]}});
    fireEvent.drop(container.querySelector('.ris-dropzone')!, {dataTransfer:{files:[new File(['x'], 'bad.txt', {type:'text/plain'})]}});
    expect(replace).not.toHaveBeenCalled();
    expect(input.files?.[0]).toBe(file);
    expect(onFiles).toHaveBeenCalledTimes(1);
  } finally { vi.unstubAllGlobals(); }
});

it('keeps the chosen file when a double click on the picker is cancelled', async () => {
  const user = userEvent.setup();
  const { container } = render(<Dropzone onFiles={() => {}} />);
  const input = container.querySelector('input') as HTMLInputElement;
  const file = new File(['x'], 'a.txt', { type: 'text/plain' });
  await user.upload(input, file);
  const written: File[] = [];
  vi.stubGlobal('DataTransfer', class {
    items = { add: (f: File) => written.push(f) };
    files = input.files;
  });
  try {
    fireEvent.click(input, { detail: 1 });
    fireEvent.click(input, { detail: 2 });
    try {
      input.dispatchEvent(new Event('cancel', { bubbles: true }));
    } catch {
      // jsdom may refuse the stub FileList: what matters is what was put back
    }
    expect(written).toEqual([file]);
  } finally {
    vi.unstubAllGlobals();
  }
});
