import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  attributeField,
  chooseAttribute,
  chooseAttributeById,
  offeredAttributes,
} from '../../../../testing/attributePicker.ts';
import {
  fixtureTypeId,
  fixtureVariableId,
  loadFixtureStage,
} from '../../../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../../../testing/renderStageEditor.tsx';
import { testId } from '../../../../testing/testId.ts';
import { writeInto } from '../../../__tests__/writeInto.ts';
import OrdinalBinPromptsSection from '../OrdinalBinPromptsSection.tsx';

const PERSON = fixtureTypeId('node', 'person');
const personVariable = (name: string) =>
  fixtureVariableId({ entity: 'node', typeName: 'person' }, name);
const CONTACT_FREQ = personVariable('contactFreq');

/** The label of the field a prompt's scale is chosen in. */
const SCALE_LABEL = 'Attribute';

/**
 * The field the scale is chosen in, once the prompt has drawn it.
 *
 * A scope rather than a control: the scale is picked in a window the field's
 * trigger opens, so everything a test does to it, it does through here.
 */
const findScaleField = async (): Promise<HTMLElement> => {
  await screen.findByText(SCALE_LABEL, { selector: 'label' });
  return attributeField(SCALE_LABEL);
};

const openSection = () => ({
  stageId: 'ordinal-bin-1' as const,
  sections: <OrdinalBinPromptsSection />,
});

/** The id the fixture gives its one prompt, read from the fixture itself. */
const fixturePromptId = (): unknown => {
  const [first] = [loadFixtureStage('ordinal-bin-1').fields.prompts].flat();
  return typeof first === 'object' && first !== null && 'id' in first
    ? first.id
    : undefined;
};

const prompts = (stage: Record<string, unknown>): Record<string, unknown>[] =>
  Array.isArray(stage.prompts)
    ? stage.prompts.filter(
        (row: unknown): row is Record<string, unknown> =>
          typeof row === 'object' && row !== null,
      )
    : [];

/**
 * Adds a value to the attribute where the prompt itself edits it: the inline
 * list under the picker, which opens each new row for editing and closes it
 * again.
 */
async function addInlineValue(
  harness: ReturnType<typeof renderStageEditor>,
  values: ReturnType<typeof within>,
  label: string,
  value: number,
) {
  await harness.user.click(
    values.getByRole('button', { name: 'Create new option' }),
  );
  // Pasted rather than typed: the keystrokes prove nothing here and each one
  // re-renders the prompt around the list.
  await writeInto(
    harness,
    await screen.findByRole('textbox', { name: 'Label' }),
    label,
  );
  await writeInto(
    harness,
    screen.getByRole('textbox', { name: 'Value' }),
    String(value),
  );
  await harness.user.click(
    screen.getByRole('button', { name: 'Finish editing option' }),
  );
}

