import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';

import {
  unvalidatedElsewhereMessage,
  validatedElsewhereMessage,
} from '../../../codebook/variableValidation.ts';
import {
  attributeField,
  awaitOfferedAttributes,
  chooseAttributeById,
  createRowIn,
  inventAttribute,
  offeredAttributes,
  unavailableReason,
} from '../../../testing/attributePicker.ts';
import { readMessage } from '../../../testing/i18n.ts';
import { MINTED_ID } from '../../../testing/mintedId.ts';
import {
  fixtureOptionId,
  fixtureTypeId,
  fixtureVariableId,
} from '../../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../../testing/renderStageEditor.tsx';
import { switchOnValidation } from '../../../testing/validationSection.ts';
import {
  addEdgeType,
  addPersonVariable,
  addRow,
  collectInAnAlterForm,
  composerHolding,
  composerInAnotherStage,
  edgeFormFieldsOf,
  edgesOf,
  highlightInASociogram,
  nodeFormFieldsOf,
  openRow,
  retypePersonVariable,
  personEntry,
} from './composerFixtures.tsx';

const PERSON = fixtureTypeId('node', 'person');
const FAMILY_MEMBER = fixtureTypeId('node', 'family member');
const KNOWS = fixtureTypeId('edge', 'knows');
const FAMILY_EDGE = fixtureTypeId('edge', 'family_edge');
const personVariable = (name: string) =>
  fixtureVariableId({ entity: 'node', typeName: 'person' }, name);
const CONTACT_TYPE = personVariable('contactType');
const AGE = personVariable('age');
const COMPOSER_NAME = personVariable('composerName');
const RELATIONSHIP_TO_EGO = personVariable('relationship_to_ego');
const FLAGGED = personVariable('flagged');
const HIGHLIGHTED = personVariable('highlighted');
const LOCATION = personVariable('location');
const EDGE_NOTES = fixtureVariableId(
  { entity: 'edge', typeName: 'knows' },
  'edgeNotes',
);
/** Attributes and types the tests add, or that the codebook has lost. */
const NOTES = testVariableId('notes');
const CIRCLE = testVariableId('circle');
const REGION = testVariableId('region');
const IS_ACTIVE = testVariableId('isActive');
const FORMER_ATTRIBUTE = testVariableId('former_attribute');
const FORMER_EDGE = testTypeId('former_edge');
const MET_ON = testVariableId('metOn');
const BORN_ON = testVariableId('bornOn');
const MOVED_ON = testVariableId('movedOn');
const IS_KIN = testVariableId('isKin');
const IS_CLOSE = testVariableId('isClose');
const IS_PINNED = testVariableId('isPinned');

const KNOWS_ENTRY = {
  id: testId('composer-edge-1'),
  subject: { entity: 'edge', type: KNOWS },
  label: { 'en-US': 'Knows' },
};

/**
 * The field one attribute is chosen in, by the label of the question it
 * answers.
 *
 * A scope rather than a control: every attribute here is picked in a window
 * the field's trigger opens, so everything a test does to a picker it does
 * through the field. The row's own field is labelled "Attribute", which no
 * other label on these sections is.
 */
const picker = (label: string): HTMLElement => attributeField(label);

const addOption = async (
  harness: ReturnType<typeof renderStageEditor>,
  label: string,
  value: string,
) => {
  await harness.user.click(
    screen.getByRole('button', { name: 'Create new option' }),
  );
  await harness.user.type(
    await screen.findByRole('textbox', { name: 'Label' }),
    label,
  );
  await harness.user.type(
    screen.getByRole('textbox', { name: 'Value' }),
    value,
  );
  await harness.user.click(
    screen.getByRole('button', { name: 'Finish editing option' }),
  );
};

/** A date picker's earliest or latest date box, in the validation rows. */
const dateBox = (key: 'earliestDate' | 'latestDate'): HTMLInputElement => {
  const box = document.querySelector<HTMLInputElement>(
    `input[name="validation-value-${key}"]`,
  );
  if (box === null) throw new Error(`no ${key} box`);
  return box;
};

/** Opens the attribute picker of a comparison rule, and gives its list. */
const openTargets = async (
  user: ReturnType<typeof renderStageEditor>['user'],
  rule: string,
): Promise<HTMLElement> => {
  await user.click(
    screen.getByRole('combobox', { name: new RegExp(`^${rule}`) }),
  );
  return screen.findByRole('listbox');
};

/**
 * Whether the comparison list offers this attribute as unavailable. A target
 * that would make the rules impossible to satisfy is listed with its reason,
 * not left out.
 */
const isUnavailable = (listbox: HTMLElement, name: string): boolean =>
  within(listbox)
    .getByRole('option', { name: new RegExp(`^${name}`) })
    .getAttribute('aria-disabled') === 'true';

