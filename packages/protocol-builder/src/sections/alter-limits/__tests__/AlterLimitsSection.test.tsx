import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { fieldBlockMarkdown } from '@codaco/protocol-validation';
import { sectionId } from '@codaco/studio-sync/taxonomy';

import {
  fixtureStageId,
  fixtureTypeId,
  fixtureVariableId,
} from '../../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../../testing/renderStageEditor.tsx';
import { testId } from '../../../testing/testId.ts';
import { nameGeneratorWording } from '../../name-generator-wording/nameGeneratorWording.tsx';
import AlterLimitsSection from '../AlterLimitsSection.tsx';

const PERSON = fixtureTypeId('node', 'person');
const NAME = fixtureVariableId({ entity: 'node', typeName: 'person' }, 'name');

const limits = <AlterLimitsSection />;

/**
 * The messages section beside the limits, which is what seeds a limit's notice
 * once the researcher sets the limit: a stage with a limit and no notice is not
 * saveable, so a test that saves a limit mounts the section that writes it.
 */
const NameGeneratorMessages = nameGeneratorWording('NameGenerator');
const RosterMessages = nameGeneratorWording('NameGeneratorRoster');
const limitsAndMessages = (
  <>
    <AlterLimitsSection />
    <NameGeneratorMessages />
  </>
);

/** Copy in the fixture protocol's only language, as schema 9 holds it. */
const en = (text: string) => ({ 'en-US': text });

const unlimitedStage = {
  stage: {
    id: testId('unlimited-stage'),
    type: 'NameGenerator' as const,
    fields: {
      label: en('Name Generator'),
      subject: { entity: 'node', type: PERSON },
      form: {
        title: en('Add a person'),
        content: en(fieldBlockMarkdown(testId('field-1'))),
        fields: [
          {
            id: testId('field-1'),
            variable: NAME,
            prompt: en('Name?'),
          },
        ],
      },
      prompts: [{ id: testId('prompt-a'), text: en('Who do you know?') }],
    },
  },
  sections: limits,
};

/** The same stage, with the messages section that saves a limit mounted. */
const savingStage = { ...unlimitedStage, sections: limitsAndMessages };

