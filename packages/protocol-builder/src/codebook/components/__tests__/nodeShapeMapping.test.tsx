import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  testTypeId,
  testVariableId,
  testId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  asEntityAttributeReference,
  NodeDefinitionSchema,
} from '@codaco/protocol-validation';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';

import { ProtocolLocalizationProvider } from '../../../localization/ProtocolLocalization.tsx';
import {
  attributeField,
  chooseAttribute,
  offeredAttributes,
  unavailableAttributes,
  unavailableReason,
} from '../../../testing/attributePicker.ts';
import { CodebookEditorHost } from '../../__tests__/codebookEditorHost.tsx';
import {
  shapeMappingDraft,
  shapeMappingIssue,
  shapeMappingVariables,
} from '../../shapeMapping.ts';
import type { CodebookWriteOutcome } from '../../writes.ts';
import CodebookEntityEditor from '../CodebookEntityEditor.tsx';

const PERSON_TYPE = testTypeId('person');
const AGE = testVariableId('age');
const ALIVE = testVariableId('alive');
const CONTACT = testVariableId('contact');
const ETHNICITY = testVariableId('ethnicity');
const NOTES = testVariableId('notes');
const CLOSENESS = testVariableId('closeness');

/**
 * Drawing a node type as a different shape depending on one of its attributes:
 * the feature Architect's `TypeEditor` carried and the package's entity dialog
 * had not.
 *
 * Driven through the editor rather than through the fields component, because
 * the whole point of the mapping is what reaches the saved document — a
 * control that looks right and writes `shape.dynamic` the runtime cannot read
 * is the failure worth guarding.
 */

const SUBJECT = { entity: 'node', type: PERSON_TYPE } as const;
const PERSON_SECTION = sectionId({ kind: 'codebookNode', typeId: PERSON_TYPE });

const VARIABLES: Record<string, unknown> = {
  [ETHNICITY]: {
    name: 'Ethnicity',
    type: 'categorical',
    component: 'CheckboxGroup',
    options: [
      {
        id: testId('option/Ethnicity/asian'),
        label: { en: 'Asian' },
        value: 'asian',
      },
      {
        id: testId('option/Ethnicity/white'),
        label: { en: 'White' },
        value: 'white',
      },
    ],
  },
  [CONTACT]: {
    name: 'Contact',
    type: 'categorical',
    component: 'CheckboxGroup',
    options: [
      {
        id: testId('option/Contact/a.b [1]'),
        label: { en: 'a.b [1]' },
        value: 'a.b [1]',
      },
      {
        id: testId('option/Contact/友人'),
        label: { en: '友人' },
        value: '友人',
      },
    ],
  },
  [ALIVE]: {
    name: 'Alive',
    type: 'boolean',
    component: 'Toggle',
  },
  [AGE]: {
    name: 'Age',
    type: 'number',
    component: 'Number',
    validation: { minValue: 0, maxValue: 120 },
  },
  [CLOSENESS]: {
    name: 'Closeness',
    type: 'scalar',
    component: 'VisualAnalogScale',
  },
  [NOTES]: {
    name: 'Notes',
    type: 'text',
    component: 'Text',
  },
};

const person = (shape: Record<string, unknown>): SectionDoc =>
  withDefaultNodeLabel({
    name: 'Person',
    color: 'node-color-seq-1',
    icon: 'add-a-person',
    shape,
    variables: VARIABLES,
  });

const PERSON = person({ default: 'circle' });

const applied = async (): Promise<CodebookWriteOutcome> => ({
  status: 'applied',
  sectionId: PERSON_SECTION,
});

type SubmitEntity = (document: SectionDoc) => Promise<CodebookWriteOutcome>;

const renderEditor = (
  onSubmit: SubmitEntity,
  document: SectionDoc = PERSON,
) => {
  render(
    <CodebookEditorHost>
      <ProtocolLocalizationProvider
        localization={{ defaultLocale: 'en', locales: ['en'] }}
      >
        <CodebookEntityEditor
          mode="update"
          sessionKey="mapping"
          subject={SUBJECT}
          initialDraft={document}
          authoritativeDocument={document}
          existingEntityNames={[]}
          onSubmit={onSubmit}
        />
      </ProtocolLocalizationProvider>
    </CodebookEditorHost>,
  );
  return userEvent.setup();
};

/**
 * Chooses a shape the way a researcher does: by pressing the swatch for it in
 * the named group, rather than by picking a word out of a list.
 */
