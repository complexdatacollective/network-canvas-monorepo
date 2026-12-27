import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { testId } from '@codaco/protocol-builder-core/testing/testId';
import { dynamicValueNameFor } from '@codaco/protocol-validation';

import { composerHolding } from '../../editors/network-composer/__tests__/composerFixtures.tsx';
import {
  fixtureTypeId,
  fixtureVariableId,
} from '../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../testing/renderStageEditor.tsx';
import { useStageDynamicValues } from '../useDynamicValueSite.ts';

const FROM_LABEL = dynamicValueNameFor({ kind: 'label', role: 'edgeFrom' });
const TO_LABEL = dynamicValueNameFor({ kind: 'label', role: 'edgeTo' });

const EDGE_NOTES = fixtureVariableId(
  { entity: 'edge', typeName: 'knows' },
  'edgeNotes',
);

/** An edge type the participant can draw on the composer, without a form. */
const KNOWS_ENTRY = {
  id: testId('composer-edge-1'),
  subject: { entity: 'edge', type: fixtureTypeId('edge', 'knows') },
  label: { 'en-US': 'Knows' },
};

/** The same edge type with a form whose question shows both of its ends. */
const KNOWS_WITH_FORM = {
  ...KNOWS_ENTRY,
  form: {
    fields: [
      {
        id: testId('edge-field-1'),
        variable: EDGE_NOTES,
        component: 'TextArea',
        label: { 'en-US': `How did {${FROM_LABEL}} meet {${TO_LABEL}}?` },
      },
    ],
  },
};

/** What the open stage's text can show, as the hook gives it. */
function StageRoles() {
  const { context } = useStageDynamicValues();
  return (
    <p data-testid="stage-roles">{[...context.roles].toSorted().join(' ')}</p>
  );
}

/** A Network Composer stage in the stage editor, with what its text can
 * show read from the editor's own form. */
const openComposer = (fields: SectionDoc) =>
  renderStageEditor({
    ...composerHolding(fields),
    sections: <StageRoles />,
  });

const stageRoles = async () =>
  (await screen.findByTestId('stage-roles')).textContent?.split(' ') ?? [];

// A preview of a Network Composer's text (a collapsed row, a field's
// preview) offers First node and Second node only for the edge forms that
// the stage has (Josh, 1 Dec 2026). The stage's edge types are read from the
// stage editor's form, as the researcher edits them.
describe('useStageDynamicValues on a Network Composer stage', () => {
  it('offers the ends of an edge to the text of an edge type’s form', async () => {
    openComposer({ edges: [KNOWS_WITH_FORM] });

    expect(await stageRoles()).toEqual(
      expect.arrayContaining(['edgeFrom', 'edgeTo']),
    );
  });

  it('offers no end of an edge when its edge types have no form', async () => {
    openComposer({ edges: [KNOWS_ENTRY] });

    const roles = await stageRoles();
    expect(roles).toContain('ego');
    expect(roles).not.toContain('edgeFrom');
    expect(roles).not.toContain('edgeTo');
  });
});
