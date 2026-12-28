import type { ComponentProps } from 'react';

import { cx } from '@codaco/fresco-ui/utils/cva';

type SectionOutlineItemProps = Readonly<{
  /** How this is the current section, if it is: a step of a task or a place on the page. */
  current?: 'step' | 'location' | undefined;
}> &
  Pick<ComponentProps<'button'>, 'onClick' | 'children'>;

/**
 * One section in the list of a page's sections: the list beside a stage's
 * editor, and the one beside the codebook. It moves to the section.
 *
 * Not fresco-ui's `NavItem`, which is a link to another page.
 */
const SectionOutlineItem = ({
  current,
  onClick,
  children,
}: SectionOutlineItemProps) => (
  <button
    type="button"
    onClick={onClick}
    aria-current={current}
    // `relative`: an item's visually hidden words are absolutely positioned,
    // so without a positioned ancestor of their own they are laid out against
    // whatever the page happens to have positioned — reaching, in a host
    // whose editor sits in a scrolling panel, past the right of the page and
    // giving it a horizontal scrollbar.
    className={cx(
      'focusable relative flex w-full cursor-pointer items-center gap-2 rounded-sm px-3 py-2 text-start text-sm hover:bg-current/5',
      current !== undefined &&
        'bg-selected/12 hover:bg-selected/12 [[data-theme=dark]_&]:bg-accent/20 [[data-theme=dark]_&]:hover:bg-accent/20',
    )}
  >
    {children}
  </button>
);

export default SectionOutlineItem;
