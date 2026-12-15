import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { isProtocolObjectId } from '@codaco/protocol-validation';

import {
  attributeField,
  chooseAttributeById,
  closeAttributePicker,
  openAttributePicker,
} from '../../../../../testing/attributePicker.ts';
import {
  fixtureTypeId,
  fixtureVariableId,
  loadFixtureStage,
} from '../../../../../testing/protocolFixture.ts';
import type { StageEditorHarness } from '../../../../../testing/renderStageEditor.tsx';
import { renderStageEditor } from '../../../../../testing/renderStageEditor.tsx';
import {
  testId,
  testTypeId,
  testVariableId,
} from '../../../../../testing/testId.ts';
import {
  addPreset,
  narrativeHolding,
  narrativeSections,
  openPreset,
  personWithVariable,
  presetsOf,
} from '../../../__tests__/narrativeFixtures.tsx';

const PERSON = fixtureTypeId('node', 'person');
const FAMILY_MEMBER = fixtureTypeId('node', 'family member');
const KNOWS = fixtureTypeId('edge', 'knows');
const FAMILY_EDGE = fixtureTypeId('edge', 'family_edge');
const personVariable = (name: string) =>
  fixtureVariableId({ entity: 'node', typeName: 'person' }, name);
const LAYOUT = personVariable('layout');
const CONTACT_TYPE = personVariable('contactType');
const FLAGGED = personVariable('flagged');
const HIGHLIGHTED = personVariable('highlighted');

const PERSON_SECTION = sectionId({ kind: 'codebookNode', typeId: PERSON });

const idOf = (row: unknown): unknown =>
  typeof row === 'object' && row !== null && 'id' in row ? row.id : undefined;

const firstOf = (rows: unknown): unknown =>
  Array.isArray(rows) ? rows[0] : undefined;

/** The ids the fixture's one preset, and the rows inside it, were given. */
const fixturePresetIds = () => {
  const preset = firstOf(loadFixtureStage('narrative-1').fields.presets);
  const rows = (key: string): unknown =>
    typeof preset === 'object' && preset !== null && key in preset
      ? Reflect.get(preset, key)
      : undefined;
  const edges = rows('edges');
  return {
    id: idOf(preset),
    edgeId: idOf(
      firstOf(
        typeof edges === 'object' && edges !== null && 'display' in edges
          ? edges.display
          : undefined,
      ),
    ),
    highlightId: idOf(firstOf(rows('highlight'))),
  };
};

const openEditor = () => ({
  stageId: 'narrative-1' as const,
  sections: narrativeSections,
});

