import { motion } from 'motion/react';
import type { MouseEvent, ReactNode } from 'react';

import { springs } from '@codaco/fresco-ui/motion';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import { cx } from '~/utils/cva';

import { useStartScreenMotion } from '../useStartScreenMotion';
import { useFocusOnArrival } from './useFocusOnArrival';

type TileProps = {
  /** Whether this is the main choice of the page. */
  main?: boolean;
  /** Whether the researcher has just come back from the page that it opens. */
  takesFocus?: boolean;
  /** How far the tile is turned on its way in and out, in degrees. */
  lean: number;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
  className: string;
  children: ReactNode;
};

/** A small card of the first page that is one button. */
const Tile = ({
  main = false,
  takesFocus = false,
  lean,
  onClick,
  className,
  children,
}: TileProps) => {
  const reduceMotion = usePrefersReducedMotion();
  const tile = useFocusOnArrival<HTMLButtonElement>(takesFocus);
  const { slide } = useStartScreenMotion();
  return (
    <motion.button
      ref={tile}
      type="button"
      variants={slide(lean)}
      onClick={onClick}
      whileHover={reduceMotion ? undefined : { y: -4 }}
      whileTap={reduceMotion ? undefined : { y: 0 }}
      transition={springs.press}
      className={cx(
        'focusable flex min-w-0 cursor-pointer rounded-[20px] p-[clamp(0.7rem,min(1.25cqw,2.2cqh),1.4rem)] text-start',
        'shadow-[0_2px_0_color-mix(in_oklab,var(--paper-shade)_16%,transparent),0_10px_24px_-10px_color-mix(in_oklab,var(--paper-shade)_40%,transparent)]',
        main
          ? 'bg-fresco-purple text-white hover:bg-[color-mix(in_oklab,var(--fresco-purple)_88%,white)]'
          : 'text-surface-contrast bg-surface hover:bg-[color-mix(in_oklab,var(--color-slate-blue)_8%,var(--surface))]',
        className,
      )}
    >
      {children}
    </motion.button>
  );
};

export default Tile;
