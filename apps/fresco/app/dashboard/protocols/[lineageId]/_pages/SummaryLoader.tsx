'use client';

import dynamic from 'next/dynamic';

import ProtocolLoading from '../_shell/ProtocolLoading';

/** Drawn only in the browser, which is where the draft is read. */
const SummaryLoader = dynamic(() => import('./SummaryPage'), {
  ssr: false,
  loading: ProtocolLoading,
});

export default SummaryLoader;
