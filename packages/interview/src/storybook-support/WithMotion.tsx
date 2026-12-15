'use client';

import { MotionConfig, MotionGlobalConfig } from 'motion/react';
import { type ReactNode, useEffect, useState } from 'react';

/**
 * Automated hosts turn Motion off (`AnimationProvider`), which would let a
 * story pass whether or not anything moved, and would hide what reduced
 * motion changes. A story wrapped in this turns it on again while it is
 * shown, so its play function measures the animation itself. The flag is
 * global: it is set while rendering, after the provider has set it, and put
 * back when the story unmounts.
 */
export default function WithMotion({ children }: { children: ReactNode }) {
  const [skipping] = useState(() => MotionGlobalConfig.skipAnimations);
  // oxlint-disable-next-line react/immutability -- must be set while rendering, after AnimationProvider has set it and before the story's content mounts
  MotionGlobalConfig.skipAnimations = false;
  useEffect(
    () => () => {
      MotionGlobalConfig.skipAnimations = skipping;
    },
    [skipping],
  );
  return <MotionConfig skipAnimations={false}>{children}</MotionConfig>;
}
