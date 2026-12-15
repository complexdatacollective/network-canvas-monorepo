import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  fixtureTypeId,
  fixtureVariableId,
} from '../../../../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../../../../testing/renderStageEditor.tsx';
import { testId } from '../../../../../testing/testId.ts';
import { sociogramHolding } from './canvasFixtures.tsx';

const PERSON = fixtureTypeId('node', 'person');
const FAMILY_MEMBER = fixtureTypeId('node', 'family member');
const HIGHLIGHTED = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'highlighted',
);
const HAS_CONDITION = fixtureVariableId(
  { entity: 'node', typeName: 'family member' },
  'hasConditionX',
);

const nominationPrompt = (highlight: Record<string, unknown>[]) => ({
  id: testId('nomination-prompt'),
  text: { 'en-US': 'Tap everyone you trust.' },
  highlight,
});

const BOTH_TYPES = {
  subject: { entity: 'node', types: [PERSON, FAMILY_MEMBER] },
};

/** The line of the prompt row that the screen-reader sentence belongs to. */
const lineOf = async (sentence: string): Promise<HTMLElement> => {
  const description = await screen.findByText(sentence);
  const line = description.parentElement;
  if (line === null) throw new Error(`No line around "${sentence}"`);
  return line;
};

describe('the nominations in the summary of a sociogram prompt', () => {
  it('shows the attribute alone on a stage with one node type', async () => {
    renderStageEditor(
      sociogramHolding(
        nominationPrompt([
          { id: testId('person'), type: PERSON, variable: HIGHLIGHTED },
        ]),
      ),
    );

    const line = await lineOf(
      'Records nominations in the attribute highlighted.',
    );
    expect(within(line).getByText('Records nominations in')).toBeVisible();
    const pill = line.querySelector('[data-attribute-type]');
    expect(pill).toHaveAttribute('value', 'highlighted');
    expect(pill).toHaveAttribute('data-attribute-type', 'boolean');
    expect(within(line).queryByText('person')).toBeNull();
  });

  it('shows each node type before its attribute on a stage with several node types', async () => {
    renderStageEditor(
      sociogramHolding(
        nominationPrompt([
          { id: testId('person'), type: PERSON, variable: HIGHLIGHTED },
          {
            id: testId('family'),
            type: FAMILY_MEMBER,
            variable: HAS_CONDITION,
          },
        ]),
        BOTH_TYPES,
      ),
    );

    const person = await lineOf(
      'Records nominations of nodes of type person in the attribute highlighted.',
    );
    const family = await lineOf(
      'Records nominations of nodes of type family member in the attribute hasConditionX.',
    );
    expect(person).toHaveAttribute('data-nomination-type', PERSON);
    expect(within(person).getByText('person')).toBeInTheDocument();
    expect(person.querySelector('[data-attribute-type]')).toHaveAttribute(
      'value',
      'highlighted',
    );
    expect(family).toHaveAttribute('data-nomination-type', FAMILY_MEMBER);
    expect(within(family).getByText('family member')).toBeInTheDocument();
    expect(family.querySelector('[data-attribute-type]')).toHaveAttribute(
      'value',
      'hasConditionX',
    );
    expect(
      screen.getByText('Records nominations of each node type in'),
    ).toBeVisible();
  });

  it('shows only the node types that have nomination turned on', async () => {
    renderStageEditor(
      sociogramHolding(
        nominationPrompt([
          {
            id: testId('family'),
            type: FAMILY_MEMBER,
            variable: HAS_CONDITION,
          },
        ]),
        BOTH_TYPES,
      ),
    );

    await lineOf(
      'Records nominations of nodes of type family member in the attribute hasConditionX.',
    );
    expect(
      screen.queryByText(/Records nominations of nodes of type person/u),
    ).toBeNull();
  });

  it('leaves out an attribute that the codebook no longer has', async () => {
    renderStageEditor(
      sociogramHolding(
        nominationPrompt([
          {
            id: testId('person'),
            type: PERSON,
            variable: testId('deleted-attribute'),
          },
        ]),
      ),
    );

    expect(
      await screen.findByText('Tap everyone you trust.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Records nominations/u)).toBeNull();
  });

  it('shows nothing about nominations for a prompt that does not nominate', async () => {
    renderStageEditor(
      sociogramHolding({
        id: testId('layout-prompt'),
        text: { 'en-US': 'Place everyone you know.' },
      }),
    );

    expect(
      await screen.findByText('Place everyone you know.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Records nominations/u)).toBeNull();
  });
});
