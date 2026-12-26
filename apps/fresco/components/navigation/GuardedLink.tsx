'use client';

import { type Route } from 'next';
import NextLink from 'next/link';
import { type ComponentProps } from 'react';

import { useLeaveGuard } from './LeaveGuard';

type GuardedLinkProps = Omit<ComponentProps<typeof NextLink>, 'href'> & {
  href: Route;
};

/** A link that asks before it leaves a page with unsaved work. */
export default function GuardedLink({
  onNavigate,
  ...props
}: GuardedLinkProps) {
  const guard = useLeaveGuard();
  const { href, replace, scroll, transitionTypes } = props;

  return (
    <NextLink
      {...props}
      onNavigate={(event) => {
        let isPrevented = false;
        onNavigate?.({
          preventDefault: () => {
            isPrevented = true;
            event.preventDefault();
          },
        });
        if (isPrevented || !guard?.intercepts()) return;
        event.preventDefault();
        void guard.navigate(replace ? 'replace' : 'push', href, {
          scroll,
          transitionTypes,
        });
      }}
    />
  );
}