describe('the questions an ordinal bin asks', () => {
  it('opens a prompt holding the scale and the gradient it was saved with', async () => {
    const harness = renderStageEditor(openSection());

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );

    const picker = await findScaleField();
    // Only the ordinal attributes of the type this stage sorts: the fixture
    // gives `person` one, and the rest are text, boolean, number, layout and
    // categorical.
    expect(await offeredAttributes(harness.user, picker)).toEqual([
      CONTACT_FREQ,
    ]);
    await waitFor(() =>
      expect(within(picker).getByText('contactFreq')).toBeVisible(),
    );
    // `ord-color-seq-1` is the first swatch of the schema's own sequence.
    expect(screen.getByRole('radio', { name: 'Sea Green' })).toBeChecked();
  });

  /**
   * The scale is filled by dragging, and the interview checks nothing on the
   * way in: the schema declares this reference `unvalidatedAttribute`, and its
   * writer exclusivity keeps a form elsewhere from collecting the same
   * attribute. So no rules control is offered for it — Architect offers none
   * either — while the values it will draw as bins stay editable.
   */
  it('offers the scale’s values but no rules for them', async () => {
    const harness = renderStageEditor(openSection());

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    const dialog = within(await screen.findByRole('dialog'));

    // The values are edited where the prompt is written, as Architect had them
    // ("Attribute options"), rather than behind a button that opens a dialog
    // over this one.
    expect(
      await dialog.findByRole('region', { name: 'Choice values' }),
    ).toBeInTheDocument();
    expect(
      dialog.queryByRole('button', {
        name: 'Change this attribute’s values',
      }),
    ).toBeNull();
    expect(dialog.queryByRole('switch', { name: 'Validation' })).toBeNull();
  });

  /**
   * A researcher who never forms an opinion about the colours still writes a
   * valid prompt, as they can in Architect.
   *
   * The assertion is on what the STAGE receives, not on the checked swatch: a
   * control showing a swatch it had not written would pass a check on the
   * radio while saving a prompt with no colour at all.
   */
  it('seeds a new prompt with the first swatch, as Architect does', async () => {
    const harness = renderStageEditor(openSection());

    await harness.user.click(
      screen.getByRole('button', { name: 'Create new prompt' }),
    );
    await writeInto(
      harness,
      await screen.findByRole('textbox', { name: 'Prompt text' }),
      'How often?',
    );
    await chooseAttributeById(
      harness.user,
      await findScaleField(),
      CONTACT_FREQ,
    );

    // Already chosen, so the prompt is complete without the researcher
    // touching the gradient at all.
    expect(screen.getByRole('radio', { name: 'Sea Green' })).toBeChecked();
    await harness.user.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const request = await harness.submit();
    expect(prompts(request?.stageDocument ?? {}).at(-1)?.color).toBe(
      'ord-color-seq-1',
    );
  });

  /**
   * The gradient is still required, and a prompt that arrives without one is
   * still refused by name.
   *
   * The seed above covers prompts this editor ADDS, and nothing else: a prompt
   * the stage was already holding keeps what it was saved with, which is the
   * whole point of seeding only the added row. A protocol written before the
   * key was required — or by hand — can therefore reach this editor with no
   * gradient, and the researcher has to be told which choice is missing rather
   * than left with a dialog that will not close.
   *
   * Built rather than taken from the fixture, because the fixture protocol is
   * valid and a valid ordinal prompt has a colour.
   */
  it('refuses a prompt that arrived with no gradient, and says which one', async () => {
    const harness = renderStageEditor({
      stage: {
        id: testId('ordinal-bin-legacy'),
        type: 'OrdinalBin',
        fields: {
          label: { 'en-US': 'Ordinal Bin' },
          subject: { entity: 'node', types: [PERSON] },
          prompts: [
            {
              id: testId('ordinal-bin-legacy-prompt-1'),
              text: {
                'en-US': 'How often do you have contact with this person?',
              },
              variable: CONTACT_FREQ,
            },
          ],
        },
      },
      sections: <OrdinalBinPromptsSection />,
    });

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    // No swatch is checked, so there is a refusal to reach at all.
    await findScaleField();
    expect(screen.getByRole('radio', { name: 'Sea Green' })).not.toBeChecked();

    await harness.user.click(screen.getByRole('button', { name: 'Save' }));

    expect(
      await screen.findByText('Choose the gradient the bins are shaded along.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  /** A prompt with no scale has no bins, so there is nothing to order. */
  it('withholds both orderings until the scale is chosen', async () => {
    const harness = renderStageEditor(openSection());

    await harness.user.click(
      screen.getByRole('button', { name: 'Create new prompt' }),
    );
    await findScaleField();
    expect(
      screen.getByRole('switch', {
        name: 'Bucket order',
      }),
    ).toBeDisabled();
    expect(screen.getByRole('switch', { name: 'Bin order' })).toBeDisabled();

    await chooseAttributeById(
      harness.user,
      attributeField(SCALE_LABEL),
      CONTACT_FREQ,
    );

    await waitFor(() =>
      expect(screen.getByRole('switch', { name: 'Bin order' })).toBeEnabled(),
    );
  });

  /**
   * The warning about more bins than fit is about the list the researcher is
   * LOOKING at, not the one the codebook last stored.
   *
   * The values are edited inline in this very dialog and saving closes it, so
   * a warning counted from the stored list would appear only after the
   * researcher can no longer see the list it is about — which is after the
   * decision it exists to inform.
   */
  it('warns about more bins than fit, before the prompt is saved', async () => {
    const harness = renderStageEditor(openSection());

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    const values = within(
      await screen.findByRole('region', { name: 'Choice values' }),
    );
    // The fixture's attribute has three values, so six is still within what
    // the screen draws and nothing is said yet.
    await addInlineValue(harness, values, 'Yearly', 4);
    await addInlineValue(harness, values, 'Never', 5);
    await addInlineValue(harness, values, 'Once', 6);
    expect(screen.queryByText('More bins than fit on one screen')).toBeNull();

    await addInlineValue(harness, values, 'Not any more', 7);

    expect(
      await screen.findByText('More bins than fit on one screen'),
    ).toBeInTheDocument();
    // Said while the dialog is still open holding the list it is about.
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('saves a gradient and a sort rule the researcher chose', async () => {
    const harness = renderStageEditor(openSection());

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    await harness.user.click(
      await screen.findByRole('radio', { name: 'Tomato' }),
    );
    await harness.user.click(screen.getByRole('switch', { name: 'Bin order' }));
    await harness.user.click(
      await screen.findByRole('button', {
        name: 'Add new bin sort rule',
      }),
    );
    await chooseAttribute(
      harness.user,
      attributeField(
        'Attribute',
        await screen.findByRole('region', { name: 'Bin order' }),
      ),
      'age',
    );
    await harness.user.selectOptions(
      screen.getByRole('combobox', { name: 'Direction' }),
      'asc',
    );
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const request = await harness.submit();
    const saved = prompts(request?.stageDocument ?? {})[0];
    expect(saved?.color).toBe('ord-color-seq-3');
    expect(saved?.binSortOrder).toEqual([
      {
        id: expect.any(String),
        property: personVariable('age'),
        direction: 'asc',
      },
    ]);
    expect(saved?.id).toBe(fixturePromptId());
    // The rule went into the prompt, not beside it: a list inside a row dialog
    // has no document key of its own to insert against.
    expect(prompts(request?.stageDocument ?? {})).toHaveLength(1);
  });

  it('saves a rule that puts the options of an ordinal attribute in order', async () => {
    const harness = renderStageEditor(openSection());

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    await harness.user.click(
      await screen.findByRole('switch', { name: 'Bucket order' }),
    );
    const bucketOrder = await screen.findByRole('region', {
      name: 'Bucket order',
    });
    await harness.user.click(
      within(bucketOrder).getByRole('button', {
        name: 'Add new bucket sort rule',
      }),
    );
    await chooseAttribute(
      harness.user,
      attributeField('Attribute', bucketOrder),
      'contactFreq',
    );
    within(within(bucketOrder).getByRole('list', { name: 'Order of values' }))
      .getByRole('button', { name: 'Reorder “Rarely” (3 of 3)' })
      .focus();
    await harness.user.keyboard('{ArrowUp}');
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const request = await harness.submit();
    expect(prompts(request?.stageDocument ?? {})[0]?.bucketSortOrder).toEqual([
      {
        id: expect.any(String),
        property: personVariable('contactFreq'),
        order: [3, 1, 2],
      },
    ]);
  });
});

/**
 * A prompt naming an attribute this interface cannot draw as bins is refused
 * rather than saved.
 *
 * The picker keeps a stored pick on offer so reopening a prompt never loses
 * it, and all it can say of one it was not given is that it is not available
 * here. This is the other half: the save that would otherwise commit it, in
 * words that say what has to change.
 *
 * Built rather than taken from the fixture, because the fixture protocol is
 * valid. A tolerant import, a hand-written protocol, or a collaborator moving
 * the attribute to another kind of answer all arrive here.
 */
describe('an ordinal bin prompt whose scale is not an ordinal attribute', () => {
  it('refuses the save, and says so under the picker', async () => {
    const harness = renderStageEditor({
      stage: {
        id: testId('OrdinalBin-stage'),
        type: 'OrdinalBin',
        fields: {
          label: { 'en-US': 'Ordinal Bin' },
          subject: { entity: 'node', types: [PERSON] },
          prompts: [
            {
              id: testId('prompt-a'),
              text: { 'en-US': 'How often?' },
              // Categorical: its values have no order for a scale to run
              // along, so this interface cannot draw them.
              variable: personVariable('contactType'),
              color: 'ord-color-seq-1',
            },
          ],
        },
      },
      sections: <OrdinalBinPromptsSection />,
    });

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    await findScaleField();
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));

    expect(
      await screen.findByText(
        'The attribute whose values become the bins is no longer available on this type. Choose another one.',
      ),
    ).toBeInTheDocument();
    // The dialog stays open with the draft intact, so the refusal is where
    // the researcher can act on it rather than on a row already committed.
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
