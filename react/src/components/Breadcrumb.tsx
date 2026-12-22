'use client';
import React, { forwardRef } from 'react';
export interface BreadcrumbItem {
  label: string;
  href?: string;
}
export interface BreadcrumbProps extends React.HTMLAttributes<HTMLElement> {
  /** Navigation entries. */ items: BreadcrumbItem[];
  /** Router link renderer. */ renderLink?: (item: BreadcrumbItem) => React.ReactNode;
  /** Separator between entries. */ separator?: React.ReactNode;
}
export const Breadcrumb = forwardRef<HTMLElement, BreadcrumbProps>(function Breadcrumb(
  { items, renderLink, separator = '/', className = '', ...props },
  ref,
) {
  return (
    <nav ref={ref} aria-label="Breadcrumb" className={`ris-breadcrumb ${className}`} {...props}>
      <ol style={{ display: 'contents', listStyle: 'none' }}>
        {items.map((item, index) => (
          <li key={`${item.href}-${index}`} style={{ display: 'contents' }}>
            {index > 0 && (
              <span className="sep" aria-hidden="true">
                {separator}
              </span>
            )}
            {index === items.length - 1 ? (
              <span aria-current="page">{item.label}</span>
            ) : renderLink ? (
              renderLink(item)
            ) : (
              <a href={item.href}>{item.label}</a>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
});
