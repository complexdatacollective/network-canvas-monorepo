import { useEffect, useState } from 'react';

import { useEditorHost } from '../host/EditorHostProvider.tsx';
import { useResourceMeta } from './useResourceMeta.ts';

/**
 * What `read` makes of the file of a resource, or `undefined` until it has
 * been read and when there is no file. `read` must keep its identity.
 */
export const useResourceContent = <T>(
  id: string,
  read: (source: string, text: string) => T | Promise<T>,
): T | undefined => {
  const { resources, reportError } = useEditorHost();
  const { source } = useResourceMeta(id);
  // Kept with the file that it was read from, so that a changed id never shows
  // the content of the previous resource while the new one is read.
  const [loaded, setLoaded] =
    useState<Readonly<{ id: string; source: string; content: T }>>();

  useEffect(() => {
    if (source === undefined) return undefined;
    let cancelled = false;
    const load = async () => {
      try {
        const file = await resources.readBlob(id);
        if (file === null) return;
        const content = await read(source, await file.text());
        if (!cancelled) setLoaded({ id, source, content });
      } catch (error) {
        reportError(error, 'readResource');
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [id, read, reportError, resources, source]);

  return loaded?.id === id && loaded.source === source
    ? loaded.content
    : undefined;
};