describe('what a network composer lets the participant build', () => {
  it('saves a stage whose connections and forms are configured, unchanged', async () => {
    const harness = renderStageEditor(
      composerHolding({
        convexHullVariable: CONTACT_TYPE,
        nodes: [
          personEntry({
            form: {
              fields: [
                {
                  id: testId('field-1'),
                  variable: AGE,
                  component: 'Number',
                  label: { 'en-US': 'age' },
                },
              ],
            },
          }),
        ],
        edges: [
          {
            ...KNOWS_ENTRY,
            form: {
              fields: [
                {
                  id: testId('edge-field-1'),
                  variable: EDGE_NOTES,
                  component: 'TextArea',
                  label: { 'en-US': 'edgeNotes' },
                },
              ],
            },
          },
        ],
      }),
    );

    const saved = await harness.roundTrip({
      unowned: ['subject', 'background'],
    });
    // Read back as well as compared: a round trip that agreed about an empty
    // document would otherwise pass.
    expect(nodeFormFieldsOf(saved.stageDocument)).toHaveLength(1);
    expect(
      edgeFormFieldsOf(edgesOf(saved.stageDocument)[0] ?? {}),
    ).toHaveLength(1);
  });

  it('shows the researcher what each of those forms asks', async () => {
    renderStageEditor(
      composerHolding({
        nodes: [
          personEntry({
            form: {
              fields: [
                {
                  id: testId('field-1'),
                  variable: AGE,
                  component: 'Number',
                  label: { 'en-US': 'How old are they?' },
                },
              ],
            },
          }),
        ],
        edges: [
          {
            ...KNOWS_ENTRY,
            form: {
              fields: [
                {
                  id: testId('edge-field-1'),
                  variable: EDGE_NOTES,
                  component: 'TextArea',
                  label: { 'en-US': 'Anything else?' },
                },
              ],
            },
          },
        ],
      }),
    );

    expect(await screen.findByText('How old are they?')).toBeInTheDocument();
    expect(screen.getByText('Anything else?')).toBeInTheDocument();
    // Each list is named by the connection type it belongs to, so a researcher
    // reading two forms at once can tell which is which.
    expect(screen.getByText('Edge Attributes — knows')).toBeInTheDocument();
  });

  /**
   * A connection entry is more than the type it names: it carries an id of its
   * own, which is what the schema requires and what keeps the entry's own
   * questions with it across a reorder.
   */
  it('gives a newly drawable connection type an identity of its own', async () => {
    const harness = renderStageEditor(composerHolding({}));

    const dialog = await addRow(harness, 'Add a connection type');
    await harness.user.click(dialog.getByRole('radio', { name: 'knows' }));
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const saved = await harness.submit();
    // Read whole rather than matched: a form key on an entry nobody has asked
    // a question of yet is a configured form holding nothing, which is not
    // what "the participant may draw this" means.
    // The words participants pick it by start as the type's name.
    expect(edgesOf(saved?.stageDocument ?? {})).toEqual([
      {
        id: expect.any(String) as unknown as string,
        subject: { entity: 'edge', type: KNOWS },
        label: { 'en-US': 'knows' },
      },
    ]);
  });

  /**
   * The protocol schema refuses duplicate types in `edges`, and the interview
   * resolves a selected connection's form BY type — so a second entry for one
   * type would carry questions nothing could ever reach.
   */
  it('refuses a second entry for a connection type it already draws', async () => {
    const harness = renderStageEditor(
      composerHolding({ edges: [KNOWS_ENTRY] }),
    );

    const dialog = await addRow(harness, 'Add a connection type');
    await harness.user.click(dialog.getByRole('radio', { name: 'knows' }));
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));

    expect(
      await dialog.findByText(/already draws this kind of connection/),
    ).toBeInTheDocument();
    // The dialog stays open holding the draft, so the researcher can change it
    // rather than losing what they entered.
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  /**
   * A row the researcher opens and leaves alone saves on the first Save.
   *
   * The dialog seeds every field from the row document, so a field restating
   * what the document already holds has nothing to add — and one restating it
   * as a fresh object re-registers itself on every render, which marks the
   * untouched row dirty and drops the submission the researcher just made.
   */
  it('closes on the first Save when an existing connection type is unchanged', async () => {
    const harness = renderStageEditor(
      composerHolding({ edges: [KNOWS_ENTRY] }),
    );

    const dialog = await openRow(harness, 'Edit connection type');
    // The row opens on what it holds, which is the whole of what a save
    // unchanged has to put back.
    expect(dialog.getByRole('radio', { name: 'knows' })).toBeChecked();
    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    const saved = await harness.submit();
    expect(edgesOf(saved?.stageDocument ?? {})).toEqual([KNOWS_ENTRY]);
  });

  /**
   * A form is the questions asked about ONE kind of connection, so it does not
   * survive the entry being pointed at another kind: every field records an
   * attribute of the type the entry used to name, and the new type does not
   * have them.
   *
   * The row dialog renders the type and nothing else, so the form is a value
   * the submit never saw — kept by the rule that an editor may not delete what
   * it did not render, which is why this is the section's own business.
   */
  it('drops a connection’s questions when the entry is pointed at another type', async () => {
    const harness = renderStageEditor(
      composerHolding({
        edges: [
          {
            ...KNOWS_ENTRY,
            form: {
              fields: [
                {
                  id: testId('edge-field-1'),
                  variable: EDGE_NOTES,
                  component: 'TextArea',
                  label: { 'en-US': 'Anything else?' },
                },
              ],
            },
          },
        ],
      }),
    );
    expect(await screen.findByText('Anything else?')).toBeInTheDocument();

    const dialog = await openRow(harness, 'Edit connection type');
    await harness.user.click(
      dialog.getByRole('radio', { name: 'family_edge' }),
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    // On screen first: the list under the entry is what the researcher reads,
    // and a question about the old type still standing there is the damage.
    await waitFor(() =>
      expect(screen.queryByText('Anything else?')).not.toBeInTheDocument(),
    );
    const saved = await harness.submit();
    // The words that named the old type go with it.
    expect(edgesOf(saved?.stageDocument ?? {})).toEqual([
      {
        id: KNOWS_ENTRY.id,
        subject: { entity: 'edge', type: FAMILY_EDGE },
        label: { 'en-US': 'family_edge' },
      },
    ]);
  });

  /**
   * The same act, for an entry that arrived naming no type at all.
   *
   * `edges` tolerates one — the preview names it, and `ConnectionForms` shows
   * nothing for it — so its questions are invisible until the researcher gives
   * it a type, and answering "unchanged" for it saved a form recording
   * attributes the chosen type does not have.
   */
  it('drops them for an entry that arrived naming no type', async () => {
    const harness = renderStageEditor(
      composerHolding({
        edges: [
          {
            id: testId('composer-edge-1'),
            form: {
              fields: [
                {
                  id: testId('edge-field-1'),
                  variable: EDGE_NOTES,
                  component: 'TextArea',
                  label: { 'en-US': 'Anything else?' },
                },
              ],
            },
          },
        ],
      }),
    );

    const dialog = await openRow(harness, 'Edit connection type');
    await harness.user.click(
      dialog.getByRole('radio', { name: 'family_edge' }),
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    // The questions were invisible while the entry had no type, so the list
    // arriving with them under the new one is what the researcher sees.
    expect(screen.queryByText('Anything else?')).not.toBeInTheDocument();
    const saved = await harness.submit();
    expect(edgesOf(saved?.stageDocument ?? {})).toEqual([
      {
        id: testId('composer-edge-1'),
        subject: { entity: 'edge', type: FAMILY_EDGE },
        label: { 'en-US': 'family_edge' },
      },
    ]);
  });

  /**
   * What it drops is said. The dialog shows the connection type and nothing
   * else, so the questions go from a list the researcher cannot see while they
   * press Save — and this section reports it the way the rules editor reports
   * rules a change of kind takes away.
   */
  it('says how many questions a re-pointed connection lost', async () => {
    const harness = renderStageEditor(
      composerHolding({
        edges: [
          {
            ...KNOWS_ENTRY,
            form: {
              fields: [
                {
                  id: testId('edge-field-1'),
                  variable: EDGE_NOTES,
                  component: 'TextArea',
                  label: { 'en-US': 'Anything else?' },
                },
              ],
            },
          },
        ],
      }),
    );
    expect(await screen.findByText('Anything else?')).toBeInTheDocument();

    const dialog = await openRow(harness, 'Edit connection type');
    await harness.user.click(
      dialog.getByRole('radio', { name: 'family_edge' }),
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));

    const notice = await screen.findByText(
      'Pointing this connection at another kind removed the question it asked: it recorded an attribute the new kind does not have.',
    );
    // In a live region, so it is announced rather than only drawn.
    expect(notice.closest('[aria-live]')).not.toBeNull();
  });

  /**
   * And says it again for the next one.
   *
   * Two re-points that each take one question away say the same sentence, and
   * a live region whose text has not changed announces nothing — so the second
   * removal was silent to the reader this notice is for. Asserted as the
   * element rather than the words: what a live region reports is a change to
   * its content, which the same node standing there is not.
   */
  it('says it again when the next re-point takes as many', async () => {
    const harness = renderStageEditor(
      composerHolding({
        edges: [
          {
            ...KNOWS_ENTRY,
            form: {
              fields: [
                {
                  id: testId('edge-field-1'),
                  variable: EDGE_NOTES,
                  component: 'TextArea',
                  label: { 'en-US': 'Anything else?' },
                },
              ],
            },
          },
          {
            id: testId('composer-edge-2'),
            subject: { entity: 'edge', type: FAMILY_EDGE },
            label: { 'en-US': 'Connection' },
            form: {
              fields: [
                {
                  id: testId('edge-field-2'),
                  variable: IS_ACTIVE,
                  component: 'Boolean',
                  label: { 'en-US': 'Still in touch?' },
                },
              ],
            },
          },
        ],
      }),
    );
    // A third kind to move the first entry to, so the second entry's own type
    // is free for it afterwards.
    addEdgeType(harness, 'colleague_edge');

    const first = await openRow(harness, 'Edit connection type');
    await harness.user.click(
      await first.findByRole('radio', { name: 'colleague_edge' }),
    );
    await harness.user.click(first.getByRole('button', { name: 'Save' }));
    const dropped =
      'Pointing this connection at another kind removed the question it asked: it recorded an attribute the new kind does not have.';
    const announced = await screen.findByText(dropped);

    const second = await openRow(harness, 'Edit connection type', 1);
    await harness.user.click(second.getByRole('radio', { name: 'knows' }));
    await harness.user.click(second.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.getByText(dropped)).not.toBe(announced));
  });

  /**
   * The same rule one row down: a form field naming an attribute the codebook
   * has lost is a reference only the researcher can repair, and the row read
   * "Empty field" — which says the field asks for nothing at all. Its caption
   * stays, and the lost reference is named under it.
   */
  it('names the attribute a form field has lost, rather than reading as empty', async () => {
    renderStageEditor(
      composerHolding({
        nodes: [
          personEntry({
            form: {
              fields: [
                {
                  id: testId('field-1'),
                  variable: FORMER_ATTRIBUTE,
                  component: 'Text',
                  label: { 'en-US': 'What did they do?' },
                },
              ],
            },
          }),
        ],
      }),
    );

    expect(await screen.findByText('What did they do?')).toBeInTheDocument();
    expect(
      screen.getByText(
        `${FORMER_ATTRIBUTE} — this attribute is no longer in the codebook`,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText('Empty field')).not.toBeInTheDocument();
  });

  /**
   * The list renders from the value rather than from the codebook, so a type a
   * collaborator deletes is still on screen and can still be taken out. Hidden,
   * the only way out would be deleting the whole stage.
   */
  it('shows a connection type the codebook has lost, so it can be taken out', async () => {
    renderStageEditor(
      composerHolding({
        edges: [
          {
            id: testId('gone-1'),
            subject: { entity: 'edge', type: FORMER_EDGE },
            label: { 'en-US': 'Connection' },
          },
        ],
      }),
    );

    expect(
      await screen.findByText(
        `${FORMER_EDGE} — this edge type is no longer in the codebook`,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Delete connection type' }),
    ).toBeEnabled();
  });

  /**
   * Removing an entry removes the questions asked about that kind of
   * connection, so it is asked about before it happens.
   */
  it('asks before a connection type goes, and keeps it when the answer is no', async () => {
    const harness = renderStageEditor(
      composerHolding({ edges: [KNOWS_ENTRY] }),
    );

    await harness.user.click(
      await screen.findByRole('button', { name: 'Delete connection type' }),
    );
    // The question names what is going, in the list's own noun.
    expect(
      await screen.findByText('Delete this connection type?'),
    ).toBeInTheDocument();
    await harness.user.click(
      await screen.findByRole('button', { name: 'Cancel' }),
    );

    // The row's own control and the confirmation's read the same now, so it is
    // the question that says the confirmation went — the row survives it.
    await waitFor(() =>
      expect(
        screen.queryByText('Delete this connection type?'),
      ).not.toBeInTheDocument(),
    );
    expect(
      screen.getByRole('button', { name: 'Delete connection type' }),
    ).toBeInTheDocument();
    const saved = await harness.submit();
    expect(edgesOf(saved?.stageDocument ?? {})).toHaveLength(1);
  });

  /**
   * The form lands on the entry whose type it was made for, and on no other.
   * Two entries sharing an id is no longer something a protocol may hold (every
   * id is unique across a protocol), so the entries here are told apart by id
   * and type, and the second one must stay without questions.
   */
  it('writes a form into the connection type it belongs to, and no other', async () => {
    const harness = renderStageEditor(
      composerHolding({
        edges: [
          {
            id: testId('knows-entry'),
            subject: { entity: 'edge', type: KNOWS },
            label: { 'en-US': 'Connection' },
          },
          {
            id: testId('family-entry'),
            subject: { entity: 'edge', type: FAMILY_EDGE },
            label: { 'en-US': 'Connection' },
          },
        ],
      }),
    );

    await harness.user.click(
      await screen.findByRole('button', {
        name: 'Create new attribute for knows',
      }),
    );
    const dialog = within(await screen.findByRole('dialog'));
    await chooseAttributeById(harness.user, picker('Attribute'), EDGE_NOTES);
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const saved = await harness.submit();
    const entries = edgesOf(saved?.stageDocument ?? {});
    expect(edgeFormFieldsOf(entries[0] ?? {})).toHaveLength(1);
    expect(edgeFormFieldsOf(entries[1] ?? {})).toHaveLength(0);
  });

  /**
   * A form with nothing in it is spelled by the key not being there. An empty
   * one says something else — a configured form holding nothing — which the
   * researcher did not author.
   */
  it('takes a connection’s form away when its last question goes', async () => {
    const harness = renderStageEditor(
      composerHolding({
        edges: [
          {
            ...KNOWS_ENTRY,
            form: {
              fields: [
                {
                  id: testId('edge-field-1'),
                  variable: EDGE_NOTES,
                  component: 'TextArea',
                  label: { 'en-US': 'edgeNotes' },
                },
              ],
            },
          },
        ],
      }),
    );

    await harness.user.click(
      await screen.findByRole('button', { name: 'Delete form field' }),
    );
    await harness.user.click(
      await screen.findByRole('button', { name: 'Delete form field' }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Delete form field' }),
      ).not.toBeInTheDocument(),
    );

    const saved = await harness.submit();
    expect(edgesOf(saved?.stageDocument ?? {})[0]).not.toHaveProperty('form');
  });

  /**
   * The control belongs to the FIELD here rather than to the codebook
   * attribute, which is the whole point of this interface — but it starts from
   * the codebook's own answer, because that is what the researcher already
   * decided the attribute looks like everywhere else.
   */
  it('asks something about each node, with the control the attribute already uses', async () => {
    const harness = renderStageEditor(composerHolding({}));

    const dialog = await addRow(harness, 'Create new node attribute');
    await chooseAttributeById(harness.user, picker('Attribute'), COMPOSER_NAME);
    await waitFor(() =>
      expect(
        dialog.getByRole('combobox', { name: 'Input control' }),
      ).toHaveValue('Text'),
    );
    await harness.user.selectOptions(
      dialog.getByRole('combobox', { name: 'Input control' }),
      'TextArea',
    );
    // The caption starts as the attribute's name, and the researcher's own
    // words replace it.
    const question = dialog.getByRole('textbox', { name: 'Question' });
    await waitFor(() => expect(question.textContent).toBe('composerName'));
    await harness.user.clear(question);
    await harness.user.type(question, 'Who?');
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const saved = await harness.submit();
    // Read whole: a hint switch the researcher never touched is written by its
    // absence, and a field carrying `showValidationHints: false` says nothing
    // its absence did not already say.
    expect(nodeFormFieldsOf(saved?.stageDocument ?? {})).toEqual([
      {
        id: expect.any(String) as unknown as string,
        variable: COMPOSER_NAME,
        component: 'TextArea',
        label: { 'en-US': 'Who?' },
      },
    ]);
    // And the codebook is untouched: the same attribute goes on being a single
    // line box wherever else the protocol asks for it.
    expect(
      harness.hostCodebook().node?.[PERSON]?.variables?.[COMPOSER_NAME],
    ).toMatchObject({ component: 'Text' });
  });

  /**
   * The attribute's name is plain text and the caption is markdown, so the
   * name is written escaped: an underscore in it is shown as typed rather than
   * read as emphasis. The caption follows a later pick only while it is still
   * the name it was given.
   */
  it('captions a field with its attribute’s name, until the researcher writes one', async () => {
    const harness = renderStageEditor(composerHolding({}));

    const dialog = await addRow(harness, 'Create new node attribute');
    // Picking an attribute changes what the caption can show, which rebuilds
    // its editor: find the box afresh each time.
    const question = () => dialog.getByRole('textbox', { name: 'Question' });
    expect(question().textContent).toBe('');

    await chooseAttributeById(harness.user, picker('Attribute'), AGE);
    await waitFor(() => expect(question().textContent).toBe('age'));

    await chooseAttributeById(
      harness.user,
      picker('Attribute'),
      RELATIONSHIP_TO_EGO,
    );
    await waitFor(() =>
      expect(question().textContent).toBe('relationship_to_ego'),
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(screen.getByText('relationship_to_ego')).toBeVisible();
    expect(screen.queryByText(/relationship\\_to/)).not.toBeInTheDocument();

    const saved = await harness.submit();
    expect(nodeFormFieldsOf(saved?.stageDocument ?? {})[0]).toMatchObject({
      variable: RELATIONSHIP_TO_EGO,
      label: { 'en-US': 'relationship\\_to\\_ego' },
    });

    const editing = await openRow(harness, 'Edit form field');
    const caption = () => editing.getByRole('textbox', { name: 'Question' });
    await harness.user.clear(caption());
    await harness.user.type(caption(), 'How old are they?');
    await chooseAttributeById(harness.user, picker('Attribute'), AGE);
    await waitFor(() =>
      expect(
        editing.getByRole('combobox', { name: 'Input control' }),
      ).toHaveValue('Number'),
    );
    expect(caption().textContent).toBe('How old are they?');
  });

  it('refuses a field whose question has been emptied', async () => {
    const harness = renderStageEditor(composerHolding({}));

    const dialog = await addRow(harness, 'Create new node attribute');
    await chooseAttributeById(harness.user, picker('Attribute'), AGE);
    const question = dialog.getByRole('textbox', { name: 'Question' });
    await waitFor(() => expect(question.textContent).toBe('age'));
    await harness.user.clear(question);
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));

    expect(
      await dialog.findByText(
        'Write what the participant is asked for this field.',
      ),
    ).toBeVisible();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  /**
   * Repointed, the control follows the new attribute rather than staying where
   * the last one left it.
   *
   * Two text attributes the codebook asks for with DIFFERENT controls, because
   * a fixture where every text attribute is a single-line box cannot tell a
   * control that followed the rebinding from one that was simply never moved
   * — and the row is reading its own held control first from the moment an
   * invention it completes has to keep one.
   */
  it('follows a rebinding to the control the codebook asks for', async () => {
    const harness = renderStageEditor(composerHolding({}));
    addPersonVariable(harness, NOTES, {
      name: 'notes',
      type: 'text',
      component: 'TextArea',
    });

    const dialog = await addRow(harness, 'Create new node attribute');
    await chooseAttributeById(harness.user, picker('Attribute'), COMPOSER_NAME);
    const control = await dialog.findByRole('combobox', {
      name: 'Input control',
    });
    await waitFor(() => expect(control).toHaveValue('Text'));

    await chooseAttributeById(harness.user, picker('Attribute'), NOTES);

    await waitFor(() => expect(control).toHaveValue('TextArea'));
  });

  /**
   * The grouping is written straight onto the node as the participant lassoes
   * and taps, and a form field collects through the codebook's rules. Two
   * writers of opposite classes on one attribute is what the schema's own
   * role-conflict rule refuses.
   */
  it('stops offering the grouping attribute to the node form', async () => {
    const harness = renderStageEditor(
      composerHolding({
        convexHullVariable: CONTACT_TYPE,
      }),
    );

    await addRow(harness, 'Create new node attribute');
    const offered = await offeredAttributes(harness.user, picker('Attribute'));
    expect(offered).not.toContain(CONTACT_TYPE);
    // And something nothing on this stage claims still is, so the case is
    // about the grouping rather than about an empty list.
    expect(offered).toContain(AGE);
  });

  /**
   * And the grouping picked in THIS edit, which nothing has saved yet: the
   * row's picker reads the stage form as well as the protocol, so an attribute
   * the researcher chose as the grouping a moment ago is already out of the
   * list a form field is chosen from — before either half of the conflict
   * reaches the protocol for the schema to refuse.
   */
  it('stops offering a grouping attribute chosen in this edit', async () => {
    const harness = renderStageEditor(composerHolding({}));
    // An attribute NO stage in the protocol claims, so the only thing that can
    // take it out of the form's list is the pick made here. The fixture's two
    // categorical attributes are each claimed by a bin stage already, which
    // would leave the case passing whether the grouping was picked or not.
    addPersonVariable(harness, CIRCLE, {
      name: 'circle',
      type: 'categorical',
      options: [
        {
          id: testId('option/circle/inner'),
          label: { 'en-US': 'Inner' },
          value: 'inner',
        },
        {
          id: testId('option/circle/outer'),
          label: { 'en-US': 'Outer' },
          value: 'outer',
        },
      ],
    });

    const grouping = await waitFor(() =>
      picker('Create or select a categorical attribute for grouping'),
    );
    await awaitOfferedAttributes(harness.user, grouping, (offered) =>
      expect(offered).toContain(CIRCLE),
    );
    await chooseAttributeById(harness.user, grouping, CIRCLE);

    await addRow(harness, 'Create new node attribute');
    const offered = await offeredAttributes(harness.user, picker('Attribute'));
    expect(offered).not.toContain(CIRCLE);
    // And something nothing on this stage claims still is, so the case is
    // about the pick rather than about an empty list.
    expect(offered).toContain(AGE);
  });

  it('stops offering an attribute the node form collects to the grouping', async () => {
    const harness = renderStageEditor(
      composerHolding({
        nodes: [
          personEntry({
            form: {
              fields: [
                {
                  id: testId('field-1'),
                  variable: CONTACT_TYPE,
                  label: { 'en-US': 'contactType' },
                  component: 'CheckboxGroup',
                },
              ],
            },
          }),
        ],
      }),
    );
    // A second attribute of the same kind, so the list still has something in
    // it: the case is about what the grouping stops offering, not about a
    // control with nothing to offer at all.
    addPersonVariable(harness, CIRCLE, {
      name: 'circle',
      type: 'categorical',
      options: [
        {
          id: testId('option/circle/inner'),
          label: { 'en-US': 'Inner' },
          value: 'inner',
        },
        {
          id: testId('option/circle/outer'),
          label: { 'en-US': 'Outer' },
          value: 'outer',
        },
      ],
    });

    const grouping = await waitFor(() =>
      picker('Create or select a categorical attribute for grouping'),
    );
    await awaitOfferedAttributes(harness.user, grouping, (offered) =>
      expect(offered).toContain(CIRCLE),
    );
    expect(await offeredAttributes(harness.user, grouping)).not.toContain(
      CONTACT_TYPE,
    );
  });

  /**
   * A protocol can ARRIVE holding two fields on one attribute — an import, a
   * migration, an older tool — and the schema's own `uniqueFormFieldVariables`
   * refuses it. The picker cannot catch that one: it offers back whatever the
   * row is holding, because a picker that dropped its own value would blank
   * the control and write the blank over the reference the researcher has to
   * resolve. So the save does.
   */
  it('refuses a field that arrived recording what a sibling already records', async () => {
    const harness = renderStageEditor(
      composerHolding({
        nodes: [
          personEntry({
            form: {
              fields: [
                {
                  id: testId('field-1'),
                  variable: AGE,
                  component: 'Number',
                  label: { 'en-US': 'age' },
                },
                {
                  id: testId('field-2'),
                  variable: AGE,
                  component: 'Number',
                  label: { 'en-US': 'age' },
                },
              ],
            },
          }),
        ],
      }),
    );

    const dialog = await openRow(harness, 'Edit form field', 1);
    await harness.user.type(
      dialog.getByRole('textbox', { name: 'Question' }),
      'How old?',
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));

    expect(
      await dialog.findByText(/Another field on this form already records/),
    ).toBeInTheDocument();
    // The dialog stays open holding the draft, so the researcher can repoint
    // the field rather than losing what they wrote.
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  /**
   * The attribute a form field asks for, invented in the row itself.
   *
   * This row names no kind of answer, because the input control it chooses IS
   * the kind: Architect derives one from the other here and nowhere else
   * (`EditableAttributesList/ComposerAttributeFields` through
   * `useComposerFieldCommit`'s `getTypeForComponent`). So the create row keeps
   * the name on the row, the control decides what the attribute will be, and
   * the row's own save writes it.
   */
  it('creates the attribute a form field records, from its picker', async () => {
    const harness = renderStageEditor(composerHolding({}));

    const dialog = await addRow(harness, 'Create new node attribute');
    await inventAttribute(harness.user, picker('Attribute'), 'favouriteFood');

    // Nothing staged yet: which control collects it is the next question, and
    // the codebook refuses an attribute with no kind of answer.
    expect(
      Object.values(
        harness.editorCodebook().node?.[PERSON]?.variables ?? {},
      ).some((variable) => variable.name === 'favouriteFood'),
    ).toBe(false);
    // The picker shows what the row is making, so the researcher can see that
    // their name was taken.
    await waitFor(() =>
      expect(
        within(picker('Attribute')).getByText('favouriteFood'),
      ).toBeVisible(),
    );

    // Every control a form can offer, in the order the kinds of answer are
    // offered in: there is no attribute yet to narrow the list by, and
    // narrowing it to the kind the current control implies would take away
    // every other kind the researcher might have meant.
    const control = await dialog.findByRole('combobox', {
      name: 'Input control',
    });
    expect(
      within(control)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual([
      'Select an option…',
      'Text Input',
      'Text Area',
      'Number Input',
      'Boolean Choice',
      'Toggle',
      'Radio Group',
      'Likert Scale',
      'Checkbox Group',
      'Toggle Button Group',
      'Visual Analog Scale',
      'Date Picker',
      'Relative Date Picker',
    ]);
    // Unanswered, because the control is the question this row asks: seeded
    // with one, the researcher would have made a choice they were never
    // offered — and it is the choice that decides the kind of answer.
    expect(control).toHaveValue('');

    await harness.user.selectOptions(control, 'Number');
    // Said while it can still be changed, because once the attribute exists it
    // cannot be.
    expect(
      await dialog.findByText(/defined as type/, { exact: false }),
    ).toHaveTextContent('Number');

    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    // In the stage's draft of the codebook, under a record key the researcher
    // never sees — so it is looked up by the name they typed, and read whole,
    // because the kind the control decided is the half a name could not say.
    // The control goes with it: a composer field owns its own from then on,
    // and this is the one write that gives the attribute one at all.
    const created = await waitFor(() => {
      const variables =
        harness.editorCodebook().node?.[PERSON]?.variables ?? {};
      const entry = Object.entries(variables).find(
        ([, variable]) => variable.name === 'favouriteFood',
      );
      if (entry === undefined) {
        throw new Error('the codebook has no “favouriteFood” attribute');
      }
      return entry;
    });
    expect(created[1]).toMatchObject({
      name: 'favouriteFood',
      type: 'number',
      component: 'Number',
    });
    // Part of the stage's draft: the protocol holds it only once the stage is
    // saved, in the same revision as the field that records it.
    expect(
      Object.values(
        harness.hostCodebook().node?.[PERSON]?.variables ?? {},
      ).some((variable) => variable.name === 'favouriteFood'),
    ).toBe(false);

    // Captioned with the name the researcher gave the attribute it invented.
    const saved = await harness.submit();
    expect(
      harness.hostCodebook().node?.[PERSON]?.variables?.[created[0]],
    ).toMatchObject({
      name: 'favouriteFood',
      type: 'number',
      component: 'Number',
    });
    expect(nodeFormFieldsOf(saved?.stageDocument ?? {})).toEqual([
      {
        id: expect.any(String) as unknown as string,
        variable: created[0],
        component: 'Number',
        label: { 'en-US': 'favouriteFood' },
      },
    ]);
  });

  /**
   * The answers a composer field's attribute offers, edited under the picker
   * that binds it and written by the row's own save.
   *
   * Architect rendered the same inline list here as in a form-field row
   * (`EditableAttributesList/ComposerAttributeFields.tsx` mounts the same
   * `VariableDefinitionFields`), and the panel the participant edits in is
   * exactly where a value thought of a moment later has to be addable.
   */
  it('changes the values a composer field’s attribute offers', async () => {
    const harness = renderStageEditor(
      composerHolding({
        nodes: [
          personEntry({
            form: {
              fields: [
                {
                  id: testId('field-1'),
                  variable: CONTACT_TYPE,
                  label: { 'en-US': 'contactType' },
                },
              ],
            },
          }),
        ],
      }),
    );

    const dialog = await openRow(harness, 'Edit form field');
    const values = within(
      await dialog.findByRole('region', { name: 'Options' }),
    );
    await harness.user.click(
      values.getByRole('button', { name: 'Create new option' }),
    );
    await harness.user.type(
      await screen.findByRole('textbox', { name: 'Label' }),
      'Letter',
    );
    await harness.user.type(
      screen.getByRole('textbox', { name: 'Value' }),
      'letter',
    );
    await harness.user.click(
      screen.getByRole('button', { name: 'Finish editing option' }),
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));

    // On the codebook attribute, which is where the values live — and which is
    // why every other stage collecting it gains them too once this stage is
    // saved. Until then they are the stage's draft: the editor shows them and
    // the protocol does not hold them.
    const withLetter = expect.objectContaining({
      options: [
        {
          id: fixtureOptionId(
            { entity: 'node', typeName: 'person' },
            'contactType',
            'in_person',
          ),
          label: { 'en-US': 'In person' },
          value: 'in_person',
        },
        {
          id: fixtureOptionId(
            { entity: 'node', typeName: 'person' },
            'contactType',
            'call',
          ),
          label: { 'en-US': 'Phone or video call' },
          value: 'call',
        },
        {
          id: fixtureOptionId(
            { entity: 'node', typeName: 'person' },
            'contactType',
            'text',
          ),
          label: { 'en-US': 'Text or messaging' },
          value: 'text',
        },
        {
          id: MINTED_ID,
          label: { 'en-US': 'Letter' },
          value: 'letter',
        },
      ],
    });
    await waitFor(() =>
      expect(
        harness.editorCodebook().node?.[PERSON]?.variables?.[CONTACT_TYPE],
      ).toEqual(withLetter),
    );
    expect(
      harness.hostCodebook().node?.[PERSON]?.variables?.[CONTACT_TYPE],
    ).not.toEqual(withLetter);
    expect(await harness.submit()).not.toBeNull();
    expect(
      harness.hostCodebook().node?.[PERSON]?.variables?.[CONTACT_TYPE],
    ).toEqual(withLetter);
  });

  /**
   * And the two words a yes-or-no answer offers, for an attribute this row is
   * inventing: authored beside the control that decides its kind, and written
   * with the create.
   *
   * The composer takes the kind of answer FROM the control, so choosing the
   * yes-or-no control is what says the attribute is a boolean — and the words
   * on its two answers are the whole of what a name cannot carry.
   */
  it('writes the answers an invented boolean was given, with the create', async () => {
    const harness = renderStageEditor(composerHolding({}));

    const dialog = await addRow(harness, 'Create new node attribute');
    await inventAttribute(harness.user, picker('Attribute'), 'livesNearby');
    await harness.user.selectOptions(
      await dialog.findByRole('combobox', { name: 'Input control' }),
      'Boolean',
    );

    const answers = within(
      await dialog.findByRole('region', { name: 'Boolean values' }),
    );
    await harness.user.type(
      answers.getByRole('textbox', { name: 'Label for “true”' }),
      'Nearby',
    );
    await harness.user.type(
      answers.getByRole('textbox', { name: 'Label for “false”' }),
      'Further away',
    );

    // Nothing yet: the row's own save is what creates the attribute.
    expect(
      Object.values(
        harness.editorCodebook().node?.[PERSON]?.variables ?? {},
      ).some((variable) => variable.name === 'livesNearby'),
    ).toBe(false);

    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));

    const created = await waitFor(() => {
      const variables =
        harness.editorCodebook().node?.[PERSON]?.variables ?? {};
      const entry = Object.values(variables).find(
        (variable) => variable.name === 'livesNearby',
      );
      if (entry === undefined) {
        throw new Error('the stage draft has no “livesNearby” attribute');
      }
      return entry;
    });
    expect(created).toMatchObject({
      type: 'boolean',
      component: 'Boolean',
      options: [
        { label: { 'en-US': 'Nearby' }, value: true },
        { label: { 'en-US': 'Further away' }, value: false },
      ],
    });
  });

  /** A control that shows no list is offered none to author. */
  it('offers no answers for an invented attribute a toggle collects', async () => {
    const harness = renderStageEditor(composerHolding({}));

    const dialog = await addRow(harness, 'Create new node attribute');
    await inventAttribute(harness.user, picker('Attribute'), 'livesNearby');
    await harness.user.selectOptions(
      await dialog.findByRole('combobox', { name: 'Input control' }),
      'Toggle',
    );

    await dialog.findByRole('textbox', { name: 'Question' });
    expect(dialog.queryByRole('region', { name: 'Boolean values' })).toBeNull();
  });

  /**
   * The rules an invented answer has to satisfy, authored beside the control
   * that decides its kind and written with the create.
   *
   * Architect writes them with the create for the same reason
   * (`Form/fieldCommit.ts:168-172`): a researcher who has just said this
   * answer is required said it about the attribute being made, and asking them
   * to save, reopen and come back is asking them to trust that it happened.
   */
  it('writes the rules an invented attribute was given, with the create', async () => {
    const harness = renderStageEditor(composerHolding({}));

    const dialog = await addRow(harness, 'Create new node attribute');
    await inventAttribute(harness.user, picker('Attribute'), 'favouriteFood');
    await harness.user.selectOptions(
      await dialog.findByRole('combobox', { name: 'Input control' }),
      'Text',
    );

    await switchOnValidation(harness.user, dialog);
    await harness.user.click(
      await dialog.findByRole('checkbox', { name: 'Required' }),
    );

    // Still nothing in the stage's codebook: the rules are held on the row
    // until the create they belong to.
    expect(
      Object.values(
        harness.editorCodebook().node?.[PERSON]?.variables ?? {},
      ).some((variable) => variable.name === 'favouriteFood'),
    ).toBe(false);

    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));

    const created = await waitFor(() => {
      const variables =
        harness.editorCodebook().node?.[PERSON]?.variables ?? {};
      const entry = Object.values(variables).find(
        (variable) => variable.name === 'favouriteFood',
      );
      if (entry === undefined) {
        throw new Error('the stage draft has no “favouriteFood” attribute');
      }
      return entry;
    });
    expect(created).toMatchObject({
      type: 'text',
      validation: { required: true },
    });
  });

  it('refuses to invent a list of answers without its values', async () => {
    const harness = renderStageEditor(composerHolding({}));

    const dialog = await addRow(harness, 'Create new node attribute');
    await inventAttribute(harness.user, picker('Attribute'), 'favouriteFood');
    await harness.user.selectOptions(
      await dialog.findByRole('combobox', { name: 'Input control' }),
      'CheckboxGroup',
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));

    expect(
      await screen.findByText(
        'Requires a minimum of two options. If you need fewer options, consider using a boolean attribute.',
      ),
    ).toBeInTheDocument();
    expect(
      Object.values(
        harness.editorCodebook().node?.[PERSON]?.variables ?? {},
      ).some((variable) => variable.name === 'favouriteFood'),
    ).toBe(false);
  });

  it('invents a list of answers with its values, keeping the control that decided the kind', async () => {
    const harness = renderStageEditor(composerHolding({}));

    const dialog = await addRow(harness, 'Create new node attribute');
    await inventAttribute(harness.user, picker('Attribute'), 'closeness');
    const control = await dialog.findByRole('combobox', {
      name: 'Input control',
    });
    await harness.user.selectOptions(control, 'LikertScale');

    expect(
      dialog.queryByRole('button', { name: /Create this attribute/ }),
    ).toBeNull();
    await addOption(harness, 'Not at all close', 'far');
    await addOption(harness, 'Very close', 'near');
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const created = Object.entries(
      harness.editorCodebook().node?.[PERSON]?.variables ?? {},
    ).find(([, variable]) => variable.name === 'closeness');
    expect(created?.[1]).toMatchObject({
      type: 'ordinal',
      options: [
        {
          id: MINTED_ID,
          label: { 'en-US': 'Not at all close' },
          value: 'far',
        },
        {
          id: MINTED_ID,
          label: { 'en-US': 'Very close' },
          value: 'near',
        },
      ],
    });

    const saved = await harness.submit();
    expect(
      harness.hostCodebook().node?.[PERSON]?.variables?.[created?.[0] ?? ''],
    ).toMatchObject({ name: 'closeness', type: 'ordinal' });
    expect(nodeFormFieldsOf(saved?.stageDocument ?? {})).toEqual([
      {
        id: expect.any(String) as unknown as string,
        variable: created?.[0],
        component: 'LikertScale',
        label: { 'en-US': 'closeness' },
      },
    ]);
  });

  /**
   * The typed name is judged against everything the type already records,
   * rather than against what this picker offers: a name the canvas's own
   * position attribute holds is taken just as firmly as one a text attribute
   * holds, and the codebook would refuse it after a round trip nobody needs.
   */
  it('lists the attribute a form cannot collect instead of creating its name again', async () => {
    const harness = renderStageEditor(composerHolding({}));
    await addRow(harness, 'Create new node attribute');

    // A location attribute: named on this type, and never choosable here,
    // because no form control can ask a participant for one. It is listed
    // with that reason, so the name finds it: no create row, not even the one
    // that refuses the name.
    expect(
      await createRowIn(
        harness.user,
        picker('Attribute'),
        'Find or create an attribute',
        (term) => `An attribute cannot be named “${term}”`,
        'location',
      ),
    ).toBeNull();
    expect(
      await unavailableReason(harness.user, picker('Attribute'), LOCATION),
    ).toBe('A form cannot collect Location attributes.');
  });

  /** The attribute is created and bound without the researcher leaving. */
  it('creates a layout without leaving the stage', async () => {
    const harness = renderStageEditor(composerHolding({ layout: '' }));

    await harness.opened();
    await inventAttribute(harness.user, picker('Layout'), 'placedAt');

    // Bound here, not merely created: the researcher asked for it from this
    // control, so finding it in a list that has just grown is not the answer.
    // Read off the field itself: what it SHOWS is the layout it holds.
    await waitFor(() =>
      expect(within(picker('Layout')).getByText('placedAt')).toBeVisible(),
    );
    const created = Object.entries(harness.editorCodebook().layouts ?? {}).find(
      ([, layout]) => layout.name === 'placedAt',
    )?.[0];
    expect(created).toBeDefined();
    const saved = await harness.submit();
    expect(saved?.stageDocument.layout).toBe(created);
  });

  /**
   * The attribute every node this composer adds is stamped with, invented from
   * the same control that binds it. A name finishes a text attribute, so this
   * one is made without a dialog, and kept with the stage's draft.
   */
  it('creates the attribute a quick-added node is named in', async () => {
    const harness = renderStageEditor(composerHolding({ quickAdd: '' }));

    await harness.opened();
    await inventAttribute(
      harness.user,
      picker('Create or select an attribute for the quick-add form'),
      'calledThem',
    );

    const created = await waitFor(() => {
      const entry = Object.entries(
        harness.editorCodebook().node?.[PERSON]?.variables ?? {},
      ).find(([, variable]) => variable.name === 'calledThem');
      if (entry === undefined) throw new Error('the attribute was not created');
      return entry;
    });
    expect(created[1].type).toBe('text');
    await waitFor(() =>
      expect(
        within(
          picker('Create or select an attribute for the quick-add form'),
        ).getByText('calledThem'),
      ).toBeVisible(),
    );
  });

  /**
   * And the grouping attribute, which a name cannot finish: the groups ARE its
   * values, and the schema refuses fewer than two of them. So this create row
   * opens the codebook's own editor on the typed name rather than writing
   * anything, which is the second of Architect's two create shapes.
   */
  it('sends a grouping attribute to the editor that authors its groups', async () => {
    const harness = renderStageEditor(composerHolding({}));

    await harness.opened();
    await inventAttribute(
      harness.user,
      picker('Create or select a categorical attribute for grouping'),
      'circle',
    );

    // Nothing written yet, and the editor holding the name the researcher
    // typed: a list of groups is what it is open to ask for.
    expect(
      await screen.findByRole('textbox', { name: 'Attribute name' }),
    ).toHaveValue('circle');
    expect(
      Object.values(
        harness.hostCodebook().node?.[PERSON]?.variables ?? {},
      ).some((variable) => variable.name === 'circle'),
    ).toBe(false);
  });

  /**
   * A composer's list is the only place a researcher meets connection types
   * while building one, so a protocol with none — or none of the kind this
   * study needs — would otherwise send them to the codebook and back with the
   * stage half-configured. Architect's own composer has always offered this.
   */
  it('creates a connection type without leaving the stage, and draws it', async () => {
    const harness = renderStageEditor(composerHolding({}));

    const dialog = await addRow(harness, 'Add a connection type');
    await harness.user.click(
      await dialog.findByRole('button', { name: 'Create new edge type' }),
    );
    await harness.user.type(
      await screen.findByRole('textbox', { name: 'Edge type name' }),
      'livesWith',
    );
    await harness.user.click(
      screen.getByRole('button', { name: 'Save entity' }),
    );
    // Chosen on the row as it is created, which is what makes the row worth
    // saving — the researcher asked for a type to draw here, not for one in a
    // list that has just grown.
    expect(
      await dialog.findByRole('radio', { name: 'livesWith' }),
    ).toBeChecked();
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    // In the stage's draft of the codebook, because that is where a type
    // lives while the stage is being edited — under the id the EDITOR minted
    // (nothing is created at the host until the stage is saved), which is the
    // id the stage then has to be naming.
    const created = Object.entries(harness.editorCodebook().edge ?? {}).find(
      ([, definition]) => definition.name === 'livesWith',
    );
    expect(created).toBeDefined();
    expect(
      Object.values(harness.hostCodebook().edge ?? {}).map(({ name }) => name),
    ).not.toContain('livesWith');
    // ...and drawable here, because that is what the researcher asked for:
    // finding it in a list that has just grown is not the answer.
    const saved = await harness.submit();
    expect(edgesOf(saved?.stageDocument ?? {})).toEqual([
      {
        id: expect.any(String) as unknown as string,
        subject: { entity: 'edge', type: created?.[0] },
        label: { 'en-US': 'livesWith' },
      },
    ]);
    // The type reaches the protocol with the stage that draws it, under the
    // id the stage names.
    expect(harness.hostCodebook().edge?.[created?.[0] ?? '']?.name).toBe(
      'livesWith',
    );
  });

  /**
   * Node and edge types share one namespace, so a connection judged against
   * the edge names alone could be given a node type's name — and the refusal
   * would arrive from the protocol schema after the researcher had finished
   * the dialog, with no name field for it to sit under.
   */
  it('refuses a connection-type name a node type already uses', async () => {
    const harness = renderStageEditor(composerHolding({}));

    const dialog = await addRow(harness, 'Add a connection type');
    await harness.user.click(
      await dialog.findByRole('button', { name: 'Create new edge type' }),
    );
    await harness.user.type(
      await screen.findByRole('textbox', { name: 'Edge type name' }),
      'Person',
    );
    await harness.user.click(
      screen.getByRole('button', { name: 'Save entity' }),
    );

    expect(
      await screen.findByText('A type named "Person" already exists.'),
    ).toBeInTheDocument();
    expect(
      Object.values(harness.editorCodebook().edge ?? {}).map(
        ({ name }) => name,
      ),
    ).toEqual(['family_edge', 'knows', 'asks_for_advice', 'lives_with']);
  });
});

