'use client';

import {
  CircleAlert,
  Info,
  type LucideIcon,
  PartyPopper,
  TriangleAlert,
} from 'lucide-react';
import { motion, type MotionProps } from 'motion/react';

import { springs } from '@codaco/fresco-ui/motion';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';

type NoticeIconProps = Pick<
  MotionProps,
  'initial' | 'animate' | 'transition'
> & {
  icon: LucideIcon;
};

/**
 * An icon for the chip of an interview notice, which plays its animation once
 * when the notice appears. When the participant prefers reduced motion, the
 * icon is drawn still. Each kind of notice has its own animated icon; a notice
 * that replaces the icon brings its own animation in the same way.
 */
export function NoticeIcon({
  icon: Icon,
  initial,
  animate,
  transition,
}: NoticeIconProps) {
  const reduceMotion = usePrefersReducedMotion();

  return (
    <motion.span
      className="grid place-items-center"
      initial={reduceMotion ? false : initial}
      animate={reduceMotion ? undefined : animate}
      transition={transition}
    >
      <Icon className="size-5" />
    </motion.span>
  );
}

/** Information: the icon pops into place. */
export function InfoNoticeIcon() {
  return (
    <NoticeIcon
      icon={Info}
      initial={{ scale: 0.4 }}
      animate={{ scale: 1 }}
      transition={springs.bouncy}
    />
  );
}

/** Success: the party popper springs up and tips over. */
export function SuccessNoticeIcon() {
  return (
    <NoticeIcon
      icon={PartyPopper}
      initial={{ scale: 0.4, rotate: 30 }}
      animate={{ scale: 1, rotate: 0 }}
      transition={springs.bouncy}
    />
  );
}

/** Warning: the triangle shakes from side to side. */
export function WarningNoticeIcon() {
  return (
    <NoticeIcon
      icon={TriangleAlert}
      animate={{ x: [0, -3, 3, -3, 3, -2, 2, 0] }}
      transition={{ duration: 0.8, ease: 'easeInOut' }}
    />
  );
}

/** A problem: the icon rocks, then settles. */
export function DestructiveNoticeIcon() {
  return (
    <NoticeIcon
      icon={CircleAlert}
      animate={{ rotate: [0, -16, 14, -10, 6, -3, 0] }}
      transition={{ duration: 0.7, ease: 'easeOut' }}
    />
  );
}
