import type { ReactNode } from 'react';

import { Badge } from '../Badge';

type DragPreviewStackProps = {
  /** How many things the drag carries. */
  count: number;
  /** The preview of the thing that was pressed. */
  children: ReactNode;
};

/**
 * The preview of a drag that carries several things: the pressed thing's
 * preview on top of a stack, with the number carried in a badge. The copies
 * below it are offset downwards only, so the stack reads the same in either
 * writing direction.
 */
export function DragPreviewStack({ count, children }: DragPreviewStackProps) {
  return (
    <div className="relative" data-drag-preview-count={count}>
      <div className="absolute inset-0 translate-y-3 opacity-40">
        {children}
      </div>
      <div className="absolute inset-0 translate-y-1.5 opacity-70">
        {children}
      </div>
      <div className="relative">{children}</div>
      <Badge className="absolute -inset-e-2 -top-2" tone="primary">
        {count}
      </Badge>
    </div>
  );
}
