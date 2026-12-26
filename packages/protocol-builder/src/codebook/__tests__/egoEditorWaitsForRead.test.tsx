import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { testId } from '@codaco/protocol-builder-core/testing/testId';

import { BuilderStoryHost } from '../../testing/BuilderStoryHost.tsx';
import {
  fixtureLocalization,
  fixtureProtocolSections,
} from '../../testing/protocolFixture.ts';
import CodebookEntityEditorDialog from '../components/CodebookEntityEditorDialog.tsx';

const EGO = sectionId({ kind: 'codebookEgo' });
const INTERVIEW = sectionId({ kind: 'codebookInterview' });
const GREETING = testId('dynamic attribute/greeting');

/** The participant or the interview already has the dynamic attribute "greeting". */
const sections = (id: typeof EGO): Record<string, SectionDoc> => {
  const all = fixtureProtocolSections();
  return {
    ...all,
    [id]: {
      ...all[id],
      dynamicAttributes: {
        [GREETING]: { name: 'greeting', type: 'number', value: { number: 1 } },
      },
    },
  };
};

/**
 * The editor of the participant or of the interview, opened on a cold cache: the protocol is still
 * being read when the dialog mounts, as on the first opening after Architect
 * loads a protocol. An editor that mounted then opened its owner as
 * empty, listed none of its dynamic attributes, enabled Save, and deleted
 * them all when saved.
 */
const renderOwnerEditor = (entity: 'ego' | 'interview') => {
  render(
    <BuilderStoryHost
      sections={() => sections(entity === 'ego' ? EGO : INTERVIEW)}
      localization={fixtureLocalization()}
    >
      <CodebookEntityEditorDialog
        session={{ key: 'first', entity, mode: 'edit', open: true }}
        onClose={() => undefined}
        onExitComplete={() => undefined}
      />
    </BuilderStoryHost>,
  );
};

describe('the editor of a part of the codebook that may be absent, opened before the protocol has been read', () => {
  it.each([
    ['the participant', 'ego'],
    ['the interview', 'interview'],
  ] as const)(
    'lists the stored dynamic attributes of %s, and Save starts disabled',
    async (_, entity) => {
      renderOwnerEditor(entity);
      const dialog = await screen.findByRole('dialog');
      expect(
        await within(dialog).findByRole('button', {
          name: 'Delete dynamic attribute greeting',
        }),
      ).toBeVisible();
      expect(
        within(dialog).queryByText('There are no dynamic attributes.'),
      ).toBeNull();
      expect(
        within(dialog).getByRole('button', { name: 'Save entity' }),
      ).toBeDisabled();
    },
  );
});
