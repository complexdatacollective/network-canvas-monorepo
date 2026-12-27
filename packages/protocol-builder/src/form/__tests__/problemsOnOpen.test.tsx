import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  testId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import { formOf } from '@codaco/protocol-validation/testing';

import {
  familyPedigreeEditor,
  shimMarkdownEditorMeasurement,
} from '../../editors/family-pedigree/__tests__/editorFixtures.ts';
import {
  addFamilyMemberVariable,
  familyPedigreeStageWith,
} from '../../editors/family-pedigree/__tests__/pedigreeFixtures.ts';
import { nameGeneratorStageEditor } from '../../editors/name-generator/NameGeneratorStageEditor.ts';
import { formEditor } from '../../sections/form-document/__tests__/formDocumentTesting.ts';
import { fieldAround } from '../../testing/fieldAround.ts';
import { loadFixtureStage } from '../../testing/protocolFixture.ts';
import {
  renderStageEditor,
  type StageEditorHarness,
} from '../../testing/renderStageEditor.tsx';

shimMarkdownEditorMeasurement();

/**
 * A stage that the protocol already contains, opened with a problem that
 * arrived some other way than through this editor (an import, a collaborator,
 * an older editor). The problem stops the stage being previewed, and a stage
 * with no changes offers no save, so the editor reports it from the moment the
 * stage opens, where it can be fixed, and stops reporting it once it is fixed.
 */

const OCCUPATION = testVariableId('fm_occupation');

const HEADING_PROBLEM =
  /^Has a problem\. This wording is shown under a title, so it can contain only Heading 3 and Heading 4\./;

const stateOf = (harness: StageEditorHarness, title: string): string =>
  harness.outline().find((section) => section.title === title)?.state ??
  `no section titled "${title}"`;

/** A Family Pedigree whose questions about each person start with `before`. */
const openPedigree = (before: string) => {
  const harness = renderStageEditor({
    stage: familyPedigreeStageWith({
      form: formOf(
        [
          {
            id: testId('field-1'),
            variable: OCCUPATION,
            prompt: { 'en-US': 'What do they do?' },
          },
        ],
        { locale: 'en-US', before },
      ),
    }),
    editor: familyPedigreeEditor,
  });
  addFamilyMemberVariable(harness, OCCUPATION, {
    name: 'fm_occupation',
    type: 'text',
    component: 'Text',
  });
  return harness;
};

/** The fixture Name Generator, whose form starts with `before`. */
const openNameGenerator = (before: string) => {
  const { type, fields } = loadFixtureStage('name-generator-1');
  const form = fields.form as Readonly<{
    content: Readonly<Record<string, string>>;
  }>;
  return renderStageEditor({
    stage: {
      type,
      fields: {
        ...fields,
        form: {
          ...form,
          content: { 'en-US': `${before}\n\n${form.content['en-US']}` },
        },
      },
    },
    registry: nameGeneratorStageEditor,
  });
};

describe('a stage opened with a heading larger than its form allows', () => {
  it('reports the heading in the Family Pedigree’s questions about each person before any save', async () => {
    const harness = openPedigree('## Health');
    await harness.opened();

    await waitFor(() =>
      expect(stateOf(harness, 'Additional form fields')).toMatch(
        HEADING_PROBLEM,
      ),
    );
  });

  it('reports the heading in a Name Generator’s form before any save', async () => {
    const harness = openNameGenerator('## About this person');
    await harness.opened();

    await waitFor(() =>
      expect(stateOf(harness, 'Form Configuration')).toMatch(HEADING_PROBLEM),
    );
  });

  it('stops reporting the heading once the researcher makes it a Heading 3', async () => {
    const harness = openPedigree('## Health');
    await harness.opened();
    await waitFor(() =>
      expect(stateOf(harness, 'Additional form fields')).toMatch(
        HEADING_PROBLEM,
      ),
    );

    const editor = await formEditor();
    // The caret is in the heading once the toolbar says so. The editor puts
    // back its own selection shortly after it takes focus, and in jsdom that
    // can come before it has read where the press put the caret.
    const textStyle = await waitFor(async () => {
      await harness.user.click(within(editor).getByText('Health'));
      return within(fieldAround(editor)).getByRole('button', {
        name: 'Text style: Heading 2',
      });
    });
    await harness.user.click(textStyle);
    await harness.user.click(
      await screen.findByRole('menuitemradio', { name: 'Heading 3' }),
    );

    expect(within(editor).getByText('Health').tagName).toBe('H3');
    await waitFor(() =>
      expect(stateOf(harness, 'Additional form fields')).toBe('Finished'),
    );
  });
});

describe('a stage opened without a problem', () => {
  it('reports nothing before a save', async () => {
    const harness = openPedigree('### Health');
    await harness.opened();

    await waitFor(() =>
      expect(stateOf(harness, 'Additional form fields')).toBe('Finished'),
    );
    expect(harness.problems()).toEqual([]);
  });
});

/**
 * A new stage is still being put in: the values it lacks are what the
 * researcher has yet to choose, so it is not reported until a save of it is
 * refused.
 */
describe('a new stage', () => {
  it('reports nothing before a save', async () => {
    const harness = renderStageEditor({
      create: { type: 'FamilyPedigree', position: 0 },
      editor: familyPedigreeEditor,
    });
    await harness.opened();
    await screen.findByRole('textbox', { name: 'Prompt text' });

    await waitFor(() => expect(harness.outline().length).toBeGreaterThan(0));
    expect(
      harness
        .outline()
        .filter(({ state }) => state.startsWith('Has a problem')),
    ).toEqual([]);
    expect(harness.problems()).toEqual([]);
  });
});
