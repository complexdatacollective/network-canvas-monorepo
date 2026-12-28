import { motion } from 'motion/react';
import type { ReactNode } from 'react';

import { springs } from '@codaco/fresco-ui/motion';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import { cx } from '~/utils/cva';

import { useStartScreenMotion } from '../useStartScreenMotion';
import { useFocusOnArrival } from './useFocusOnArrival';

type ChoiceTileProps = {
  icon: ReactNode;
  label: string;
  description: string;
  /** Whether this is the main choice of the page. */
  main?: boolean;
  /** Whether the researcher has just come back from the page that it opens. */
  takesFocus?: boolean;
  onClick: () => void;
};

/** One of the ways into a protocol, as a tile that is one button. */
const ChoiceTile = ({
  icon,
  label,
  description,
  main = false,
  takesFocus = false,
  onClick,
}: ChoiceTileProps) => {
  const reduceMotion = usePrefersReducedMotion();
  const tile = useFocusOnArrival<HTMLButtonElement>(takesFocus);
  const { slide } = useStartScreenMotion();
  return (
    <motion.button
      ref={tile}
      type="button"
      variants={slide(3)}
      onClick={onClick}
      whileHover={reduceMotion ? undefined : { y: -4 }}
      whileTap={reduceMotion ? undefined : { y: 0 }}
      transition={springs.press}
      className={cx(
        'focusable flex min-w-0 cursor-pointer flex-col items-start rounded-[20px] p-[clamp(0.9rem,1.25cqw,1.4rem)] text-start',
        'shadow-[0_2px_0_color-mix(in_oklab,var(--paper-shade)_16%,transparent),0_10px_24px_-10px_color-mix(in_oklab,var(--paper-shade)_40%,transparent)]',
        main
          ? 'bg-fresco-purple text-white hover:bg-[color-mix(in_oklab,var(--fresco-purple)_88%,white)]'
          : 'text-surface-contrast bg-surface hover:bg-[color-mix(in_oklab,var(--color-slate-blue)_8%,var(--surface))]',
      )}
    >
      <span
        aria-hidden
        className={cx(
          'mb-[clamp(0.75rem,2.4cqh,1.6rem)] flex size-[clamp(2.5rem,3.4cqw,3.6rem)] items-center justify-center rounded-full [&>svg]:size-1/2 [&>svg]:stroke-[2.4]',
          main
            ? 'bg-sea-green text-white'
            : 'bg-[color-mix(in_oklab,var(--color-slate-blue)_17%,var(--paper-table))]',
        )}
      >
        {icon}
      </span>
      <span className="font-heading text-[clamp(1.05rem,1.5cqw,1.6rem)] leading-[1.1] font-extrabold tracking-tight text-balance wrap-anywhere hyphens-auto [hyphenate-limit-chars:10] rtl:leading-[1.4]">
        {label}
      </span>
      <span className="mt-1.5 text-[clamp(0.8rem,0.98cqw,1.05rem)] leading-snug text-pretty wrap-anywhere">
        {description}
      </span>
    </motion.button>
  );
};

export default ChoiceTile;
