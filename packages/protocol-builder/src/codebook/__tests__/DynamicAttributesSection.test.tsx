import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { testId } from '@codaco/protocol-builder-core/testing/testId';
import { dynamicValueNameFor } from '@codaco/protocol-validation';
import {
  dynamicAttributeName,
  functionName,
} from '@codaco/protocol-validation/testing';

import { useProtocolContext } from '../../state/protocolContext.ts';
import { BuilderStoryHost } from '../../testing/BuilderStoryHost.tsx';
import {
  fixtureLocalization,
  fixtureProtocolSections,
  fixtureStageId,
  fixtureTypeId,
  fixtureVariableId,
} from '../../testing/protocolFixture.ts';
import DynamicAttributesSection from '../DynamicAttributesSection.tsx';
import type { CodebookEntityDraft } from '../editing.ts';

const PERSON = fixtureTypeId('node', 'person');
const PERSON_SECTION = sectionId({ kind: 'codebookNode', typeId: PERSON });
const STAGE = fixtureStageId('name-generator-1');
const STAGE_SECTION = sectionId({ kind: 'stage', stageId: STAGE });
const SORTING_SECTION = sectionId({
  kind: 'stage',
  stageId: fixtureStageId('sociogram-1'),
});

/** Shown by a stage's prompt, and by nothing in the codebook. */
const MOOD = testId('dynamic attribute/mood');
/** Shown by Greeting, only through a use of First letters. */
const TITLE = testId('dynamic attribute/title');
/** Used only by a sort rule of a stage. */
const RANK = testId('dynamic attribute/rank');
/** Shown by nothing. */
const SPARE = testId('dynamic attribute/spare');
const GREETING = testId('dynamic attribute/greeting');
const FIRST_LETTERS = testId('function/first letters');
/** Shown by Monogram, through Initials of First letters of it. */
const SURNAME = testId('dynamic attribute/surname');
const MONOGRAM = testId('dynamic attribute/monogram');
const SURNAME_LETTERS = testId('function/surname letters');
const SURNAME_INITIALS = testId('function/surname initials');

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
  const sorting = all[SORTING_SECTION] ?? {};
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
        [RANK]: textAttribute('Rank', label),
        [SURNAME]: textAttribute('Surname', label),
        [MONOGRAM]: textAttribute('Monogram', functionName(SURNAME_INITIALS)),
        [GREETING]: textAttribute('Greeting', functionName(FIRST_LETTERS)),
      },
      functions: {
        [FIRST_LETTERS]: {
          function: 'firstLetters',
          from: { value: dynamicAttributeName('node', TITLE) },
          count: { number: 1 },
        },
        [SURNAME_LETTERS]: {
          function: 'firstLetters',
          from: { value: dynamicAttributeName('node', SURNAME) },
          count: { number: 3 },
        },
        [SURNAME_INITIALS]: {
          function: 'initials',
          from: {
            value: functionName(SURNAME_LETTERS),
          },
        },
      },
    },
    [SORTING_SECTION]: {
      ...sorting,
      prompts: [
        {
          id: testId('sorting prompt'),
          text: { 'en-US': 'Place everyone.' },
          sortOrder: [
            {
              id: testId('sort by rank'),
              type: PERSON,
              property: RANK,
              direction: 'asc',
            },
          ],
        },
      ],
    },
    [STAGE_SECTION]: {
      ...stage,
      prompts: [
        {
          ...first,
          text: { 'en-US': `How is {${dynamicAttributeName('node', MOOD)}}?` },
        },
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
  render(
    <BuilderStoryHost sections={sections} localization={fixtureLocalization()}>
      <Section />
    </BuilderStoryHost>,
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
    // In the colour of every other problem.
    expect(screen.getByRole('alert')).toHaveClass('text-destructive-ink');
    expect(screen.getByText('Mood')).toBeInTheDocument();
  });

  it('is refused while only a sort rule of a stage uses it', async () => {
    const user = renderSection();
    await remove(user, 'Rank');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '“Rank” cannot be deleted, because it is used by the stage “Sociogram”. Remove it from there first.',
    );
    expect(screen.getByText('Rank')).toBeInTheDocument();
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

describe('creating and changing a dynamic attribute in its owner’s editor', () => {
  const chosen = async (
    user: ReturnType<typeof userEvent.setup>,
    control: RegExp,
    option: RegExp,
  ) => {
    await user.click(await screen.findByRole('combobox', { name: control }));
    await user.click(await screen.findByRole('option', { name: option }));
  };

  it('adds the attribute to the draft on Save, and nothing on Cancel', async () => {
    const user = renderSection();
    const create = await screen.findByRole('button', {
      name: 'Create dynamic attribute',
    });
    for (const kept of [false, true]) {
      await user.click(create);
      await screen.findByRole('dialog', {
        name: 'Dynamic attribute for person nodes',
      });
      await user.type(screen.getByRole('textbox', { name: /^Name/ }), 'Fixed');
      await user.selectOptions(
        screen.getByRole('combobox', { name: /^Type/ }),
        'Number',
      );
      await chosen(user, /^Value/, /^A number/);
      await user.type(screen.getByRole('textbox', { name: /^Value/ }), '7');
      await user.click(
        screen.getByRole('button', { name: kept ? 'Save' : 'Cancel' }),
      );
      if (!kept) {
        await user.click(
          await screen.findByRole('button', { name: 'Discard changes' }),
        );
      }
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(screen.queryAllByText('Fixed')).toHaveLength(kept ? 1 : 0);
    }
    expect(
      screen.getByRole('button', { name: 'Edit dynamic attribute Fixed' }),
    ).toBeInTheDocument();
  });

  it('changes one, whose type is fixed while something uses it', async () => {
    const user = renderSection();
    await user.click(
      await screen.findByRole('button', {
        name: 'Edit dynamic attribute Title',
      }),
    );
    expect(
      await screen.findByText(
        'The type cannot be changed, because this attribute is used by the dynamic attribute “Greeting”.',
      ),
    ).toBeInTheDocument();
    const name = screen.getByRole('textbox', { name: /^Name/ });
    await user.clear(name);
    await user.type(name, 'Mood');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText('An attribute named “Mood” already exists.'),
    ).toBeInTheDocument();
    await user.clear(name);
    await user.type(name, 'Form of address');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText('Form of address')).toBeInTheDocument();
    expect(screen.queryByText('Title')).toBeNull();
  });
});
