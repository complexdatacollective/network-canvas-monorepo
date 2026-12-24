import { act, screen, waitFor, within } from '@testing-library/react';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { describe, expect, it } from 'vitest';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { dynamicValueNameFor } from '@codaco/protocol-validation';
import { DEFAULT_PASSPHRASE_MIN_LENGTH } from '@codaco/shared-consts';

import {
  StageEditorFormContext,
  useStageEditorForm,
} from '../../../form/stageEditorContext.ts';
import {
  attributeField,
  chooseAttributeById,
} from '../../../testing/attributePicker.ts';
import { enIntl } from '../../../testing/i18n.ts';
import {
  fixtureLayoutId,
  fixtureStageId,
  fixtureTypeId,
  fixtureVariableId,
} from '../../../testing/protocolFixture.ts';
import {
  type RenderStageEditorOptions,
  renderStageEditor,
  type StageEditorHarness,
} from '../../../testing/renderStageEditor.tsx';
import { testId } from '../../../testing/testId.ts';
import { anonymisationStageEditor } from '../AnonymisationStageEditor.ts';
import { anonymisationMessages } from '../sections/anonymisationMessages.ts';
import EncryptedAttributesSection from '../sections/EncryptedAttributesSection.tsx';
import {
  alreadyProtecting,
  answeredRule,
  attributeCheckbox,
  collaboratorSets,
  personDocument,
  personRule,
  switchOnType,
  withNameUnmapped,
  withPersonTypeFields,
  withStageFields,
} from './anonymisationFixtures.tsx';

const PERSON = fixtureTypeId('node', 'person');

/**
 * The stage editor, opened on a roster that does not store its data file's
 * "name" column in the person type's name attribute (`withNameUnmapped`).
 */
const renderAnonymisation = (options: RenderStageEditorOptions) =>
  renderStageEditor({
    ...options,
    adapter: withNameUnmapped(options.adapter),
  });
const NAME = fixtureVariableId({ entity: 'node', typeName: 'person' }, 'name');
const RELATIONSHIP_TO_EGO = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'relationship_to_ego',
);

/**
 * Mounts a section on a form the test can make read-only without taking it
 * away.
 *
 * The shell's own transition cannot be driven here: a stage refused for its
 * lock discards the draft and remounts everything under it, so a confirmation
 * opened before that is a closure from a subtree that no longer exists. What
 * this section has to get right is the question it asks when the researcher
 * answers, and the context it reads that from is what moves here.
 */
function UntilTheEditorIsReadOnly({
  onStop,
  children,
}: Readonly<{
  /** Handed the function that makes the editor read-only, once mounted. */
  onStop: (now: () => void) => void;
  children: ReactNode;
}>) {
  const context = useStageEditorForm();
  const [readOnly, setReadOnly] = useState(false);
  useEffect(() => {
    onStop(() => setReadOnly(true));
  }, [onStop]);
  const value = useMemo(() => ({ ...context, readOnly }), [context, readOnly]);
  return (
    <StageEditorFormContext value={value}>{children}</StageEditorFormContext>
  );
}

/**
 * One codebook attribute as the EDITOR shows it: the protocol's, with the
 * changes this stage is holding laid over it. The flag a tick sets is here at
 * once, and in `hostVariable` only when the stage has been saved.
 */
const editorVariable = (
  harness: StageEditorHarness,
  variableId: string,
): Readonly<Record<string, unknown>> => {
  const variable =
    harness.editorCodebook().node?.[PERSON]?.variables?.[variableId];
  if (variable === undefined) {
    throw new Error(`the person type has no "${variableId}" attribute`);
  }
  return variable;
};

/** The same attribute as the PROTOCOL holds it. */
const hostVariable = (
  harness: StageEditorHarness,
  variableId: string,
): Readonly<Record<string, unknown>> => {
  const variable =
    harness.hostCodebook().node?.[PERSON]?.variables?.[variableId];
  if (variable === undefined) {
    throw new Error(`the person type has no "${variableId}" attribute`);
  }
  return variable;
};

const openEditor = (): StageEditorHarness =>
  renderAnonymisation({
    stageId: fixtureStageId('anonymisation-1'),
    registry: anonymisationStageEditor,
  });

const openWithRules = (
  validation: Readonly<{ minLength?: number; maxLength?: number }>,
): StageEditorHarness =>
  renderAnonymisation({
    stage: {
      id: testId('anonymisation-rules'),
      type: 'Anonymisation',
      fields: {
        label: 'Anonymisation',
        explanationText: { 'en-US': '# Privacy\n\nChoose a passphrase.' },
        validation,
      },
    },
    registry: anonymisationStageEditor,
  });

