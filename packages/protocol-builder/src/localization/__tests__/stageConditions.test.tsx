import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { testId } from '@codaco/protocol-builder-core/testing/testId';
import { dynamicValueNameFor } from '@codaco/protocol-validation';

import { dyadCensusStageEditor } from '../../editors/dyad-census/DyadCensusStageEditor.ts';
import { useStageValue } from '../../form/stageFormHooks.ts';
import {
  fixtureTypeId,
  loadFixtureStage,
} from '../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../testing/renderStageEditor.tsx';

const PERSON = fixtureTypeId('node', 'person');
const KNOWS = fixtureTypeId('edge', 'knows');

/** A use of a function, the number of edges of the first node, and text that shows it. */
const NUMBER = testId('function/number');
const NUMBER_USE = { function: 'numberOfEdges', about: 'dyadSource' };
const NUMBER_NAME = dynamicValueNameFor({ kind: 'function', id: NUMBER });
const USES_NUMBER = `Are these {${NUMBER_NAME}} people friends?`;

/** The stage's uses of functions as its form holds them right now. */
function StageProbe() {
  const functions = useStageValue('functions');
  return <p data-testid="functions">{JSON.stringify(functions ?? null)}</p>;
}

const held = (): unknown =>
  JSON.parse(screen.getByTestId('functions').textContent ?? 'null');

const openCensus = (prompt: string) => {
  const { id, type, fields } = loadFixtureStage('dyad-census-1');
  return renderStageEditor({
    stage: {
      id,
      type,
      fields: {
        ...fields,
        functions: { [NUMBER]: NUMBER_USE },
        prompts: [
          {
            id: testId('dyad-census-prompt-1'),
            text: { 'en-US': prompt },
            createEdge: KNOWS,
            nodeTypes: [PERSON],
          },
        ],
      },
    },
    registry: dyadCensusStageEditor,
    header: () => <StageProbe />,
  });
};

const openPrompt = async (harness: ReturnType<typeof openCensus>) => {
  await harness.opened();
  await harness.user.click(screen.getByRole('button', { name: 'Edit prompt' }));
  return within(await screen.findByRole('dialog'));
};

const dialogClosed = () =>
  waitFor(() =>
    expect(
      screen.queryByRole('dialog', { name: /prompt/i }),
    ).not.toBeInTheDocument(),
  );

describe('a use of a function removed from a row', () => {
  it('stays on the stage until the stage is saved, which drops it', async () => {
    const harness = openCensus(USES_NUMBER);
    const dialog = await openPrompt(harness);

    const text = dialog.getByRole('textbox', { name: /^Prompt text/ });
    await harness.user.click(text);
    await harness.user.keyboard('{Control>}a{/Control}{Backspace}');
    await harness.user.type(text, 'Who do you know?');
    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));
    await dialogClosed();

    // Still there while the stage is edited, so an undo or a paste elsewhere
    // finds it.
    expect(held()).toEqual({ [NUMBER]: NUMBER_USE });

    const saved = await harness.submit();
    expect(JSON.stringify(saved?.stageDocument.prompts)).not.toContain(
      NUMBER_NAME,
    );
    expect(saved?.stageDocument).not.toHaveProperty('functions');
  });

  it('is saved with the stage while a row still shows it', async () => {
    const harness = openCensus(USES_NUMBER);
    const dialog = await openPrompt(harness);

    const text = dialog.getByRole('textbox', { name: /^Prompt text/ });
    await harness.user.click(text);
    await harness.user.type(text, ' Really?');
    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));
    await dialogClosed();

    const saved = await harness.submit();
    expect(JSON.stringify(saved?.stageDocument.prompts)).toContain(NUMBER_NAME);
    expect(saved?.stageDocument.functions).toEqual({ [NUMBER]: NUMBER_USE });
  });
});
