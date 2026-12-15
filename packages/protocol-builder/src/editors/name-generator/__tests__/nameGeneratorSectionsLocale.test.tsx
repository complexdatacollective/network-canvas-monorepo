import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';

import AlterLimitsSection from '../../../sections/alter-limits/AlterLimitsSection.tsx';
import NameGeneratorPromptsSection from '../../../sections/name-generator-prompts/NameGeneratorPromptsSection.tsx';
import NodePanelsSection from '../../../sections/panels/NodePanelsSection.tsx';
import {
  fixtureTypeId,
  fixtureVariableId,
} from '../../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../../testing/renderStageEditor.tsx';
import { testVariableId } from '../../../testing/testId.ts';
import {
  alreadyProtecting,
  personRule,
} from '../../anonymisation/__tests__/anonymisationFixtures.tsx';

/**
 * The name-generator sections read in Spanish.
 *
 * The rest of this directory's suite mounts no provider, so every section
 * renders its English `defaultMessage` and the existing English assertions
 * stand unchanged. These are the tests that mount one, and they exist to prove
 * the wiring rather than the words: that a section formats through
 * `useAppIntl()` rather than holding a string, that the catalog a host merges
 * is the catalog it reads, and that a value the researcher supplied — a count
 * of stamps, a count of rules — is spliced into the translated sentence
 * rather than into the English one.
 *
 * The words are asserted as literals rather than by re-formatting the same
 * descriptor the component read: `esIntl.formatMessage(messages.x)` would pass
 * whatever the catalog said, including nothing at all.
 */

const PERSON = fixtureTypeId('node', 'person');
const personVariable = (name: string) =>
  fixtureVariableId({ entity: 'node', typeName: 'person' }, name);
const RELATIONSHIP_TO_EGO = personVariable('relationship_to_ego');

/** A name generator carrying the panels a test needs it to start with. */
const nameGeneratorWith = (panels: SectionDoc[]) => ({
  id: 'name-generator-with-panels',
  type: 'NameGenerator' as const,
  fields: {
    label: { 'en-US': 'Name Generator' },
    subject: { entity: 'node', types: [PERSON] },
    form: {
      title: { 'en-US': 'Add a person' },
      fields: [
        {
          id: 'field-1',
          variable: personVariable('name'),
          prompt: "What is this person's name?",
        },
      ],
    },
    prompts: [
      { id: 'prompt-1', text: { 'en-US': 'Who are the people you know?' } },
    ],
    panels,
  },
});

describe('the name-generator sections, read in Spanish', () => {
  it('names the nomination limits and both ends of the range', () => {
    renderStageEditor({
      stageId: 'name-generator-roster-1',
      locale: 'es',
      sections: <AlterLimitsSection />,
    });

    expect(
      screen.getByRole('spinbutton', { name: /Número mínimo de álteres/ }),
    ).toHaveValue(1);
    expect(
      screen.getByRole('spinbutton', { name: /Número máximo de álteres/ }),
    ).toHaveValue(8);
    expect(
      screen.getByText('Deja el campo vacío para no establecer un máximo'),
    ).toBeInTheDocument();
  });

  it('names a prompt’s two halves and counts its stamps in Spanish', async () => {
    const harness = renderStageEditor({
      stage: {
        id: 'name-generator-with-stamps',
        type: 'NameGenerator',
        fields: {
          label: { 'en-US': 'Name Generator' },
          subject: { entity: 'node', types: [PERSON] },
          prompts: [
            {
              id: 'prompt-1',
              text: { 'en-US': 'Who are the people you know?' },
              additionalAttributes: [
                { variable: testVariableId('closeFriend'), value: true },
              ],
            },
          ],
        },
      },
      locale: 'es',
      sections: <NameGeneratorPromptsSection />,
    });

    // The count is an ICU plural rather than a ternary over two sentences, so
    // this is where a language with different plural rules would break.
    expect(
      await screen.findByText('Asigna 1 atributo adicional.'),
    ).toBeInTheDocument();

    await harness.user.click(
      await screen.findByRole('button', { name: 'Edit pregunta' }),
    );
    const dialog = within(await screen.findByRole('dialog'));
    expect(
      dialog.getByRole('textbox', { name: /Texto de la pregunta/ }),
    ).toBeInTheDocument();
    expect(dialog.getByText('Atributos adicionales')).toBeInTheDocument();
  });

  it('names the side panels and summarises one in Spanish', async () => {
    renderStageEditor({
      stage: nameGeneratorWith([
        {
          id: 'panel-1',
          title: { 'en-US': 'People you named earlier' },
          dataSource: 'existing',
          filter: {
            join: 'AND',
            rules: [
              {
                id: 'rule-1',
                type: 'edge',
                options: {
                  type: fixtureTypeId('edge', 'knows'),
                  operator: 'EXISTS',
                },
              },
            ],
          },
        },
      ]),
      locale: 'es',
      sections: <NodePanelsSection />,
    });

    expect(
      await screen.findByRole('button', { name: 'Añadir nuevo panel' }),
    ).toBeInTheDocument();
    // The panel's source is a clause of the same sentence rather than a
    // fragment concatenated onto it, so an English source phrase inside the
    // Spanish sentence would fail here.
    expect(
      screen.getByText(
        'Muestra a las personas nombradas hasta ahora, limitado por 1 regla.',
      ),
    ).toBeInTheDocument();
  });

  /**
   * A panel's filter is validated inside the panel's own dialog rather than
   * at a stage path, so it states its verdict through its own hook — which
   * has to be handed the reader's formatter, as the stage-level one is.
   */
  it('refuses a panel’s unusable filter rule in Spanish', async () => {
    const harness = renderStageEditor({
      stage: nameGeneratorWith([
        {
          id: 'panel-1',
          title: { 'en-US': 'People you named earlier' },
          dataSource: 'existing',
          filter: {
            join: 'AND',
            rules: [personRule('rule-1', RELATIONSHIP_TO_EGO)],
          },
        },
      ]),
      locale: 'es',
      sections: <NodePanelsSection />,
      adapter: alreadyProtecting(RELATIONSHIP_TO_EGO, PERSON),
    });

    await harness.user.click(
      await screen.findByRole('button', { name: 'Edit panel' }),
    );
    const dialog = within(await screen.findByRole('dialog'));
    await harness.user.click(dialog.getByRole('button', { name: 'Guardar' }));

    expect(
      await dialog.findByText(
        'La regla 1 no se puede usar tal como está. Ábrela para corregirla o elimínala.',
      ),
    ).toBeInTheDocument();
  });
});
