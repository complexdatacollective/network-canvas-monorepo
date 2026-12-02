import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { getInterfaceTemplate } from '../../../interfaces/templates.ts';
import {
  fixtureStageIds,
  fixtureStageId,
  fixtureTypeId,
} from '../../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../../testing/renderStageEditor.tsx';
import { writeInto } from '../../__tests__/writeInto.ts';
import { oneToManyDyadCensusStageEditor } from '../OneToManyDyadCensusStageEditor.ts';

const PERSON = fixtureTypeId('node', 'person');
const KNOWS = fixtureTypeId('edge', 'knows');
const ASK_ONCE =
  'Ask about each pair once. A node that has been shown is no longer listed.';
const ASK_TWICE =
  'Ask about each pair twice. The answers that the participant gave earlier are already selected.';

/** Where a host would insert a new one: over the stage the fixture holds. */
const ONE_TO_MANY_INDEX = fixtureStageIds().indexOf(
  fixtureStageId('one-to-many-dyad-census-1'),
);

const stageNameInput = (): HTMLInputElement =>
  screen.getByRole('textbox', { name: 'Stage name' });

const prompts = (stage: Record<string, unknown>): Record<string, unknown>[] =>
  Array.isArray(stage.prompts)
    ? stage.prompts.filter(
        (row: unknown): row is Record<string, unknown> =>
          typeof row === 'object' && row !== null,
      )
    : [];

/**
 * The section order, the fixture round trip and the whole-schema round trip
 * are the family's, in `editors/__tests__/censusBinEditors.test.tsx`. What is
 * here is what only this editor can be asked: the removal setting that a new
 * prompt starts with, and that the stage then saves.
 */
describe('creating a one-to-many dyad census stage', () => {
  const openNewPrompt = async () => {
    const harness = renderStageEditor({
      create: {
        type: 'OneToManyDyadCensus',
        position: ONE_TO_MANY_INDEX,
      },
      registry: oneToManyDyadCensusStageEditor,
    });

    await waitFor(() =>
      expect(stageNameInput()).toHaveValue('One to Many Dyad Census #2'),
    );
    expect(getInterfaceTemplate('OneToManyDyadCensus')).toEqual({});
    await harness.user.click(screen.getByRole('checkbox', { name: 'person' }));
    // The prompts wait on the type they describe, so the control that adds one
    // arrives only once the stage has been told what it works with.
    await harness.user.click(
      await screen.findByRole('button', { name: 'Create new prompt' }),
    );
    await writeInto(
      harness,
      await screen.findByRole('textbox', { name: 'Prompt text' }),
      'Who does this person know?',
    );
    await harness.user.click(screen.getByRole('radio', { name: 'knows' }));
    return harness;
  };

  it('starts a new prompt on an undirected edge type that asks about each pair once', async () => {
    await openNewPrompt();

    expect(
      await screen.findByRole('radio', { name: ASK_ONCE }),
    ).toHaveAttribute('aria-checked', 'true');
  });

  it('saves the new stage once it has been given a type and a question', async () => {
    const harness = await openNewPrompt();
    await harness.user.click(
      await screen.findByRole('radio', { name: ASK_TWICE }),
    );
    await harness.user.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const request = await harness.submit();
    expect(request?.stageDocument).toMatchObject({
      type: 'OneToManyDyadCensus',
      label: { 'en-US': 'Person One to Many Dyad Census' },
      subject: { entity: 'node', types: [PERSON] },
    });
    expect(request?.stageDocument).not.toHaveProperty('behaviours');
    expect(prompts(request?.stageDocument ?? {})).toEqual([
      {
        id: expect.any(String) as unknown as string,
        text: { 'en-US': 'Who does this person know?' },
        createEdge: KNOWS,
        focalTypes: [PERSON],
        listedTypes: [PERSON],
      },
    ]);
  });
});
