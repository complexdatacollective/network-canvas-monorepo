import { useCallback, useRef, useState } from 'react';

import { Alert } from '@codaco/fresco-ui/Alert';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';

import LanguagesPanel from '../translations/LanguagesPanel.tsx';
import TranslationTable, {
  type ShownLanguages,
} from '../translations/TranslationTable.tsx';
import { useProtocolLanguages } from '../translations/useProtocolLanguages.ts';
import { useRedcapProject } from './editorContext.ts';

export default function TranslationsCanvas({
  onUnsavedChange,
}: Readonly<{ onUnsavedChange: (unsaved: boolean) => void }>) {
  const reading = useProtocolLanguages();
  const { conflict } = useRedcapProject();
  const [shownLanguages, setShownLanguages] = useState<ShownLanguages>();
  const [unsavedTranslations, setUnsavedTranslations] = useState(false);
  const dirtyChanged = useCallback(
    (dirty: boolean) => {
      setUnsavedTranslations(dirty);
      onUnsavedChange(dirty);
    },
    [onUnsavedChange],
  );
  const tableRef = useRef<HTMLDivElement>(null);

  return (
    <div className="flex flex-col gap-6">
      <Heading level="h2" tabIndex={-1} data-canvas-heading="" margin="none">
        Translations
      </Heading>
      {conflict && (
        <Alert variant="warning">
          The protocol was saved in another window, so it cannot be changed
          here. Reload this page to edit it.
        </Alert>
      )}
      {reading.status === 'reading' && (
        <Paragraph>Reading the protocol…</Paragraph>
      )}
      {reading.status === 'unreadable' && (
        <Alert variant="destructive">
          The protocol’s languages could not be read, so its translations cannot
          be shown.
        </Alert>
      )}
      {reading.status === 'read' && (
        <>
          <LanguagesPanel
            protocol={reading.protocol}
            coverage={reading.coverage}
            readOnly={conflict}
            unsavedTranslations={unsavedTranslations}
            onEditLanguage={(locale) => {
              setShownLanguages(
                locale === reading.protocol.localization.defaultLocale
                  ? undefined
                  : locale,
              );
              tableRef.current?.scrollIntoView({ block: 'start' });
              tableRef.current
                ?.querySelector<HTMLElement>('h3')
                ?.focus({ preventScroll: true });
            }}
          />
          <div ref={tableRef}>
            <TranslationTable
              protocol={reading.protocol}
              groups={reading.groups}
              coverage={reading.coverage}
              readOnly={conflict}
              shownLanguages={shownLanguages}
              onShownLanguagesChange={setShownLanguages}
              onDirtyChange={dirtyChanged}
            />
          </div>
        </>
      )}
    </div>
  );
}
