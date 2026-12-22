import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';

import type { CodebookSubject } from '../../../protocol-context.ts';
import {
  fixtureTypeId,
  fixtureVariableId,
} from '../../../testing/protocolFixture.ts';
import {
  renderStageEditor,
  type StageEditorHarness,
} from '../../../testing/renderStageEditor.tsx';
import { testVariableId } from '../../../testing/testId.ts';
import { switchOnValidation } from '../../../testing/validationSection.ts';
import CodebookVariableValidationSection from '../CodebookVariableValidationSection.tsx';

const STORY = testVariableId('story');
const RETELLING = testVariableId('retelling');
const DELETED_ATTRIBUTE = testVariableId('deleted-attribute');

const PERSON_TYPE = fixtureTypeId('node', 'person');
const EGO_NAME = fixtureVariableId('ego', 'ego_name');

const EGO: CodebookSubject = { entity: 'ego' };
const EGO_SECTION = sectionId({ kind: 'codebookEgo' });
const PERSON: CodebookSubject = { entity: 'node', type: PERSON_TYPE };

/**
 * The section over one attribute, inside a stage editor.
 *
 * It reads the codebook and writes to it under the stage editor's own host, so
 * it is mounted the way every other section is rather than rendered bare: the
 * point of the surface is that the write reaches the protocol.
 */
const open = (
  subject: CodebookSubject,
  variableId: string | undefined,
  options: Readonly<{ readOnly?: true }> = {},
) =>
  renderStageEditor({
    stageId: 'ego-form-1',
    ...options,
    sections: (
      <CodebookVariableValidationSection
        subject={subject}
        variableId={variableId}
      />
    ),
  });

const COMPONENTS: Readonly<Record<string, string>> = {
  text: 'Text',
  number: 'Number',
  boolean: 'Boolean',
  datetime: 'DatePicker',
};

/**
 * A node type holding two attributes of the kind given.
 *
 * Two, because a comparison rule is the one rule a researcher can switch on
 * and leave unanswered, and it is offered only where another attribute of the
 * same kind could satisfy it.
 */
