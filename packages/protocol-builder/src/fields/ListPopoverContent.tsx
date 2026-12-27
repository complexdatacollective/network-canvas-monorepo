import type { ComponentProps } from 'react';

import { PopoverContent } from '@codaco/fresco-ui/Popover';
import { cx } from '@codaco/fresco-ui/utils/cva';

import { DROPDOWN_COLLISIONS } from './popupCollisions.ts';

/**
 * The popup of a list that opens under its control, with a search box
 * (`VariablePickerList`): as wide and as tall as its content, within the room
 * on screen. The list scrolls within what is left under the search box.
 */
export function ListPopoverContent({
  className,
  ...props
}: Omit<
  ComponentProps<typeof PopoverContent>,
  'side' | 'align' | 'collisionAvoidance' | 'spacing' | 'keepsFocus'
>) {
  return (
    <PopoverContent
      side="bottom"
      align="start"
      collisionAvoidance={DROPDOWN_COLLISIONS}
      spacing="none"
      keepsFocus
      className={cx(
        'flex max-h-[min(32rem,var(--available-height))] w-max max-w-[min(32rem,var(--available-width))] min-w-72 flex-col',
        className,
      )}
      {...props}
    />
  );
}
