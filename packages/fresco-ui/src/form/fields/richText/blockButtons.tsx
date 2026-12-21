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
  /**
   * For a block whose shelf shows more than its settings (a field's shelf
   * also shows its input control): whether the shelf shows the settings
   * now, and what a press does, in place of opening and closing the shelf.
   */
  shows?: Readonly<{ expanded: boolean; press: () => void }>;
};

/**
 * The button that opens a block's settings: the same for every block, first
 * in its tab (`BlockTab`). A round icon button with no fill, in the selected
 * colour while its settings are open, since it says so (`aria-expanded`).
 *
 * It is the trigger of the block's shelf (`BlockShelfRoot`, `BlockShelf`):
 * a press opens or closes it. A block whose shelf shows more than one thing
 * says what this button shows (`shows`).
 *
 * Enter on the selected block presses it (`blockActionProps`).
 */
export const BlockSettingsButton = forwardRef<
  HTMLButtonElement,
  BlockSettingsButtonProps
>(function BlockSettingsButton({ name, shows, onClick, ...props }, ref) {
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
      className={TAB_BUTTON_SIZE}
    />
  );
  if (shows !== undefined || shelf === null) {
    return (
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
        aria-expanded={shows?.expanded ?? false}
        aria-controls={
          shows?.expanded === true && shelf !== null ? shelf.panelId : undefined
        }
        onClick={(event) => {
          remember(event);
          shows?.press();
        }}
        className={TAB_BUTTON_SIZE}
      />
    );
  }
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