const personHolding = (
  type: string,
  storyValidation?: Record<string, unknown>,
) => ({
  node: {
    [PERSON_TYPE]: withDefaultNodeLabel({
      name: 'person',
      color: 'node-color-seq-1',
      icon: 'add-a-person',
      shape: { default: 'circle' },
      variables: {
        [STORY]: {
          name: 'story',
          type,
          component: COMPONENTS[type],
          ...(storyValidation === undefined
            ? {}
            : { validation: storyValidation }),
        },
        [RETELLING]: {
          name: 'retelling',
          type,
          component: COMPONENTS[type],
        },
      },
    }),
  },
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const egoValidation = (
  harness: StageEditorHarness,
  variableId: string,
): unknown =>
  Reflect.get(
    harness.hostCodebook().ego?.variables?.[variableId] ?? {},
    'validation',
  );

/** The rules the EDITOR shows for an ego attribute: the protocol's plus the stage's held changes. */
const egoEditorValidation = (
  harness: StageEditorHarness,
  variableId: string,
): unknown =>
  Reflect.get(
    harness.editorCodebook().ego?.variables?.[variableId] ?? {},
    'validation',
  );

const personEditorValidation = (
  harness: StageEditorHarness,
  variableId: string,
): unknown =>
  Reflect.get(
    harness.editorCodebook().node?.[PERSON_TYPE]?.variables?.[variableId] ?? {},
    'validation',
  );

const personValidation = (
  harness: StageEditorHarness,
  variableId: string,
): unknown =>
  Reflect.get(
    harness.hostCodebook().node?.[PERSON_TYPE]?.variables?.[variableId] ?? {},
    'validation',
  );

describe('the rules one codebook attribute’s answers have to satisfy', () => {
  /**
   * Every participant answers a question about themselves exactly once, so
   * there is no second answer for one of theirs to be unique against — the
   * schema's own mask says so, and Architect drops the rule for ego too.
   */
  it('does not offer uniqueness for the participant’s own attributes', async () => {
    const harness = open(EGO, EGO_NAME);

    await switchOnValidation(harness.user);

    expect(
      await screen.findByRole('checkbox', { name: 'Required answer' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', { name: 'Minimum text length' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('checkbox', { name: 'Unique value' }),
    ).not.toBeInTheDocument();
  });

  /**
   * The rules belong to the codebook, but changing them here is part of the
   * researcher's edit of the stage: the editor shows them at once, the protocol
   * only holds them once the stage is saved.
   */
  it('keeps a rule for the attribute it was asked about with the stage, and saves it with the stage', async () => {
    const harness = open(EGO, EGO_NAME);

    await switchOnValidation(harness.user);
    await harness.user.click(
      await screen.findByRole('checkbox', { name: 'Required answer' }),
    );

    expect(egoEditorValidation(harness, EGO_NAME)).toEqual({
      required: true,
    });
    expect(egoValidation(harness, EGO_NAME)).toBeUndefined();

    expect(await harness.submit()).not.toBeNull();
    expect(egoValidation(harness, EGO_NAME)).toEqual({ required: true });
  });

  it('discards a rule with the stage when the stage is cancelled', async () => {
    const harness = open(EGO, EGO_NAME);

    await switchOnValidation(harness.user);
    await harness.user.click(
      await screen.findByRole('checkbox', { name: 'Required answer' }),
    );
    expect(egoEditorValidation(harness, EGO_NAME)).toEqual({
      required: true,
    });

    await harness.cancel();

    expect(egoValidation(harness, EGO_NAME)).toBeUndefined();
  });

  /**
   * Nothing to be ruled is nothing to say: a field with no attribute chosen,
   * or one still holding an attribute a collaborator has deleted, has its own
   * message about that and a rule section beside it would be a second, worse
   * explanation of the same thing.
   */
  it('renders nothing without an attribute to be about', async () => {
    const harness = open(EGO, undefined);

    // The editor is on screen and its lock answered, so nothing here is
    // waiting on a render that has not happened yet.
    await harness.opened();
    expect(
      screen.queryByRole('checkbox', { name: 'Required answer' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('Validation')).not.toBeInTheDocument();
  });

  /**
   * A rule switched on but not yet answered is held on screen rather than in
   * the codebook, so nothing about a COLLABORATOR changing the kind of answer
   * takes it away. Left where it was it is a rule the new kind's rows do not
   * draw and the schema will not accept, so every later change is refused over
   * a row nobody can see and the section silently stops keeping anything.
   */
  it('drops a half-set rule the new kind of answer has no room for', async () => {
    const harness = open(PERSON, STORY);
    harness.receiveCodebookUpdate(personHolding('number'));

    await switchOnValidation(harness.user);
    // Switched on and not answered, so it is held on screen and never
    // written: the codebook still says this attribute has no rules.
    await harness.user.click(
      await screen.findByRole('checkbox', {
        name: 'Less than another attribute',
      }),
    );
    expect(personEditorValidation(harness, STORY)).toBeUndefined();

    harness.receiveCodebookUpdate(personHolding('boolean'));
    await waitFor(() =>
      expect(
        screen.queryByRole('checkbox', {
          name: 'Less than another attribute',
        }),
      ).not.toBeInTheDocument(),
    );

    await harness.user.click(
      await screen.findByRole('checkbox', { name: 'Required answer' }),
    );

    await waitFor(() =>
      expect(personEditorValidation(harness, STORY)).toEqual({
        required: true,
      }),
    );
  });

  /**
   * The rules are the codebook's, but the gesture that changes them is made
   * inside a stage this researcher may only be reading — and a spectator who
   * could still clear an attribute's rules would be writing to the protocol
   * from a surface that told them they could not.
   */
  it('offers no change on a stage this researcher may only read', async () => {
    const harness = open(EGO, EGO_NAME, { readOnly: true });

    harness.receiveCodebookUpdate({
      ego: {
        variables: {
          [EGO_NAME]: {
            name: 'ego_name',
            type: 'text',
            validation: { required: true },
          },
        },
      },
    });
    await harness.opened();
    expect(
      await screen.findByRole('checkbox', { name: 'Required answer' }),
    ).toHaveAttribute('aria-readonly', 'true');
    await harness.user.click(
      screen.getByRole('switch', { name: 'Validation' }),
    );
    expect(
      screen.queryByRole('button', { name: 'Remove the rules' }),
    ).not.toBeInTheDocument();
    expect(egoEditorValidation(harness, EGO_NAME)).toEqual({ required: true });
  });

  it('renders nothing for an attribute the codebook does not have', async () => {
    const harness = open(PERSON, DELETED_ATTRIBUTE);

    await harness.opened();
    expect(
      screen.queryByRole('checkbox', { name: 'Required answer' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('Validation')).not.toBeInTheDocument();
  });
});

/**
 * A rule another editor wrote, in the protocol but NOT yet delivered here.
 *
 * Written straight into the store and deliberately outside `act`, so the
 * channel has not turned and this section is still rendering the rules it read
 * when it opened — which is the state a stage save has to survive.
 */
const collaboratorRules = (
  harness: StageEditorHarness,
  validation: Readonly<Record<string, unknown>>,
): void => {
  const current = harness.host.store.read(EGO_SECTION).document;
  const variables = isRecord(current.variables) ? current.variables : {};
  const ego_name = isRecord(variables[EGO_NAME]) ? variables[EGO_NAME] : {};
  harness.host.store.applyAsCollaborator(EGO_SECTION, {
    ...current,
    variables: { ...variables, [EGO_NAME]: { ...ego_name, validation } },
  });
};

describe('rules changed while a collaborator is changing the same codebook', () => {
  /**
   * The researcher's edit is the KEY they touched. A collaborator's rule on
   * the same attribute, added after this editor opened, is kept when the stage
   * is saved rather than deleted by a map written whole.
   */
  it('keeps a rule a collaborator added, when the stage is saved', async () => {
    const harness = open(EGO, EGO_NAME);

    await switchOnValidation(harness.user);
    collaboratorRules(harness, { minLength: 3 });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Required answer' }));

    expect(await harness.submit()).not.toBeNull();
    expect(egoValidation(harness, EGO_NAME)).toEqual({
      minLength: 3,
      required: true,
    });
  });

  /**
   * The editor shows the rules it holds over the protocol's current ones, so
   * the rule the collaborator added reaches the screen and the NEXT edit is
   * made against it rather than deleting it.
   */
  it('brings the collaborator’s rule to the screen, so the next edit keeps it', async () => {
    const harness = open(EGO, EGO_NAME);

    await switchOnValidation(harness.user);
    collaboratorRules(harness, { minLength: 3 });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Required answer' }));

    await waitFor(() =>
      expect(
        screen.getByRole('checkbox', { name: 'Minimum text length' }),
      ).toBeChecked(),
    );

    fireEvent.click(screen.getByRole('checkbox', { name: 'Required answer' }));

    expect(await harness.submit()).not.toBeNull();
    expect(egoValidation(harness, EGO_NAME)).toEqual({ minLength: 3 });
  });

  /**
   * A rule switched on and straight back off is two edits to the stage's
   * draft; the draft ends where the protocol started, so there is nothing to
   * save for it.
   */
  it('holds nothing when a rule is switched on and straight back off', async () => {
    const harness = open(EGO, EGO_NAME);

    await switchOnValidation(harness.user);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Required answer' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Required answer' }));

    expect(egoEditorValidation(harness, EGO_NAME)).toBeUndefined();
    expect(
      screen.getByRole('checkbox', { name: 'Required answer' }),
    ).not.toBeChecked();
    expect(await harness.submit()).not.toBeNull();
    expect(egoValidation(harness, EGO_NAME)).toBeUndefined();
  });

  /**
   * Nothing is locked while the researcher edits, so a colleague holding the
   * codebook is not met until the stage is saved. The save is refused naming
   * them, the rule stays in the draft, and saving again once they are done
   * lands it.
   */
  it('refuses the stage save naming the colleague holding the codebook, keeps the rule, and saves once they are done', async () => {
    const harness = open(EGO, EGO_NAME);
    await harness.opened();
    const robin = harness.host.asCollaborator({
      sessionId: 'session-2',
      userId: 'user-2',
      displayName: 'Robin',
    });
    await robin.rpcCall('AcquireLock', {
      protocolId: harness.host.protocolId,
      sectionId: EGO_SECTION,
    });

    await switchOnValidation(harness.user);
    await harness.user.click(
      await screen.findByRole('checkbox', { name: 'Required answer' }),
    );
    // No refusal while editing.
    expect(
      screen.queryByText(
        'Robin is currently editing a section needed for this change.',
      ),
    ).not.toBeInTheDocument();

    expect(await harness.submit()).toBeNull();
    expect(
      await screen.findByText(
        'Robin is currently editing a section needed for this change.',
      ),
    ).toBeInTheDocument();
    expect(egoValidation(harness, EGO_NAME)).toBeUndefined();
    expect(egoEditorValidation(harness, EGO_NAME)).toEqual({
      required: true,
    });

    await robin.rpcCall('ReleaseLock', {
      protocolId: harness.host.protocolId,
      sectionId: EGO_SECTION,
    });
    expect(await harness.submit()).not.toBeNull();
    expect(egoValidation(harness, EGO_NAME)).toEqual({ required: true });
  });
});

describe('the rules, while a collaborator is changing the same attribute', () => {
  it('shows a rule a collaborator added', async () => {
    const harness = open(EGO, EGO_NAME);

    await harness.opened();
    expect(
      await screen.findByRole('switch', { name: 'Validation' }),
    ).not.toBeChecked();

    harness.receiveCodebookUpdate({
      ego: {
        variables: {
          [EGO_NAME]: {
            name: 'ego_name',
            type: 'text',
            validation: { required: true },
          },
        },
      },
    });

    // The section comes on with the rule, rather than hiding it.
    await waitFor(() =>
      expect(
        screen.getByRole('checkbox', { name: 'Required answer' }),
      ).toBeChecked(),
    );
    expect(screen.getByRole('switch', { name: 'Validation' })).toBeChecked();
  });

  it('shows the rules a collaborator cleared as off', async () => {
    const harness = open(EGO, EGO_NAME);
    harness.receiveCodebookUpdate({
      ego: {
        variables: {
          [EGO_NAME]: {
            name: 'ego_name',
            type: 'text',
            validation: { required: true },
          },
        },
      },
    });

    await waitFor(() =>
      expect(
        screen.getByRole('checkbox', { name: 'Required answer' }),
      ).toBeChecked(),
    );

    harness.receiveCodebookUpdate({
      ego: {
        variables: {
          [EGO_NAME]: {
            name: 'ego_name',
            type: 'text',
          },
        },
      },
    });

    await waitFor(() =>
      expect(
        screen.getByRole('checkbox', { name: 'Required answer' }),
      ).not.toBeChecked(),
    );
  });

  /** Taking the last rule off leaves no `validation` key, not an empty map. */
  it('takes the key away when the researcher takes the last rule off', async () => {
    const harness = open(EGO, EGO_NAME);
    harness.receiveCodebookUpdate({
      ego: {
        variables: {
          [EGO_NAME]: {
            name: 'ego_name',
            type: 'text',
            validation: { required: true },
          },
        },
      },
    });

    await harness.user.click(
      await screen.findByRole('checkbox', { name: 'Required answer' }),
    );

    await waitFor(() =>
      expect(egoEditorValidation(harness, EGO_NAME)).toBeUndefined(),
    );
    expect(
      screen.getByRole('checkbox', { name: 'Required answer' }),
    ).not.toBeChecked();
  });
});

/**
 * Only SOME of the rules the researcher can see are kept: a half-set one stays
 * on screen ahead of the draft. It holds back no other change, which is kept at
 * once (a field's settings close on a click elsewhere, and take the screen's
 * rules with them), and it stays on screen as that change lands.
 */
describe('a rule on screen that the stage draft has not taken yet', () => {
  it('is kept by the edit that finishes it', async () => {
    const harness = open(PERSON, STORY);
    harness.receiveCodebookUpdate(personHolding('number'));

    await switchOnValidation(harness.user);
    // Switched on with no target yet, so it is held on screen and not kept.
    await harness.user.click(
      await screen.findByRole('checkbox', {
        name: 'Less than another attribute',
      }),
    );
    // Kept at once, although the comparison beside it is not finished.
    await harness.user.click(
      await screen.findByRole('checkbox', { name: 'Required answer' }),
    );
    await waitFor(() =>
      expect(personEditorValidation(harness, STORY)).toEqual({
        required: true,
      }),
    );
    // The unfinished comparison is still on screen after that write lands.
    expect(
      screen.getByRole('checkbox', { name: 'Less than another attribute' }),
    ).toBeChecked();

    await harness.user.click(
      screen.getByRole('combobox', { name: /^Less than another attribute/ }),
    );
    await harness.user.click(
      await screen.findByRole('option', { name: /retelling/ }),
    );

    await waitFor(() =>
      expect(personEditorValidation(harness, STORY)).toEqual({
        lessThanVariable: RETELLING,
        required: true,
      }),
    );
  });
});

describe('a text pattern that is not finished', () => {
  it('keeps no other rule from being kept, and stays on screen as that rule is kept', async () => {
    const harness = open(PERSON, STORY);
    harness.receiveCodebookUpdate(personHolding('text', { minLength: 2 }));

    await harness.user.click(
      await screen.findByRole('checkbox', { name: 'Text pattern' }),
    );
    await harness.user.type(
      screen.getByRole('textbox', { name: 'Regular expression' }),
      '^A',
    );
    // Required answer, changed while the pattern has no hint or error
    // message, is kept with the stage; the pattern is not, yet.
    await harness.user.click(
      screen.getByRole('checkbox', { name: 'Required answer' }),
    );
    await waitFor(() =>
      expect(personEditorValidation(harness, STORY)).toEqual({
        minLength: 2,
        required: true,
      }),
    );
    expect(
      screen.getByRole('checkbox', { name: 'Text pattern' }),
    ).toBeChecked();
    expect(
      screen.getByRole('textbox', { name: 'Regular expression' }),
    ).toHaveValue('^A');
  });
});

/**
 * A host may rule a rule out of its stage, but a rule the codebook already
 * holds can still be taken off — and must stay so while the codebook holds
 * it.
 */
describe('a rule the mounting stage rules out', () => {
  const REASON = 'The stage always records one.';
  const openRulingOut = () =>
    renderStageEditor({
      stageId: 'ego-form-1',
      sections: (
        <CodebookVariableValidationSection
          subject={PERSON}
          variableId={STORY}
          unavailableRules={{ required: REASON }}
        />
      ),
    });
  const holdingRequired = () => personHolding('text', { required: true });

  it('cannot be switched on', async () => {
    const harness = openRulingOut();
    harness.receiveCodebookUpdate(personHolding('text'));

    await switchOnValidation(harness.user);
    const required = await screen.findByRole('checkbox', {
      name: 'Required answer',
    });
    expect(required).toHaveAttribute('aria-disabled', 'true');
    expect(required).toHaveAccessibleDescription(REASON);
    await harness.user.click(required);
    expect(personEditorValidation(harness, STORY)).toBeUndefined();
  });

  it('can be taken off, and put back on, while the codebook holds it', async () => {
    const harness = openRulingOut();
    harness.receiveCodebookUpdate(holdingRequired());
    await harness.opened();

    // On, and explained: the reason belongs beneath the rule while it stands.
    const standing = await screen.findByRole('checkbox', {
      name: 'Required answer',
    });
    expect(standing).toHaveAccessibleDescription(REASON);
    expect(standing).not.toHaveAttribute('aria-disabled');
    await harness.user.click(standing);
    expect(personEditorValidation(harness, STORY)).toBeUndefined();

    // Off in the editor, still held by the protocol until the stage is saved.
    const taken = await screen.findByRole('checkbox', {
      name: 'Required answer',
    });
    expect(taken).not.toBeChecked();
    expect(personValidation(harness, STORY)).toEqual({ required: true });

    expect(await harness.submit()).not.toBeNull();
    expect(personValidation(harness, STORY)).toBeUndefined();
  });
});

const personEditorVariable = (
  harness: StageEditorHarness,
  variableId: string,
): Record<string, unknown> => {
  const variable =
    harness.editorCodebook().node?.[PERSON_TYPE]?.variables?.[variableId];
  return isRecord(variable) ? variable : {};
};

/**
 * A date picker's earliest and latest dates are rules to the participant, so
 * they are drawn with the rules — but the protocol stores them in the
 * attribute's `parameters`, where the interview reads them.
 */
describe('the earliest and latest dates of a date attribute', () => {
  const boundBox = (name: 'earliestDate' | 'latestDate') => {
    const box = document.querySelector<HTMLInputElement>(
      `input[name="validation-value-${name}"]`,
    );
    if (box === null) throw new Error(`no ${name} box`);
    return box;
  };

  it('writes the earliest date to the attribute’s settings, not its rules', async () => {
    const harness = open(PERSON, STORY);
    harness.receiveCodebookUpdate(personHolding('datetime'));

    await switchOnValidation(harness.user);
    await harness.user.click(
      await screen.findByRole('checkbox', { name: 'Earliest date' }),
    );
    fireEvent.change(boundBox('earliestDate'), {
      target: { value: '2020-01-01' },
    });

    await waitFor(() =>
      expect(personEditorVariable(harness, STORY).parameters).toEqual({
        min: '2020-01-01',
      }),
    );
    expect(personEditorVariable(harness, STORY).validation).toBeUndefined();
  });

  it('removes the dates with the rules when the section is switched off, and keeps the resolution', async () => {
    const harness = open(PERSON, STORY);
    harness.receiveCodebookUpdate({
      node: {
        [PERSON_TYPE]: withDefaultNodeLabel({
          name: 'person',
          color: 'node-color-seq-1',
          icon: 'add-a-person',
          shape: { default: 'circle' },
          variables: {
            [STORY]: {
              name: 'story',
              type: 'datetime',
              component: 'DatePicker',
              parameters: { type: 'year', min: '1990', max: '2000' },
              validation: { required: true },
            },
          },
        }),
      },
    });

    const toggle = await screen.findByRole('switch', { name: 'Validation' });
    expect(toggle).toBeChecked();
    await harness.user.click(toggle);
    await harness.user.click(
      await screen.findByRole('button', { name: 'Remove the rules' }),
    );

    await waitFor(() => expect(toggle).not.toBeChecked());
    expect(personEditorVariable(harness, STORY).parameters).toEqual({
      type: 'year',
    });
    expect(personEditorVariable(harness, STORY).validation).toBeUndefined();
  });

  it('keeps an earliest date after the latest one on screen, says why, and does not write it', async () => {
    const harness = open(PERSON, STORY);
    harness.receiveCodebookUpdate({
      node: {
        [PERSON_TYPE]: withDefaultNodeLabel({
          name: 'person',
          color: 'node-color-seq-1',
          icon: 'add-a-person',
          shape: { default: 'circle' },
          variables: {
            [STORY]: {
              name: 'story',
              type: 'datetime',
              component: 'DatePicker',
              parameters: { max: '2000-01-01' },
            },
          },
        }),
      },
    });

    await harness.user.click(
      await screen.findByRole('checkbox', { name: 'Earliest date' }),
    );
    fireEvent.change(boundBox('earliestDate'), {
      target: { value: '2020-01-01' },
    });

    expect(boundBox('earliestDate')).toHaveValue('2020-01-01');
    // The pair is out of order, which the latest date's row says.
    await waitFor(() =>
      expect(boundBox('latestDate')).toHaveAttribute('aria-invalid', 'true'),
    );
    expect(personEditorVariable(harness, STORY).parameters).toEqual({
      max: '2000-01-01',
    });
  });

  it('draws no date rows for an attribute collected with the relative date picker', async () => {
    const harness = open(PERSON, STORY);
    harness.receiveCodebookUpdate({
      node: {
        [PERSON_TYPE]: withDefaultNodeLabel({
          name: 'person',
          color: 'node-color-seq-1',
          icon: 'add-a-person',
          shape: { default: 'circle' },
          variables: {
            [STORY]: {
              name: 'story',
              type: 'datetime',
              component: 'RelativeDatePicker',
            },
          },
        }),
      },
    });

    await switchOnValidation(harness.user);
    expect(
      screen.queryByRole('checkbox', { name: 'Earliest date' }),
    ).not.toBeInTheDocument();
  });
});
