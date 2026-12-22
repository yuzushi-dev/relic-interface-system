import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'vitest-axe';
import { describe, it, expect, vi } from 'vitest';
import { Pagination } from '../src/components/Pagination.js';
describe('Pagination', () => {
  it('includes the last page when it is outside the sibling range', () => {
    render(<Pagination page={3} pageCount={10} onPageChange={() => {}} />);
    expect(screen.getByRole('button', { name: 'Page 10' })).toBeTruthy();
  });
  it('supports keyboard navigation and accessibility', async () => {
    const change = vi.fn();
    const { container } = render(<Pagination page={2} pageCount={5} onPageChange={change} />);
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    expect(change).toHaveBeenCalledWith(1);
    expect((await axe(container)).violations).toEqual([]);
  });
  it('handles empty and out of range pages', () => {
    const { rerender } = render(<Pagination page={10} pageCount={0} onPageChange={() => {}} />);
    expect(screen.getByText('Next').getAttribute('aria-disabled')).toBe('true');
    rerender(<Pagination page={10} pageCount={1} onPageChange={() => {}} />);
    expect(screen.getByRole('button', { name: 'Page 1' })?.getAttribute('aria-current')).toBe('page');
  });
  it('keeps focus at the last page and ignores activation', async () => {
    const change = vi.fn();
    render(<Pagination page={2} pageCount={2} onPageChange={change} />);
    const next = screen.getByText('Next');
    next.focus();
    await userEvent.keyboard('{Enter}');
    expect(document.activeElement).toBe(next);
    expect(change).not.toHaveBeenCalled();
    expect(next.getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByRole('button', { name: 'Page 2' })).toBeTruthy();
  });
});

it('always shows the last page', () => {
  render(<Pagination page={1} pageCount={10} onPageChange={() => {}} />);
  expect(screen.getByRole('button', { name: 'Page 10' })).toBeTruthy();
});

it('ignores clicks on previous and next at their respective boundaries', async () => {
  const change = vi.fn();
  const { rerender } = render(<Pagination page={1} pageCount={3} onPageChange={change} />);
  await userEvent.click(screen.getByText('Previous'));
  rerender(<Pagination page={3} pageCount={3} onPageChange={change} />);
  await userEvent.click(screen.getByText('Next'));
  expect(change).not.toHaveBeenCalled();
});
