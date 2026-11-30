import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { fixtureTypeId } from '../../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../../testing/renderStageEditor.tsx';
import { testId } from '../../../testing/testId.ts';
import { NEW_STAGE_POSITION } from '../../__tests__/creationSignal.ts';
import {
  openPrompt,
  promptsOf,
  sociogramHolding,
  sociogramSections,
} from '../sections/prompts/__tests__/canvasFixtures.tsx';

const PERSON = fixtureTypeId('node', 'person');
const KNOWS = fixtureTypeId('edge', 'knows');
// No stage places anything in this layout.
const UNPLACED = testId('unplaced-layout');

const WARNING_TITLE = 'No stage places some nodes in this layout';

const CONNECT_PROMPT = {
  id: testId('sociogram-prompt-1'),
  text: { 'en-US': 'Link the people who know each other' },
  edges: { create: KNOWS, display: [KNOWS] },
};

const POSITION_PROMPT = {
  id: testId('sociogram-prompt-1'),
  text: { 'en-US': 'Place the people you know' },
  edges: { display: [KNOWS] },
};

/**
 * Every Sociogram prompt lets the participant place nodes, so a Sociogram
 * places nodes in its own layout whatever its prompts do when a node is
 * tapped, and never warns that no stage places them.
 */
describe('the warning about a Sociogram layout with no positions', () => {
  it('does not warn when every prompt connects nodes in a layout no other stage sets', async () => {
    const harness = renderStageEditor(
      sociogramHolding(CONNECT_PROMPT, { layout: UNPLACED, behaviours: {} }),
    );

    await waitFor(() => expect(harness.outline()).toHaveLength(3));
    expect(
      screen.getByText('Link the people who know each other'),
    ).toBeInTheDocument();
    expect(screen.queryByText(WARNING_TITLE)).not.toBeInTheDocument();
  });

  it('does not warn about a new stage whose prompts only connect nodes', async () => {
    const harness = renderStageEditor({
      create: {
        type: 'Sociogram',
        position: NEW_STAGE_POSITION,
        fields: {
          subject: { entity: 'node', types: [PERSON] },
          background: { concentricCircles: 4 },
          layout: UNPLACED,
          prompts: [CONNECT_PROMPT],
        },
      },
      sections: sociogramSections,
    });

    await waitFor(() => expect(harness.outline()).toHaveLength(3));
    expect(
      screen.getByText('Link the people who know each other'),
    ).toBeInTheDocument();
    expect(screen.queryByText(WARNING_TITLE)).not.toBeInTheDocument();
  });

  it('does not warn after the only prompt is changed to connect nodes', async () => {
    const harness = renderStageEditor(
      sociogramHolding(POSITION_PROMPT, { layout: UNPLACED, behaviours: {} }),
    );

    await waitFor(() => expect(harness.outline()).toHaveLength(3));

    const prompt = await openPrompt(harness);
    await harness.user.click(
      await prompt.findByRole('option', { name: /Connect nodes/ }),
    );
    await harness.user.click(
      await prompt.findByRole('radio', { name: /knows/ }),
    );
    await harness.user.click(prompt.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const [first] = promptsOf((await harness.submit())?.stageDocument ?? {});
    expect(first).toMatchObject({ edges: { create: KNOWS } });
    expect(screen.queryByText(WARNING_TITLE)).not.toBeInTheDocument();
  });
});