/**
 * Where the create row is offered, and where it is not.
 *
 * This row's create is finished in the codebook's own editor, so it is offered
 * exactly where that editor can be opened. The two cases are asked of the same
 * control with the same words, so a term or a label this suite got wrong would
 * fail the first of them rather than pass the second for the wrong reason.
 */
describe('inventing the attribute a connection form records', () => {
  const SEARCH_LABEL = 'Find or create an attribute';
  /**
   * What the same box is called where nothing may be created — the other half
   * of the same fact, said to a researcher who cannot see the list. Asked for
   * by name in the negative case, so a site that started offering creation
   * fails here rather than quietly renaming its own search box.
   */
  const SEARCH_ONLY_LABEL = 'Find an attribute';
  const createRowName = (term: string) => `Create “${term}”`;

  /** A composer whose one connection form already asks something. */
  const askingAbout = (type: string) =>
    composerHolding({
      edges: [
        {
          id: testId('composer-edge-1'),
          subject: { entity: 'edge', type },
          label: { 'en-US': 'Connection' },
          form: {
            fields: [
              {
                id: testId('field-1'),
                variable: EDGE_NOTES,
                component: 'TextArea',
                label: { 'en-US': 'edgeNotes' },
              },
            ],
          },
        },
      ],
    });

  const createRowOfTheOpenRow = async (
    harness: ReturnType<typeof renderStageEditor>,
    searchLabel: string = SEARCH_LABEL,
  ): Promise<HTMLElement | null> => {
    await openRow(harness, 'Edit form field');
    return createRowIn(
      harness.user,
      picker('Attribute'),
      searchLabel,
      createRowName,
      'howOften',
    );
  };

  it('offers it on the connection type the codebook holds', async () => {
    expect(
      await createRowOfTheOpenRow(renderStageEditor(askingAbout(KNOWS))),
    ).not.toBeNull();
  });

  /**
   * A connection type a collaborator has deleted has no codebook section to
   * add an attribute to, so no editor can open on the typed name — and the
   * picker's rule is that a create row exists exactly where a create does. The
   * form is still reachable, because it is still on screen to be taken out.
   */
  it('offers none on a connection type the codebook has lost', async () => {
    expect(
      await createRowOfTheOpenRow(
        renderStageEditor(askingAbout(FORMER_EDGE)),
        SEARCH_ONLY_LABEL,
      ),
    ).toBeNull();
  });
});