describe('the ways of looking at the network a narrative stage offers', () => {
  it('saves the presets the stage opened with, unchanged', async () => {
    const harness = renderStageEditor(openEditor());

    // The stage's name, the type it draws and what sits behind the nodes
    // belong to sections this mount does not include.
    await harness.roundTrip({ unowned: ['subject', 'background'] });
  });

  it('lists what the stage already holds', async () => {
    const harness = renderStageEditor(openEditor());

    await waitFor(() => expect(harness.outline()).toHaveLength(3));
    expect(harness.outline()).toEqual([
      { title: 'Visualization presets', state: 'Finished' },
      { title: 'Narrative behaviors', state: 'Finished' },
      { title: 'Customize built-in wording', state: 'Switched off' },
    ]);
    expect(screen.getByText('Default layout')).toBeInTheDocument();
  });

  it('renames a preset without disturbing the rest of it', async () => {
    const fixturePreset = fixturePresetIds();
    const harness = renderStageEditor(openEditor());

    const preset = await openPreset(harness);
    const name = preset.getByRole('textbox', { name: 'Preset label' });
    await harness.user.clear(name);
    await harness.user.type(name, 'Ties');
    await harness.user.click(preset.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const saved = await harness.submit();
    expect(presetsOf(saved?.stageDocument ?? {})).toEqual([
      {
        id: fixturePreset.id,
        label: { 'en-US': 'Ties' },
        layoutVariable: LAYOUT,
        groupVariable: CONTACT_TYPE,
        edges: {
          display: [
            {
              id: fixturePreset.edgeId,
              type: KNOWS,
              label: { 'en-US': 'knows' },
            },
          ],
        },
        highlight: [
          {
            id: fixturePreset.highlightId,
            variable: FLAGGED,
            label: { 'en-US': 'Flagged' },
          },
        ],
      },
    ]);
  });

  it('adds a preset with an identity of its own', async () => {
    const harness = renderStageEditor(openEditor());

    const preset = await addPreset(harness);
    await harness.user.type(
      preset.getByRole('textbox', { name: 'Preset label' }),
      'All',
    );
    await chooseAttributeById(
      harness.user,
      attributeField('Layout attribute'),
      LAYOUT,
    );
    await harness.user.click(preset.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const saved = await harness.submit();
    const rows = presetsOf(saved?.stageDocument ?? {});
    expect(rows).toHaveLength(2);
    expect(rows[1]).toEqual({
      id: rows[1]?.id,
      label: { 'en-US': 'All' },
      layoutVariable: LAYOUT,
    });
    expect(isProtocolObjectId(rows[1]?.id)).toBe(true);
    expect(rows[1]?.id).not.toBe(fixturePresetIds().id);
  });

  /**
   * A preset the researcher gave nothing but its references is refused at the
   * control that is empty, rather than by the protocol schema against a path.
   */
  it('refuses a preset with no name and nothing to position it by', async () => {
    const harness = renderStageEditor(openEditor());

    const preset = await addPreset(harness);
    await harness.user.click(preset.getByRole('button', { name: 'Add' }));

    expect(
      await preset.findByText('Give this preset a name.'),
    ).toBeInTheDocument();
    expect(
      preset.getByText(
        'Choose the attribute this preset positions nodes with.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('refuses to save a narrative stage that shows nothing', async () => {
    const harness = renderStageEditor(openEditor());

    await harness.user.click(
      screen.getByRole('button', { name: 'Delete preset' }),
    );
    await harness.user.click(
      await screen.findByRole('button', { name: 'Delete preset' }),
    );
    await waitFor(() =>
      expect(screen.queryByText('Default layout')).not.toBeInTheDocument(),
    );

    expect(await harness.submit()).toBeNull();
    expect(
      await screen.findByText(/Create at least one preset/),
    ).toBeInTheDocument();
  });
});

/**
 * What the interview calls each highlighted attribute. An attribute's codebook
 * label is not translated, so every highlight carries a label of its own.
 */
describe('the label of a highlighted attribute', () => {
  const highlightLabel = 'Label for “highlighted”';

  it('starts at the attribute’s name, and saves what the researcher writes', async () => {
    const harness = renderStageEditor(openEditor());

    const preset = await addPreset(harness);
    await harness.user.type(
      preset.getByRole('textbox', { name: 'Preset label' }),
      'Standing out',
    );
    await chooseAttributeById(
      harness.user,
      attributeField('Layout attribute'),
      LAYOUT,
    );
    await harness.user.click(
      preset.getByRole('checkbox', { name: 'highlighted' }),
    );
    const label = await preset.findByRole('textbox', { name: highlightLabel });
    expect(label).toHaveValue('highlighted');

    await harness.user.clear(label);
    await harness.user.type(label, 'Close ties');
    await harness.user.click(preset.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const saved = await harness.submit();
    const added = presetsOf(saved?.stageDocument ?? {})[1];
    expect(added).toMatchObject({
      highlight: [{ variable: HIGHLIGHTED, label: { 'en-US': 'Close ties' } }],
    });
    expect(isProtocolObjectId(idOf(firstOf(added?.highlight)))).toBe(true);
  });

  it('refuses a highlighted attribute with no label', async () => {
    const harness = renderStageEditor(openEditor());

    const preset = await openPreset(harness);
    await harness.user.clear(
      preset.getByRole('textbox', { name: 'Label for “flagged”' }),
    );
    await harness.user.click(preset.getByRole('button', { name: 'Save' }));

    expect(
      await preset.findByText('Enter a label for this attribute.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(
      preset.queryByRole('textbox', { name: highlightLabel }),
    ).not.toBeInTheDocument();
  });
});

/**
 * What a preset READS, offered whoever else writes it.
 *
 * A narrative preset stores four references and writes none of them: the
 * runtime restores positions from the layout attribute with `persist: false`,
 * reads the grouping attribute to draw hulls, and reads the highlight
 * attributes to highlight nodes. Classed as an unvalidated WRITER, the pickers
 * would run the exclusivity that keeps a bin or a stamp off an attribute a
 * form collects — and drop exactly the attributes a narrative stage exists to
 * look at.
 *
 * `flagged` is the case: the fixture's alter form collects it, which is the
 * normal way a true/false attribute about a person comes to exist. A committed
 * preset hides the omission, because a picker always offers its own value
 * back, so it shows up only on a preset being added.
 */
describe('an attribute something else already collects', () => {
  it('is offered to a new preset, because a preset only reads it', async () => {
    const harness = renderStageEditor(openEditor());

    const preset = await addPreset(harness);

    // The alter form collects this one; nothing collects the other. Both are
    // asserted, so a tick list that rendered nothing at all cannot pass as a
    // list that correctly left one out.
    expect(
      await preset.findByRole('checkbox', { name: 'flagged' }),
    ).toBeInTheDocument();
    expect(
      preset.getByRole('checkbox', { name: 'highlighted' }),
    ).toBeInTheDocument();
  });
});

/**
 * What another INTERFACE writes, offered to the pickers that only read it.
 *
 * A Family Pedigree sets its participant marker itself and claims that
 * attribute outright, so no other stage may write it.
 * Highlighting by it writes nothing — it is the reason the pedigree records
 * the marker at all — and a narrative stage over the pedigree's own node type
 * is where a researcher goes to show the participant inside their family.
 */
describe('an attribute another interface owns', () => {
  /** A narrative stage over the type the fixture's pedigree builds. */
  const narrativeOverFamilyMembers = () => ({
    stage: {
      id: testId('Narrative-stage'),
      type: 'Narrative' as const,
      fields: {
        label: { 'en-US': 'Family narrative' },
        subject: { entity: 'node', type: FAMILY_MEMBER },
        background: { concentricCircles: 4, skewedTowardCenter: true },
        behaviours: { freeDraw: true, allowRepositioning: true },
        presets: [],
      },
    },
    sections: narrativeSections,
  });

  it('is offered to a preset that highlights by it', async () => {
    const harness = renderStageEditor(narrativeOverFamilyMembers());

    const preset = await addPreset(harness);

    // `is_ego` is the pedigree's own slot; `hasConditionX` is an ordinary
    // true/false attribute of the same type. Both are asserted, so a tick
    // list that rendered nothing cannot pass as one that correctly left the
    // owned attribute out.
    expect(
      await preset.findByRole('checkbox', { name: 'is_ego' }),
    ).toBeInTheDocument();
    expect(
      preset.getByRole('checkbox', { name: 'hasConditionX' }),
    ).toBeInTheDocument();
  });
});

/**
 * Both of a preset's tick lists take everything they offer from the codebook,
 * so both can be empty — and a fieldset with no boxes in it reads as an editor
 * that failed to draw rather than as a codebook with nothing to offer. The
 * released Architect disabled the whole section instead; the package says why,
 * in one sentence that serves every canvas tick list.
 */
describe('a preset’s tick lists with nothing in them', () => {
  const EMPTY_LIST =
    'Nothing to choose from yet. Create what this list offers in the codebook first.';

  it('say why, rather than rendering empty fieldsets', async () => {
    const harness = renderStageEditor(openEditor());

    // Every edge type and every attribute a preset could highlight by, gone.
    // A preset being ADDED holds no reference of its own, so neither list has
    // a lost reference to report in place of a choice.
    harness.receiveCodebookUpdate({
      edge: { [KNOWS]: null, [FAMILY_EDGE]: null },
      node: { [PERSON]: personWithoutHighlights(harness) },
    });

    const preset = await addPreset(harness);

    await waitFor(() =>
      expect(preset.getAllByText(EMPTY_LIST)).toHaveLength(2),
    );
    expect(preset.queryByRole('checkbox')).toBeNull();

    // Each sentence inside its own field's group, so both lists still answer
    // to the labels that tell them apart. Said in place of the group instead,
    // neither field has an accessible name — and these two are exactly the
    // case where the name is the only thing separating "no edge types" from
    // "no attributes to highlight by".
    for (const name of ['Edge types', 'Highlight attributes']) {
      const list = preset.getByRole('group', { name });
      expect(within(list).getByText(EMPTY_LIST)).toBeInTheDocument();
    }
  });
});

/**
 * The fixture's person type with every boolean attribute taken out, so the
 * preset's highlight list has nothing to offer. Written from what the protocol
 * holds rather than from a literal, so an attribute added to the fixture is
 * removed here too instead of quietly leaving the list non-empty.
 */
const personWithoutHighlights = (harness: StageEditorHarness): SectionDoc => {
  const document = harness.protocolSections()[PERSON_SECTION];
  if (document === undefined) throw new Error('the fixture has no person type');
  const held = document.variables;
  const variables =
    typeof held === 'object' && held !== null && !Array.isArray(held)
      ? (held as Record<string, Record<string, unknown>>)
      : {};
  return {
    ...document,
    variables: Object.fromEntries(
      Object.entries(variables).filter(
        ([, variable]) => variable.type !== 'boolean',
      ),
    ),
  };
};

const LOST_EDGE = testTypeId('former_edge');
const LOST_HIGHLIGHT = testVariableId('former_flag');
const LOST_EDGE_CHOICE = `${LOST_EDGE} — this edge type is no longer in the codebook`;
const LOST_HIGHLIGHT_CHOICE = `${LOST_HIGHLIGHT} — this attribute is not available here`;

/**
 * A preset naming things this protocol does not define.
 *
 * Both tick lists render from the codebook and neither value does, so an id
 * the codebook lost stayed in the preset with no box to untick it with: the
 * control writes the whole list back on any tick, so the reference survived
 * every gesture and the only way out was deleting the whole preset. The same
 * repair the sociogram's prompt editor makes, made on both of a preset's
 * lists.
 */
describe('a preset naming what the codebook no longer has', () => {
  const openLostPreset = async () => {
    const harness = renderStageEditor(
      narrativeHolding({
        id: testId('narrative-preset-1'),
        label: { 'en-US': 'Default layout' },
        layoutVariable: LAYOUT,
        edges: {
          display: [
            {
              id: testId('edge-knows'),
              type: KNOWS,
              label: { 'en-US': 'knows' },
            },
            {
              id: testId('edge-lost'),
              type: LOST_EDGE,
              label: { 'en-US': 'Formerly drawn' },
            },
          ],
        },
        highlight: [
          {
            id: testId('highlight-flagged'),
            variable: FLAGGED,
            label: { 'en-US': 'Flagged' },
          },
          {
            id: testId('highlight-lost'),
            variable: LOST_HIGHLIGHT,
            label: { 'en-US': 'Formerly flagged' },
          },
        ],
      }),
    );
    return { harness, preset: await openPreset(harness) };
  };

  it('shows both lost references, and shows them as chosen', async () => {
    const { preset } = await openLostPreset();

    expect(
      preset.getByRole('checkbox', { name: LOST_EDGE_CHOICE }),
    ).toBeChecked();
    expect(
      preset.getByRole('checkbox', { name: LOST_HIGHLIGHT_CHOICE }),
    ).toBeChecked();
  });

  it('lets the researcher untick them, which repairs the preset', async () => {
    const { harness, preset } = await openLostPreset();

    await harness.user.click(
      preset.getByRole('checkbox', { name: LOST_EDGE_CHOICE }),
    );
    await harness.user.click(
      preset.getByRole('checkbox', { name: LOST_HIGHLIGHT_CHOICE }),
    );
    // Unticking must not take the box away mid-gesture: the researcher has to
    // be able to see what they have just done.
    expect(
      preset.getByRole('checkbox', { name: LOST_EDGE_CHOICE }),
    ).not.toBeChecked();
    await harness.user.click(preset.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const saved = await harness.submit();
    expect(presetsOf(saved?.stageDocument ?? {})[0]).toEqual({
      id: testId('narrative-preset-1'),
      label: { 'en-US': 'Default layout' },
      layoutVariable: LAYOUT,
      edges: {
        display: [
          {
            id: testId('edge-knows'),
            type: KNOWS,
            label: { 'en-US': 'knows' },
          },
        ],
      },
      highlight: [
        {
          id: testId('highlight-flagged'),
          variable: FLAGGED,
          label: { 'en-US': 'Flagged' },
        },
      ],
    });
  });
});

/**
 * An attribute a collaborator adds is THEIR change. The picker offers it
 * immediately, while a row dialog is open over the stage, because it is built
 * from the protocol rather than from anything the stage carries.
 */
describe('a codebook change made while a preset dialog is open', () => {
  /**
   * The other half of the same rule, on a tick list: an edge type ticked in
   * this dialog a moment ago and deleted by a collaborator now is a reference
   * the researcher has to be able to see and untick. Read from the committed
   * value alone it would leave the list while the id stayed in the field — a
   * dangling reference, invisible, saved.
   */
  it('keeps an edge type ticked here and deleted since, so it can be unticked', async () => {
    const harness = renderStageEditor(openEditor());

    const preset = await openPreset(harness);
    await harness.user.click(
      preset.getByRole('checkbox', { name: 'family_edge' }),
    );

    harness.receiveCodebookUpdate({ edge: { [FAMILY_EDGE]: null } });

    const lost = await preset.findByRole('checkbox', {
      name: `${FAMILY_EDGE} \u2014 this edge type is no longer in the codebook`,
    });
    expect(lost).toBeChecked();

    await harness.user.click(lost);
    await harness.user.click(preset.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const saved = await harness.submit();
    expect(presetsOf(saved?.stageDocument ?? {})[0]).toMatchObject({
      edges: { display: [{ type: KNOWS, label: { 'en-US': 'knows' } }] },
    });
  });

  it('reaches the position picker without the dialog asking', async () => {
    const harness = renderStageEditor(openEditor());

    await openPreset(harness);
    // The window is left open across the collaborator's change, which is the
    // point: the list a researcher is reading is the codebook as it stands,
    // not the snapshot it was opened on.
    const picker = await openAttributePicker(
      harness.user,
      attributeField('Layout attribute'),
    );
    expect(
      within(picker).queryByRole('option', { name: 'seating' }),
    ).not.toBeInTheDocument();

    harness.receiveCodebookUpdate({
      node: {
        [PERSON]: personWithVariable(harness, testVariableId('seating'), {
          name: 'seating',
          type: 'layout',
        }),
      },
    });

    expect(
      await within(picker).findByRole('option', { name: 'seating' }),
    ).toBeInTheDocument();
    await closeAttributePicker(harness.user);
  });
});

/** A preset narrowed to the people a rule about the network keeps. */
const presetFilter = {
  join: 'AND',
  rules: [
    {
      id: testId('rule-1'),
      type: 'edge',
      options: { type: KNOWS, operator: 'EXISTS' },
    },
  ],
};

const presetHolding = (settings: Record<string, unknown> = {}) => ({
  id: testId('narrative-preset-1'),
  label: { 'en-US': 'Default layout' },
  layoutVariable: LAYOUT,
  ...settings,
});

/**
 * A narrative stage has no filter of its own: each preset narrows the network
 * for itself, in its own dialog, with the same switch a side panel's filter
 * has.
 */
describe('the filter of one narrative preset', () => {
  it('keeps the filter out of the way until the researcher asks for one', async () => {
    const harness = renderStageEditor(narrativeHolding(presetHolding()));

    const preset = await openPreset(harness);
    const filterSwitch = preset.getByRole('switch', { name: 'Preset filter' });
    expect(filterSwitch).not.toBeChecked();
    expect(
      preset.queryByRole('button', { name: 'Add new filter rule' }),
    ).not.toBeInTheDocument();

    await harness.user.click(filterSwitch);

    expect(
      await preset.findByRole('button', { name: 'Add new filter rule' }),
    ).toBeInTheDocument();
  });

  it('saves a preset’s filter with the preset, and nowhere else', async () => {
    const harness = renderStageEditor(
      narrativeHolding(presetHolding({ filter: presetFilter })),
    );

    const preset = await openPreset(harness);
    expect(preset.getByRole('switch', { name: 'Preset filter' })).toBeChecked();
    await harness.user.click(preset.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );

    const saved = await harness.submit();
    expect(presetsOf(saved?.stageDocument ?? {})).toEqual([
      presetHolding({ filter: presetFilter }),
    ]);
    expect(saved?.stageDocument).not.toHaveProperty('filter');
  });

  it('asks before clearing a preset’s filter, and leaves the preset none', async () => {
    const harness = renderStageEditor(
      narrativeHolding(presetHolding({ filter: presetFilter })),
    );

    const preset = await openPreset(harness);
    const filterSwitch = preset.getByRole('switch', { name: 'Preset filter' });

    // Refused: the rules stay, and so does the switch.
    await harness.user.click(filterSwitch);
    await harness.user.click(
      await screen.findByRole('button', { name: 'Cancel' }),
    );
    await waitFor(() => expect(filterSwitch).toBeChecked());

    await harness.user.click(filterSwitch);
    await harness.user.click(
      await screen.findByRole('button', { name: 'Clear filter' }),
    );
    await harness.user.click(preset.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );

    const saved = await harness.submit();
    expect(presetsOf(saved?.stageDocument ?? {})).toEqual([presetHolding()]);
  });
});
