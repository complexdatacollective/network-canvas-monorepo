import type { ReactNode } from 'react';

import { cx } from '~/utils/cva';

import Tile from './Tile';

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

/** One of the ways into a protocol. */
const ChoiceTile = ({
  icon,
  label,
  description,
  main = false,
  takesFocus = false,
  onClick,
}: ChoiceTileProps) => (
  <Tile
    main={main}
    takesFocus={takesFocus}
    lean={3}
    onClick={onClick}
    className="flex-col items-start"
  >
    <span
      aria-hidden
      className={cx(
        'mb-[clamp(0.5rem,2.1cqh,1.6rem)] flex size-[clamp(2rem,min(3.4cqw,5.8cqh),3.6rem)] items-center justify-center rounded-full [&>svg]:size-1/2 [&>svg]:stroke-[2.4]',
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
  </Tile>
);

export default ChoiceTile;
