'use client';
import { forwardRef, createElement, type HTMLAttributes, type ReactNode } from 'react';

export interface EmptyStateProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  /** Heading text. */
  title: ReactNode;
  /** Heading level. */
  headingLevel?: 1 | 2 | 3 | 4 | 5 | 6;
  /** Optional illustration. */
  icon?: ReactNode;
  /** Optional action. */
  action?: ReactNode;
}
export const EmptyState = forwardRef<HTMLDivElement, EmptyStateProps>(function EmptyState(
  { title, headingLevel = 2, icon, action, children, className, ...props },
  ref,
) {
  return (
    <div {...props} ref={ref} className={['ris-empty', className].filter(Boolean).join(' ')}>
      {icon}
      {createElement(`h${headingLevel}`, { className: 'title' }, title)}
      {children}
      {action}
    </div>
  );
});
