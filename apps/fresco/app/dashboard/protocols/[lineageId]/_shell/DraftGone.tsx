'use client';

import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

import ProtocolLoading from './ProtocolLoading';

/**
 * Leads from a draft that was discarded to the protocol. It does not use
 * `redirect`: Next keeps the pages of the draft, and would repeat that redirect
 * when there is a draft again.
 */
export default function DraftGone({ home }: Readonly<{ home: Route }>) {
  const router = useRouter();
  useEffect(() => router.replace(home), [router, home]);
  return <ProtocolLoading />;
}
