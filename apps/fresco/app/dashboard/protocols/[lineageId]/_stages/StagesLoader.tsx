'use client';

import dynamic from 'next/dynamic';

import ProtocolLoading from '../_shell/ProtocolLoading';

/** Drawn only in the browser, because the names of the stages are measured. */
const StagesLoader = dynamic(() => import('./StagesPage'), {
  ssr: false,
  loading: ProtocolLoading,
});

export default StagesLoader;
