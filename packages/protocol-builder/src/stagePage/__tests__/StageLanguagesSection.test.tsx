import { act, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import { withoutLocale } from '@codaco/protocol-builder-core/operations/localeOperations';
import {
  createProtocolObjectId,
  type CurrentProtocol,
} from '@codaco/protocol-validation';

import { defineStageEditor } from '../../editors/defineStageEditor.tsx';
import { languageChooserWording } from '../../editors/language-chooser/sections/languageChooserWording.tsx';
import { EditorHostProvider } from '../../host/EditorHostProvider.tsx';
import { ProtocolBuilder } from '../../ProtocolBuilder.tsx';
import StageEditor from '../../StageEditor.tsx';
import { createMemoryEditorHost } from '../../testing/memoryEditorHost.tsx';
import { createOpenStageStore } from '../openStageStore.ts';
import StageEditorChrome from '../StageEditorChrome.tsx';
import StageLanguagesSection, {
  type StageLanguagesDraft,
} from '../StageLanguagesSection.tsx';

const STAGE_ID = createProtocolObjectId();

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
    {
      id: STAGE_ID,
      type: 'LanguageChooser',
      label: 'Languages',
      title: { en: 'Pick one', fr: 'Choisis' },
    },
  ],
};

describe('the languages section of the language chooser', () => {
  it('gives the host’s list the draft of the open stage, and a way to rewrite it', async () => {
    const host = createMemoryEditorHost({ protocol });
    const openStage = createOpenStageStore();
    const held: { draft?: StageLanguagesDraft } = {};
    const registry = defineStageEditor('LanguageChooser', [
      languageChooserWording(),
      () => (
        <StageLanguagesSection
          renderLanguages={(draft) => {
            held.draft = draft;
            return <p>The host’s list</p>;
          }}
        />
      ),
    ]);
    render(
      <DialogProvider>
        <EditorHostProvider host={host} openStage={openStage}>
          <ProtocolBuilder
            adapter={host.adapter}
            protocolId={host.protocol.getSnapshot().protocolId}
          >
            <StageEditor
              target={{ stageId: STAGE_ID }}
              formId="stage-form"
              registry={registry}
              actions={({ sections }) => (
                <StageEditorChrome sections={sections} outlineHost={null} />
              )}
            />
          </ProtocolBuilder>
        </EditorHostProvider>
      </DialogProvider>,
    );

    expect(await screen.findByText('The host’s list')).toBeVisible();
    expect(
      screen.getByText(/^Participants choose from every language/),
    ).toBeVisible();
    await waitFor(() => expect(held.draft?.stage?.index).toBe(1));
    expect(held.draft?.texts).toEqual([
      expect.objectContaining({ path: ['stages', 1, 'title'] }),
    ]);

    act(() =>
      held.draft?.rewrite(withoutLocale('fr'), {
        before: protocol.localization,
        after: { defaultLocale: 'en', locales: ['en'] },
      }),
    );
    await waitFor(() =>
      expect(openStage.getSnapshot().stage).toHaveProperty('title', {
        en: 'Pick one',
      }),
    );
  });
});
