'use client';
import { forwardRef } from 'react';
const hidden: React.CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: 'hidden',
  clip: 'rect(0, 0, 0, 0)',
  whiteSpace: 'nowrap',
  border: 0,
};
export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {}
export const Skeleton = forwardRef<HTMLDivElement, SkeletonProps>(function Skeleton(
  { className, ...props },
  ref,
) {
  return (
    <div
      {...props}
      ref={ref}
      className={['ris-skeleton', className].filter(Boolean).join(' ')}
      aria-hidden="true"
    />
  );
});
export interface SkeletonGroupProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Screen reader loading message. */ loadingLabel?: string;
}
export const SkeletonGroup = forwardRef<HTMLDivElement, SkeletonGroupProps>(function SkeletonGroup(
  { children, loadingLabel = 'Loading', ...props },
  ref,
) {
  return (
    <div {...props} ref={ref} role="status">
      <span style={hidden}>{loadingLabel}</span>
      {children}
    </div>
  );
});
