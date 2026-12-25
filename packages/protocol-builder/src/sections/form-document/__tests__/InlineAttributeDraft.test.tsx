import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Codebook, Variable } from '@codaco/protocol-validation';

import CodebookVariableValidationSection from '../../../codebook/validation/CodebookVariableValidationSection.tsx';
import {
  type AttributeSubject,
  variablesForSubject,
} from '../../../protocol-context.ts';
import { useProtocolContext } from '../../../state/protocolContext.ts';
import {
  fixtureTypeId,
  fixtureVariableId,
  loadFixtureStage,
} from '../../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../../testing/renderStageEditor.tsx';
import { switchOnValidation } from '../../../testing/validationSection.ts';
import AttributeValueFields from '../../AttributeValueFields.tsx';
import type { FieldCodebookWrites } from '../fieldCodebookWrites.ts';
import { InlineAttributeDraft } from '../InlineAttributeDraft.tsx';

const PERSON = fixtureTypeId('node', 'person');
const SUBJECT: AttributeSubject = { entity: 'node', type: PERSON };
const CONTACT_TYPE = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'contactType',
);
const REFUSAL = 'The codebook refused these options.';

/** Whether the writes below refuse, as a host can. */
const host = vi.hoisted(() => ({ refuses: false }));

// The draft writes through the form editor's own writes, which the form
// editor hands its views. Here they are made for the form's subject in the
// same way (`useFieldCodebookWrites`), without the rest of the form editor.
vi.mock('../formDocumentEnvironment.ts', async (importOriginal) => {
  const original =
    await importOriginal<typeof import('../formDocumentEnvironment.ts')>();
  const { useFieldCodebookWrites: useWrites } =
    await import('../fieldCodebookWrites.ts');
  return {
    ...original,
    useFormStageEnvironment: () => {
      const writes: FieldCodebookWrites = useWrites({
        entity: 'node',
        type: fixtureTypeId('node', 'person'),
      });
      return {
        writes: {
          ...writes,
          setOptionsAndSettings: (
            ...args: Parameters<FieldCodebookWrites['setOptionsAndSettings']>
          ) =>
            host.refuses
              ? Promise.resolve({
                  status: 'refused' as const,
                  message: 'The codebook refused these options.',
                })
              : writes.setOptionsAndSettings(...args),
        },
      };
    },
  };
});

beforeEach(() => {
  host.refuses = false;
});

/** The options of a categorical attribute, edited as a field's settings do. */
function OptionsOfContactType() {
  const protocolContext = useProtocolContext();
  const variable: Readonly<Variable> | undefined = variablesForSubject(
    protocolContext,
    SUBJECT,
  )[CONTACT_TYPE];
  if (variable === undefined) return null;
  // The fixture's attribute names no control of its own; its field
  // collects it with checkboxes.
  const component = 'CheckboxGroup';
  return (
    <section aria-label="Settings">
      <InlineAttributeDraft
        variableId={CONTACT_TYPE}
        variable={variable}
        component={component}
      >
        <AttributeValueFields
          subject={SUBJECT}
          variableId={CONTACT_TYPE}
          rowComponent={component}
        />
      </InlineAttributeDraft>
      {/* As in a field's settings, below the options. */}
      <CodebookVariableValidationSection
        subject={SUBJECT}
        variableId={CONTACT_TYPE}
      />
    </section>
  );
}

/** The attribute's Minimum number selected rule in `codebook`. */
const minSelectedIn = (codebook: Readonly<Codebook>): unknown =>
  Reflect.get(
    Reflect.get(
      codebook.node?.[PERSON]?.variables?.[CONTACT_TYPE] ?? {},
      'validation',
    ) ?? {},
    'minSelected',
  );

/** The values of the attribute's options in `codebook`. */
const optionValues = (codebook: Readonly<Codebook>) => {
  const options: unknown = Reflect.get(
    codebook.node?.[PERSON]?.variables?.[CONTACT_TYPE] ?? {},
    'options',
  );
  if (!Array.isArray(options)) throw new Error('The attribute has no options.');
  return options.map((option: unknown) =>
    typeof option === 'object' && option !== null
      ? Reflect.get(option, 'value')
      : option,
  );
};

const AS_STORED = ['in_person', 'call', 'text'];

/**
 * Lets a write that a change started reach the stage's codebook.
 *
 * Only for an assertion that nothing was written, where there is no event to
 * wait for: the write runs after the draft is judged, which takes a few
 * turns of the event loop and no timer.
 */
const settleWrites = () => new Promise((settle) => setTimeout(settle, 50));

const open = async () => {
  const harness = renderStageEditor({
    stage: loadFixtureStage('alter-form-1'),
    sections: <OptionsOfContactType />,
  });
  await harness.opened();
  const settings = within(
    await screen.findByRole('region', { name: 'Settings' }),
  );
  expect(optionValues(harness.editorCodebook())).toEqual(AS_STORED);
  return { harness, settings };
};

