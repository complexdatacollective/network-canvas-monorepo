'use client';

import type { ReactNode, Ref } from 'react';

import { MotionSurface } from '@codaco/fresco-ui/layout/Surface';
import { motionItemProps } from '@codaco/fresco-ui/motion';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import { floatingBorderVariants } from '@codaco/fresco-ui/styles/controlVariants';

type SessionControlProps = {
  /** The shell's element, which `AnimatePresence`'s `popLayout` measures. */
  ref?: Ref<HTMLDivElement>;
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
export default function SessionControl({ ref, children }: SessionControlProps) {
  const reduceMotion = usePrefersReducedMotion() ?? false;

  return (
    <MotionSurface
      ref={ref}
      noContainer
      spacing="none"
      shadow="none"
      {...motionItemProps(reduceMotion)}
      // The border has the toolbar's width. `overflow-visible` replaces
      // Surface's `overflow-clip`, so the button's focus ring and a badge on
      // its edge are not cut off.
      className={floatingBorderVariants({
        className: 'effect-shadow-md relative overflow-visible rounded-full',
      })}
    >
      {children}
    </MotionSurface>
  );
}