describe('the sections of an anonymisation stage', () => {
  it('reports each decision the stage holds separately', async () => {
    const harness = openEditor();

    await waitFor(() => expect(harness.outline()).toHaveLength(5));
    expect(harness.outline().slice(0, 3)).toEqual([
      { title: 'Task explanation', state: 'Finished' },
      { title: 'Passphrase validation', state: 'Finished' },
      { title: 'Encrypted attributes', state: 'Finished' },
    ]);
  });

  /**
   * The heading is part of the text rather than a field of its own, so it is
   * written the way any heading in a passage is, and saved as markdown with
   * the prose under it.
   */
  it('saves a rewritten explanation, heading and all', async () => {
    const harness = openEditor();

    const explanation = await screen.findByRole('textbox', {
      name: 'Explanation',
    });
    await harness.user.clear(explanation);
    await harness.user.click(
      screen.getByRole('button', { name: /^Text style:\s*Paragraph$/ }),
    );
    await harness.user.click(
      await screen.findByRole('menuitemradio', { name: 'Heading 1' }),
    );
    // The editor takes focus back from the toolbar a frame later; typing
    // before then goes to the button and is lost.
    await waitFor(() => expect(explanation).toHaveFocus());
    expect(explanation.querySelector('h1')).not.toBeNull();
    // Typing without clicking keeps the caret in the heading just made: a
    // click into the editor can land below it, in a new paragraph.
    await harness.user.type(explanation, 'Your answers are protected', {
      skipClick: true,
    });
    await harness.user.keyboard('{Enter}');
    await harness.user.type(
      explanation,
      'Choose a passphrase to protect them.',
      { skipClick: true },
    );

    const saved = await harness.submit();
    expect(saved?.stageDocument.explanationText).toEqual({
      'en-US':
        '# Your answers are protected\n\nChoose a passphrase to protect them.',
    });
  });

  it('tells assistive technology the explanation is required', async () => {
    openEditor();

    // It can show values the interview fills in, so it is drawn by the editor
    // for such text rather than the plain one.
    expect(
      await screen.findByRole('textbox', { name: 'Explanation' }),
    ).toHaveAttribute('aria-required', 'true');
  });

  /**
   * The schema refuses a stage with no explanation, but only once the save has
   * been attempted and only against a path. The section has to refuse it
   * where the researcher is looking.
   */
  it('refuses to save an explanation with nothing written', async () => {
    const harness = openEditor();

    await harness.user.clear(
      await screen.findByRole('textbox', { name: 'Explanation' }),
    );

    expect(await harness.submit()).toBeNull();
    expect(
      screen.getByRole('textbox', { name: 'Explanation' }),
    ).toHaveAttribute('aria-invalid', 'true');
  });

  it('refuses passphrase rules whose shortest allowed length exceeds its longest', async () => {
    const harness = openEditor();

    const minimum = await screen.findByRole('spinbutton', {
      name: /minimum text length/i,
    });
    await harness.user.clear(minimum);
    await harness.user.type(minimum, '40');
    const maximum = await screen.findByRole('spinbutton', {
      name: /maximum text length/i,
    });
    await harness.user.clear(maximum);
    await harness.user.type(maximum, '5');

    expect(await harness.submit()).toBeNull();
    const refusal =
      'The shortest passphrase you allow cannot be longer than the longest one.';
    expect(await screen.findByText(refusal)).toBeInTheDocument();
    // One sentence, and the translated one. The rule editor's own verdict for
    // this map is the contradiction analyser's untranslated wording
    // (`minLength (40) is greater than maxLength (5)`), so it stands down for
    // the refusal the field is stating rather than adding a second sentence.
    expect(screen.getAllByText(refusal)).toHaveLength(1);
    expect(screen.queryByText(/is greater than maxLength/)).toBeNull();
    // And the control the field marks invalid describes that sentence: the
    // editor's root carries the field's `aria-invalid`, so dropping the
    // field's `aria-describedby` left the only refused element on screen
    // describing nothing at all.
    const refused = document.querySelector(
      '[data-field-name="validation"] [aria-invalid="true"]',
    );
    expect(refused).not.toBeNull();
    expect(refused).toHaveAccessibleDescription(new RegExp(refusal));
  });

  /**
   * The interview asks every participant for a passphrase and refuses an empty
   * one, so a maximum of zero is a length no passphrase can have: the stage
   * would render, refuse everything the participant types, and the interview
   * could never be finished. Both halves of that are this stage's own rules,
   * so this stage is where it is refused.
   */
  it('refuses a longest passphrase of no characters at all', async () => {
    const harness = openEditor();

    // The minimum rule off, so this is about the maximum alone rather than
    // about a minimum that now exceeds it.
    await harness.user.click(
      await screen.findByRole('checkbox', { name: 'Minimum text length' }),
    );
    const maximum = await screen.findByRole('spinbutton', {
      name: /maximum text length/i,
    });
    await harness.user.clear(maximum);
    await harness.user.type(maximum, '0');

    expect(await harness.submit()).toBeNull();
    expect(
      await screen.findByText(
        'The longest passphrase you allow must be at least one character.',
      ),
    ).toBeInTheDocument();
    // And reported where a researcher goes looking for what to correct.
    expect(
      harness
        .outline()
        .find((section) => section.title === 'Passphrase validation'),
    ).toEqual({ title: 'Passphrase validation', state: 'Has a problem' });
  });

  /**
   * A rule switched on and left empty is kept as `null` rather than quietly
   * dropped, so the researcher can go back and finish it — which means
   * something has to refuse the SAVE while it is there. The rule editor states
   * the problem at the control for itself; this section passes the same
   * verdict through as the field's own validation, which is what marks the
   * control invalid, blocks the submit and lets the outline name the section
   * to go back to. Without the passthrough the stage saves, and the protocol
   * schema rejects it afterwards against a path.
   */
  it('refuses a passphrase rule that was switched on and left empty', async () => {
    const harness = openEditor();

    await harness.user.clear(
      await screen.findByRole('spinbutton', { name: 'Minimum text length' }),
    );

    expect(await harness.submit()).toBeNull();
    expect(
      harness
        .outline()
        .find((section) => section.title === 'Passphrase validation'),
    ).toEqual({ title: 'Passphrase validation', state: 'Has a problem' });
    // On the row it is about, as Architect's rule list says it
    // (`Validations/ValidationRule.tsx` gives every row its own `FieldErrors`)
    // — read off the control's own description rather than as free text on the
    // page, so a sentence about some other rule could not satisfy this.
    const minimum = screen.getByRole('spinbutton', {
      name: 'Minimum text length',
    });
    await waitFor(() =>
      expect(minimum).toHaveAccessibleDescription(
        expect.stringContaining(
          'Enter a value for "Minimum text length", or uncheck the rule.',
        ),
      ),
    );
    expect(minimum).toHaveAttribute('aria-invalid', 'true');
    // And in the field's own error region, which is what the outline above
    // read to call the section a problem.
    expect(
      within(screen.getByTestId('validation-field-error')).getByText(
        'Enter a value for "Minimum text length", or uncheck the rule.',
      ),
    ).toBeVisible();
    // Nowhere else: the editor has no verdict of its own to add beside them.
    expect(
      screen.getAllByText(
        'Enter a value for "Minimum text length", or uncheck the rule.',
      ),
    ).toHaveLength(2);
  });

  /**
   * Absence is how the schema spells "no rules", so switching the capability
   * off has to remove the key rather than store an empty object.
   */
  it('removes the passphrase rules when they are switched off', async () => {
    const harness = openEditor();

    await harness.user.click(
      await screen.findByRole('switch', { name: 'Passphrase validation' }),
    );
    await harness.user.click(
      await screen.findByRole('button', { name: 'Remove the rules' }),
    );

    const saved = await harness.submit();
    expect(saved).not.toBeNull();
    expect(Object.hasOwn(saved?.stageDocument ?? {}, 'validation')).toBe(false);
  });
});

/**
 * Architect renders the shared rule list directly under the section's own
 * heading (`sections/Anonymisation/AnonymisationValidation.tsx`); the package
 * wrapped it in a control that repeated the heading as a second visible label.
 */
