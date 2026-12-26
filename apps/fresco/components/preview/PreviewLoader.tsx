'use client';

import dynamic from 'next/dynamic';

import Spinner from '@codaco/fresco-ui/Spinner';

export const PreviewLoading = () => (
  <div className="flex h-dvh items-center justify-center">
    <Spinner size="lg" />
  </div>
);

/** The preview needs the window that opened it, so only a browser draws it. */
const PreviewLoader = dynamic(() => import('./PreviewWindow'), {
  ssr: false,
  loading: PreviewLoading,
});

export default PreviewLoader;
