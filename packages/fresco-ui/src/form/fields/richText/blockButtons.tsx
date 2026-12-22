'use client';

import { Collapsible } from '@base-ui/react/collapsible';
import { Settings2, Trash2 } from 'lucide-react';
import { type ComponentProps, forwardRef, type MouseEvent } from 'react';

import { IconButton } from '../../../Button';
import { blockActionProps } from './blockFrames';
import { useBlockShelfOpener } from './blockShelf';

// The buttons of a block's tab are 32 pixels square, larger than a small
// icon button, so that they are easy to reach on a tablet.
const TAB_BUTTON_SIZE = 'size-8';

type BlockSettingsButtonProps = Omit<
  ComponentProps<typeof IconButton>,
  | 'icon'
  | 'size'
  | 'variant'
  | 'color'
  | 'aria-label'
  | 'children'
  | 'className'
> & {
  /**
   * The name of the button and of the settings it opens, such as "Field
   * settings". Read only by a screen reader, so plain English.
   */
  name: string;
};

/**
 * The button that opens a block's settings: the same for every block, first
 * in its tab (`BlockTab`). A round icon button with no fill, in the selected
 * colour while its settings are open, since it says so (`aria-expanded`).
 *
 * It is the trigger of the block's shelf (`BlockShelfRoot`, `BlockShelf`): a
 * press opens or closes it. For a block whose settings open in a popover, it
 * is given to the popover's trigger (`PopoverTrigger`, with `asChild` and
 * `nativeButton`), which says what a press does and whether they are open.
 *
 * Enter on the selected block presses it (`blockActionProps`).
 */
export const BlockSettingsButton = forwardRef<
  HTMLButtonElement,
  BlockSettingsButtonProps
>(function BlockSettingsButton({ name, onClick, ...props }, ref) {
  const shelf = useBlockShelfOpener();
  const remember = (event: MouseEvent<HTMLButtonElement>) => {
    shelf?.opened(event.currentTarget);
    onClick?.(event);
  };
  const button = (
    <IconButton
      ref={ref}
      size="sm"
      variant="text"
      aria-label={name}
      lang="en"
      icon={<Settings2 aria-hidden />}
      data-block-button="settings"
      {...blockActionProps}
      {...props}
      {...(shelf === null && { onClick })}
      className={TAB_BUTTON_SIZE}
    />
  );
  if (shelf === null) return button;
  return <Collapsible.Trigger render={button} onClick={remember} />;
});

type BlockDeleteButtonProps = Omit<
  ComponentProps<typeof IconButton>,
  | 'icon'
  | 'size'
  | 'variant'
  | 'color'
  | 'aria-label'
  | 'children'
  | 'className'
> & {
  /**
   * The name of the button: what it deletes, such as "Delete field". Read
   * only by a screen reader, so plain English.
   */
  name: string;
};

/**
 * The button that deletes a block: the same for every block. A round icon
 * button with a bin, in the destructive colour, after the block's settings
 * button (`BlockSettingsButton`) in its tab (`BlockTab`), so that Enter on
 * the selected block still opens the settings, and Tab reaches it after
 * them. A block with nothing to set (a file that cannot be shown) has it
 * alone.
 *
 * It deletes at once, as one edit of the text that undo reverses. A block
 * whose deletion takes content with it asks first (a logic block).
 */
export const BlockDeleteButton = forwardRef<
  HTMLButtonElement,
  BlockDeleteButtonProps
>(function BlockDeleteButton({ name, ...props }, ref) {
  return (
    <IconButton
      ref={ref}
      size="sm"
      variant="text"
      color="destructive"
      aria-label={name}
      lang="en"
      icon={<Trash2 aria-hidden />}
      data-block-button="delete"
      {...props}
      className={TAB_BUTTON_SIZE}
    />
  );
});
