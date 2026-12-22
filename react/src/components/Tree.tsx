'use client';
import React, { forwardRef, useId, useRef, useState } from 'react';

export interface TreeNode {
  /** Unique node identifier. */
  id: string;
  /** Displayed and searchable label. */
  label: string;
  /** Nested nodes. */
  children?: TreeNode[];
  /** Prevents selection and expansion. */
  disabled?: boolean;
}
export interface TreeProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'onChange'> {
  /** Root nodes. */
  items: TreeNode[];
  /** Selected node identifier. */
  value?: string;
  /** Initial selection. */
  defaultValue?: string;
  /** Called on selection. */
  onChange?: (id: string) => void;
  /** Expanded node identifiers. */
  expanded?: string[];
  /** Initial expanded nodes. */
  defaultExpanded?: string[];
  /** Called when expansion changes. */
  onExpandedChange?: (ids: string[]) => void;
}
export const Tree = forwardRef<HTMLDivElement, TreeProps>(function Tree(
  {
    items,
    value,
    defaultValue,
    onChange,
    expanded,
    defaultExpanded = [],
    onExpandedChange,
    className = '',
    onKeyDown,
    ...props
  },
  ref,
) {
  const labelPrefix = useId();
  const [selected, setSelected] = useState(defaultValue);
  const [internalExpanded, setExpanded] = useState(defaultExpanded);
  const [focused, setFocused] = useState<string>();
  const refs = useRef(new Map<string, HTMLDivElement>());
  const currentExpanded = expanded ?? internalExpanded;
  const visible: { node: TreeNode; parent?: string }[] = [];
  const collect = (nodes: TreeNode[], parent?: string) =>
    nodes.forEach((node) => {
      visible.push({ node, parent });
      if (node.children && currentExpanded.includes(node.id)) collect(node.children, node.id);
    });
  collect(items);
  const active = visible.some((x) => x.node.id === focused)
    ? focused
    : (visible.find((x) => x.node.id === (value ?? selected))?.node.id ?? visible[0]?.node.id);
  const focus = (id?: string) => {
    if (id) {
      setFocused(id);
      refs.current.get(id)?.focus();
    }
  };
  const toggle = (node: TreeNode, open: boolean) => {
    if (node.disabled || !node.children?.length) return;
    const next = open
      ? [...new Set([...currentExpanded, node.id])]
      : currentExpanded.filter((id) => id !== node.id);
    if (expanded === undefined) setExpanded(next);
    onExpandedChange?.(next);
  };
  const select = (node: TreeNode) => {
    if (!node.disabled) {
      if (value === undefined) setSelected(node.id);
      onChange?.(node.id);
    }
  };
  const renderNodes = (nodes: TreeNode[]): React.ReactNode =>
    nodes.map((node) => {
      const groupId = `${labelPrefix}-${encodeURIComponent(node.id)}`;
      const showGroup = Boolean(node.children?.length) && currentExpanded.includes(node.id);
      // The group sits beside its item (aria-owns); names would still include owned children, hence the label id
      return (
        <React.Fragment key={node.id}>
          <div
            role="treeitem"
            aria-owns={showGroup ? groupId : undefined}
            aria-labelledby={`${groupId}-label`}
            aria-selected={(value ?? selected) === node.id}
            aria-disabled={node.disabled || undefined}
            aria-expanded={node.children?.length ? currentExpanded.includes(node.id) : undefined}
            tabIndex={active === node.id ? 0 : -1}
            className="ris-tree-item"
            ref={(el) => {
              if (el) refs.current.set(node.id, el);
              else refs.current.delete(node.id);
            }}
            onFocus={(e) => {
              if (e.target === e.currentTarget) setFocused(node.id);
            }}
          >
            <div
              className="ris-tree-row"
              onClick={(e) => {
                e.stopPropagation();
                focus(node.id);
                select(node);
              }}
            >
              <span
                className="ris-tree-toggle"
                aria-hidden="true"
                data-leaf={!node.children?.length ? '' : undefined}
                onClick={(e) => {
                  e.stopPropagation();
                  focus(node.id);
                  toggle(node, !currentExpanded.includes(node.id));
                }}
              />
              <span className="ris-tree-label" id={`${groupId}-label`}>
                {node.label}
              </span>
            </div>
          </div>
          {showGroup && (
            <div className="ris-tree-group" role="group" id={groupId}>
              {renderNodes(node.children ?? [])}
            </div>
          )}
        </React.Fragment>
      );
    });
  return (
    <div
      {...props}
      ref={ref}
      role="tree"
      className={`ris-tree ${className}`.trim()}
      onKeyDown={(e) => {
        onKeyDown?.(e);
        if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
        const index = visible.findIndex((x) => x.node.id === active);
        const item = visible[index];
        if (!item) return;
        let target: string | undefined;
        switch (e.key) {
          case 'ArrowDown':
            target = visible[index + 1]?.node.id;
            break;
          case 'ArrowUp':
            target = visible[index - 1]?.node.id;
            break;
          case 'Home':
            target = visible[0]?.node.id;
            break;
          case 'End':
            target = visible[visible.length - 1]?.node.id;
            break;
          case 'ArrowRight':
            if (item.node.children?.length && !currentExpanded.includes(item.node.id))
              toggle(item.node, true);
            else
              target = visible[index + 1]?.parent === item.node.id ? visible[index + 1]?.node.id : undefined;
            break;
          case 'ArrowLeft':
            if (!item.node.disabled && item.node.children?.length && currentExpanded.includes(item.node.id))
              toggle(item.node, false);
            else target = item.parent;
            break;
          case '*': {
            const siblings = visible.filter(
              (entry) => entry.parent === item.parent && !entry.node.disabled && entry.node.children?.length,
            );
            const next = [...new Set([...currentExpanded, ...siblings.map((entry) => entry.node.id)])];
            if (expanded === undefined) setExpanded(next);
            onExpandedChange?.(next);
            break;
          }
          case 'Enter':
          case ' ':
            select(item.node);
            break;
          default:
            if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey) return;
            target = [...visible.slice(index + 1), ...visible.slice(0, index + 1)].find((x) =>
              x.node.label.toLocaleLowerCase().startsWith(e.key.toLocaleLowerCase()),
            )?.node.id;
        }
        e.preventDefault();
        focus(target);
      }}
    >
      {renderNodes(items)}
    </div>
  );
});
Tree.displayName = 'Tree';