describe('an attribute’s options edited in place', () => {
  it('writes a new option to the stage’s codebook once it is complete, and to the protocol when the stage is saved', async () => {
    const { harness, settings } = await open();

    await harness.user.click(
      settings.getByRole('button', { name: 'Create new option' }),
    );
    const label = await settings.findByRole('textbox', { name: 'Label' });
    await harness.user.click(label);
    await harness.user.keyboard('By letter');

    // Half written: a label without a value stays on the screen, with focus
    // in it, and nothing is written (nor refused).
    await settleWrites();
    expect(optionValues(harness.editorCodebook())).toEqual(AS_STORED);
    expect(settings.queryByRole('alert')).toBeNull();
    expect(label).toHaveFocus();
    expect(label).toHaveTextContent('By letter');

    const value = settings.getByRole('textbox', { name: 'Value' });
    await harness.user.click(value);
    await harness.user.keyboard('letter');

    await waitFor(() =>
      expect(optionValues(harness.editorCodebook())).toEqual([
        ...AS_STORED,
        'letter',
      ]),
    );
    // Written without the stage being saved, and kept with the stage.
    expect(optionValues(harness.hostCodebook())).toEqual(AS_STORED);
    // Not seeded again by its own write: the row being written is still
    // there, with focus in it.
    expect(value).toHaveFocus();
    expect(value).toHaveValue('letter');

    await harness.submit();
    expect(optionValues(harness.hostCodebook())).toEqual([
      ...AS_STORED,
      'letter',
    ]);
  });

  it('writes the options back as they were when a change is undone by hand', async () => {
    const { harness, settings } = await open();

    await harness.user.click(
      settings.getByRole('button', { name: 'Edit option 2' }),
    );
    const value = await settings.findByRole('textbox', { name: 'Value' });
    await harness.user.clear(value);
    await harness.user.type(value, 'video');
    await waitFor(() =>
      expect(optionValues(harness.editorCodebook())).toEqual([
        'in_person',
        'video',
        'text',
      ]),
    );

    await harness.user.clear(value);
    await harness.user.type(value, 'call');
    await waitFor(() =>
      expect(optionValues(harness.editorCodebook())).toEqual(AS_STORED),
    );
  });

  it('says so when a write is refused', async () => {
    const { harness, settings } = await open();
    host.refuses = true;

    await harness.user.click(
      settings.getByRole('button', { name: 'Edit option 2' }),
    );
    const value = await settings.findByRole('textbox', { name: 'Value' });
    await harness.user.clear(value);
    await harness.user.type(value, 'video');

    expect(await settings.findByRole('alert')).toHaveTextContent(REFUSAL);
    expect(optionValues(harness.editorCodebook())).toEqual(AS_STORED);
    // What was refused stays on the screen, to be put right.
    expect(value).toHaveValue('video');

    host.refuses = false;
    await harness.user.type(value, 's');
    await waitFor(() =>
      expect(optionValues(harness.editorCodebook())).toEqual([
        'in_person',
        'videos',
        'text',
      ]),
    );
    expect(settings.queryByRole('alert')).toBeNull();
  });

  it('takes the refusal away when the refused change is cancelled, and leaves the options as they were', async () => {
    const { harness, settings } = await open();
    host.refuses = true;

    await harness.user.click(
      settings.getByRole('button', { name: 'Edit option 2' }),
    );
    const value = await settings.findByRole('textbox', { name: 'Value' });
    await harness.user.clear(value);
    await harness.user.type(value, 'video');
    expect(await settings.findByRole('alert')).toHaveTextContent(REFUSAL);

    await harness.user.click(
      settings.getByRole('button', { name: 'Cancel editing option' }),
    );

    await waitFor(() => expect(settings.queryByRole('alert')).toBeNull());
    expect(
      settings.getByRole('button', { name: 'Edit option 2' }).closest('li'),
    ).toHaveTextContent('call');
    expect(optionValues(harness.editorCodebook())).toEqual(AS_STORED);
  });

  it('writes an accepted change back when it is cancelled', async () => {
    const { harness, settings } = await open();

    await harness.user.click(
      settings.getByRole('button', { name: 'Edit option 2' }),
    );
    const value = await settings.findByRole('textbox', { name: 'Value' });
    await harness.user.type(value, 'ed');
    await waitFor(() =>
      expect(optionValues(harness.editorCodebook())).toEqual([
        'in_person',
        'called',
        'text',
      ]),
    );
    await harness.user.keyboard('{Escape}');

    await waitFor(() =>
      expect(optionValues(harness.editorCodebook())).toEqual(AS_STORED),
    );
  });

  // A Minimum number selected rule of 3 needs all three options: protocol
  // validation refuses the attribute without one of them.
  it('says why removing an option that the Minimum number selected needs is refused, and removes it once the minimum is made smaller', async () => {
    const { harness, settings } = await open();

    await switchOnValidation(harness.user, settings);
    await harness.user.click(
      settings.getByRole('checkbox', { name: 'Minimum number selected' }),
    );
    const minimum = settings.getByRole('spinbutton', {
      name: 'Minimum number selected',
    });
    await harness.user.clear(minimum);
    await harness.user.type(minimum, '3');
    await harness.user.tab();
    await waitFor(() =>
      expect(minSelectedIn(harness.editorCodebook())).toBe(3),
    );

    await harness.user.click(
      settings.getByRole('button', { name: 'Remove option 3' }),
    );
    const confirm = screen.queryByRole('button', { name: 'Delete option' });
    if (confirm !== null) await harness.user.click(confirm);

    expect(await settings.findByRole('alert')).toHaveTextContent(
      'The minimum selection for contactType exceeds the available options. Add options or reduce the minimum.',
    );
    expect(optionValues(harness.editorCodebook())).toEqual(AS_STORED);

    await harness.user.clear(minimum);
    await harness.user.type(minimum, '2');
    await harness.user.tab();
    await waitFor(() =>
      expect(optionValues(harness.editorCodebook())).toEqual([
        'in_person',
        'call',
      ]),
    );
    expect(minSelectedIn(harness.editorCodebook())).toBe(2);
    expect(settings.queryByRole('alert')).toBeNull();
  });
});
