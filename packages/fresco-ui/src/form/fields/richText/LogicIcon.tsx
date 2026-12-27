import { cx } from '../../../utils/cva';

/**
 * One stem that splits into two arms: the mark of logic, wherever it is shown
 * or put in: the Insert menu's Conditional text item, the mark of its pill, and
 * the first case of a conditional section. An edited copy of Lucide's Split (ISC licence), whose second arm is
 * cut off from its stem and whose shape is not centred. Here the arms mirror
 * each other about the stem, and the shape is centred in the box both ways, so
 * that it sits in the middle of whatever it is drawn in.
 *
 * Its arrowheads are heavier than its stem, so centred by its edges it looks
 * off centre, towards the arrows. `byWeight` centres it by its weight instead:
 * it is drawn 3.5 units further along its own stem, which turns and mirrors
 * with it. It then reaches a little outside its box, on the side of the stem.
 *
 * Decorative: what it marks is named beside it.
 */
export const LogicIcon = ({
  className,
  byWeight = false,
}: {
  className?: string;
  byWeight?: boolean;
}) => (
  <svg
    aria-hidden
    viewBox={byWeight ? '0 -3.5 24 24' : '0 0 24 24'}
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={cx(byWeight && 'overflow-visible', className)}
  >
    <path d="M12 21v-7.343" />
    <path d="M12 13.657a4 4 0 0 0-1.172-2.828L3 3" />
    <path d="M12 13.657a4 4 0 0 1 1.172-2.828L21 3" />
    <path d="M8 3H3v5" />
    <path d="M16 3h5v5" />
  </svg>
);