describe('the nomination limits a name generator may set', () => {
  it('opens already switched on for a stage that has limits', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('name-generator-roster-1'),
      sections: limits,
    });

    await waitFor(() => expect(harness.outline()).toHaveLength(1));
    expect(harness.outline()[0]).toEqual({
      title: 'Nomination limits',
      state: 'Finished',
    });
    expect(
      screen.getByRole('spinbutton', { name: /Minimum number of alters/ }),
    ).toHaveValue(1);
    expect(
      screen.getByRole('spinbutton', { name: /Maximum number of alters/ }),
    ).toHaveValue(8);
  });

  it('saves the stage it opened, unchanged', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('name-generator-roster-1'),
      sections: (
        <>
          <AlterLimitsSection />
          <RosterMessages />
        </>
      ),
    });

    // Everything else a roster name generator holds — its name, its type, the
    // data file it lists from, how its cards read, what it asks and its panel's
    // title — belongs to sections this mount does not include.
    await harness.roundTrip({
      unowned: [
        'subject',
        'dataSource',
        'cardOptions',
        'sortOptions',
        'searchOptions',
        'prompts',
        'panelTitle',
        // SHIM(W4-D): no section shows a roster's column mapping yet.
        'columnMapping',
      ],
    });
  });

  it('reports itself switched off on a stage with no limits', async () => {
    const harness = renderStageEditor(unlimitedStage);

    await waitFor(() => expect(harness.outline()).toHaveLength(1));
    expect(harness.outline()[0]).toEqual({
      title: 'Nomination limits',
      state: 'Switched off',
    });
  });

  it('records a window the researcher entered', async () => {
    const harness = renderStageEditor(savingStage);

    await harness.user.click(
      screen.getByRole('switch', { name: 'Nomination limits' }),
    );
    await harness.user.type(
      await screen.findByRole('spinbutton', {
        name: /Minimum number of alters/,
      }),
      '2',
    );
    await harness.user.type(
      screen.getByRole('spinbutton', { name: /Maximum number of alters/ }),
      '5',
    );

    const request = await harness.submit();
    expect(request?.stageDocument.behaviours).toEqual({
      minNodes: 2,
      maxNodes: 5,
    });
  });

  /**
   * Switching a capability on is not answering it. A stage saved with the
   * limits open and neither end entered grew a `behaviours` container holding
   * nothing — which serialises to `{}`, the empty container the whole
   * switched-off path exists to keep out of the protocol.
   */
  it('refuses a stage whose limits are switched on and unanswered', async () => {
    const harness = renderStageEditor(unlimitedStage);

    await harness.user.click(
      screen.getByRole('switch', { name: 'Nomination limits' }),
    );
    await screen.findByRole('spinbutton', { name: /Minimum number of alters/ });

    expect(await harness.submit()).toBeNull();
    // And the refusal reached the protocol as nothing at all: the stage it
    // holds is still the one the editor opened on.
    expect(
      harness.protocolSections()[
        sectionId({ kind: 'stage', stageId: harness.seeded.id })
      ],
    ).toEqual({
      id: harness.seeded.id,
      type: harness.seeded.type,
      ...harness.seeded.fields,
    });
    expect(
      await screen.findByText(
        'Set the minimum number of alters, the maximum number of alters, or both. Switch these limits off if this stage has no limit.',
      ),
    ).toBeInTheDocument();
  });

  /** One end is an answer, and the end nobody set is simply not there. */
  it('writes only the end of the window the researcher answered', async () => {
    const harness = renderStageEditor(savingStage);

    await harness.user.click(
      screen.getByRole('switch', { name: 'Nomination limits' }),
    );
    await harness.user.type(
      await screen.findByRole('spinbutton', {
        name: /Maximum number of alters/,
      }),
      '5',
    );

    const request = await harness.submit();
    // Read as the protocol is stored rather than as the draft is held: a key
    // carrying `undefined` is not in the saved protocol, and a key carrying
    // an empty object is.
    expect(
      JSON.parse(JSON.stringify(request?.stageDocument.behaviours)) as unknown,
    ).toEqual({ maxNodes: 5 });
  });

  /**
   * The window is one fact, not two numbers: a stage that must name at least
   * six people and at most two can never finish, and the schema's own refusal
   * arrives against a path long after the researcher has moved on.
   */
  it('refuses a window nothing could satisfy', async () => {
    const harness = renderStageEditor(unlimitedStage);

    await harness.user.click(
      screen.getByRole('switch', { name: 'Nomination limits' }),
    );
    await harness.user.type(
      await screen.findByRole('spinbutton', {
        name: /Minimum number of alters/,
      }),
      '6',
    );
    await harness.user.type(
      screen.getByRole('spinbutton', { name: /Maximum number of alters/ }),
      '2',
    );

    expect(await harness.submit()).toBeNull();
    expect(
      await screen.findByText('The maximum cannot be less than the minimum.'),
    ).toBeInTheDocument();
  });

  /**
   * A refusal that names a number names the one the researcher would
   * recognise. Both ends stated their floor for anything below it — except the
   * maximum, whose single `< 1` branch answered `-5` with "a maximum of 0", a
   * cap the box had never held.
   */
  it('names the smallest maximum against a negative one', async () => {
    const harness = renderStageEditor(unlimitedStage);

    await harness.user.click(
      screen.getByRole('switch', { name: 'Nomination limits' }),
    );
    const max = await screen.findByRole('spinbutton', {
      name: /Maximum number of alters/,
    });
    await harness.user.type(max, '-5');
    expect(max).toHaveValue(-5);

    expect(await harness.submit()).toBeNull();
    expect(
      await screen.findByText('The smallest a maximum can be is 1.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('A maximum of 0 would let the stage name nobody.'),
    ).not.toBeInTheDocument();
  });

  /** Zero is a cap the researcher really did type, so it keeps its own words. */
  it('says what a maximum of 0 would do to the stage', async () => {
    const harness = renderStageEditor(unlimitedStage);

    await harness.user.click(
      screen.getByRole('switch', { name: 'Nomination limits' }),
    );
    await harness.user.type(
      await screen.findByRole('spinbutton', {
        name: /Maximum number of alters/,
      }),
      '0',
    );

    expect(await harness.submit()).toBeNull();
    expect(
      await screen.findByText(
        'A maximum of 0 would let the stage name nobody.',
      ),
    ).toBeInTheDocument();
  });

  /** The minimum's floor is 0, and it says so against a negative one. */
  it('names the smallest minimum against a negative one', async () => {
    const harness = renderStageEditor(unlimitedStage);

    await harness.user.click(
      screen.getByRole('switch', { name: 'Nomination limits' }),
    );
    const min = await screen.findByRole('spinbutton', {
      name: /Minimum number of alters/,
    });
    await harness.user.type(min, '-5');
    expect(min).toHaveValue(-5);

    expect(await harness.submit()).toBeNull();
    expect(
      await screen.findByText('The smallest a minimum can be is 0.'),
    ).toBeInTheDocument();
  });

  /**
   * The error belongs to the pair, so moving EITHER end has to clear it.
   *
   * Deliberately fixed from the other control. Field validation runs when a
   * field is touched and on submit, and a control that revalidates itself on
   * change covers the end the error is showing on whether the section's
   * sibling-revalidation effect exists or not — so a test that edited the
   * control holding the error would pass with that effect deleted, which is
   * the one thing it is here to prove.
   */
  it('clears the refusal from the other end of the window', async () => {
    const harness = renderStageEditor(savingStage);

    await harness.user.click(
      screen.getByRole('switch', { name: 'Nomination limits' }),
    );
    const min = await screen.findByRole('spinbutton', {
      name: /Minimum number of alters/,
    });
    await harness.user.type(min, '6');
    await harness.user.type(
      screen.getByRole('spinbutton', { name: /Maximum number of alters/ }),
      '2',
    );
    expect(await harness.submit()).toBeNull();
    expect(
      await screen.findByText('The maximum cannot be less than the minimum.'),
    ).toBeInTheDocument();

    // The window becomes 1..2, which is satisfiable — and the error is on the
    // maximum, which nothing below touches.
    await harness.user.clear(min);
    await harness.user.type(min, '1');
    await waitFor(() =>
      expect(
        screen.queryByText('The maximum cannot be less than the minimum.'),
      ).not.toBeInTheDocument(),
    );

    const request = await harness.submit();
    expect(request?.stageDocument.behaviours).toEqual({
      minNodes: 1,
      maxNodes: 2,
    });
  });

  /**
   * The limits count across the whole stage, and a stage asking several
   * questions reads as though each question had its own allowance — so the
   * section says which it is, where the researcher is setting it.
   */
  it('warns that the limits cover a stage asking several questions', async () => {
    const harness = renderStageEditor({
      stage: {
        id: testId('several-prompts-stage'),
        type: 'NameGenerator' as const,
        fields: {
          ...unlimitedStage.stage.fields,
          prompts: [
            { id: testId('prompt-a'), text: en('Who do you know?') },
            { id: testId('prompt-b'), text: en('Who do you talk to?') },
          ],
        },
      },
      sections: limits,
    });

    await harness.user.click(
      screen.getByRole('switch', { name: 'Nomination limits' }),
    );

    expect(
      await screen.findByText('These limits cover the whole stage'),
    ).toBeInTheDocument();
  });

  it('says nothing of the sort on a stage asking one question', async () => {
    const harness = renderStageEditor(unlimitedStage);

    await harness.user.click(
      screen.getByRole('switch', { name: 'Nomination limits' }),
    );
    await screen.findByRole('spinbutton', { name: /Minimum number of alters/ });

    expect(
      screen.queryByText('These limits cover the whole stage'),
    ).not.toBeInTheDocument();
  });

  /**
   * Switching a capability off means "this stage does not do this", and the
   * schema has no way to say "configured but disabled" — so the values go, and
   * they go as absent keys rather than as an empty `behaviours` object.
   */
  it('throws the limits away when the researcher switches them off', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('name-generator-roster-1'),
      sections: limits,
    });

    await harness.user.click(
      screen.getByRole('switch', { name: 'Nomination limits' }),
    );
    await harness.user.click(
      await screen.findByRole('button', { name: 'Clear limits' }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole('spinbutton', { name: /Minimum number of alters/ }),
      ).not.toBeInTheDocument(),
    );

    const request = await harness.submit();
    expect(request).not.toBeNull();
    expect(Object.hasOwn(request?.stageDocument ?? {}, 'behaviours')).toBe(
      false,
    );
  });
});
