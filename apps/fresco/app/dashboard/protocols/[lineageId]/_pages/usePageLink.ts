'use client';

import { usePathname, useSearchParams } from 'next/navigation';

import { protocolPath } from '~/lib/protocol-editing/paths';

import { useProtocol } from '../_shell/ProtocolContext';

const NO_PARAMS = new URLSearchParams();

/**
 * What the address asks a page of the protocol to open, and the way to take
 * that out of the address when it was opened.
 *
 * The address is changed without a navigation: Next makes a new page for other
 * parameters, which would close what the link has just opened.
 */
export function usePageLink(page: 'codebook' | 'resources'): Readonly<{
  params: URLSearchParams;
  drop: () => void;
}> {
  const { summary, source } = useProtocol();
  const params = useSearchParams();
  const path = protocolPath(summary.lineageId, source, { page });
  // Next keeps a page that was left, and the address is not about that page.
  const isShown = usePathname() === path;
  return {
    params: isShown ? params : NO_PARAMS,
    drop: () => {
      if (window.location.pathname === path) {
        window.history.replaceState(null, '', path);
      }
    },
  };
}
