'use client';
import { forwardRef, Fragment } from 'react';

export interface PaginationProps extends Omit<React.HTMLAttributes<HTMLElement>, 'onChange'> {
  /** Current page, starting at one. */ page: number;
  /** Total number of pages. */ pageCount: number;
  /** Called when a page is selected. */ onPageChange: (page: number) => void;
  /** Number of pages shown on either side. */ siblingCount?: number;
  /** Accessible navigation label. */ label?: string;
  /** Previous button text. */ previousLabel?: string;
  /** Next button text. */ nextLabel?: string;
  /** Page button label. */ pageLabel?: (page: number) => string;
}
export const Pagination = forwardRef<HTMLElement, PaginationProps>(function Pagination(
  {
    page,
    pageCount,
    onPageChange,
    siblingCount = 1,
    label = 'Pagination',
    previousLabel = 'Previous',
    nextLabel = 'Next',
    pageLabel = (n) => `Page ${n}`,
    className,
    ...props
  },
  ref,
) {
  const count = Number.isFinite(pageCount) ? Math.max(0, Math.floor(pageCount)) : 0;
  const current = count ? Math.min(count, Math.max(1, Number.isFinite(page) ? Math.floor(page) : 1)) : 0;
  const siblings = Number.isFinite(siblingCount) ? Math.max(0, Math.floor(siblingCount)) : 0;
  const pages = new Set<number>();
  if (count) {
    pages.add(1);
    pages.add(count);
    for (let n = Math.max(1, current - siblings); n <= Math.min(count, current + siblings); n++) pages.add(n);
  }
  let previous = 0;
  return (
    <nav
      {...props}
      ref={ref}
      aria-label={label}
      className={['ris-pagination', className].filter(Boolean).join(' ')}
    >
      <button
        className="ris-page"
        type="button"
        aria-disabled={current <= 1}
        onClick={() => {
          if (current > 1) onPageChange(current - 1);
        }}
      >
        {previousLabel}
      </button>
      {[...pages]
        .sort((a, b) => a - b)
        .map((n) => {
          const gap = n - previous;
          previous = n;
          return (
            <Fragment key={n}>
              {gap > 1 && (
                <span className="ris-page-gap" aria-hidden="true">
                  …
                </span>
              )}
              <button
                type="button"
                className="ris-page"
                aria-label={pageLabel(n)}
                aria-current={n === current ? 'page' : undefined}
                onClick={() => onPageChange(n)}
              >
                {n}
              </button>
            </Fragment>
          );
        })}
      <button
        className="ris-page"
        type="button"
        aria-disabled={!count || current >= count}
        onClick={() => {
          if (count && current < count) onPageChange(current + 1);
        }}
      >
        {nextLabel}
      </button>
    </nav>
  );
});
