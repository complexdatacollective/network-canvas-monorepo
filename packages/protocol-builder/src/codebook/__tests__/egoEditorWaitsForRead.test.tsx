import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { testId } from '@codaco/protocol-builder-core/testing/testId';

import { ProtocolLocalizationProvider } from '../../localization/ProtocolLocalization.tsx';
import { ProtocolBuilder } from '../../ProtocolBuilder.tsx';
import { createInMemoryHost } from '../../testing/host/createInMemoryHost.ts';
import {
  fixtureLocalization,
  fixtureProtocolSections,
} from '../../testing/protocolFixture.ts';
import CodebookEntityEditorDialog from '../components/CodebookEntityEditorDialog.tsx';

const EGO = sectionId({ kind: 'codebookEgo' });
const GREETING = testId('dynamic attribute/greeting');

/** The participant already has the dynamic attribute "greeting". */
const sections = (): Record<string, SectionDoc> => {
  const all = fixtureProtocolSections();
  return {
    ...all,
    [EGO]: {
      ...all[EGO],
      dynamicAttributes: {
        [GREETING]: { name: 'greeting', text: { 'en-US': 'Hello' } },
      },
    },
  };
};

/**
 * The participant's editor opened on a cold cache: the protocol is still
 * being read when the dialog mounts, as on the first opening after Architect
 * loads a protocol. An editor that mounted then opened the participant as
 * empty, listed none of its dynamic attributes, enabled Save, and deleted
 * them all when saved.
 */
const renderParticipantEditor = () => {
  const host = createInMemoryHost({ sections: sections() });
  render(
    <DialogProvider>
      <ProtocolBuilder adapter={host.adapter} protocolId={host.protocolId}>
        <ProtocolLocalizationProvider localization={fixtureLocalization()}>
          <CodebookEntityEditorDialog
            session={{ key: 'first', entity: 'ego', mode: 'edit', open: true }}
            onClose={() => undefined}
            onExitComplete={() => undefined}
          />
        </ProtocolLocalizationProvider>
      </ProtocolBuilder>
    </DialogProvider>,
  );
};

describe('the participant’s editor, opened before the protocol has been read', () => {
  it('lists the stored dynamic attributes, and Save starts disabled', async () => {
    renderParticipantEditor();
    const dialog = await screen.findByRole('dialog');
    expect(
      await within(dialog).findByRole('button', {
        name: 'Edit dynamic attribute greeting',
      }),
    ).toBeVisible();
    expect(
      within(dialog).queryByText('There are no dynamic attributes.'),
    ).toBeNull();
    expect(
      within(dialog).getByRole('button', { name: 'Save entity' }),
    ).toBeDisabled();
  });
});