/**
 * A form field collects its answer through the codebook's own rules, so it may
 * not record an attribute something else writes around them.
 *
 * The row's picker enforces that by never offering such an attribute, and the
 * protocol is read live: a collaborator turning the attribute into an
 * unvalidated write while the dialog is open drops it from the option list and
 * leaves the pick sitting in the row. Nothing then refused it, so Save
 * committed a field the protocol reports as a writer conflict.
 */
describe('an attribute another stage starts writing mid-edit', () => {
  it('refuses the field rather than closing on the conflict', async () => {
    const harness = renderStageEditor(composerHolding({}));

    const dialog = await addRow(harness, 'Create new node attribute');
    // The fixture's marking prompt already claims `highlighted`, so the picker
    // is not offering it — which is what makes the same picker offering it a
    // moment later the collaborator's change ARRIVING rather than a guess.
    expect(
      await offeredAttributes(harness.user, picker('Attribute')),
    ).not.toContain(HIGHLIGHTED);
    await chooseAttributeById(harness.user, picker('Attribute'), FLAGGED);

    highlightInASociogram(harness, FLAGGED);
    // Waited for rather than assumed: a save clicked before the change lands
    // is refused by nothing, which is the defect this test exists for. The
    // picker goes on offering `flagged` throughout — a picker that dropped the
    // value the row is holding would blank the control and write the blank
    // over the reference the researcher has to resolve — so the row's own gate
    // is the only thing left that can refuse it.
    await awaitOfferedAttributes(harness.user, picker('Attribute'), (offered) =>
      expect(offered).toContain(HIGHLIGHTED),
    );
    expect(
      await offeredAttributes(harness.user, picker('Attribute')),
    ).toContain(FLAGGED);
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));

    // The dialog staying open IS the refusal, and the reason is the one the
    // codebook editor gives for the same conflict — read back through the same
    // decode the render site uses, because it travels encoded on a
    // plain-string contract.
    await dialog.findByText(
      readMessage(unvalidatedElsewhereMessage('flagged')),
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  /**
   * And the row that ARRIVED on such an attribute saves again untouched.
   *
   * The gate judges the pick this edit made against the pick the row opened
   * on, so a conflict the researcher did not make here is reported against the
   * protocol rather than trapped in this dialog. Refused, a field authored
   * before another stage claimed its attribute could never have anything else
   * about it changed — the researcher would have to delete it to edit it.
   */
  it('saves a field that arrived on such an attribute, untouched', async () => {
    const harness = renderStageEditor(
      composerHolding({
        nodes: [
          personEntry({
            form: {
              fields: [
                {
                  id: testId('field-1'),
                  variable: HIGHLIGHTED,
                  component: 'Boolean',
                  label: { 'en-US': 'highlighted' },
                },
              ],
            },
          }),
        ],
      }),
    );

    const dialog = await openRow(harness, 'Edit form field');
    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    const saved = await harness.submit();
    expect(nodeFormFieldsOf(saved?.stageDocument ?? {})[0]).toEqual({
      id: testId('field-1'),
      variable: HIGHLIGHTED,
      component: 'Boolean',
      label: { 'en-US': 'highlighted' },
    });
  });
});

/**
 * The pairing a composer field carries is judged against the attribute as the
 * protocol holds it NOW.
 *
 * The control follows the attribute, but only while the researcher is the one
 * changing it: the effect that re-pairs them watches the row's own pick, and a
 * collaborator retyping the attribute underneath the open row does not move
 * it. The control list re-derives and the row goes on holding a control that
 * cannot ask for the attribute — a pairing `validateComposerFieldComponents`
 * refuses, reported against a path in the saved protocol rather than against
 * the control the researcher has to change.
 */
describe('an attribute a collaborator retypes mid-edit', () => {
  it('refuses a control that can no longer ask for it', async () => {
    const harness = renderStageEditor(composerHolding({}));

    const dialog = await addRow(harness, 'Create new node attribute');
    await chooseAttributeById(harness.user, picker('Attribute'), AGE);
    const control = await dialog.findByRole('combobox', {
      name: 'Input control',
    });
    // A number attribute arrives paired with the one control that can ask for
    // a number, which is what makes the pairing below the collaborator's doing.
    await waitFor(() => expect(control).toHaveValue('Number'));

    retypePersonVariable(harness, AGE, 'text');
    // Waited for rather than assumed: a save clicked before the change lands
    // is refused by nothing, which is the defect this test exists for. What
    // arrives is the list of controls a text attribute may be asked with — the
    // row's own `Number` is not among them, so the select has nothing to show.
    await within(control).findByRole('option', { name: 'Text Input' });
    expect(
      within(control).queryByRole('option', { name: 'Number Input' }),
    ).toBeNull();

    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));

    // On the control rather than above the fields: it is the control the
    // researcher has to change, and a refusal that named no control would
    // leave them looking for it.
    await waitFor(() =>
      expect(control).toHaveAttribute('aria-invalid', 'true'),
    );
    expect(
      dialog.getByText(/cannot be asked for with this input control/),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    // Changed to a control the attribute CAN be asked with, the field saves —
    // and what reaches the stage is that control rather than the stale one.
    await harness.user.selectOptions(control, 'Text');
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const saved = await harness.submit();
    expect(nodeFormFieldsOf(saved?.stageDocument ?? {})).toEqual([
      {
        id: expect.any(String) as unknown as string,
        variable: AGE,
        component: 'Text',
        label: { 'en-US': 'age' },
      },
    ]);
  });
});