const chooseShape = async (
  user: ReturnType<typeof userEvent.setup>,
  group: string,
  shape: string,
) => {
  await user.click(
    within(screen.getByRole('radiogroup', { name: group })).getByRole('radio', {
      name: `Select shape ${shape}`,
    }),
  );
};

const toggle = () =>
  screen.getByRole('switch', { name: 'Map attribute to shape' });

const save = () => screen.getByRole('button', { name: 'Save entity' });

const shapeOf = (document: SectionDoc): Record<string, unknown> =>
  document.shape as Record<string, unknown>;

const dynamicOf = (onSubmit: ReturnType<typeof vi.fn<SubmitEntity>>) =>
  shapeOf(onSubmit.mock.calls[0]?.[0] as SectionDoc).dynamic;

describe('the shape mapping switch', () => {
  it('refuses a save while it is on and nothing is chosen', async () => {
    const onSubmit = vi.fn<SubmitEntity>(applied);
    const user = renderEditor(onSubmit);

    await user.click(toggle());
    await user.click(save());

    expect(
      await screen.findByText(
        'Select an attribute to map to a shape, or turn off shape mapping.',
      ),
    ).toBeVisible();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  /**
   * Switching it off has to REMOVE the key, not empty it: `shape.dynamic` is
   * optional in the schema and `{}` satisfies neither of its two variants, so
   * a mapping "cleared" to an empty record is a type the protocol refuses.
   */
  it('removes the mapping from the saved type when it is switched off', async () => {
    const onSubmit = vi.fn<SubmitEntity>(applied);
    const user = renderEditor(
      onSubmit,
      person({
        default: 'circle',
        dynamic: {
          variable: ETHNICITY,
          type: 'discrete',
          map: [{ value: 'asian', shape: 'square' }],
        },
      }),
    );

    await user.click(toggle());
    await user.click(save());

    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    const shape = shapeOf(onSubmit.mock.calls[0]?.[0] as SectionDoc);
    expect(Object.hasOwn(shape, 'dynamic')).toBe(false);
    expect(shape).toEqual({ default: 'circle' });
  });

  /**
   * And switching it back on starts from nothing. A mapping the researcher
   * deliberately deleted must not come back because they changed their mind
   * about the feature.
   */
  it('does not resurrect a deleted mapping when it is switched on again', async () => {
    const onSubmit = vi.fn<SubmitEntity>(applied);
    const user = renderEditor(
      onSubmit,
      person({
        default: 'circle',
        dynamic: {
          variable: ETHNICITY,
          type: 'discrete',
          map: [{ value: 'asian', shape: 'square' }],
        },
      }),
    );

    await user.click(toggle());
    await user.click(toggle());

    expect(screen.queryByRole('radiogroup', { name: 'Asian' })).toBeNull();

    await user.click(save());
    expect(
      await screen.findByText(
        'Select an attribute to map to a shape, or turn off shape mapping.',
      ),
    ).toBeVisible();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('the attribute a shape can follow', () => {
  it('offers only the answers a shape can be chosen from', async () => {
    const onSubmit = vi.fn<SubmitEntity>(applied);
    const user = renderEditor(onSubmit);
    await user.click(toggle());

    // The picker lists what it is offered by name; what matters here is that
    // the text attribute is not among them, and is listed with the reason.
    expect(await offeredAttributes(user, attributeField('Attribute'))).toEqual([
      AGE,
      ALIVE,
      CLOSENESS,
      CONTACT,
      ETHNICITY,
    ]);
    expect(
      await unavailableAttributes(user, attributeField('Attribute')),
    ).toEqual([NOTES]);
    expect(
      await unavailableReason(user, attributeField('Attribute'), NOTES),
    ).toBe('Node shapes cannot be based on Text attributes.');
  });

  it('replaces the whole mapping when a different kind of attribute is chosen', async () => {
    const onSubmit = vi.fn<SubmitEntity>(applied);
    const user = renderEditor(onSubmit);
    await user.click(toggle());

    await chooseAttribute(user, attributeField('Attribute'), 'Age');
    expect(screen.getByText('Thresholds')).toBeVisible();

    await chooseAttribute(user, attributeField('Attribute'), 'Ethnicity');
    expect(screen.queryByText('Thresholds')).toBeNull();
    expect(screen.getByText('Shape for each value')).toBeVisible();

    await chooseShape(user, 'Asian', 'Square');
    await chooseShape(user, 'White', 'Diamond');
    await user.click(save());

    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    expect(dynamicOf(onSubmit)).toEqual({
      variable: ETHNICITY,
      type: 'discrete',
      map: [
        { value: 'asian', shape: 'square' },
        { value: 'white', shape: 'diamond' },
      ],
    });
  });
});

describe('a mapping that follows one answer at a time', () => {
  /**
   * A yes/no attribute drawn with a switch carries no labels of its own, so
   * the two answers are named here — and what is WRITTEN is the raw boolean
   * the interview runtime compares an answer against, not its name.
   */
  it('offers a yes/no attribute’s two answers and writes raw booleans', async () => {
    const onSubmit = vi.fn<SubmitEntity>(applied);
    const user = renderEditor(onSubmit);
    await user.click(toggle());
    await chooseAttribute(user, attributeField('Attribute'), 'Alive');

    await chooseShape(user, 'true', 'Circle');
    await chooseShape(user, 'false', 'Diamond');
    await user.click(save());

    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    expect(dynamicOf(onSubmit)).toEqual({
      variable: ALIVE,
      type: 'discrete',
      map: [
        { value: true, shape: 'circle' },
        { value: false, shape: 'diamond' },
      ],
    });
  });

  /**
   * Option values are researcher-typed text: they may hold spaces, dots,
   * brackets and any script. Each answer's row is therefore named by its
   * position, because a name built from the value would read as a path (`a.b`
   * nested, `x[0]` indexed) wherever a name is interpreted as one.
   */
  it('names the row of an answer by position, whatever its value holds', async () => {
    const onSubmit = vi.fn<SubmitEntity>(applied);
    const user = renderEditor(onSubmit, person({ default: 'circle' }));
    await user.click(toggle());
    await chooseAttribute(user, attributeField('Attribute'), 'Contact');

    await chooseShape(user, 'a.b [1]', 'Square');
    await chooseShape(user, '友人', 'Diamond');
    await user.click(save());

    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    expect(dynamicOf(onSubmit)).toEqual({
      variable: CONTACT,
      type: 'discrete',
      map: [
        { value: 'a.b [1]', shape: 'square' },
        { value: '友人', shape: 'diamond' },
      ],
    });
    expect(
      document.querySelector('[data-field-name="shape-for-each-value"]'),
    ).not.toBeNull();
    expect(document.querySelector('[data-field-name*="a.b"]')).toBeNull();
    expect(document.querySelector('[name*="a.b"]')).toBeNull();
  });

  it('says so while any answer still has no shape of its own', async () => {
    const onSubmit = vi.fn<SubmitEntity>(applied);
    const user = renderEditor(onSubmit);
    await user.click(toggle());
    await chooseAttribute(user, attributeField('Attribute'), 'Ethnicity');

    const notice = 'Uses the default shape';
    expect(screen.getAllByText(notice)).toHaveLength(2);
    expect(
      screen.getByRole('radiogroup', { name: 'Asian' }),
    ).toHaveAccessibleDescription(notice);

    await chooseShape(user, 'Asian', 'Square');
    expect(screen.getAllByText(notice)).toHaveLength(1);
    expect(
      screen.getByRole('radiogroup', { name: 'Asian' }),
    ).not.toHaveAccessibleDescription();

    await chooseShape(user, 'White', 'Diamond');
    expect(screen.queryByText(notice)).toBeNull();
  });

  it('writes a document the protocol schema accepts', async () => {
    const onSubmit = vi.fn<SubmitEntity>(applied);
    const user = renderEditor(onSubmit);
    await user.click(toggle());
    await chooseAttribute(user, attributeField('Attribute'), 'Ethnicity');
    await chooseShape(user, 'Asian', 'Square');
    await user.click(save());

    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    expect(
      NodeDefinitionSchema.safeParse(onSubmit.mock.calls[0]?.[0]).success,
    ).toBe(true);
  });
});

describe('a mapping that changes shape at a threshold', () => {
  const thresholdValue = (position: number) =>
    screen.getByRole('spinbutton', { name: `Threshold ${position} value` });

  it('refuses a save until it has a threshold, and says so once', async () => {
    const onSubmit = vi.fn<SubmitEntity>(applied);
    const user = renderEditor(onSubmit);
    await user.click(toggle());
    await chooseAttribute(user, attributeField('Attribute'), 'Age');

    expect(
      screen.getByText(
        'No thresholds yet — every value uses the default shape.',
      ),
    ).toBeVisible();

    await user.click(save());

    const refusal = await screen.findAllByText(
      'Add at least one threshold, or turn off shape mapping.',
    );
    expect(refusal).toHaveLength(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  /**
   * A screen reader only announces a change to a region it was already
   * watching, so the region that carries a refusal has to be on screen before
   * there is anything to say.
   */
  it('keeps the region the refusal is announced in mounted before there is one', async () => {
    const onSubmit = vi.fn<SubmitEntity>(applied);
    const user = renderEditor(onSubmit);
    await user.click(toggle());

    const regions = document.querySelectorAll('[aria-live="polite"]');
    expect(regions.length).toBeGreaterThan(0);

    await user.click(save());
    const refusal = await screen.findByText(
      'Select an attribute to map to a shape, or turn off shape mapping.',
    );
    expect(refusal.closest('[aria-live="polite"]')).not.toBeNull();
  });

  it('stops offering another threshold once the shapes run out', async () => {
    const onSubmit = vi.fn<SubmitEntity>(applied);
    const user = renderEditor(onSubmit);
    await user.click(toggle());
    await chooseAttribute(user, attributeField('Attribute'), 'Age');

    await user.click(screen.getByRole('button', { name: 'Add threshold' }));
    await user.click(screen.getByRole('button', { name: 'Add threshold' }));

    expect(screen.getAllByRole('spinbutton')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Add threshold' })).toBeNull();
  });

  it('leaves an emptied box empty, and commits a decimal when it is left', async () => {
    const onSubmit = vi.fn<SubmitEntity>(applied);
    const user = renderEditor(onSubmit);
    await user.click(toggle());
    await chooseAttribute(user, attributeField('Attribute'), 'Age');
    await user.click(screen.getByRole('button', { name: 'Add threshold' }));

    await user.clear(thresholdValue(1));
    expect(thresholdValue(1)).toHaveValue(null);

    await user.type(thresholdValue(1), '2.5');
    await user.tab();

    expect(
      screen.getByRole('radiogroup', { name: 'Shape at threshold 2.5' }),
    ).toBeVisible();
  });

  /**
   * A box left empty shows the number that is actually stored.
   *
   * Clearing one used to leave it looking empty while the old number went on
   * being saved: a researcher who cleared a threshold to take it out saw an
   * empty box, saved, and got the old number live in the interview. The box
   * and the document have to say the same thing.
   */
  it('puts the stored value back into a threshold box left empty', async () => {
    const onSubmit = vi.fn<SubmitEntity>(applied);
    const user = renderEditor(onSubmit);
    await user.click(toggle());
    await chooseAttribute(user, attributeField('Attribute'), 'Age');
    await user.click(screen.getByRole('button', { name: 'Add threshold' }));
    await user.clear(thresholdValue(1));
    await user.type(thresholdValue(1), '7');
    await user.tab();

    await user.clear(thresholdValue(1));
    await user.tab();

    expect(thresholdValue(1)).toHaveValue(7);
    await user.click(save());
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(dynamicOf(onSubmit)).toMatchObject({
      thresholds: [{ value: 7, shape: 'square' }],
    });
  });

  /**
   * The value a new threshold starts at is a number a researcher reads, so it
   * is a number they could have typed.
   *
   * A scale attribute steps in tenths, and the sum of two of them in binary
   * floating point is not a tenth: the box opened holding
   * 0.30000000000000004, and the control beside it was named "Shape at
   * threshold 0.30000000000000004".
   */
  it('starts a new threshold on a number the researcher could have typed', async () => {
    const onSubmit = vi.fn<SubmitEntity>(applied);
    const user = renderEditor(onSubmit);
    await user.click(toggle());
    await chooseAttribute(user, attributeField('Attribute'), 'Closeness');
    await user.click(screen.getByRole('button', { name: 'Add threshold' }));
    await user.clear(thresholdValue(1));
    await user.type(thresholdValue(1), '0.2');
    await user.tab();

    await user.click(screen.getByRole('button', { name: 'Add threshold' }));

    expect(thresholdValue(2)).toHaveValue(0.3);
    expect(
      screen.getByRole('radiogroup', { name: 'Shape at threshold 0.3' }),
    ).toBeVisible();
  });

  /**
   * There is no second threshold to offer once the first is at the top of the
   * attribute's range: the next one would be the same number, which the save
   * refuses for not rising. Offering it is offering a row whose only outcome
   * is a refusal.
   */
  it('stops offering another threshold once the range is used up', async () => {
    const onSubmit = vi.fn<SubmitEntity>(applied);
    const user = renderEditor(onSubmit);
    await user.click(toggle());
    await chooseAttribute(user, attributeField('Attribute'), 'Closeness');
    await user.click(screen.getByRole('button', { name: 'Add threshold' }));
    await user.clear(thresholdValue(1));
    await user.type(thresholdValue(1), '1');
    await user.tab();

    expect(screen.queryByRole('button', { name: 'Add threshold' })).toBeNull();
  });

  /**
   * Removing one threshold leaves the others holding what the researcher
   * typed into them.
   *
   * The rows were keyed by position, so removing the first made React reuse
   * the first row's instance for what had been the second — and the second
   * row's half-typed number went with the instance that was thrown away. A
   * press on a button does not move focus in Safari or Firefox on macOS, so
   * on those the number is still uncommitted when the removal happens, which
   * is why the press here is the one that leaves focus where it was.
   */
  it('keeps a half-typed threshold when another row is removed', async () => {
    const onSubmit = vi.fn<SubmitEntity>(applied);
    const user = renderEditor(onSubmit);
    await user.click(toggle());
    await chooseAttribute(user, attributeField('Attribute'), 'Age');
    await user.click(screen.getByRole('button', { name: 'Add threshold' }));
    await user.clear(thresholdValue(1));
    await user.type(thresholdValue(1), '3');
    await user.tab();
    await user.click(screen.getByRole('button', { name: 'Add threshold' }));
    await user.clear(thresholdValue(2));
    await user.type(thresholdValue(2), '7');
    await user.tab();

    await user.clear(thresholdValue(2));
    await user.type(thresholdValue(2), '9');
    fireEvent.click(screen.getByRole('button', { name: 'Remove threshold 1' }));

    expect(screen.getAllByRole('spinbutton')).toHaveLength(1);
    expect(thresholdValue(1)).toHaveValue(9);
  });

  it('sorts the thresholds as soon as one is left out of order', async () => {
    const onSubmit = vi.fn<SubmitEntity>(applied);
    const user = renderEditor(onSubmit);
    await user.click(toggle());
    await chooseAttribute(user, attributeField('Attribute'), 'Age');
    await user.click(screen.getByRole('button', { name: 'Add threshold' }));
    await user.clear(thresholdValue(1));
    await user.type(thresholdValue(1), '10');
    await user.tab();
    await user.click(screen.getByRole('button', { name: 'Add threshold' }));
    await user.clear(thresholdValue(2));
    await user.type(thresholdValue(2), '5');
    await user.tab();

    expect(thresholdValue(1)).toHaveValue(5);
    expect(thresholdValue(2)).toHaveValue(10);

    await user.click(save());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    expect(dynamicOf(onSubmit)).toEqual({
      variable: AGE,
      type: 'breakpoints',
      thresholds: [
        { value: 5, shape: 'square' },
        { value: 10, shape: 'square' },
      ],
    });
    expect(
      NodeDefinitionSchema.safeParse(onSubmit.mock.calls[0]?.[0]).success,
    ).toBe(true);
  });

  it('bounds a threshold by the attribute’s own range', async () => {
    const onSubmit = vi.fn<SubmitEntity>(applied);
    const user = renderEditor(onSubmit);
    await user.click(toggle());
    await chooseAttribute(user, attributeField('Attribute'), 'Age');
    await user.click(screen.getByRole('button', { name: 'Add threshold' }));

    expect(thresholdValue(1)).toHaveAttribute('min', '0');
    expect(thresholdValue(1)).toHaveAttribute('max', '120');
    expect(thresholdValue(1)).toHaveAttribute('step', 'any');
  });

  /**
   * A scale answer is recorded on the visual analog scale's normalised 0–1
   * range, so whole numbers are the wrong increment for it entirely.
   */
  it('bounds a scale attribute’s threshold to its normalised range', async () => {
    const onSubmit = vi.fn<SubmitEntity>(applied);
    const user = renderEditor(onSubmit);
    await user.click(toggle());
    await chooseAttribute(user, attributeField('Attribute'), 'Closeness');
    await user.click(screen.getByRole('button', { name: 'Add threshold' }));

    expect(thresholdValue(1)).toHaveAttribute('min', '0');
    expect(thresholdValue(1)).toHaveAttribute('max', '1');
    expect(thresholdValue(1)).toHaveAttribute('step', '0.1');
  });

  /**
   * The row for everything under the lowest threshold is the type's own
   * default shape, and there is nothing to decide about it.
   */
  it('shows the default shape for everything below the first threshold', async () => {
    const onSubmit = vi.fn<SubmitEntity>(applied);
    const user = renderEditor(onSubmit, person({ default: 'diamond' }));
    await user.click(toggle());
    await chooseAttribute(user, attributeField('Attribute'), 'Age');

    const row = screen.getByText('Below first threshold').closest('div');
    if (row === null) throw new Error('expected a first-threshold row');
    const shown = within(row).getByRole('radiogroup', {
      name: 'Default shape',
    });
    expect(
      within(shown).getByRole('radio', { name: 'Select shape Diamond' }),
    ).toHaveAttribute('aria-checked', 'true');
    expect(shown).toHaveAttribute('aria-disabled', 'true');
    expect(
      within(row).getByRole('button', {
        name: 'Below first threshold cannot be removed',
      }),
    ).toBeDisabled();
  });
});

/**
 * The one refusal the editor cannot be driven into: every change re-sorts the
 * thresholds, so a mapping that rises out of order can only reach the check
 * from a stored protocol. It is still the schema's rule, so it is still
 * refused in the package's own words rather than by a parse failure.
 */
describe('shapeMappingIssue', () => {
  const readVariables = shapeMappingVariables(PERSON.variables);

  it('refuses thresholds that do not rise', () => {
    expect(
      shapeMappingIssue(
        {
          variable: asEntityAttributeReference(AGE),
          type: 'breakpoints',
          thresholds: [
            { value: 10, shape: 'square' },
            { value: 10, shape: 'diamond' },
          ],
        },
        readVariables,
      ),
    ).toBeDefined();
  });

  it('accepts a mapping that does rise', () => {
    expect(
      shapeMappingIssue(
        {
          variable: asEntityAttributeReference(AGE),
          type: 'breakpoints',
          thresholds: [
            { value: 10, shape: 'square' },
            { value: 20, shape: 'diamond' },
          ],
        },
        readVariables,
      ),
    ).toBeUndefined();
  });

  /**
   * An attribute a stored mapping followed can be deleted from the type
   * afterwards, leaving a mapping that names nothing. It is the same fix as a
   * mapping that names nothing at all, and gets the same sentence.
   */
  it('refuses a mapping whose attribute is no longer in the type', () => {
    expect(
      shapeMappingIssue(
        {
          variable: asEntityAttributeReference('deleted'),
          type: 'discrete',
          map: [{ value: 'asian', shape: 'square' }],
        },
        readVariables,
      ),
    ).toBeDefined();
  });

  /**
   * And a mapping whose stored `type` is neither of the two the schema knows
   * is read as no variant chosen — which is also no attribute usefully
   * chosen, because the variant is what says how its values are matched.
   */
  it('refuses a mapping whose variant is not one the schema knows', () => {
    expect(
      shapeMappingIssue(
        shapeMappingDraft({
          variable: AGE,
          type: 'sometimes',
          thresholds: [{ value: 10, shape: 'square' }],
        }),
        readVariables,
      ),
    ).toBeDefined();
  });
});

/**
 * The picker offers only the attributes a shape can follow, so a mapping that
 * names another one cannot be built here — but a stored protocol can arrive
 * carrying one, and the editor must not hand it back to the save.
 */
describe('a mapping left pointing at an attribute no shape can follow', () => {
  it('refuses the save and says which field to fix', async () => {
    const onSubmit = vi.fn<SubmitEntity>(applied);
    const user = renderEditor(
      onSubmit,
      person({
        default: 'circle',
        dynamic: {
          variable: NOTES,
          type: 'discrete',
          map: [{ value: 'anything', shape: 'square' }],
        },
      }),
    );

    // Held but not offered: the picker says so in its own words.
    expect(
      screen.getByRole('switch', { name: 'Map attribute to shape' }),
    ).toBeChecked();
    expect(await offeredAttributes(user, attributeField('Attribute'))).toEqual([
      AGE,
      ALIVE,
      CLOSENESS,
      CONTACT,
      ETHNICITY,
    ]);

    // Through an edit that has nothing to do with the mapping, because an
    // untouched draft has nothing to save: the mapping is checked whenever the
    // type is written, not only when it is the thing being changed.
    const name = screen.getByRole('textbox', { name: 'Node type name' });
    await user.clear(name);
    await user.type(name, 'Adult');
    await user.click(save());

    expect(
      await screen.findByText(
        'Select an attribute to map to a shape, or turn off shape mapping.',
      ),
    ).toBeVisible();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
