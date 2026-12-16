import { act, screen, waitFor, within } from '@testing-library/react';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { fieldBlockMarkdown } from '@codaco/protocol-validation';

import { background } from '../../../../../sections/background/background.tsx';
import { attributeField } from '../../../../../testing/attributePicker.ts';
import {
  fixtureLayoutId,
  fixtureStageId,
  fixtureTypeId,
} from '../../../../../testing/protocolFixture.ts';
import type { StageEditorHarness } from '../../../../../testing/renderStageEditor.tsx';
import { testId } from '../../../../../testing/testId.ts';
import { sociogramLayout } from '../../SociogramLayoutSection.tsx';
import { sociogramPrompts } from '../sociogramPrompts.tsx';

const Layout = sociogramLayout();
const Prompts = sociogramPrompts();
const Background = background();

/** Every section a sociogram composes that is not one of the shared five. */
export const sociogramSections = (
  <>
    <Layout />
    <Prompts />
    <Background />
  </>
);

/** The prompt rows of a saved stage, read as tolerantly as the editor reads them. */
export const promptsOf = (
  stage: Record<string, unknown>,
): Record<string, unknown>[] =>
  Array.isArray(stage.prompts)
    ? stage.prompts.filter(
        (row): row is Record<string, unknown> =>
          typeof row === 'object' && row !== null,
      )
    : [];

/** A sociogram holding exactly one prompt, so a save can be read whole. */
export const sociogramHolding = (
  prompt: Record<string, unknown>,
  fields: Record<string, unknown> = {},
) => ({
  stage: {
    id: testId('sociogram-stage'),
    type: 'Sociogram' as const,
    fields: {
      label: { 'en-US': 'Sociogram' },
      subject: { entity: 'node', types: [fixtureTypeId('node', 'person')] },
      background: { concentricCircles: 4, skewedTowardCenter: true },
      behaviours: { automaticLayout: true },
      layout: fixtureLayoutId('layout'),
      prompts: [prompt],
      ...fields,
    },
  },
  sections: sociogramSections,
});

/**
 * Opens one prompt's dialog and answers with the dialog itself.
 *
 * Every query inside a prompt editor is made through this, so a wait covers
 * ONE thing: the dialog arriving. A `findByRole('combobox')` at document level
 * would be waiting for the editor to boot AND the dialog to open AND that
 * control's own data, and a failure could not say which of the three did not
 * happen — nor could it tell a control inside the dialog from one of the same
 * name on the stage behind it.
 */
export const openPrompt = async (
  harness: StageEditorHarness,
  index = 0,
  /** The row's own affordance, in the language the editor was opened in. */
  editLabel = 'Edit prompt',
): Promise<ReturnType<typeof within>> => {
  const editButtons = screen.getAllByRole('button', { name: editLabel });
  await harness.user.click(editButtons[index] as HTMLElement);
  return within(await screen.findByRole('dialog'));
};

/**
 * One of the open prompt dialog's attribute pickers, waited for.
 *
 * `attributeField` is synchronous, and the picker a prompt marks nodes with is
 * drawn only once the prompt is a nomination task and its node type is switched
 * on — so it is not on screen at the moment that answer is given. Waiting here
 * keeps that wait covering ONE thing: the picker arriving.
 */
export const promptAttributeField = async (
  label: string,
): Promise<HTMLElement> => await waitFor(() => attributeField(label));

/**
 * A form somewhere else in the protocol, started while this dialog is open.
 *
 * Written as a collaborator's edit, which is what it is: the write reaches the
 * protocol without this editor's lock, and the revision travels the channel
 * every other change does. With `nodeType`, the form's stage is moved to that
 * node type too, so the form collects an attribute of that type.
 */
export const collectInAForm = (
  harness: StageEditorHarness,
  variableId: string,
  nodeType?: string,
): void => {
  const id = sectionId({
    kind: 'stage',
    stageId: fixtureStageId('alter-form-1'),
  });
  const stage = harness.protocolSections()[id];
  if (stage === undefined) throw new Error('the fixture has no alter form');
  const form = stage.form;
  if (typeof form !== 'object' || form === null) {
    throw new Error('the fixture alter form has no form');
  }
  const held: unknown = Reflect.get(form, 'fields');
  const fields: unknown[] = Array.isArray(held) ? held : [];
  const content: unknown = Reflect.get(form, 'content');
  if (typeof content !== 'object' || content === null) {
    throw new Error('the fixture alter form has no document');
  }
  const fieldId = testId('field-added');
  // A field the form collects is one its document places, so the new field
  // goes at the end of every language's document, as the editor adds it.
  const placed = Object.fromEntries(
    Object.entries(content).map(([locale, text]) => [
      locale,
      `${String(text)}\n\n${fieldBlockMarkdown(fieldId)}`,
    ]),
  );
  const updated: SectionDoc = {
    ...stage,
    ...(nodeType === undefined
      ? {}
      : { subject: { entity: 'node', types: [nodeType] } }),
    form: {
      ...form,
      content: placed,
      fields: [
        ...fields,
        {
          id: fieldId,
          variable: variableId,
          prompt: { 'en-US': 'Is this so?' },
        },
      ],
    },
  };
  act(() => {
    harness.host.store.applyAsCollaborator(id, updated);
  });
};
