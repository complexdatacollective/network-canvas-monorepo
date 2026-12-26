'use client';

import dynamic from 'next/dynamic';

import ProtocolLoading from '../_shell/ProtocolLoading';

/** Drawn only in the browser, which is where the draft is read. */
const ResourcesLoader = dynamic(() => import('./ResourcesPage'), {
  ssr: false,
  loading: ProtocolLoading,
});

export default ResourcesLoader;