describe('how the passphrase rules are put on screen', () => {
  it('renders the rule list under the section’s own heading, unlabelled twice', async () => {
    openEditor();

    await screen.findByRole('checkbox', { name: 'Minimum text length' });
    // The rule list is still NAMED — a control a screen reader reaches has to
    // be — but the name is not a second heading a sighted researcher reads
    // immediately under the one above it. `sr-only` is fresco-ui's own answer
    // to `labelHidden`, and is what that field's own story asserts too.
    const labels = screen
      .getAllByText('Passphrase rules')
      .filter((element) => element.tagName === 'LABEL');
    expect(labels).toHaveLength(1);
    expect(labels[0]).toHaveClass('sr-only');
    // Still the control's own accessible name, rather than dropped.
    expect(labels[0]).toHaveAttribute('for');
  });

  /**
   * The interview applies the shared default minimum when the stage sets none,
   * so the minimum row says so — on the row itself, and from the constant the
   * interview reads rather than a number written here, so the two cannot
   * drift. It stays when the researcher switches the minimum on or off, and
   * the maximum, which has no default, says nothing.
   */
  it('says what minimum applies when none is set', async () => {
    const harness = openEditor();
    const hint = `Defaults to ${DEFAULT_PASSPHRASE_MIN_LENGTH} characters if no minimum is set.`;

    const minimum = await screen.findByRole('checkbox', {
      name: 'Minimum text length',
    });
    expect(minimum).toBeChecked();
    expect(minimum).toHaveAccessibleDescription(hint);

    await harness.user.click(minimum);
    await waitFor(() => expect(minimum).not.toBeChecked());
    expect(minimum).toHaveAccessibleDescription(hint);
    expect(
      screen.getByRole('checkbox', { name: 'Maximum text length' }),
    ).toHaveAccessibleDescription('');
  });

  /**
   * The interview never holds a participant to a default minimum longer than
   * the researcher's own maximum (`effectivePassphraseMinLength`), so a short
   * maximum on its own lowers the default to it. That is explained rather than
   * refused: the stage works, and schema 8 protocols holding one exist.
   */
  it('says a shorter maximum lowers the default minimum, and saves it', async () => {
    const harness = openWithRules({ maxLength: 6 });

    const minimum = await screen.findByRole('checkbox', {
      name: 'Minimum text length',
    });
    expect(minimum).not.toBeChecked();
    expect(minimum).toHaveAccessibleDescription(
      `Defaults to the maximum, 6 characters, if no minimum is set, because the maximum is shorter than the usual default of ${DEFAULT_PASSPHRASE_MIN_LENGTH}.`,
    );

    const saved = await harness.submit();
    expect(saved?.stageDocument.validation).toEqual({ maxLength: 6 });
  });

  it('says the usual default minimum beside a maximum that does not lower it', async () => {
    openWithRules({ maxLength: 12 });

    expect(
      await screen.findByRole('checkbox', { name: 'Minimum text length' }),
    ).toHaveAccessibleDescription(
      `Defaults to ${DEFAULT_PASSPHRASE_MIN_LENGTH} characters if no minimum is set.`,
    );
  });

  it('still refuses a minimum above a maximum shorter than the default', async () => {
    const harness = openWithRules({ minLength: 9, maxLength: 6 });

    await screen.findByRole('checkbox', { name: 'Minimum text length' });
    expect(await harness.submit()).toBeNull();
    expect(
      await screen.findByText(
        'The shortest passphrase you allow cannot be longer than the longest one.',
      ),
    ).toBeInTheDocument();
  });

  /**
   * A stage that ARRIVES holding a contradiction — a minimum above the
   * maximum. A schema 9 protocol cannot carry one: the 8 to 9 migration
   * removes the pair and schema 9 refuses it. A stored row can still bring
   * one, though: Architect opens a current-schema row already marked
   * validated without validating it again (`admitStoredProtocol`), so a row
   * a development build saved before that refusal existed reaches this editor
   * as it is. Nothing has been typed or blurred, so the field states nothing
   * and the rule editor's own sentence is the whole of what the researcher
   * reads. It has to be the repair
   * guidance in their language, never the analyser's technical diagnostic
   * (`Attribute "this attribute": minLength (40) is greater than maxLength
   * (5)`), which names the schema's own rule keys and is written for a
   * validation report.
   */
  it('says what to do about a contradiction that arrived with the protocol', async () => {
    renderAnonymisation({
      stage: {
        id: testId('anonymisation-contradictory'),
        type: 'Anonymisation',
        fields: {
          label: 'Anonymisation',
          explanationText: { 'en-US': '# Privacy\n\nChoose a passphrase.' },
          validation: { minLength: 40, maxLength: 5 },
        },
      },
      registry: anonymisationStageEditor,
    });

    // Said on each of the two rows that make it — the minimum and the maximum
    // — because either is a place to repair it, which is how Architect's rule
    // list reports a contradiction (`Validations.tsx` `checkDraft` runs for
    // every row and the row states what it gets back).
    const repair =
      'The minimum and maximum rules for this attribute leave no permitted answer. Adjust the bounds or the required-answer rule.';
    expect(await screen.findAllByText(repair)).toHaveLength(2);
    for (const label of ['Minimum text length', 'Maximum text length']) {
      expect(
        screen.getByRole('spinbutton', { name: label }),
      ).toHaveAccessibleDescription(expect.stringContaining(repair));
    }
    expect(
      screen.queryByText(/is greater than maxLength/),
    ).not.toBeInTheDocument();
  });
});

