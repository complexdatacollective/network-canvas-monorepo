'use client';

import dynamic from 'next/dynamic';

import ProtocolLoading from './ProtocolLoading';

/** The editor and its client work only in a browser. */
const WorkspaceLoader = dynamic(() => import('./ConnectedWorkspace'), {
  ssr: false,
  loading: ProtocolLoading,
});

export default WorkspaceLoader;
