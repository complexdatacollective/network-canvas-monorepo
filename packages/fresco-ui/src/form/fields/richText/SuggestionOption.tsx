'use client';

import { type ReactNode, useEffect, useRef } from 'react';

import { cx } from '../../../utils/cva';

/**
 * One option of a list that opens at the caret while the keyboard stays in
 * the text.
 */
export function SuggestionOption({
  highlighted,
  disabled = false,
  onPick,
  onHighlight,
  className,
  children,
}: Readonly<{
  highlighted: boolean;
  disabled?: boolean;
  onPick: () => void;
  onHighlight: () => void;
  className?: string;
  children: ReactNode;
}>) {
  const option = useRef<HTMLDivElement>(null);
  // Brought into view in the list, which scrolls where it is taller than the
  // room it is given.
  useEffect(() => {
    if (highlighted) option.current?.scrollIntoView({ block: 'nearest' });
  }, [highlighted]);
  return (
    <div
      ref={option}
      role="option"
      tabIndex={-1}
      aria-selected={highlighted}
      aria-disabled={disabled || undefined}
      data-highlighted={highlighted || undefined}
      className={cx(
        'flex cursor-default items-center rounded-sm text-sm select-none',
        'data-highlighted:bg-primary data-highlighted:text-primary-contrast',
        'aria-disabled:opacity-50',
        className,
      )}
      // Before the editor would lose the caret to the click.
      onMouseDown={(event) => {
        event.preventDefault();
        if (!disabled) onPick();
      }}
      // Highlighted where the pointer is moved, not where the list passes
      // under a pointer that stays still: the list follows the caret as the
      // text scrolls, and the browser tells the option it passes under that
      // the pointer entered it.
      onMouseMove={(event) => {
        if (event.movementX === 0 && event.movementY === 0) return;
        if (!disabled && !highlighted) onHighlight();
      }}
    >
      {children}
    </div>
  );
}