/**
 * What a valid answer looks like, shown to the participant beneath the field.
 *
 * Off is the schema's own default, so it is written by the key's absence: a
 * field stamped `showValidationHints: false` says nothing its absence did not
 * already say, and every field of every form would carry it.
 */
describe('validation hints on a composer form field', () => {
  const fieldOn = (name: string) =>
    composerHolding({
      nodes: [
        personEntry({
          form: {
            fields: [
              {
                id: testId('field-1'),
                variable: personVariable(name),
                component: 'Number',
                label: { 'en-US': name },
              },
            ],
          },
        }),
      ],
    });

  it('records them being switched on, and takes the key away again', async () => {
    const harness = renderStageEditor(fieldOn('age'));

    const dialog = await openRow(harness, 'Edit form field');
    await harness.user.click(
      dialog.getByRole('switch', { name: 'Show validation hints' }),
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const on = await harness.submit();
    expect(nodeFormFieldsOf(on?.stageDocument ?? {})[0]).toEqual({
      id: testId('field-1'),
      variable: AGE,
      component: 'Number',
      label: { 'en-US': 'age' },
      showValidationHints: true,
    });

    const back = await openRow(harness, 'Edit form field');
    await harness.user.click(
      back.getByRole('switch', { name: 'Show validation hints' }),
    );
    await harness.user.click(back.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const off = await harness.submit();
    expect(nodeFormFieldsOf(off?.stageDocument ?? {})[0]).toEqual({
      id: testId('field-1'),
      variable: AGE,
      component: 'Number',
      label: { 'en-US': 'age' },
    });
  });
});

describe('what a composer field’s control accepts', () => {
  const DATE_ATTRIBUTE_NAME = 'metOn';
  const DATE_ATTRIBUTE = testVariableId(DATE_ATTRIBUTE_NAME);

  const openWithADate = () => {
    const harness = renderStageEditor(
      composerHolding({
        nodes: [
          personEntry({
            form: {
              fields: [
                {
                  id: testId('field-1'),
                  variable: DATE_ATTRIBUTE,
                  component: 'DatePicker',
                  label: { 'en-US': 'When did you meet?' },
                  parameters: { type: 'full', min: '2020-01-01' },
                },
              ],
            },
          }),
        ],
      }),
    );
    addPersonVariable(harness, DATE_ATTRIBUTE, {
      name: DATE_ATTRIBUTE_NAME,
      type: 'datetime',
      component: 'DatePicker',
      parameters: { type: 'full' },
    });
    return harness;
  };

  /**
   * `component` and `parameters` are the composer FIELD's, so the same
   * attribute can be a plain picker bounded by two dates on this form and a
   * relative window on the next. Written to the codebook they would be
   * authored against a control the codebook does not have, and the variable
   * schemas — split on `component` — refuse that pairing outright.
   */
  it('saves a stage whose fields already carry settings, unchanged', async () => {
    const harness = openWithADate();
    await screen.findByText(`Records the attribute “${DATE_ATTRIBUTE_NAME}”`);

    const saved = await harness.roundTrip({
      unowned: ['subject', 'background'],
    });
    expect(nodeFormFieldsOf(saved.stageDocument)[0]).toMatchObject({
      parameters: { type: 'full', min: '2020-01-01' },
    });
    // Nothing reached the codebook attribute's own block.
    expect(
      harness.hostCodebook().node?.[PERSON]?.variables?.[DATE_ATTRIBUTE],
    ).toMatchObject({ parameters: { type: 'full' } });
  });

  /**
   * A window with no dates in it is a control the participant can answer
   * nothing with, and the protocol schema refuses it — so the field says so
   * where it was written rather than letting the row close on it.
   *
   * Against the date that ENDS the window, which is the control the researcher
   * has to change, and in this package's own words: the schema's sentence
   * names a control and two keys, none of them on screen, and is hard-coded
   * English no catalog translates.
   */
  it('refuses a window that ends before it starts, against the date that ends it', async () => {
    const harness = openWithADate();
    await screen.findByText(`Records the attribute “${DATE_ATTRIBUTE_NAME}”`);

    const dialog = await openRow(harness, 'Edit form field');
    // The bounds are drawn as rules, under Validation.
    await harness.user.click(
      dialog.getByRole('checkbox', { name: 'Latest date' }),
    );
    fireEvent.change(dateBox('latestDate'), {
      target: { value: '2019-01-01' },
    });
    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));

    const latest = dateBox('latestDate').closest(
      '[data-validation-rule]',
    ) as HTMLElement;
    expect(
      await within(latest).findByText(
        'The latest date cannot be earlier than the earliest date.',
      ),
    ).toBeVisible();
    // The row is still on screen holding the draft, rather than committed.
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  /**
   * A composer field's bounds are the FIELD's settings, like its control: the
   * latest date set in its validation rows lands in its own `parameters`, and
   * the codebook attribute's are left as they were.
   */
  it('writes a bound from the validation rows into the field’s own settings', async () => {
    const harness = openWithADate();
    await screen.findByText(`Records the attribute “${DATE_ATTRIBUTE_NAME}”`);

    const dialog = await openRow(harness, 'Edit form field');
    expect(
      dialog.getByRole('checkbox', { name: 'Earliest date' }),
    ).toBeChecked();
    await harness.user.click(
      dialog.getByRole('checkbox', { name: 'Latest date' }),
    );
    fireEvent.change(dateBox('latestDate'), {
      target: { value: '2024-12-31' },
    });
    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const saved = await harness.submit();
    expect(nodeFormFieldsOf(saved?.stageDocument ?? {})[0]).toMatchObject({
      parameters: { type: 'full', min: '2020-01-01', max: '2024-12-31' },
    });
    expect(
      Reflect.get(
        harness.hostCodebook().node?.[PERSON]?.variables?.[DATE_ATTRIBUTE] ??
          {},
        'parameters',
      ),
    ).toEqual({ type: 'full' });
  });

  /**
   * The two date schemas are strict about their own keys, so a `min` beside a
   * relative picker is a field the protocol refuses outright. A control change
   * therefore takes what was authored for the old control with it.
   */
  it('swaps the settings, and drops the old ones, when the control changes', async () => {
    const harness = openWithADate();
    await screen.findByText(`Records the attribute “${DATE_ATTRIBUTE_NAME}”`);

    const dialog = await openRow(harness, 'Edit form field');
    await harness.user.selectOptions(
      dialog.getByRole('combobox', { name: 'Input control' }),
      'RelativeDatePicker',
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const saved = await harness.submit();
    const field = nodeFormFieldsOf(saved?.stageDocument ?? {})[0];
    expect(field).toMatchObject({ component: 'RelativeDatePicker' });
    expect(field?.parameters).toBeUndefined();
  });

  /**
   * A field with no block of its own runs on the codebook attribute's — the
   * interview reads `field.parameters ?? variable.parameters` — and that is a
   * live relationship. Opening the row and saving it untouched must not turn
   * the inheritance into a frozen copy of itself.
   */
  it('shows what a field inherits, and saves it without a block of its own', async () => {
    const harness = renderStageEditor(
      composerHolding({
        nodes: [
          personEntry({
            form: {
              fields: [
                {
                  id: testId('field-1'),
                  variable: DATE_ATTRIBUTE,
                  component: 'DatePicker',
                  label: { 'en-US': 'When did you meet?' },
                },
              ],
            },
          }),
        ],
      }),
    );
    addPersonVariable(harness, DATE_ATTRIBUTE, {
      name: DATE_ATTRIBUTE_NAME,
      type: 'datetime',
      component: 'DatePicker',
      parameters: { type: 'year' },
    });
    await screen.findByText(`Records the attribute “${DATE_ATTRIBUTE_NAME}”`);

    const dialog = await openRow(harness, 'Edit form field');
    expect(
      await dialog.findByText(
        /These come from the “metOn” attribute, and this field follows them/,
      ),
    ).toBeInTheDocument();
    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const saved = await harness.submit();
    expect(
      nodeFormFieldsOf(saved?.stageDocument ?? {})[0]?.parameters,
    ).toBeUndefined();
  });
});

/**
 * The live preview beside a composer field's own controls.
 *
 * The field carries its own label, input control and control settings on the
 * STAGE, so the preview renders with those rather than with the attribute's.
 */
describe('the live preview beside a composer form field', () => {
  const fieldOnAge = () =>
    composerHolding({
      nodes: [
        personEntry({
          form: {
            fields: [
              {
                id: testId('field-1'),
                variable: AGE,
                component: 'Number',
                label: { 'en-US': 'age' },
              },
            ],
          },
        }),
      ],
    });

  it('offers the controls and the preview as two named regions', async () => {
    const harness = renderStageEditor(fieldOnAge());

    await openRow(harness, 'Edit form field');
    const dialog = within(
      screen.getByRole('dialog', { name: 'Edit form field' }),
    );

    expect(dialog.getByRole('form', { name: 'Configuration' })).toBeVisible();
    expect(
      dialog.getByRole('region', { name: 'Interactive preview' }),
    ).toBeVisible();
  });

  it('names the previewed box by the label being typed, and follows the control', async () => {
    const harness = renderStageEditor(fieldOnAge());

    const dialog = await openRow(harness, 'Edit form field');
    const preview = within(
      dialog.getByRole('region', { name: 'Interactive preview' }),
    );
    expect(preview.getByRole('spinbutton', { name: 'age' })).toBeVisible();

    const question = dialog.getByRole('textbox', { name: 'Question' });
    await harness.user.clear(question);
    await harness.user.type(question, 'How old are they?');
    await waitFor(() =>
      expect(
        preview.getByRole('spinbutton', { name: 'How old are they?' }),
      ).toBeVisible(),
    );
  });
});

/**
 * The save-time half of the two rules the stage's own pickers apply.
 *
 * A picker keeps the value it arrived holding whatever the filters say — one
 * that dropped its own pick would blank the control and write the blank over
 * the reference the researcher has to resolve — so a protocol carrying a
 * conflict opens here with nothing on screen filtered and nothing refusing it.
 * The stage then saved an export that mixes a checked answer with one this
 * stage wrote around the codebook. Neither case below is a pick the researcher
 * made here: the pickers keep those apart on their own.
 */
describe('a composer pick that conflicts with the rest of the protocol', () => {
  it('refuses the save for a grouping attribute a form elsewhere collects', async () => {
    const harness = renderStageEditor(
      composerHolding({ convexHullVariable: CONTACT_TYPE }),
    );
    // A second categorical attribute, so the collaborator's edit below has
    // something this picker can be WATCHED for: the attribute under test is
    // the one the picker is holding, which it goes on offering either way.
    addPersonVariable(harness, REGION, {
      name: 'region',
      type: 'categorical',
      options: [
        {
          id: testId('option/region/north'),
          label: { 'en-US': 'North' },
          value: 'north',
        },
        {
          id: testId('option/region/south'),
          label: { 'en-US': 'South' },
          value: 'south',
        },
      ],
    });
    const grouping = await waitFor(() =>
      picker('Create or select a categorical attribute for grouping'),
    );
    await awaitOfferedAttributes(harness.user, grouping, (offered) =>
      expect(offered).toContain(REGION),
    );

    collectInAnAlterForm(harness, CONTACT_TYPE, REGION);
    await awaitOfferedAttributes(harness.user, grouping, (offered) =>
      expect(offered).not.toContain(REGION),
    );
    expect(await offeredAttributes(harness.user, grouping)).toContain(
      CONTACT_TYPE,
    );

    expect(await harness.submit()).toBeNull();
    expect(
      await screen.findByText(
        readMessage(validatedElsewhereMessage('contactType')),
      ),
    ).toBeInTheDocument();
  });

  /** The same rule the other way round, on the box that adds a node. */
  it('refuses the save for an attribute another stage stamps', async () => {
    const harness = renderStageEditor(composerHolding({}));
    const quickAdd = await waitFor(() =>
      picker('Create or select an attribute for the quick-add form'),
    );
    await awaitOfferedAttributes(harness.user, quickAdd, (offered) =>
      expect(offered).toContain(RELATIONSHIP_TO_EGO),
    );

    // Two claims in one edit, for the same reason: `composerName` is what this
    // picker is holding, so its leaving is not something a test can watch for.
    highlightInASociogram(harness, COMPOSER_NAME, RELATIONSHIP_TO_EGO);
    await awaitOfferedAttributes(harness.user, quickAdd, (offered) =>
      expect(offered).not.toContain(RELATIONSHIP_TO_EGO),
    );
    expect(await offeredAttributes(harness.user, quickAdd)).toContain(
      COMPOSER_NAME,
    );

    expect(await harness.submit()).toBeNull();
    expect(
      await screen.findByText(
        readMessage(unvalidatedElsewhereMessage('composerName')),
      ),
    ).toBeInTheDocument();
  });
});

/**
 * Architect mounts the same nested validation section under the composer's own
 * quick-add picker as it does under the quick-add name generator's
 * (`sections/NodeConfiguration/NodeConfiguration.tsx:481-488`), and seeds the
 * attribute it creates there with the one rule the role itself needs.
 */
describe('the rules the composer’s quick-add attribute has to satisfy', () => {
  it('edits them under the picker, and writes them to the codebook', async () => {
    const harness = renderStageEditor(composerHolding({}));

    // The attribute has no rules, so its section is switched off.
    await switchOnValidation(harness.user);
    await harness.user.click(
      screen.getByRole('checkbox', { name: 'Required' }),
    );

    // Part of the stage's draft: the editor's codebook carries the rule at
    // once, the protocol's only once the stage is saved.
    await waitFor(() =>
      expect(
        harness.editorCodebook().node?.[PERSON]?.variables?.[COMPOSER_NAME],
      ).toMatchObject({ validation: { required: true } }),
    );
    expect(
      harness.hostCodebook().node?.[PERSON]?.variables?.[COMPOSER_NAME],
    ).not.toMatchObject({ validation: { required: true } });
  });

  it('creates an attribute that has to be answered', async () => {
    const harness = renderStageEditor(composerHolding({}));

    await inventAttribute(
      harness.user,
      picker('Create or select an attribute for the quick-add form'),
      'nickname',
    );

    const created = await waitFor(() => {
      const variables =
        harness.editorCodebook().node?.[PERSON]?.variables ?? {};
      const entry = Object.values(variables).find(
        (variable) => variable.name === 'nickname',
      );
      if (entry === undefined) throw new Error('nothing was created yet');
      return entry;
    });
    // A participant adding a node through the quick-add box gives one thing,
    // so the attribute behind it is born requiring an answer.
    expect(created).toMatchObject({ validation: { required: true } });
  });
});

/**
 * A composer field keeps its own input control and that control's settings on
 * the STAGE (`ComposerFormFieldSchema`), and the contradiction analyser reads
 * both: a date field's allowed window is the picker's own bounds. Judged
 * against the codebook's pair instead, a rule this one dialog is able to
 * contradict in a single sitting was reported nowhere.
 */
describe('the rules a composer field authors', () => {
  const YEAR_PICKER = (min: string, max: string) => ({
    component: 'DatePicker',
    parameters: { type: 'year', min, max },
  });

  /**
   * The verdict the editor gives is the one protocol validation gives the
   * saved stage: a rule the attribute already holds is judged against the
   * window this FIELD renders it in, not the codebook's.
   */
  it('judges them against the window the FIELD renders', async () => {
    const harness = renderStageEditor(
      composerHolding({
        nodes: [
          personEntry({
            form: {
              fields: [
                {
                  id: testId('field-1'),
                  variable: MET_ON,
                  label: { 'en-US': 'metOn' },
                  ...YEAR_PICKER('2020', '2025'),
                },
              ],
            },
          }),
        ],
      }),
    );
    // Both attributes accept the same years in the CODEBOOK, so the rule one
    // of them arrives holding is satisfiable there — and unsatisfiable only
    // through the window this field puts on it.
    addPersonVariable(harness, BORN_ON, {
      name: 'bornOn',
      type: 'datetime',
      ...YEAR_PICKER('1990', '1995'),
    });
    addPersonVariable(harness, MET_ON, {
      name: 'metOn',
      type: 'datetime',
      validation: { sameAs: BORN_ON },
      ...YEAR_PICKER('1990', '1995'),
    });

    // The attribute arrives holding the rule, so its nested Validation section
    // is open on it already.
    const dialog = await openRow(harness, 'Edit form field');

    expect(
      await dialog.findByText(
        'The comparisons for bornOn and metOn cannot be satisfied within their allowed ranges. Adjust the ranges, comparisons, or input controls.',
      ),
    ).toBeInTheDocument();
    // And a map that carries it does not reach the codebook: the section has
    // no submit to refuse with, so what it must not do is write it.
    await harness.user.click(
      dialog.getByRole('checkbox', { name: 'Required' }),
    );
    await waitFor(() =>
      expect(dialog.getByRole('checkbox', { name: 'Required' })).toBeChecked(),
    );
    expect(harness.hostCodebook().node?.[PERSON]?.variables?.[MET_ON]).toEqual(
      expect.objectContaining({ validation: { sameAs: BORN_ON } }),
    );
  });

  /**
   * The same, for an attribute the row has not created yet.
   *
   * An invented attribute has no codebook entry at all, so the field's own
   * control and settings are the ONLY rendering it has — and its rules are
   * authored in the row's draft surface rather than the codebook's. Judged
   * without them, the analyser read the invented answer as accepting any date
   * and offered it a comparison that cannot be satisfied.
   */
  it('judges an invented field’s rules against that field too', async () => {
    const harness = renderStageEditor(composerHolding({}));
    // One comparison target the invented window can meet and one it cannot,
    // both bounded in the CODEBOOK: which of them is offered is the whole
    // question, and a list with neither would answer it by accident.
    addPersonVariable(harness, BORN_ON, {
      name: 'bornOn',
      type: 'datetime',
      component: 'DatePicker',
      parameters: { type: 'full', min: '1990-01-01', max: '1995-12-31' },
    });
    addPersonVariable(harness, MOVED_ON, {
      name: 'movedOn',
      type: 'datetime',
      component: 'DatePicker',
      parameters: { type: 'full', min: '2020-01-01', max: '2025-12-31' },
    });

    const dialog = await addRow(harness, 'Create new node attribute');
    await inventAttribute(harness.user, picker('Attribute'), 'metOn');
    await harness.user.selectOptions(
      await dialog.findByRole('combobox', { name: 'Input control' }),
      'DatePicker',
    );
    await switchOnValidation(harness.user, dialog);
    await harness.user.click(
      dialog.getByRole('checkbox', { name: 'Earliest date' }),
    );
    fireEvent.change(dateBox('earliestDate'), {
      target: { value: '2020-01-01' },
    });
    await harness.user.click(
      dialog.getByRole('checkbox', { name: 'Latest date' }),
    );
    fireEvent.change(dateBox('latestDate'), {
      target: { value: '2025-12-31' },
    });

    await harness.user.click(
      await screen.findByRole('checkbox', {
        name: 'Must have the same value as another attribute',
      }),
    );

    const targets = await openTargets(
      harness.user,
      'Must have the same value as another attribute',
    );
    await waitFor(() => expect(isUnavailable(targets, 'bornOn')).toBe(true));
    expect(isUnavailable(targets, 'movedOn')).toBe(false);
  });

  /**
   * The other half of the same rule: the attribute a comparison POINTS AT is
   * rendered by its own row of this form too.
   *
   * Read through the codebook instead, the editor offered a comparison the
   * saved stage makes impossible, because the window that makes it impossible
   * is one a sibling FIELD puts on the target.
   */
  it('judges them against the windows the other FIELDS render', async () => {
    const harness = renderStageEditor(
      composerHolding({
        nodes: [
          personEntry({
            form: {
              fields: [
                {
                  id: testId('field-1'),
                  variable: MET_ON,
                  label: { 'en-US': 'metOn' },
                  ...YEAR_PICKER('2020', '2025'),
                },
                {
                  id: testId('field-2'),
                  variable: BORN_ON,
                  label: { 'en-US': 'bornOn' },
                  ...YEAR_PICKER('1990', '1995'),
                },
                {
                  id: testId('field-3'),
                  variable: MOVED_ON,
                  label: { 'en-US': 'movedOn' },
                  ...YEAR_PICKER('2020', '2025'),
                },
              ],
            },
          }),
        ],
      }),
    );
    // All three accept the same years in the CODEBOOK, so every comparison
    // between them is satisfiable there. Only the second field's own window
    // makes one of them impossible.
    for (const name of ['bornOn', 'metOn', 'movedOn']) {
      addPersonVariable(harness, testVariableId(name), {
        name,
        type: 'datetime',
        ...YEAR_PICKER('2020', '2025'),
      });
    }

    await openRow(harness, 'Edit form field');
    await harness.user.click(
      await screen.findByRole('checkbox', {
        name: 'Must have the same value as another attribute',
      }),
    );

    const targets = await openTargets(
      harness.user,
      'Must have the same value as another attribute',
    );
    // The one the sibling row narrows is gone; the one nothing narrows is
    // still there, so what is being read is the form rather than an empty
    // answer.
    await waitFor(() => expect(isUnavailable(targets, 'bornOn')).toBe(true));
    expect(isUnavailable(targets, 'movedOn')).toBe(false);
  });

  /**
   * And not offered because the FORM would make it satisfiable, because the
   * form is not what the rule is saved on.
   *
   * A validation rule is written to the CODEBOOK attribute, and the protocol
   * judges that record through the codebook's own controls
   * (`rejectValidationContradictions`, over the entity's variables with no
   * stage overlay). So a comparison two fields' windows bring together is
   * still refused by the write when the attributes' own windows are disjoint:
   * offering it sent the researcher to a Save that could not succeed.
   */
  it('does not offer one the codebook record could not hold', async () => {
    const harness = renderStageEditor(
      composerHolding({
        nodes: [
          personEntry({
            form: {
              fields: [
                {
                  id: testId('field-1'),
                  variable: MET_ON,
                  label: { 'en-US': 'metOn' },
                  ...YEAR_PICKER('2020', '2025'),
                },
                {
                  id: testId('field-2'),
                  variable: BORN_ON,
                  label: { 'en-US': 'bornOn' },
                  ...YEAR_PICKER('2020', '2025'),
                },
                {
                  id: testId('field-3'),
                  variable: MOVED_ON,
                  label: { 'en-US': 'movedOn' },
                  ...YEAR_PICKER('2020', '2025'),
                },
              ],
            },
          }),
        ],
      }),
    );
    // Disjoint in the CODEBOOK from the attribute being edited, and brought
    // together only by the window the second field renders it with.
    addPersonVariable(harness, BORN_ON, {
      name: 'bornOn',
      type: 'datetime',
      ...YEAR_PICKER('1990', '1995'),
    });
    addPersonVariable(harness, MET_ON, {
      name: 'metOn',
      type: 'datetime',
      ...YEAR_PICKER('2020', '2025'),
    });
    addPersonVariable(harness, MOVED_ON, {
      name: 'movedOn',
      type: 'datetime',
      ...YEAR_PICKER('2020', '2025'),
    });

    await openRow(harness, 'Edit form field');
    await harness.user.click(
      await screen.findByRole('checkbox', {
        name: 'Must have the same value as another attribute',
      }),
    );

    const targets = await openTargets(
      harness.user,
      'Must have the same value as another attribute',
    );
    await waitFor(() => expect(isUnavailable(targets, 'bornOn')).toBe(true));
    // The one the codebook can hold is still there, so what is being read is
    // the record rather than an empty answer.
    expect(isUnavailable(targets, 'movedOn')).toBe(false);
  });

  /**
   * A comparison both readings accept is taken, and reaches the codebook.
   *
   * The codebook reading may only ever take a target away — read as the whole
   * answer it would refuse every comparison the fields' own windows make
   * possible, which is the half the round before this one was about.
   */
  it('writes one both readings accept', async () => {
    const harness = renderStageEditor(
      composerHolding({
        nodes: [
          personEntry({
            form: {
              fields: [
                {
                  id: testId('field-1'),
                  variable: MET_ON,
                  label: { 'en-US': 'metOn' },
                  ...YEAR_PICKER('2020', '2025'),
                },
                {
                  id: testId('field-2'),
                  variable: BORN_ON,
                  label: { 'en-US': 'bornOn' },
                  ...YEAR_PICKER('2020', '2025'),
                },
              ],
            },
          }),
        ],
      }),
    );
    for (const name of ['bornOn', 'metOn']) {
      addPersonVariable(harness, testVariableId(name), {
        name,
        type: 'datetime',
        ...YEAR_PICKER('2020', '2025'),
      });
    }

    const dialog = await openRow(harness, 'Edit form field');
    await harness.user.click(
      await screen.findByRole('checkbox', {
        name: 'Must have the same value as another attribute',
      }),
    );
    const targets = await openTargets(
      harness.user,
      'Must have the same value as another attribute',
    );
    await waitFor(() => expect(isUnavailable(targets, 'bornOn')).toBe(false));
    await harness.user.click(
      within(targets).getByRole('option', { name: /^bornOn/ }),
    );

    // Saved with the field: a dialog's codebook changes stay with the stage
    // when it is saved (and would be taken back if it were cancelled).
    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));

    // The codebook as the EDITOR shows it: the rule is on the attribute, so
    // nothing short of that is the rule having been written — into the
    // stage's draft, which is where a rule authored in a stage editor goes.
    await waitFor(() =>
      expect(
        harness.editorCodebook().node?.[PERSON]?.variables?.[MET_ON],
      ).toHaveProperty('validation', { sameAs: BORN_ON }),
    );
    expect(
      harness.hostCodebook().node?.[PERSON]?.variables?.[MET_ON],
    ).not.toHaveProperty('validation', { sameAs: BORN_ON });
    expect(await harness.submit()).not.toBeNull();
    expect(
      harness.hostCodebook().node?.[PERSON]?.variables?.[MET_ON],
    ).toHaveProperty('validation', { sameAs: BORN_ON });
  });

  /**
   * Which of the two readings refused a rule is stated by the seam both this
   * surface and the row's own save ask
   * (`variableValidation.test.ts`'s `ruleMapIssueForWrite` group).
   *
   * It is not reachable from this dialog any more, and that is the point of
   * the two rounds above: a comparison is offered only where BOTH readings
   * accept it, and the section writes as the researcher types rather than at a
   * submit, so there is no moment at which a map only the codebook refuses is
   * sitting in front of them. A record narrowed under an authored rule is not
   * that moment either — the protocol then holds a type its own validation
   * rejects, and the attribute leaves the codebook with it.
   */

  /**
   * A boolean's domain is the control's too, which the analyser reads only
   * from a caller that has settled every judged attribute's rendering
   * (`stageEffectiveComponents`). Left unsettled, every boolean reads as
   * accepting both answers, and two the form pins to the same one still
   * accepted "different from".
   */
  it('judges a boolean’s answers against the controls the fields render', async () => {
    const harness = renderStageEditor(
      composerHolding({
        nodes: [
          personEntry({
            form: {
              fields: [
                {
                  id: testId('field-1'),
                  variable: IS_KIN,
                  component: 'Boolean',
                  label: { 'en-US': 'isKin' },
                },
                {
                  id: testId('field-2'),
                  variable: IS_CLOSE,
                  component: 'Boolean',
                  label: { 'en-US': 'isClose' },
                },
              ],
            },
          }),
        ],
      }),
    );
    // Each field offers the participant one button, so each answer can only be
    // `true` — and two answers that are both `true` cannot differ. The rule
    // arrives on the attribute, as it does from a codebook authored before the
    // form chose these controls.
    addPersonVariable(harness, IS_KIN, {
      name: 'isKin',
      type: 'boolean',
      options: [{ label: { 'en-US': 'Yes' }, value: true }],
      validation: { differentFrom: IS_CLOSE },
    });
    addPersonVariable(harness, IS_CLOSE, {
      name: 'isClose',
      type: 'boolean',
      options: [{ label: { 'en-US': 'Yes' }, value: true }],
    });

    // The attribute arrives holding the rule, so its nested Validation section
    // is open on it already.
    const dialog = await openRow(harness, 'Edit form field');

    expect(
      await dialog.findByText(
        'The rules require different answers for isClose and isKin, but their allowed ranges force the same value. Widen a range or change the comparison.',
      ),
    ).toBeInTheDocument();
    // And a map that carries it does not reach the codebook.
    await harness.user.click(
      dialog.getByRole('checkbox', { name: 'Required' }),
    );
    await waitFor(() =>
      expect(dialog.getByRole('checkbox', { name: 'Required' })).toBeChecked(),
    );
    expect(harness.hostCodebook().node?.[PERSON]?.variables?.[IS_KIN]).toEqual(
      expect.objectContaining({ validation: { differentFrom: IS_CLOSE } }),
    );
  });

  /**
   * And the attribute a row has just STOPPED rendering is not one of this
   * form's either.
   *
   * The list the row belongs to holds what was committed, so the row under
   * edit still names its old attribute while the picker shows the new one —
   * and read as part of this form, an attribute the row has moved off is
   * judged at a codebook control nothing renders it with, refusing a
   * comparison the protocol accepts. The row's committed name is the one
   * `siblingRenderings` already leaves out, for the same reason.
   */
  it('ignores the attribute the row under edit has moved off', async () => {
    const harness = renderStageEditor(
      composerHolding({
        nodes: [
          personEntry({
            form: {
              fields: [
                {
                  id: testId('field-1'),
                  variable: IS_KIN,
                  component: 'Boolean',
                  label: { 'en-US': 'isKin' },
                },
                {
                  id: testId('field-2'),
                  variable: IS_PINNED,
                  component: 'Boolean',
                  label: { 'en-US': 'isPinned' },
                },
              ],
            },
          }),
        ],
      }),
    );
    for (const name of ['isKin', 'isPinned', 'isClose']) {
      addPersonVariable(harness, testVariableId(name), {
        name,
        type: 'boolean',
        component: 'Boolean',
        options: [{ label: { 'en-US': 'Yes' }, value: true }],
      });
    }
    // `isKin` is asked for by another composer as well, with a control this
    // editor cannot see — so once this row moves off it, nothing here renders
    // it.
    composerInAnotherStage(harness, [
      {
        id: testId('other-field-1'),
        variable: IS_KIN,
        component: 'Toggle',
        label: { 'en-US': 'isKin' },
      },
    ]);

    const dialog = await openRow(harness, 'Edit form field');
    await chooseAttributeById(harness.user, picker('Attribute'), IS_CLOSE);
    await switchOnValidation(harness.user, dialog);
    await harness.user.click(
      await screen.findByRole('checkbox', {
        name: 'Must have a different value than another attribute',
      }),
    );

    const targets = await openTargets(
      harness.user,
      'Must have a different value than another attribute',
    );
    await waitFor(() => expect(isUnavailable(targets, 'isKin')).toBe(false));
    // The one this form still renders is refused, so what changed is which
    // attributes count as this form's rather than the reading itself.
    expect(isUnavailable(targets, 'isPinned')).toBe(true);
  });

  /**
   * And not against a control this form does not choose.
   *
   * A composer field's control lives on the stage, so an attribute another
   * composer overrides is not asked for with the codebook's control anywhere —
   * reading it there pins a boolean this form never renders, and refuses a
   * comparison the protocol accepts. Protocol validation drops such attributes
   * from the judged set (`schema.ts`'s `unknownRenderingFor`); so does this.
   */
  it('ignores a rendering only another stage decides', async () => {
    const harness = renderStageEditor(
      composerHolding({
        nodes: [
          personEntry({
            form: {
              fields: [
                {
                  id: testId('field-1'),
                  variable: IS_KIN,
                  component: 'Boolean',
                  label: { 'en-US': 'isKin' },
                },
                {
                  id: testId('field-2'),
                  variable: IS_PINNED,
                  component: 'Boolean',
                  label: { 'en-US': 'isPinned' },
                },
              ],
            },
          }),
        ],
      }),
    );
    // All three are declared in the codebook as a choice of one value, so all
    // three are pinned to `true` wherever that declaration is what renders
    // them.
    for (const name of ['isKin', 'isPinned', 'isClose']) {
      addPersonVariable(harness, testVariableId(name), {
        name,
        type: 'boolean',
        component: 'Boolean',
        options: [{ label: { 'en-US': 'Yes' }, value: true }],
      });
    }
    // `isClose` is asked for by another composer, with a control that offers
    // both answers — which this editor cannot see, and must not guess at.
    composerInAnotherStage(harness, [
      {
        id: testId('other-field-1'),
        variable: IS_CLOSE,
        component: 'Toggle',
        label: { 'en-US': 'isClose' },
      },
    ]);

    const dialog = await openRow(harness, 'Edit form field');
    await switchOnValidation(harness.user, dialog);
    await harness.user.click(
      await screen.findByRole('checkbox', {
        name: 'Must have a different value than another attribute',
      }),
    );

    const targets = await openTargets(
      harness.user,
      'Must have a different value than another attribute',
    );
    await waitFor(() => expect(isUnavailable(targets, 'isClose')).toBe(false));
    // The one THIS form pins is still refused, so what changed is the reach of
    // the reading rather than the reading itself.
    expect(isUnavailable(targets, 'isPinned')).toBe(true);
  });

  it('ignores a rendering on another composer of a different node type', async () => {
    const harness = renderStageEditor(
      composerHolding({
        nodes: [
          personEntry({
            form: {
              fields: [
                {
                  id: testId('field-1'),
                  variable: IS_KIN,
                  component: 'Boolean',
                  label: { 'en-US': 'isKin' },
                },
              ],
            },
          }),
        ],
      }),
    );
    for (const name of ['isKin', 'isClose']) {
      addPersonVariable(harness, testVariableId(name), {
        name,
        type: 'boolean',
        component: 'Boolean',
        options: [{ label: { 'en-US': 'Yes' }, value: true }],
      });
    }
    // The other composer asks about family members, so its control for an
    // attribute id that a person also has decides nothing about people.
    composerInAnotherStage(
      harness,
      [
        {
          id: testId('other-field-1'),
          variable: IS_CLOSE,
          component: 'Toggle',
          label: { 'en-US': 'isClose' },
        },
      ],
      [FAMILY_MEMBER],
    );

    const dialog = await openRow(harness, 'Edit form field');
    await switchOnValidation(harness.user, dialog);
    await harness.user.click(
      await screen.findByRole('checkbox', {
        name: 'Must have a different value than another attribute',
      }),
    );

    const targets = await openTargets(
      harness.user,
      'Must have a different value than another attribute',
    );
    // Still read at the codebook's control, which pins it as this field is
    // pinned, so the comparison is refused.
    await waitFor(() => expect(isUnavailable(targets, 'isClose')).toBe(true));
  });
});

/**
 * The titled groups inside the two sections, as released Architect had them
 * (`sections/NodeConfiguration/NodeConfiguration.tsx:453-561`,
 * `sections/EdgeConfiguration/EdgeConfiguration.tsx:241-261`).
 *
 * Each group's sentence is what the researcher is given to decide on. Folded
 * into a hint under one control, as the rebuild had them, a sentence describes
 * the box rather than the decision — and the decision about automatic layout
 * had no sentence at all here, because it was a section of its own.
 */
describe('the groups a network composer divides its decisions into', () => {
  it('divides the canvas layout into Architect’s three groups, in order', async () => {
    renderStageEditor(composerHolding({}));

    const layout = within(
      await screen.findByRole('region', { name: 'Canvas layout' }),
    );
    // The whole list, in order, so a group added or reordered fails here.
    expect(
      layout
        .getAllByRole('region')
        .map(
          (region) => within(region).getAllByRole('heading')[0]?.textContent,
        ),
    ).toEqual(['Node positions', 'Automatic layout', 'Group hulls']);
  });

  it('divides the node configuration into the node types and one group for each', async () => {
    renderStageEditor(composerHolding({}));

    const nodes = within(
      await screen.findByRole('region', { name: 'Node configuration' }),
    );
    expect(
      nodes
        .getAllByRole('region')
        .map(
          (region) => within(region).getAllByRole('heading')[0]?.textContent,
        ),
    ).toEqual([
      'Node types',
      'Adding nodes of type person',
      // Architect's own nesting: the attribute's rules are edited under the
      // picker that binds it (`NodeConfiguration.tsx:481-488`).
      'Validation',
    ]);
  });

  /**
   * The field dialog of the composer's form has a Validation section of its
   * own, and the page under the dialog stays in the accessibility tree while
   * it is open (a field's error message is a live region, which a modal
   * dialog leaves exposed with the elements around it). Two regions that are
   * both named "Validation" cannot be told apart in a screen reader's list of
   * landmarks, so the quick add's section is named after its setting.
   */
  it('names the quick add’s Validation section apart from the field dialog’s', async () => {
    const harness = renderStageEditor(
      composerHolding({
        nodes: [
          personEntry({
            form: {
              fields: [
                {
                  id: testId('field-1'),
                  variable: AGE,
                  component: 'Number',
                  label: { 'en-US': 'How old are they?' },
                },
              ],
            },
          }),
        ],
      }),
    );

    const quickAdd = within(
      await screen.findByRole('region', {
        name: 'Adding nodes of type person',
      }),
    );
    const quickAddRules = await quickAdd.findByRole('region', {
      name: 'Quick add attribute validation',
    });
    // The heading on screen is unchanged.
    expect(
      within(quickAddRules).getByRole('heading', { name: 'Validation' }),
    ).toBeVisible();
    await switchOnValidation(harness.user, quickAdd);

    const dialog = await openRow(harness, 'Edit form field');
    const dialogRules = await dialog.findByRole('region', {
      name: 'Validation',
    });
    // With the dialog open, the quick add's section is still in the tree, and
    // each name belongs to one region only.
    expect(screen.getAllByRole('region', { name: 'Validation' })).toEqual([
      dialogRules,
    ]);
    expect(
      screen.getAllByRole('region', { name: 'Quick add attribute validation' }),
    ).toEqual([quickAddRules]);
  });

  it('gives each group Architect’s own sentence', async () => {
    renderStageEditor(composerHolding({}));

    expect(
      await screen.findByRole('region', {
        name: 'Adding nodes of type person',
      }),
    ).toHaveAccessibleDescription(
      'The attribute populated by the inline quick-add field when a node is added from the toolbar — typically a name or label.',
    );
    expect(
      screen.getByRole('region', { name: 'Node positions' }),
    ).toHaveAccessibleDescription(
      "Stores each node's position on the canvas in a layout. Choosing the same layout in other stages keeps positions as the participant moves between tasks.",
    );
    expect(
      screen.getByRole('region', { name: 'Automatic layout' }),
    ).toHaveAccessibleDescription(
      'When on, nodes are arranged by a force-directed layout. Participants can toggle this during the interview; this sets the starting state.',
    );
    expect(
      screen.getByRole('region', { name: 'Group hulls' }),
    ).toHaveAccessibleDescription(
      'Draw shaded outlines around groups of nodes that share a value of a categorical attribute. Choose (or create) the attribute whose values participants can group nodes into — by tapping nodes with the Groups tool, or by lasso-selecting several at once.',
    );
  });

  /**
   * Each control inside the group whose sentence explains it — the point of
   * the groups, and what a flat section could not say.
   */
  it('puts each control inside the group that describes it', async () => {
    renderStageEditor(composerHolding({}));

    const quickAdd = within(
      await screen.findByRole('region', {
        name: 'Adding nodes of type person',
      }),
    );
    expect(
      quickAdd.getByRole('combobox', {
        name: new RegExp(
          `^Create or select an attribute for the quick-add form`,
          'u',
        ),
      }),
    ).toBeInTheDocument();
    // And no hint of its own: the group's sentence is where the words are now,
    // so the control says first that it must be answered.
    expect(
      quickAdd.getByRole('combobox', {
        name: new RegExp(
          `^Create or select an attribute for the quick-add form`,
          'u',
        ),
      }),
    ).toHaveAccessibleDescription(/^Required(?:\s|$)/u);

    expect(
      within(screen.getByRole('region', { name: 'Node positions' })).getByRole(
        'combobox',
        {
          name: new RegExp(`^Layout`, 'u'),
        },
      ),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: 'Group hulls' })).getByRole(
        'combobox',
        {
          name: new RegExp(
            `^Create or select a categorical attribute for grouping`,
            'u',
          ),
        },
      ),
    ).toBeInTheDocument();
  });

  /**
   * A group is a group and not a section: nothing here reaches the host's list
   * of the stage's sections, which is what a researcher navigates by.
   */
  it('registers none of them as a section of the stage', async () => {
    const harness = renderStageEditor(composerHolding({}));

    await waitFor(() => expect(harness.outline()).toHaveLength(4));
    expect(harness.outline().map((section) => section.title)).toEqual([
      'Canvas layout',
      'Node configuration',
      'Edge configuration',
      'Customize built-in wording',
    ]);
  });

  /** The edge half: one group around the list of types the participant draws. */
  it('wraps the edge types in Architect’s connection-types group', async () => {
    renderStageEditor(composerHolding({}));

    const edges = within(
      await screen.findByRole('region', { name: 'Edge configuration' }),
    );
    const connectionTypes = edges.getByRole('region', {
      name: 'Connection types',
    });
    expect(connectionTypes).toHaveAccessibleDescription(
      'Select the edge types participants can create on the canvas. Each selected type gets its own set of editable attributes below.',
    );
    // Architect's own label for the list, with no hint under it: the sentence
    // above is the group's.
    const list = within(connectionTypes).getByRole('list', {
      name: 'Edge types',
    });
    expect(list).toHaveAccessibleDescription('');
  });
});
