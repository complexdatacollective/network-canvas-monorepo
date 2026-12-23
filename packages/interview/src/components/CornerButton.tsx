'use client';

import { motion } from 'motion/react';
import type { ComponentPropsWithRef } from 'react';

import { IconButton } from '@codaco/fresco-ui/Button';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';

import { morphContents } from './morph';

/**
 * The round button that minimises a surface that floats over a stage. It
 * overlaps the surface's top end corner, so it takes no room from the
 * contents. Render it inside the surface's `AnimatePresence`, outside the
 * element that clips the contents.
 */
export default function CornerButton(
  props: ComponentPropsWithRef<typeof IconButton>,
) {
  const reduceMotion = usePrefersReducedMotion();
  return (
    <motion.div
      className="absolute -inset-e-3.5 -top-3.5"
      {...morphContents('open', reduceMotion)}
    >
      <IconButton {...props} variant="default-inverted" size="sm" />
    </motion.div>
  );
}
