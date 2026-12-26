import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { testId } from '@codaco/protocol-builder-core/testing/testId';

import {
  fixtureLayoutId,
  fixtureTypeId,
} from '../../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../../testing/renderStageEditor.tsx';
import { NEW_STAGE_POSITION } from '../../__tests__/creationSignal.ts';
import {
  openPrompt,
  sociogramHolding,
  sociogramSections,
} from '../sections/prompts/__tests__/canvasFixtures.tsx';

const PERSON = fixtureTypeId('node', 'person');
const KNOWS = fixtureTypeId('edge', 'knows');
// The fixture's Sociogram and Network Composer place people in this layout.
const LAYOUT = fixtureLayoutId('layout');
// No stage places anything in this layout.
const UNPLACED = testId('unplaced-layout');

const WARNING_TITLE = 'No stage places some nodes in this layout';

const CONNECT_PROMPT = {
  id: testId('sociogram-prompt-1'),
  text: { 'en-US': 'Link the people who know each other' },
  edges: { create: KNOWS, display: [KNOWS] },
};

/** A connect task that does not let participants position nodes. */
const FIXED_CONNECT_PROMPT = { ...CONNECT_PROMPT, allowPositioning: false };

/**
 * A Sociogram whose prompts never let participants position nodes, in Manual
 * mode, reads its layout and places nothing in it.
 */
describe('the warning about a Sociogram layout with no positions', () => {
  it('warns when no prompt lets participants position nodes in a layout no stage sets for its type', async () => {
    renderStageEditor(
      sociogramHolding(FIXED_CONNECT_PROMPT, {
        layout: UNPLACED,
        behaviours: {},
      }),
    );

    expect(await screen.findByText(WARNING_TITLE)).toBeInTheDocument();
    // A Sociogram can place the nodes itself, so the remedy names its prompts
    // and Automatic mode rather than another stage alone.
    expect(
      screen.getByText(
        /Let participants position nodes during a prompt of this stage, choose Automatic mode under Layout mode, or add an earlier stage that places them in this layout\.$/u,
      ),
    ).toBeInTheDocument();
  });

  it('does not warn once another stage sets it', async () => {
    const harness = renderStageEditor(
      sociogramHolding(FIXED_CONNECT_PROMPT, {
        layout: LAYOUT,
        behaviours: {},
      }),
    );

    await waitFor(() => expect(harness.outline()).toHaveLength(3));
    expect(
      screen.getByText('Link the people who know each other'),
    ).toBeInTheDocument();
    expect(screen.queryByText(WARNING_TITLE)).not.toBeInTheDocument();
  });

  it('does not warn when a prompt connects nodes and lets participants position them', async () => {
    const harness = renderStageEditor(
      sociogramHolding(CONNECT_PROMPT, { layout: UNPLACED, behaviours: {} }),
    );

    await waitFor(() => expect(harness.outline()).toHaveLength(3));
    expect(
      screen.getByText('Link the people who know each other'),
    ).toBeInTheDocument();
    expect(screen.queryByText(WARNING_TITLE)).not.toBeInTheDocument();
  });

  it('judges a stage that is not saved yet', async () => {
    renderStageEditor({
      create: {
        type: 'Sociogram',
        position: NEW_STAGE_POSITION,
        fields: {
          subject: { entity: 'node', types: [PERSON] },
          background: { concentricCircles: 4 },
          layout: UNPLACED,
          prompts: [FIXED_CONNECT_PROMPT],
        },
      },
      sections: sociogramSections,
    });

    expect(await screen.findByText(WARNING_TITLE)).toBeInTheDocument();
  });

  it('does not warn about a new stage before it has any prompts', async () => {
    const harness = renderStageEditor({
      create: {
        type: 'Sociogram',
        position: NEW_STAGE_POSITION,
        fields: {
          subject: { entity: 'node', types: [PERSON] },
          background: { concentricCircles: 4 },
          behaviours: {},
          layout: UNPLACED,
          prompts: [],
        },
      },
      sections: sociogramSections,
    });

    await waitFor(() => expect(harness.outline()).toHaveLength(3));
    expect(screen.queryByText(WARNING_TITLE)).not.toBeInTheDocument();
  });

  it('warns as soon as the last prompt stops letting participants position nodes', async () => {
    const harness = renderStageEditor(
      sociogramHolding(CONNECT_PROMPT, { layout: UNPLACED, behaviours: {} }),
    );

    await waitFor(() => expect(harness.outline()).toHaveLength(3));
    expect(screen.queryByText(WARNING_TITLE)).not.toBeInTheDocument();

    const prompt = await openPrompt(harness);
    await harness.user.click(
      prompt.getByRole('switch', {
        name: 'Allow nodes to be repositioned',
      }),
    );
    await harness.user.click(prompt.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText(WARNING_TITLE)).toBeInTheDocument();
  });
});
