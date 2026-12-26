'use client';

import dynamic from 'next/dynamic';

import ProtocolLoading from '../_shell/ProtocolLoading';

/** Loaded apart from the other pages, because it contains every stage editor. */
const StageEditorLoader = dynamic(() => import('./StageEditorPage'), {
  ssr: false,
  loading: ProtocolLoading,
});

export default StageEditorLoader;
