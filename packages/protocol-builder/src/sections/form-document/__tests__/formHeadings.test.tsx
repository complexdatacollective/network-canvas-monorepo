import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  testId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import { formOf } from '@codaco/protocol-validation/testing';

import { egoFormStageEditor } from '../../../editors/ego-form/EgoFormStageEditor.ts';
import {
  familyPedigreeEditor,
  shimMarkdownEditorMeasurement,
} from '../../../editors/family-pedigree/__tests__/editorFixtures.ts';
import {
  addFamilyMemberVariable,
  familyPedigreeStageWith,
} from '../../../editors/family-pedigree/__tests__/pedigreeFixtures.ts';
import { nameGeneratorStageEditor } from '../../../editors/name-generator/NameGeneratorStageEditor.ts';
import { fieldAround } from '../../../testing/fieldAround.ts';
import { loadFixtureStage } from '../../../testing/protocolFixture.ts';
import {
  renderStageEditor,
  type StageEditorHarness,
} from '../../../testing/renderStageEditor.tsx';
import { formEditor } from './formDocumentTesting.ts';

shimMarkdownEditorMeasurement();

const OCCUPATION = testVariableId('fm_occupation');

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

/** A fixture stage whose form starts with `before`. */
const openWithForm = (
  stageId: 'name-generator-1' | 'ego-form-1',
  before: string,
) => {
  const { id, type, fields } = loadFixtureStage(stageId);
  const form = fields.form as Readonly<{
    content: Readonly<Record<string, string>>;
  }>;
  return renderStageEditor({
    // The fixture's own stage, so its field ids are not used twice.
    stage: {
      id,
      type,
      fields: {
        ...fields,
        form: {
          ...form,
          content: { 'en-US': `${before}\n\n${form.content['en-US']}` },
        },
      },
    },
    registry:
      stageId === 'ego-form-1' ? egoFormStageEditor : nameGeneratorStageEditor,
  });
};

/** The styles that the form editor's Text style menu offers at `text`. */
const offeredStyles = async (harness: StageEditorHarness, text: string) => {
  const editor = await formEditor();
  await harness.user.click(within(editor).getByText(text));
  await harness.user.click(
    within(fieldAround(editor)).getByRole('button', { name: /^Text style: / }),
  );
  const styles = await screen.findAllByRole('menuitemradio');
  return styles.map((style) => style.textContent);
};

describe('the headings that a form offers', () => {
  it('are Heading 3 and Heading 4 in the Family Pedigree’s questions about each person', async () => {
    const harness = openPedigree('Some words.');
    await harness.opened();

    expect(await offeredStyles(harness, 'Some words.')).toEqual([
      'Paragraph',
      'Heading 3',
      'Heading 4',
    ]);
  });

  it('are Heading 3 and Heading 4 in a Name Generator’s form', async () => {
    const harness = openWithForm('name-generator-1', 'Some words.');
    await harness.opened();

    expect(await offeredStyles(harness, 'Some words.')).toEqual([
      'Paragraph',
      'Heading 3',
      'Heading 4',
    ]);
  });

  it('are every level in an Ego Form', async () => {
    const harness = openWithForm('ego-form-1', 'Some words.');
    await harness.opened();

    expect(await offeredStyles(harness, 'Some words.')).toEqual([
      'Paragraph',
      'Heading 1',
      'Heading 2',
      'Heading 3',
      'Heading 4',
    ]);
  });
});

describe('a larger heading than a form allows', () => {
  it('is kept as it is written, and refuses the save with a problem in the form’s section', async () => {
    const harness = openPedigree('# Health');
    await harness.opened();
    const editor = await formEditor();

    expect(within(editor).getByText('Health').tagName).toBe('H1');
    expect(await harness.submit()).toBeNull();
    await waitFor(() =>
      expect(
        harness
          .outline()
          .find((section) => section.title === 'Additional form fields')?.state,
      ).toMatch(/^Has a problem\. This wording is shown under a title/),
    );
    expect(
      await screen.findByText(
        /^Additional form fields: This wording is shown under a title, so it can contain only Heading 3 and Heading 4\./,
      ),
    ).toBeInTheDocument();
    expect(within(editor).getByText('Health').tagName).toBe('H1');
  });

  it('is accepted in an Ego Form', async () => {
    const harness = openWithForm('ego-form-1', '# Health');
    await harness.opened();

    expect(await harness.submit()).not.toBeNull();
  });
});
