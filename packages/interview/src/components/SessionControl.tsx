'use client';

import type { ReactNode, Ref } from 'react';

import { MotionSurface } from '@codaco/fresco-ui/layout/Surface';
import { motionItemProps } from '@codaco/fresco-ui/motion';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import { toolbarBorderVariants } from '@codaco/fresco-ui/styles/controlVariants';

type SessionControlProps = {
  /** The shell's element, which `AnimatePresence`'s `popLayout` measures. */
  ref?: Ref<HTMLDivElement>;
  /**
   * Morphs the shell from the element with the same `layoutId` as it
   * appears, in place of growing in. It still shrinks out as it leaves.
   */
  layoutId?: string;
  /** One `IconButton` with the `text` variant. */
  children: ReactNode;
};

/**
 * The round shell of a session control at the top start of the interview
 * (Exit, Display options, the passphrase key). It is a `Surface`, so its
 * background follows the surface it is placed on, with the same border as the
 * interview's toolbar. It grows in and shrinks out as the control comes and
 * goes, so render it inside `AnimatePresence`.
 */
export default function SessionControl({
  ref,
  layoutId,
  children,
}: SessionControlProps) {
  const reduceMotion = usePrefersReducedMotion() ?? false;

  return (
    <MotionSurface
      ref={ref}
      noContainer
      spacing="none"
      shadow="none"
      {...motionItemProps(reduceMotion)}
      // A shared-layout morph changes size as well as position, and replaces
      // the grow-in: `initial: false` starts the shell at its full size.
      {...(layoutId && { layoutId, layout: true, initial: false })}
      // The border has the toolbar's weight. `overflow-visible` replaces
      // Surface's `overflow-clip`, so the button's focus ring and a badge on
      // its edge are not cut off.
      className={toolbarBorderVariants({
        className: 'effect-shadow-md relative overflow-visible rounded-full',
      })}
    >
      {children}
    </MotionSurface>
  );
}
