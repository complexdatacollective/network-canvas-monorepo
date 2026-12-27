import { useState, useSyncExternalStore } from 'react';

import type { EditorPlace } from '../../host/editorHost.ts';
import { useEditorHost } from '../../host/EditorHostProvider.tsx';

type TranslationsPlace = Extract<EditorPlace, { page: 'translations' }>;

const EVERY_STRING: TranslationsPlace = {
  page: 'translations',
  missing: { kind: 'all' },
};

/**
 * Whether the translation table is open, and which strings it shows. `place`
 * stays as it was once the table is closed, while the table leaves the screen.
 */
export const useTranslationsPlace = (): Readonly<{
  open: boolean;
  place: TranslationsPlace;
}> => {
  const { links } = useEditorHost();
  const current = useSyncExternalStore(
    links.current.subscribe,
    links.current.getSnapshot,
    links.current.getSnapshot,
  );
  const [last, setLast] = useState(EVERY_STRING);
  if (current?.page !== 'translations') return { open: false, place: last };
  if (current !== last) setLast(current);
  return { open: true, place: current };
};
