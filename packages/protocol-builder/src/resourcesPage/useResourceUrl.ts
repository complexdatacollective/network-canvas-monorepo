import { useEffect, useState, useSyncExternalStore } from 'react';

import {
  useEditorHost,
  useEditorProtocol,
} from '../host/EditorHostProvider.tsx';

/**
 * A URL for the file of a resource, or `undefined` while it is being read and
 * when there is none. It is released when the resource changes and on unmount.
 */
export const useResourceUrl = (id: string): string | undefined => {
  const { resources, reportError } = useEditorHost();
  const source = useEditorProtocol(({ assetManifest = {} }) => {
    const asset = Object.hasOwn(assetManifest, id)
      ? assetManifest[id]
      : undefined;
    return asset === undefined || asset.type === 'apikey'
      ? undefined
      : asset.source;
  });
  const isMissing = () => resources.missing.getSnapshot().has(id);
  const missing = useSyncExternalStore(
    resources.missing.subscribe,
    isMissing,
    isMissing,
  );
  // A file that is supplied or replaced under the same id is read again.
  const file = JSON.stringify([id, source, missing]);
  // Kept with the file that it was opened for, so that a changed id never
  // shows the previous resource while the new one is read.
  const [opened, setOpened] =
    useState<Readonly<{ file: string; url: string }>>();

  useEffect(() => {
    let current = true;
    let release: (() => void) | undefined;

    const open = async () => {
      try {
        const result = await resources.openUrl(id);
        if (result === null) return;
        if (!current) {
          result.release();
          return;
        }
        release = result.release;
        setOpened({ file, url: result.url });
      } catch (error) {
        reportError(error, 'openResource');
      }
    };
    void open();

    return () => {
      current = false;
      release?.();
    };
  }, [file, id, reportError, resources]);

  return opened?.file === file ? opened.url : undefined;
};