describe('the attributes a passphrase protects', () => {
  it('offers the text attributes of each type, and nothing else', async () => {
    const harness = openEditor();
    await switchOnType(harness, 'person');
    await switchOnType(harness, 'family member');

    const person = within(
      screen.getByRole('group', {
        name: 'Encrypted attributes for person',
      }),
    );
    for (const text of ['composerName', 'name', 'relationship_to_ego']) {
      expect(person.getByRole('checkbox', { name: text })).toBeInTheDocument();
    }
    // `age` is a number and `flagged` a boolean: encrypting either would store
    // it in the clear while telling the researcher otherwise.
    for (const other of ['age', 'flagged', 'contactType', 'location']) {
      expect(person.queryByRole('checkbox', { name: other })).toBeNull();
    }
    // Each type is asked separately, so an attribute of one is never offered
    // under another.
    expect(
      within(
        screen.getByRole('group', {
          name: 'Encrypted attributes for family member',
        }),
      ).queryByRole('checkbox', { name: 'name' }),
    ).toBeNull();
  });

  /**
   * `encrypted` belongs to the codebook attribute, not to this stage's own
   * fields — but ticking it inside the stage editor is part of editing the
   * stage: the editor shows it at once, the stage form is dirty, and the
   * protocol holds it only when the stage is saved.
   */
  it('keeps the flag with the stage, puts nothing on the stage document, and writes it when the stage is saved', async () => {
    const harness = openEditor();
    await switchOnType(harness, 'person');

    await harness.user.click(attributeCheckbox('person', 'name'));

    await waitFor(() =>
      expect(editorVariable(harness, NAME).encrypted).toBe(true),
    );
    expect(Object.hasOwn(hostVariable(harness, NAME), 'encrypted')).toBe(false);
    // The flag is not a stage field, so the stage still saves as the stage it
    // opened — and the same save is what writes the flag.
    await harness.roundTrip();
    expect(hostVariable(harness, NAME).encrypted).toBe(true);
  });

  it('discards the flag when the stage is cancelled', async () => {
    const harness = openEditor();
    await switchOnType(harness, 'person');

    await harness.user.click(attributeCheckbox('person', 'name'));
    await waitFor(() =>
      expect(editorVariable(harness, NAME).encrypted).toBe(true),
    );

    await harness.cancel();

    expect(Object.hasOwn(hostVariable(harness, NAME), 'encrypted')).toBe(false);
  });

  /** Absence is how the schema spells "not encrypted". */
  it('removes the flag rather than storing false', async () => {
    const harness = openEditor();
    await switchOnType(harness, 'person');

    await harness.user.click(attributeCheckbox('person', 'name'));
    await waitFor(() =>
      expect(editorVariable(harness, NAME).encrypted).toBe(true),
    );

    await harness.user.click(attributeCheckbox('person', 'name'));
    await waitFor(() =>
      expect(Object.hasOwn(editorVariable(harness, NAME), 'encrypted')).toBe(
        false,
      ),
    );
  });

  /**
   * The codebook edit is staged beside the stage's fields, so an edit the
   * researcher has in progress on them has to be untouched by it — ticking a box must not
   * discard the sentence they were part way through writing.
   */
  it('keeps an unsaved stage edit made before the toggle', async () => {
    const harness = openEditor();
    const explanation = await screen.findByRole('textbox', {
      name: 'Explanation',
    });
    await harness.user.clear(explanation);
    await harness.user.type(explanation, 'Rewritten explanation');
    await switchOnType(harness, 'person');

    await harness.user.click(attributeCheckbox('person', 'name'));
    await waitFor(() =>
      expect(attributeCheckbox('person', 'name')).toBeChecked(),
    );

    // A rich-text editor rather than an input: it shows its text.
    expect(
      screen.getByRole('textbox', { name: 'Explanation' }).textContent,
    ).toBe('Rewritten explanation');
    const saved = await harness.submit();
    expect(saved?.stageDocument.explanationText).toEqual({
      'en-US': 'Rewritten explanation',
    });
  });

  it('shows the flag as the codebook holds it, not as this section left it', async () => {
    const harness = openEditor();
    await switchOnType(harness, 'person');

    await harness.user.click(attributeCheckbox('person', 'name'));

    await waitFor(() =>
      expect(attributeCheckbox('person', 'name')).toBeChecked(),
    );
    expect(
      attributeCheckbox('person', 'relationship_to_ego'),
    ).not.toBeChecked();
  });

  /**
   * An attribute that stops being text stops being encryptable. This section
   * is not a party to that edit and must not answer it with one of its own:
   * the stage still saves as the stage it opened.
   */
  it('follows a collaborator changing an attribute out of text, without echoing it', async () => {
    const harness = openEditor();
    await switchOnType(harness, 'person');
    const person = personDocument(harness);
    const variables = {
      ...(person.variables as Record<string, unknown>),
      [NAME]: { name: 'name', type: 'number' },
    };

    harness.receiveCodebookUpdate({
      node: { [PERSON]: { ...person, variables } },
    });

    await waitFor(() =>
      expect(screen.queryByRole('checkbox', { name: 'name' })).toBeNull(),
    );
    await harness.roundTrip();
  });

  it('says so when a type has nothing that can be encrypted', async () => {
    const harness = openEditor();
    await switchOnType(harness, 'person');
    const person = personDocument(harness);

    harness.receiveCodebookUpdate({
      node: { [PERSON]: { ...person, variables: {} } },
    });

    expect(
      await screen.findByText(
        'This type has no text attributes, so it has nothing that can be encrypted.',
      ),
    ).toBeInTheDocument();
  });

  /**
   * Rules are checked without the participant's passphrase, so the protocol
   * schema refuses a rule over interview answers that compares an encrypted
   * attribute. Encrypting one a rule already compares would leave that rule
   * refused on a stage this editor is not editing, so the tick is refused here
   * instead, naming the stages to go to. A rule that only asks whether the
   * attribute was answered keeps working, so it does not stand in the way.
   */
  describe('an attribute a rule reads', () => {
    it('encrypts it when the rules only ask whether it is answered', async () => {
      const harness = renderAnonymisation({
        stageId: fixtureStageId('anonymisation-1'),
        registry: anonymisationStageEditor,
        adapter: withStageFields({
          [fixtureStageId('name-generator-1')]: {
            skipLogic: {
              action: 'SHOW',
              filter: { rules: [answeredRule(testId('skip-a'), NAME)] },
            },
          },
        }),
      });
      await switchOnType(harness, 'person');

      await harness.user.click(attributeCheckbox('person', 'name'));

      await waitFor(() =>
        expect(editorVariable(harness, NAME).encrypted).toBe(true),
      );
      expect(screen.queryByText(/cannot be encrypted/)).toBeNull();
    });

    it('counts only the rules that compare its answers', async () => {
      const harness = renderAnonymisation({
        stageId: fixtureStageId('anonymisation-1'),
        registry: anonymisationStageEditor,
        adapter: withStageFields({
          [fixtureStageId('name-generator-1')]: {
            skipLogic: {
              action: 'SKIP',
              filter: {
                join: 'OR',
                rules: [
                  answeredRule(testId('skip-a'), NAME),
                  personRule(testId('skip-b'), NAME),
                ],
              },
            },
          },
          [fixtureStageId('sociogram-1')]: {
            filter: { rules: [answeredRule(testId('filter-a'), NAME)] },
          },
        }),
      });
      await switchOnType(harness, 'person');

      await harness.user.click(attributeCheckbox('person', 'name'));

      expect(
        await screen.findByText(
          '"name" cannot be encrypted while a rule in "Name Generator" compares its answers. Rules are checked without the participant’s passphrase, so that rule could not read the encrypted answers. Remove the rule, or change it to check only whether the attribute is answered.',
        ),
      ).toBeInTheDocument();
      expect(attributeCheckbox('person', 'name')).not.toBeChecked();
    });

    it('refuses to encrypt it, naming the stages whose rules read it', async () => {
      const harness = renderAnonymisation({
        stageId: fixtureStageId('anonymisation-1'),
        registry: anonymisationStageEditor,
        adapter: withStageFields({
          [fixtureStageId('name-generator-1')]: {
            skipLogic: {
              action: 'SKIP',
              filter: { rules: [personRule(testId('skip-a'), NAME)] },
            },
          },
          [fixtureStageId('sociogram-1')]: {
            filter: { rules: [personRule(testId('filter-a'), NAME)] },
          },
        }),
      });
      await switchOnType(harness, 'person');

      await harness.user.click(attributeCheckbox('person', 'name'));

      const refusal = await screen.findByText(
        '"name" cannot be encrypted while 2 rules in "Name Generator" and "Sociogram" compare its answers. Rules are checked without the participant’s passphrase, so those rules could not read the encrypted answers. Remove those rules, or change them to check only whether the attribute is answered.',
      );
      // A notice rather than an alert: nothing is wrong with the protocol, and
      // the tick is fine once the rules are gone.
      expect(refusal.closest('[role]')).toHaveAttribute('role', 'status');
      expect(attributeCheckbox('person', 'name')).not.toBeChecked();
      expect(Object.hasOwn(editorVariable(harness, NAME), 'encrypted')).toBe(
        false,
      );
    });

    /**
     * The logic of a stage's text chooses by the rules of its conditions,
     * which read interview answers too. A rule that compares a function
     * compares the attribute that the function reads, directly or through
     * other functions, and each attribute that Find attribute looks at.
     */
    describe('in a stage’s conditions', () => {
      const CONDITION = testId('condition');
      const FUNCTION = testId('function');
      const INNER = testId('inner-function');
      const nameValue = dynamicValueNameFor({
        kind: 'attribute',
        role: 'node',
        variableId: NAME,
      });
      const comparingFunction = {
        [CONDITION]: {
          rules: [
            {
              id: testId('rule'),
              type: 'function',
              options: { function: FUNCTION, operator: 'EXACTLY', value: 'A' },
            },
          ],
        },
      };
      const refusal =
        '"name" cannot be encrypted while a rule in "Name Generator" compares its answers. Rules are checked without the participant’s passphrase, so that rule could not read the encrypted answers. Remove the rule, or change it to check only whether the attribute is answered.';

      const tickName = async (stageFields: SectionDoc) => {
        const harness = renderAnonymisation({
          stageId: fixtureStageId('anonymisation-1'),
          registry: anonymisationStageEditor,
          adapter: withStageFields({
            [fixtureStageId('name-generator-1')]: stageFields,
          }),
        });
        await switchOnType(harness, 'person');
        await harness.user.click(attributeCheckbox('person', 'name'));
        return harness;
      };

      it('counts a rule that compares its answers', async () => {
        await tickName({
          conditions: {
            [CONDITION]: {
              about: 'node',
              rules: [personRule(testId('rule'), NAME)],
            },
          },
        });
        expect(await screen.findByText(refusal)).toBeInTheDocument();
        expect(attributeCheckbox('person', 'name')).not.toBeChecked();
      });

      it('counts a rule on a function of a function of its answers', async () => {
        await tickName({
          functions: {
            [FUNCTION]: {
              function: 'initials',
              from: {
                value: dynamicValueNameFor({ kind: 'function', id: INNER }),
              },
            },
            [INNER]: {
              function: 'firstLetters',
              count: { number: 2 },
              from: { value: nameValue },
            },
          },
          conditions: comparingFunction,
        });
        expect(await screen.findByText(refusal)).toBeInTheDocument();
        expect(attributeCheckbox('person', 'name')).not.toBeChecked();
      });

      it('counts a rule on Find attribute when it looks at the attribute', async () => {
        await tickName({
          functions: {
            [FUNCTION]: {
              function: 'findAttribute',
              about: 'node',
              search: { text: 'name' },
            },
          },
          conditions: comparingFunction,
        });
        expect(await screen.findByText(refusal)).toBeInTheDocument();
        expect(attributeCheckbox('person', 'name')).not.toBeChecked();
      });

      it('encrypts it when the rule on a function only asks whether there is a result', async () => {
        const harness = await tickName({
          functions: {
            [FUNCTION]: { function: 'initials', from: { value: nameValue } },
          },
          conditions: {
            [CONDITION]: {
              rules: [
                {
                  id: testId('rule'),
                  type: 'function',
                  options: { function: FUNCTION, operator: 'EXISTS' },
                },
              ],
            },
          },
        });
        await waitFor(() =>
          expect(editorVariable(harness, NAME).encrypted).toBe(true),
        );
        expect(screen.queryByText(/cannot be encrypted/)).toBeNull();
      });
    });

    /**
     * A node type's Label and dynamic attributes choose their wording by the
     * type's own conditions, whose rules read the node's answers, and the
     * schema refuses a comparison on an encrypted attribute there too.
     */
    describe('in its node type’s conditions', () => {
      const CONDITION = testId('type-condition');
      const FUNCTION = testId('type-function');

      const tickNameWithType = async (typeFields: SectionDoc) => {
        const harness = renderAnonymisation({
          stageId: fixtureStageId('anonymisation-1'),
          registry: anonymisationStageEditor,
          adapter: withPersonTypeFields(typeFields),
        });
        await switchOnType(harness, 'person');
        await harness.user.click(attributeCheckbox('person', 'name'));
        return harness;
      };

      it('refuses to encrypt it, naming the type whose label or dynamic attributes compare it', async () => {
        await tickNameWithType({
          functions: {
            [FUNCTION]: {
              function: 'initials',
              from: {
                value: dynamicValueNameFor({
                  kind: 'attribute',
                  role: 'node',
                  variableId: NAME,
                }),
              },
            },
          },
          conditions: {
            [CONDITION]: {
              about: 'node',
              join: 'OR',
              rules: [
                personRule(testId('type-rule-a'), NAME),
                {
                  id: testId('type-rule-b'),
                  type: 'function',
                  options: {
                    function: FUNCTION,
                    operator: 'EXACTLY',
                    value: 'A',
                  },
                },
              ],
            },
          },
        });
        expect(
          await screen.findByText(
            '"name" cannot be encrypted while 2 rules in the label or dynamic attributes of the "person" node type compare its answers. Rules are checked without the participant’s passphrase, so those rules could not read the encrypted answers. Remove those rules, or change them to check only whether the attribute is answered.',
          ),
        ).toBeInTheDocument();
        expect(attributeCheckbox('person', 'name')).not.toBeChecked();
      });

      it.each([
        [
          'edge',
          1,
          'a rule in the dynamic attributes of the "knows" edge type compares',
        ],
        [
          'ego',
          2,
          '2 rules in the dynamic attributes of the participant compare',
        ],
        [
          'interview',
          1,
          'a rule in the dynamic attributes of the interview compares',
        ],
      ])(
        'says where in the codebook another owner compares it (%s)',
        (entity, ruleCount, phrase) => {
          expect(
            enIntl.formatMessage(
              anonymisationMessages.attributeUsedByOwnerRule,
              {
                attributeName: 'name',
                entity,
                ruleCount,
                typeName: 'knows',
              },
            ),
          ).toContain(
            `"name" cannot be encrypted while ${phrase} its answers.`,
          );
        },
      );

      it('refuses to encrypt it while a function uses it to choose what it reads', async () => {
        await tickNameWithType({
          functions: {
            [FUNCTION]: {
              function: 'findAttribute',
              about: 'node',
              search: {
                value: dynamicValueNameFor({
                  kind: 'attribute',
                  role: 'node',
                  variableId: NAME,
                }),
              },
            },
          },
        });
        expect(
          await screen.findByText(
            '"name" cannot be encrypted while a function in the label or dynamic attributes of the "person" node type uses its answers to decide which attribute to read. An encrypted answer cannot be read without the participant’s passphrase, so the result of the function would not be known. Choose another value for the function first.',
          ),
        ).toBeInTheDocument();
        expect(attributeCheckbox('person', 'name')).not.toBeChecked();
      });

      it.each([
        [1, 'the dynamic attribute "A" uses its answers'],
        [2, 'the dynamic attributes "A" and "B" use its answers'],
      ])(
        'says which %i dynamic attributes of another type than Text use it',
        (count, phrase) => {
          expect(
            enIntl.formatMessage(
              anonymisationMessages.attributeReadByDynamicAttribute,
              {
                attributeName: 'name',
                count,
                dynamicAttributeNames: count === 1 ? '"A"' : '"A" and "B"',
              },
            ),
          ).toContain(`"name" cannot be encrypted while ${phrase}, because`);
        },
      );

      it('encrypts it when the type’s rules only ask whether it is answered', async () => {
        const harness = await tickNameWithType({
          conditions: {
            [CONDITION]: {
              about: 'node',
              rules: [answeredRule(testId('type-rule'), NAME)],
            },
          },
        });
        await waitFor(() =>
          expect(editorVariable(harness, NAME).encrypted).toBe(true),
        );
        expect(screen.queryByText(/cannot be encrypted/)).toBeNull();
      });
    });

    /**
     * A narrative stage has no filter of its own: each preset narrows the
     * network for itself, and those rules read interview answers too.
     */
    it('counts the rules in a narrative preset’s own filter', async () => {
      const harness = renderAnonymisation({
        stageId: fixtureStageId('anonymisation-1'),
        registry: anonymisationStageEditor,
        adapter: withStageFields({
          [fixtureStageId('narrative-1')]: {
            presets: [
              {
                id: testId('narrative-preset-1'),
                label: { 'en-US': 'Default layout' },
                layout: fixtureLayoutId('layout'),
                filter: {
                  rules: [personRule(testId('preset-a'), NAME)],
                },
              },
            ],
          },
        }),
      });
      await switchOnType(harness, 'person');

      await harness.user.click(attributeCheckbox('person', 'name'));

      expect(
        await screen.findByText(
          '"name" cannot be encrypted while a rule in "Narrative" compares its answers. Rules are checked without the participant’s passphrase, so that rule could not read the encrypted answers. Remove the rule, or change it to check only whether the attribute is answered.',
        ),
      ).toBeInTheDocument();
      expect(attributeCheckbox('person', 'name')).not.toBeChecked();
    });

    /**
     * A panel over an imported file reads the researcher's own rows, which
     * nothing encrypts — so its rules do not stand in the way. One over the
     * interview's own network reads interview answers, and does.
     */
    // The rows of a panel's data file never carry an encrypted attribute,
    // since no column can be mapped to one, so the schema refuses a
    // comparison in every panel's filter, whatever it lists.
    it('counts the rules of every side panel', async () => {
      const harness = renderAnonymisation({
        stageId: fixtureStageId('anonymisation-1'),
        registry: anonymisationStageEditor,
        adapter: withStageFields({
          [fixtureStageId('name-generator-1')]: {
            panels: [
              {
                id: testId('panel-network'),
                title: { 'en-US': 'People already named' },
                dataSource: 'existing',
                filter: {
                  rules: [personRule(testId('panel-a'), NAME)],
                },
              },
              {
                id: testId('panel-roster'),
                title: { 'en-US': 'Roster' },
                dataSource: 'roster_data',
                columnMapping: [
                  { column: 'relationship', variable: RELATIONSHIP_TO_EGO },
                ],
                filter: {
                  rules: [personRule(testId('panel-b'), RELATIONSHIP_TO_EGO)],
                },
              },
            ],
          },
        }),
      });
      await switchOnType(harness, 'person');

      const refusal = (attribute: string) =>
        `"${attribute}" cannot be encrypted while a rule in "Name Generator" compares its answers. Rules are checked without the participant’s passphrase, so that rule could not read the encrypted answers. Remove the rule, or change it to check only whether the attribute is answered.`;
      await harness.user.click(attributeCheckbox('person', 'name'));
      expect(await screen.findByText(refusal('name'))).toBeInTheDocument();

      await harness.user.click(
        attributeCheckbox('person', 'relationship_to_ego'),
      );
      expect(
        await screen.findByText(refusal('relationship_to_ego')),
      ).toBeInTheDocument();
      expect(
        Object.hasOwn(
          editorVariable(harness, RELATIONSHIP_TO_EGO),
          'encrypted',
        ),
      ).toBe(false);
    });

    /**
     * The tick reads the SAVED stages, so a rule only this stage's draft
     * holds does not stop it. That rule is then marked, and keeps the draft
     * from being saved, because the skip logic re-reads the codebook as the
     * editor now shows it, with the tick laid over it.
     */
    it('refuses to save this stage’s own draft rule once its attribute is encrypted', async () => {
      const harness = renderAnonymisation({
        stageId: fixtureStageId('anonymisation-1'),
        registry: anonymisationStageEditor,
        adapter: withStageFields({
          [fixtureStageId('anonymisation-1')]: {
            skipLogic: {
              action: 'SKIP',
              filter: {
                rules: [personRule(testId('skip-a'), RELATIONSHIP_TO_EGO)],
              },
            },
          },
        }),
      });

      await harness.user.click(
        await screen.findByRole('button', { name: /^Edit rule:/ }),
      );
      await screen.findByRole('dialog', { name: 'Construct a Rule' });
      await chooseAttributeById(
        harness.user,
        await waitFor(() => attributeField('Node attribute')),
        NAME,
      );
      await harness.user.selectOptions(
        await screen.findByRole('combobox', { name: /Operator/ }),
        'EXACTLY',
      );
      await harness.user.type(
        await screen.findByRole('textbox', { name: /Attribute value/ }),
        'Ada',
      );
      await harness.user.click(
        screen.getByRole('button', { name: 'Finish and Close' }),
      );
      await waitFor(() =>
        expect(
          screen.queryByRole('dialog', { name: 'Construct a Rule' }),
        ).toBeNull(),
      );

      await switchOnType(harness, 'person');
      await harness.user.click(attributeCheckbox('person', 'name'));
      await waitFor(() =>
        expect(editorVariable(harness, NAME).encrypted).toBe(true),
      );

      expect(
        await screen.findByText(
          'This rule compares the answers to an encrypted attribute. Rules are checked without the participant’s passphrase, so they can only check whether an encrypted attribute is answered. Edit or delete the rule.',
        ),
      ).toBeInTheDocument();
      expect(await harness.submit()).toBeNull();
    });

    /** Unticking is the way out of a protocol that already holds both. */
    it('still lets it be unencrypted', async () => {
      const harness = renderAnonymisation({
        stageId: fixtureStageId('anonymisation-1'),
        registry: anonymisationStageEditor,
        adapter: withStageFields(
          {
            [fixtureStageId('name-generator-1')]: {
              skipLogic: {
                action: 'SKIP',
                filter: { rules: [personRule(testId('skip-a'), NAME)] },
              },
            },
          },
          alreadyProtecting(NAME),
        ),
      });
      await screen.findByRole('group', {
        name: 'Encrypted attributes for person',
      });
      expect(attributeCheckbox('person', 'name')).toBeChecked();

      await harness.user.click(attributeCheckbox('person', 'name'));

      await waitFor(() =>
        expect(Object.hasOwn(editorVariable(harness, NAME), 'encrypted')).toBe(
          false,
        ),
      );
      expect(screen.queryByText(/cannot be encrypted/)).toBeNull();
    });
  });

  /**
   * A data file is stored in the protocol without encryption, so the protocol
   * schema refuses a column mapped to an encrypted attribute. The tick is
   * refused before anything is written, as it is for a rule, rather than left
   * for the stage save to find the whole protocol invalid.
   */
  describe('an attribute that a data file column is mapped to', () => {
    const refusal = (stageNames: string) =>
      `"name" cannot be encrypted while a column of a data file in ${stageNames} is mapped to it. Data files are stored in the protocol without encryption, so their columns cannot be mapped to encrypted attributes. To encrypt this attribute, first map the column to another attribute, or leave the column unmapped.`;

    it('refuses to encrypt it, naming the roster stage that maps a column to it', async () => {
      // The fixture as it is: its roster maps the "name" column to name.
      const harness = renderStageEditor({
        stageId: fixtureStageId('anonymisation-1'),
        registry: anonymisationStageEditor,
      });
      await switchOnType(harness, 'person');

      await harness.user.click(attributeCheckbox('person', 'name'));

      const notice = await screen.findByText(
        refusal('"Name Generator Roster"'),
      );
      expect(notice.closest('[role]')).toHaveAttribute('role', 'status');
      expect(attributeCheckbox('person', 'name')).not.toBeChecked();
      expect(Object.hasOwn(editorVariable(harness, NAME), 'encrypted')).toBe(
        false,
      );
    });

    it('refuses it for a side panel’s mapping too, and allows an attribute that no column is mapped to', async () => {
      const harness = renderAnonymisation({
        stageId: fixtureStageId('anonymisation-1'),
        registry: anonymisationStageEditor,
        adapter: withStageFields({
          [fixtureStageId('name-generator-1')]: {
            panels: [
              {
                id: testId('panel-roster'),
                title: { 'en-US': 'Roster' },
                dataSource: 'roster_data',
                columnMapping: [{ column: 'name', variable: NAME }],
              },
            ],
          },
        }),
      });
      await switchOnType(harness, 'person');

      await harness.user.click(attributeCheckbox('person', 'name'));
      expect(
        await screen.findByText(refusal('"Name Generator"')),
      ).toBeInTheDocument();
      expect(attributeCheckbox('person', 'name')).not.toBeChecked();

      await harness.user.click(
        attributeCheckbox('person', 'relationship_to_ego'),
      );
      await waitFor(() =>
        expect(editorVariable(harness, RELATIONSHIP_TO_EGO).encrypted).toBe(
          true,
        ),
      );
      expect(screen.queryByText(/cannot be encrypted/)).toBeNull();
    });
  });

  /**
   * Nothing is locked while the researcher ticks, so a collaborator holding
   * the type cannot refuse a tick. The stage SAVE is refused by name — as a
   * notice, because a section somebody else is holding is not a fault — and
   * the tick stays in the draft for a later save.
   */
  it('refuses the stage save naming whoever holds the type, and keeps the tick', async () => {
    const harness = renderAnonymisation({
      stageId: fixtureStageId('anonymisation-1'),
      registry: anonymisationStageEditor,
      heldSections: [
        {
          sectionId: sectionId({ kind: 'codebookNode', typeId: PERSON }),
          displayName: 'Robin',
        },
      ],
    });
    await switchOnType(harness, 'person');

    await harness.user.click(attributeCheckbox('person', 'name'));
    expect(screen.queryByText(/Robin/)).toBeNull();
    expect(attributeCheckbox('person', 'name')).toBeChecked();

    expect(await harness.submit()).toBeNull();
    expect(await screen.findByText(/Robin/)).toBeInTheDocument();
    expect(Object.hasOwn(hostVariable(harness, NAME), 'encrypted')).toBe(false);
    expect(editorVariable(harness, NAME).encrypted).toBe(true);
  });

  /**
   * Switching a whole type off is one decision, and it is the only affordance
   * that can reach every attribute of that type at once.
   *
   * A study protecting a dozen attributes of a type is otherwise a dozen
   * clicks to stop protecting, each its own codebook write; and an attribute
   * retyped away from text is not among the checkboxes at all, so nothing else
   * on screen can take its flag off.
   */
  describe('switching a whole type off', () => {
    const openProtecting = (): StageEditorHarness =>
      renderAnonymisation({
        stageId: fixtureStageId('anonymisation-1'),
        registry: anonymisationStageEditor,
        adapter: alreadyProtecting(NAME),
      });

    /** The confirmation this loss is worth, answered. */
    const confirmClear = async (harness: StageEditorHarness): Promise<void> => {
      await harness.user.click(
        await screen.findByRole('button', {
          name: 'Clear encrypted attributes',
        }),
      );
    };

    it('stands open on a type that already protects something', async () => {
      const harness = openProtecting();
      await harness.opened();

      expect(screen.getByRole('switch', { name: 'person' })).toBeChecked();
      await waitFor(() =>
        expect(attributeCheckbox('person', 'name')).toBeChecked(),
      );
    });

    it('un-encrypts every attribute of that type at once', async () => {
      const harness = openProtecting();
      await waitFor(() =>
        expect(attributeCheckbox('person', 'name')).toBeChecked(),
      );
      await harness.user.click(
        attributeCheckbox('person', 'relationship_to_ego'),
      );
      await waitFor(() =>
        expect(editorVariable(harness, RELATIONSHIP_TO_EGO).encrypted).toBe(
          true,
        ),
      );

      await harness.user.click(screen.getByRole('switch', { name: 'person' }));
      await confirmClear(harness);

      await waitFor(() =>
        expect(Object.hasOwn(editorVariable(harness, NAME), 'encrypted')).toBe(
          false,
        ),
      );
      expect(
        Object.hasOwn(
          editorVariable(harness, RELATIONSHIP_TO_EGO),
          'encrypted',
        ),
      ).toBe(false);
      // The panel goes with them: there is nothing left for it to show.
      await waitFor(() =>
        expect(
          screen.queryByRole('group', {
            name: 'Encrypted attributes for person',
          }),
        ).toBeNull(),
      );
    });

    it('leaves them encrypted when the researcher declines', async () => {
      const harness = openProtecting();
      await waitFor(() =>
        expect(attributeCheckbox('person', 'name')).toBeChecked(),
      );

      await harness.user.click(screen.getByRole('switch', { name: 'person' }));
      await harness.user.click(
        await screen.findByRole('button', { name: 'Cancel' }),
      );

      await waitFor(() =>
        expect(
          screen.queryByRole('button', {
            name: 'Clear encrypted attributes',
          }),
        ).toBeNull(),
      );
      expect(editorVariable(harness, NAME).encrypted).toBe(true);
      expect(attributeCheckbox('person', 'name')).toBeChecked();
    });

    /**
     * The sweep is merged over the codebook as it stands when the stage is
     * saved, not against the boxes the researcher was looking at.
     *
     * A collaborator encrypting an attribute while the confirmation is on
     * screen is the case: the researcher has just said no attribute of this
     * type should be encrypted, and a sweep built from the stale view would
     * close the switch over one that still is.
     */
    it('reaches an attribute encrypted while the confirmation was open', async () => {
      const harness = openProtecting();
      await waitFor(() =>
        expect(attributeCheckbox('person', 'name')).toBeChecked(),
      );

      await harness.user.click(screen.getByRole('switch', { name: 'person' }));
      await screen.findByRole('button', {
        name: 'Clear encrypted attributes',
      });

      const person = personDocument(harness);
      harness.receiveCodebookUpdate({
        node: {
          [PERSON]: {
            ...person,
            variables: {
              ...(person.variables as Record<string, unknown>),
              [RELATIONSHIP_TO_EGO]: {
                name: 'relationship_to_ego',
                type: 'text',
                encrypted: true,
              },
            },
          },
        },
      });
      await confirmClear(harness);

      await waitFor(() =>
        expect(
          Object.hasOwn(
            editorVariable(harness, RELATIONSHIP_TO_EGO),
            'encrypted',
          ),
        ).toBe(false),
      );
      expect(Object.hasOwn(editorVariable(harness, NAME), 'encrypted')).toBe(
        false,
      );
    });

    /**
     * The editor going read-only WHILE the confirmation is on screen stops the
     * sweep.
     *
     * The switch is disabled for a spectator, so the only way into this state
     * is to lose the lock between the press and the answer — and the answer is
     * a researcher's, so the window is as long as they take. The stage's
     * read-only state does not reach the codebook: `encrypted` lives in a
     * codebook section with a lock of its own, which the host grants a
     * spectating editor perfectly happily. So the decision has to be re-asked
     * where it is acted on, exactly as a deferred create re-asks whether its
     * slot may still be written (`useCreateAttributeForSlot`'s `liveTarget`).
     */
    it('does not sweep when the editor goes read-only mid-confirmation', async () => {
      const stopWriting = { now: () => undefined as void };
      const harness = renderAnonymisation({
        stageId: fixtureStageId('anonymisation-1'),
        adapter: alreadyProtecting(NAME),
        sections: (
          <UntilTheEditorIsReadOnly
            onStop={(now) => {
              stopWriting.now = now;
            }}
          >
            <EncryptedAttributesSection />
          </UntilTheEditorIsReadOnly>
        ),
      });
      await waitFor(() =>
        expect(attributeCheckbox('person', 'name')).toBeChecked(),
      );

      await harness.user.click(screen.getByRole('switch', { name: 'person' }));
      await screen.findByRole('button', {
        name: 'Clear encrypted attributes',
      });
      act(() => {
        stopWriting.now();
      });
      await confirmClear(harness);

      // Still protected, and the switch still says so: the researcher's
      // decision was never carried out, so the type it was about is untouched.
      await waitFor(() =>
        expect(
          screen.queryByRole('button', {
            name: 'Clear encrypted attributes',
          }),
        ).toBeNull(),
      );
      expect(editorVariable(harness, NAME).encrypted).toBe(true);
      expect(screen.getByRole('switch', { name: 'person' })).toBeChecked();
      // And the researcher is told why, as every other refusal here tells
      // them: a switch that sprang back with nothing said is the one decline
      // they would be left to guess at.
      expect(
        screen.getByText(
          'This stage is read-only, so your change was not made. Somebody else is editing it.',
        ),
      ).toBeInTheDocument();
    });

    /** Switching a type ON is not a decision about any attribute. */
    it('writes nothing when a type is switched on', async () => {
      const harness = openEditor();
      await switchOnType(harness, 'person');

      expect(Object.hasOwn(editorVariable(harness, NAME), 'encrypted')).toBe(
        false,
      );
      expect(
        screen.queryByRole('button', { name: 'Clear encrypted attributes' }),
      ).toBeNull();
    });
  });

  /**
   * A type's switch says what the CODEBOOK says, for as long as the section is
   * open.
   *
   * `Section` holds `open` itself and reads `defaultOpen` only as it mounts,
   * so a switch left to it stops following the codebook the moment it is on
   * screen. That is a mirror, and this section holds none: an attribute a
   * collaborator encrypts on a type whose switch stands off would tell the
   * researcher that type protects nothing while the interview encrypts it, and
   * the only affordance that could clear it is behind the closed switch.
   */
  describe('a type’s switch after a collaborator writes', () => {
    it('shows the researcher that a type now protects something', async () => {
      const harness = openEditor();
      await harness.opened();
      expect(screen.getByRole('switch', { name: 'person' })).not.toBeChecked();

      collaboratorSets(harness, PERSON, NAME, {
        name: 'name',
        type: 'text',
        encrypted: true,
      });

      await waitFor(() =>
        expect(screen.getByRole('switch', { name: 'person' })).toBeChecked(),
      );
      // And the panel the switch controls is on screen, which is where the
      // affordance that could clear it lives.
      expect(attributeCheckbox('person', 'name')).toBeChecked();
    });

    it('closes the switch once a collaborator clears the last flag', async () => {
      const harness = renderAnonymisation({
        stageId: fixtureStageId('anonymisation-1'),
        registry: anonymisationStageEditor,
        adapter: alreadyProtecting(NAME),
      });
      await waitFor(() =>
        expect(attributeCheckbox('person', 'name')).toBeChecked(),
      );

      collaboratorSets(harness, PERSON, NAME, {
        name: 'name',
        type: 'text',
      });

      await waitFor(() =>
        expect(
          screen.getByRole('switch', { name: 'person' }),
        ).not.toBeChecked(),
      );
    });

    /**
     * A panel the researcher opened over a type that protects nothing yet is
     * theirs, and a collaborator's edit to ANOTHER type is not news about it.
     * Re-seeding it would take away the boxes they are about to tick.
     */
    it('leaves a panel the researcher opened over an unprotected type open', async () => {
      const harness = openEditor();
      await switchOnType(harness, 'person');

      collaboratorSets(harness, PERSON, RELATIONSHIP_TO_EGO, {
        name: 'relationship_to_ego',
        type: 'text',
      });
      await waitFor(() =>
        expect(
          personDocument(harness).variables as Record<string, unknown>,
        ).toHaveProperty(RELATIONSHIP_TO_EGO),
      );

      expect(screen.getByRole('switch', { name: 'person' })).toBeChecked();
      expect(
        screen.getByRole('group', { name: 'Encrypted attributes for person' }),
      ).toBeInTheDocument();
    });

    /**
     * The researcher's own tick is not a collaborator's: unticking the last
     * attribute must leave the panel open over the boxes they are working in,
     * exactly as it would if nothing had been written at all.
     */
    it('leaves the panel open when the researcher unticks the last attribute', async () => {
      const harness = renderAnonymisation({
        stageId: fixtureStageId('anonymisation-1'),
        registry: anonymisationStageEditor,
        adapter: alreadyProtecting(NAME),
      });
      await waitFor(() =>
        expect(attributeCheckbox('person', 'name')).toBeChecked(),
      );

      await harness.user.click(attributeCheckbox('person', 'name'));

      await waitFor(() =>
        expect(Object.hasOwn(editorVariable(harness, NAME), 'encrypted')).toBe(
          false,
        ),
      );
      expect(screen.getByRole('switch', { name: 'person' })).toBeChecked();
      expect(attributeCheckbox('person', 'name')).not.toBeChecked();
    });
  });

  it('cannot be toggled by a spectator', async () => {
    // Opened on a protocol that already protects something, so the type's
    // panel stands open and its checkboxes are on screen to be read — which
    // is the only state in which a spectator could try to change one.
    renderAnonymisation({
      stageId: fixtureStageId('anonymisation-1'),
      registry: anonymisationStageEditor,
      readOnly: true,
      adapter: alreadyProtecting(NAME),
    });

    await waitFor(() =>
      expect(attributeCheckbox('person', 'name')).toHaveAttribute(
        'aria-disabled',
        'true',
      ),
    );
    expect(screen.getByRole('switch', { name: 'person' })).toBeDisabled();
  });
});
