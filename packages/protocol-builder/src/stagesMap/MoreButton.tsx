import { Ellipsis } from 'lucide-react';
import type { CSSProperties } from 'react';

import { cx } from '@codaco/fresco-ui/utils/cva';

/** A control that is 28 pixels high keeps a target of 24 pixels on the screen
 * when the map is smaller. */
export const targetClassName =
  "before:absolute before:inset-[min(0px,(28px-24px/var(--map-scale,1))/2)] before:content-['']";

/** Opens the menu of an item, for people who cannot open a context menu. */
export default function MoreButton({
  ariaLabel,
  isTabStop,
  isShown,
  onOpen,
  className,
  style,
}: Readonly<{
  ariaLabel: string;
  isTabStop: boolean;
  isShown: boolean;
  onOpen: () => void;
  className?: string;
  style?: CSSProperties;
}>) {
  return (
    <button
      type="button"
      tabIndex={isTabStop ? 0 : -1}
      aria-label={ariaLabel}
      aria-haspopup="menu"
      onClick={onOpen}
      style={style}
      className={cx(
        'focusable absolute flex size-7 cursor-pointer items-center justify-center rounded-full group-focus-within/item:opacity-100 group-hover/item:opacity-100 group-data-far/map:hidden motion-safe:transition-opacity pointer-coarse:opacity-100',
        targetClassName,
        !isShown && 'opacity-0',
        className,
      )}
    >
      <Ellipsis aria-hidden className="size-4.5" />
    </button>
  );
}
