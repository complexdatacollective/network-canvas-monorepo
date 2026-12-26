'use client';

import type { ComponentProps } from 'react';

import { NativeLink } from '@codaco/fresco-ui/NativeLink';

import GuardedLink from './navigation/GuardedLink';

/** A link in the style of Fresco UI, which asks before it leaves unsaved work. */
export default function Link({
  className,
  children,
  ...props
}: ComponentProps<typeof GuardedLink>) {
  return (
    <NativeLink className={className} render={<GuardedLink {...props} />}>
      {children}
    </NativeLink>
  );
}
