import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import {
  createProtocolObjectId,
  type CurrentProtocol,
} from '@codaco/protocol-validation';

import { EditorHostProvider } from '../../host/EditorHostProvider.tsx';
import { ProtocolBuilder } from '../../ProtocolBuilder.tsx';
import StageEditor from '../../StageEditor.tsx';
import { createMemoryEditorHost } from '../../testing/memoryEditorHost.tsx';
import { createOpenStageStore } from '../openStageStore.ts';
import StageEditorChrome from '../StageEditorChrome.tsx';

const protocol: CurrentProtocol = {
  name: 'Study',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en', 'fr'] },
  assetManifest: {},
  codebook: { node: {}, edge: {}, ego: {} },
  stages: [
    {
      id: createProtocolObjectId(),
      type: 'Information',
      label: 'Welcome',
      content: { en: '# Hello' },
    },
  ],
};

/** The language chooser is not saved, so its heading is only in the draft. */
const openNewStage = async (title: Readonly<Record<string, string>>) => {
  const host = createMemoryEditorHost({ protocol });
  const openStage = createOpenStageStore();
  render(
    <DialogProvider>
      <EditorHostProvider host={host} openStage={openStage}>
        <ProtocolBuilder
          adapter={host.adapter}
          protocolId={host.protocol.getSnapshot().protocolId}
        >
          <StageEditor
            target={{
              stageType: 'LanguageChooser',
              position: 0,
              fields: { title },
            }}
            formId="stage-form"
            actions={({ sections }) => (
              <StageEditorChrome sections={sections} outlineHost={null} />
            )}
          />
        </ProtocolBuilder>
      </EditorHostProvider>
    </DialogProvider>,
  );
  await waitFor(() =>
    expect(openStage.getSnapshot().stage).toHaveProperty('title', title),
  );
  return { host, openStage, user: userEvent.setup() };
};

describe('the languages section of the language chooser', () => {
  it('counts the unsaved strings of the stage when a language is removed, and removes them', async () => {
    const { host, openStage, user } = await openNewStage({
      en: 'Pick one',
      fr: 'Choisis',
    });
    expect(
      screen.getByText(/^Participants choose from every language/),
    ).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Remove French' }));
    const dialog = await screen.findByRole('dialog', { name: /French/ });
    expect(dialog).toHaveTextContent(/1 translation/);
    await user.click(
      within(dialog).getByRole('button', { name: 'Remove language' }),
    );

    await waitFor(() =>
      expect(openStage.getSnapshot().stage).toHaveProperty('title', {
        en: 'Pick one',
      }),
    );
    expect(host.protocol.getSnapshot().protocol.localization.locales).toEqual([
      'en',
    ]);
  });

  it('leaves the translation table to the Languages page', async () => {
    await openNewStage({ en: 'Pick one' });

    expect(
      screen.getByRole('button', { name: 'Add languages' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Open translation table' }),
    ).not.toBeInTheDocument();
  });
});
