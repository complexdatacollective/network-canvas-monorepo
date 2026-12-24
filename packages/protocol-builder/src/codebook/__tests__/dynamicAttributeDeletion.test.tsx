import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { dynamicValueNameFor } from '@codaco/protocol-validation';

import { ProtocolLocalizationProvider } from '../../localization/ProtocolLocalization.tsx';
import { ProtocolBuilder } from '../../ProtocolBuilder.tsx';
import { useProtocolContext } from '../../state/protocolContext.ts';
import { createInMemoryHost } from '../../testing/host/createInMemoryHost.ts';
import {
  fixtureLocalization,
  fixtureProtocolSections,
  fixtureStageId,
  fixtureTypeId,
  fixtureVariableId,
} from '../../testing/protocolFixture.ts';
import { testId } from '../../testing/testId.ts';
import DynamicAttributesSection from '../DynamicAttributesSection.tsx';
import type { CodebookEntityDraft } from '../editing.ts';

const PERSON = fixtureTypeId('node', 'person');
const PERSON_SECTION = sectionId({ kind: 'codebookNode', typeId: PERSON });
const STAGE = fixtureStageId('name-generator-1');
const STAGE_SECTION = sectionId({ kind: 'stage', stageId: STAGE });

/** Shown by a stage's prompt, and by nothing in the codebook. */
const MOOD = testId('dynamic attribute/mood');
/** Shown by Greeting, only through a use of First letters. */
const TITLE = testId('dynamic attribute/title');
/** Shown by nothing. */
const SPARE = testId('dynamic attribute/spare');
const GREETING = testId('dynamic attribute/greeting');
const FIRST_LETTERS = testId('function/first letters');
/** Shown by Monogram, through Initials of First letters of it. */
const SURNAME = testId('dynamic attribute/surname');
const MONOGRAM = testId('dynamic attribute/monogram');
const SURNAME_LETTERS = testId('function/surname letters');
const SURNAME_INITIALS = testId('function/surname initials');

const nodeValue = (id: string) =>
  dynamicValueNameFor({ kind: 'dynamicAttribute', role: 'node', id });

/** An attribute of the fixture's person. */
const label = dynamicValueNameFor({
  kind: 'attribute',
  role: 'node',
  variableId: fixtureVariableId({ entity: 'node', typeName: 'person' }, 'name'),
});
const textAttribute = (name: string, value: string) => ({
  name,
  type: 'text',
  value: { value },
});

const sections = (): Record<string, SectionDoc> => {
  const all = fixtureProtocolSections();
  const person = all[PERSON_SECTION] ?? {};
  const stage = all[STAGE_SECTION] ?? {};
  const prompts = Array.isArray(stage.prompts) ? stage.prompts : [];
  const [first, ...rest] = prompts as Record<string, unknown>[];
  return {
    ...all,
    [PERSON_SECTION]: {
      ...person,
      dynamicAttributes: {
        [MOOD]: textAttribute('Mood', label),
        [TITLE]: textAttribute('Title', label),
        [SPARE]: textAttribute('Spare', label),
        [SURNAME]: textAttribute('Surname', label),
        [MONOGRAM]: textAttribute(
          'Monogram',
          dynamicValueNameFor({ kind: 'function', id: SURNAME_INITIALS }),
        ),
        [GREETING]: textAttribute(
          'Greeting',
          dynamicValueNameFor({ kind: 'function', id: FIRST_LETTERS }),
        ),
      },
      functions: {
        [FIRST_LETTERS]: {
          function: 'firstLetters',
          from: { value: nodeValue(TITLE) },
          count: { number: 1 },
        },
        [SURNAME_LETTERS]: {
          function: 'firstLetters',
          from: { value: nodeValue(SURNAME) },
          count: { number: 3 },
        },
        [SURNAME_INITIALS]: {
          function: 'initials',
          from: {
            value: dynamicValueNameFor({
              kind: 'function',
              id: SURNAME_LETTERS,
            }),
          },
        },
      },
    },
    [STAGE_SECTION]: {
      ...stage,
      prompts: [
        { ...first, text: { 'en-US': `How is {${nodeValue(MOOD)}}?` } },
        ...rest,
      ],
    },
  };
};

function Section() {
  const { codebook, orderedStages } = useProtocolContext();
  const [draft, setDraft] = useState<CodebookEntityDraft | undefined>();
  const stored = codebook.node?.[PERSON];
  if (orderedStages.length === 0 || stored === undefined) return null;
  return (
    <DynamicAttributesSection
      subject={{ entity: 'node', type: PERSON }}
      draft={draft ?? stored}
      onDraftChange={(update) =>
        setDraft((current) => update(current ?? stored))
      }
      disabled={false}
    />
  );
}

const renderSection = () => {
  const host = createInMemoryHost({ sections: sections() });
  render(
    <DialogProvider>
      <ProtocolBuilder adapter={host.adapter} protocolId={host.protocolId}>
        <ProtocolLocalizationProvider localization={fixtureLocalization()}>
          <Section />
        </ProtocolLocalizationProvider>
      </ProtocolBuilder>
    </DialogProvider>,
  );
  return userEvent.setup();
};

const remove = async (user: ReturnType<typeof userEvent.setup>, name: string) =>
  user.click(
    await screen.findByRole('button', {
      name: `Delete dynamic attribute ${name}`,
    }),
  );

describe('deleting a dynamic attribute', () => {
  it('is refused while a stage’s text shows it', async () => {
    const user = renderSection();
    await remove(user, 'Mood');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /^“Mood” cannot be deleted, because it is used by the stage “.+”\. Remove it from there first\.$/,
    );
    expect(screen.getByText('Mood')).toBeInTheDocument();
  });

  it('is refused while another dynamic attribute shows it through a function', async () => {
    const user = renderSection();
    await remove(user, 'Title');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '“Title” cannot be deleted, because it is used by the dynamic attribute “Greeting”. Remove it from there first.',
    );
  });

  it('is refused while another dynamic attribute shows it through a function of a function', async () => {
    const user = renderSection();
    await remove(user, 'Surname');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '“Surname” cannot be deleted, because it is used by the dynamic attribute “Monogram”. Remove it from there first.',
    );
  });

  it('deletes one that nothing shows', async () => {
    const user = renderSection();
    await remove(user, 'Spare');
    await waitFor(() => expect(screen.queryByText('Spare')).toBeNull());
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
