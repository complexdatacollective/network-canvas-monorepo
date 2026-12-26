import { screen, waitFor } from '@testing-library/react';
import { type ComponentType, useState } from 'react';
import { describe, expect, it } from 'vitest';

import { Button } from '@codaco/fresco-ui/Button';
import Field from '@codaco/fresco-ui/form/Field/Field';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import RadioGroupField from '@codaco/fresco-ui/form/fields/RadioGroup';
import { testId } from '@codaco/protocol-builder-core/testing/testId';

import { EntitySubjectPickerField } from '../../fields/EntityTypePickerField.tsx';
import MultiSelect from '../../form/arrayFields/MultiSelect.tsx';
import { SectionHeaderActionContext } from '../../form/sectionHeaderAction.ts';
import { useStageValue } from '../../form/stageFormHooks.ts';
import {
  attributeField,
  chooseAttribute,
} from '../../testing/attributePicker.ts';
import { fixtureMessage } from '../../testing/i18n.ts';
import {
  fixtureStageId,
  fixtureVariableId,
} from '../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../testing/renderStageEditor.tsx';
import BuilderSection, { type SectionCapability } from '../BuilderSection.tsx';

const SEARCH: SectionCapability = {
  fields: ['searchOptions'],
  confirmClear: {
    title: fixtureMessage('Remove the search settings?'),
    description: fixtureMessage(
      'The columns participants can search will be forgotten.',
    ),
    confirmLabel: fixtureMessage('Remove them'),
  },
};

const RadioGroup = RadioGroupField as ComponentType<Record<string, unknown>>;

/**
 * The section that OWNS the data file, rendering it as the ordinary stage
 * field it is: its value waits for the submit that flushes it, which is
 * exactly what makes a section resetting on it interesting.
 */
function RosterSource() {
  return (
    <BuilderSection sectionKey="roster-source" title="Roster source">
      <Field<typeof RadioGroup>
        name="dataSource"
        label="Roster data source"
        component={RadioGroup}
        options={[
          { value: 'roster_data', label: 'Roster' },
          { value: testId('another_roster'), label: 'Another roster' },
        ]}
      />
    </BuilderSection>
  );
}

/**
 * A capability whose values only mean anything against something chosen
 * elsewhere — a roster's columns, named by a data file the researcher picks in
 * another section. That is the whole shape `resetOn` exists for.
 */
function SearchOptions() {
  return (
    <>
      <RosterSource />
      <BuilderSection
        sectionKey="roster-search"
        title="Search options"
        capability={SEARCH}
        resetOn="dataSource"
      >
        <Field
          name="searchOptions.fuzziness"
          label="Fuzziness"
          component={InputField}
        />
      </BuilderSection>
    </>
  );
}

/**
 * The same capability, resetting on a path whose value has STRUCTURE — a
 * stage's subject is `{entity, type}`, which is what one control writes there
 * whole. The value is read from the path rather than assembled by the caller,
 * so a keystroke anywhere else in the stage cannot look like a change to it.
 */
function SearchOptionsAgainstASubject() {
  return (
    <>
      <BuilderSection sectionKey="node-type" title="Node type">
        <Field<typeof EntitySubjectPickerField>
          name="subject"
          label="Node type"
          component={EntitySubjectPickerField}
          entityType="node"
        />
      </BuilderSection>
      <BuilderSection
        sectionKey="roster-search"
        title="Search options"
        capability={SEARCH}
        resetOn="subject"
      >
        <Field
          name="searchOptions.fuzziness"
          label="Fuzziness"
          component={InputField}
        />
      </BuilderSection>
    </>
  );
}

/**
 * A capability that owns a whole CONTAINER, whose rows are what it holds.
 *
 * The container rather than the list inside it, because absence is how the
 * schema spells "this stage does not do this": a capability owning only
 * `cardOptions.additionalProperties` leaves an empty `cardOptions` behind when
 * it is switched off. It is the shape a subject change clears too, which
 * addresses the stage in top-level keys.
 */
const CARDS: SectionCapability = {
  fields: ['cardOptions'],
  confirmClear: {
    title: fixtureMessage('This will clear the card details'),
    description: fixtureMessage(
      'Every extra attribute the cards show will be removed.',
    ),
    confirmLabel: fixtureMessage('Clear card details'),
  },
};

const CARD_COLUMNS = [
  { fieldName: 'variable', control: 'attribute' as const, label: 'Attribute' },
  { fieldName: 'label', control: 'localizedInput' as const, label: 'Label' },
];

const NAME = fixtureVariableId({ entity: 'node', typeName: 'person' }, 'name');
const AGE = fixtureVariableId({ entity: 'node', typeName: 'person' }, 'age');

/** The attributes each file's columns are stored in. The two share only `name`. */
const FILE_COLUMNS: Record<string, { value: string; label: string }[]> = {
  roster_data: [
    { value: NAME, label: 'name' },
    { value: AGE, label: 'age' },
  ],
  another_roster: [
    { value: NAME, label: 'name' },
    { value: 'city', label: 'city' },
  ],
};

/**
 * The same capability holding ROWS, behind a group the researcher has to open.
 *
 * The group is the shape that matters. A capability owning a container whose
 * controls sit inside a collapsed group has no field registered anywhere under
 * that container until the group is opened, so the clear has nothing beneath
 * the container to park a record on and nothing to tell: the list arrives
 * afterwards and seeds itself from the draft. Everything a switch-off has to
 * be true of, it has to be true of here.
 */
function CardDetails() {
  const dataSource = useStageValue('dataSource');
  const [showAttributes, setShowAttributes] = useState(false);

  return (
    <>
      <RosterSource />
      <BuilderSection
        sectionKey="side-panels"
        title="Card display"
        capability={CARDS}
        resetOn="dataSource"
      >
        {showAttributes ? (
          <Field<typeof MultiSelect>
            name="cardOptions.additionalProperties"
            label="Additional display properties"
            component={MultiSelect}
            addButtonLabel="Add new display property"
            properties={CARD_COLUMNS}
            options={() =>
              FILE_COLUMNS[typeof dataSource === 'string' ? dataSource : ''] ??
              []
            }
            emptyStateMessage="No extra attributes are shown on a card."
          />
        ) : (
          <Button type="button" onClick={() => setShowAttributes(true)}>
            Choose the attributes
          </Button>
        )}
      </BuilderSection>
    </>
  );
}

/**
 * The other roster, as a resource the protocol really holds.
 *
 * A data file the manifest does not list is a dangling reference, and a save
 * that carries one is refused for that rather than for whatever a test is
 * actually asking about.
 */
const ANOTHER_ROSTER = {
  [testId('another_roster')]: {
    type: 'network',
    id: testId('another_roster'),
    name: 'Another roster',
    source: 'another-roster.json',
  },
};

const openSection = () => ({
  stageId: fixtureStageId('name-generator-roster-1'),
  sections: <SearchOptions />,
  assets: ANOTHER_ROSTER,
});

const openListSection = () => ({
  stageId: fixtureStageId('name-generator-roster-1'),
  sections: <CardDetails />,
  assets: ANOTHER_ROSTER,
});

const openSectionAgainstASubject = () => ({
  stageId: fixtureStageId('name-generator-roster-1'),
  sections: <SearchOptionsAgainstASubject />,
});

/** Swaps the stage's data file, which is what every reset below fires on. */
const chooseAnotherRoster = async (
  harness: ReturnType<typeof renderStageEditor>,
) => {
  await harness.user.click(
    await screen.findByRole('radio', { name: 'Another roster' }),
  );
};

describe('a capability that only means anything against something else', () => {
  it('opens on what the stage was saved with, rather than resetting itself', async () => {
    renderStageEditor(openSection());

    // The first render is a stage being opened, not a change: resetting here
    // would empty a section the researcher has not touched.
    expect(
      await screen.findByRole('textbox', { name: 'Fuzziness' }),
    ).toHaveValue('0.4');
  });

  it('clears and switches off when the thing it describes changes', async () => {
    const harness = renderStageEditor(openSection());
    await screen.findByRole('textbox', { name: 'Fuzziness' });

    await chooseAnotherRoster(harness);

    // Without asking: the values did not become wrong through anything the
    // researcher did to THIS section, so there is no decision to put to them.
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole('switch', { name: 'Search options' }),
      ).not.toBeChecked(),
    );
    await waitFor(() =>
      expect(
        harness.outline().find((section) => section.title === 'Search options')
          ?.state,
      ).toBe('Switched off'),
    );
  });

  it('leaves nothing of the old choice behind when it is switched back on', async () => {
    const harness = renderStageEditor(openSection());
    await screen.findByRole('textbox', { name: 'Fuzziness' });

    await chooseAnotherRoster(harness);
    await waitFor(() =>
      expect(
        screen.getByRole('switch', { name: 'Search options' }),
      ).not.toBeChecked(),
    );
    await harness.user.click(
      screen.getByRole('switch', { name: 'Search options' }),
    );

    // The value is gone rather than merely hidden: a section that only closed
    // over its fields would replay the old roster's settings on save.
    expect(
      await screen.findByRole('textbox', { name: 'Fuzziness' }),
    ).toHaveValue('');
  });

  /**
   * The same guarantee for a control that was not on screen when the clear
   * happened.
   *
   * A field seeds itself from the committed draft, which is the only place a
   * value is before the researcher has touched it — so the clear has to reach
   * that draft, or a field arriving under a cleared path starts from the old
   * roster's rows, and they look every bit as authored as the ones the
   * researcher writes next. Nothing here can be covered by telling the fields
   * that exist: this list does not exist yet.
   */
  it('leaves no row of the old choice behind when the list arrives after the clear', async () => {
    const harness = renderStageEditor(openListSection());
    // The stage arrives with a card detail, which is what opens the section —
    // and the list holding it has not been asked for yet.
    expect(
      await screen.findByRole('switch', { name: 'Card display' }),
    ).toBeChecked();

    await chooseAnotherRoster(harness);
    await waitFor(() =>
      expect(
        screen.getByRole('switch', { name: 'Card display' }),
      ).not.toBeChecked(),
    );

    // Asked for again, against the columns the new file actually has.
    await harness.user.click(
      screen.getByRole('switch', { name: 'Card display' }),
    );
    await harness.user.click(
      await screen.findByRole('button', { name: 'Choose the attributes' }),
    );

    // Nothing, rather than the old file's row. That row comes back complete —
    // an attribute and the label the researcher wrote for it — so there is
    // nothing about it to tell them it is not theirs.
    expect(
      screen.queryAllByRole('combobox', { name: 'Attribute' }),
    ).toHaveLength(0);
    expect(
      screen.getByText('No extra attributes are shown on a card.'),
    ).toBeInTheDocument();

    // And the save says the same thing the screen does. A row that is only
    // hidden is a row the next save writes back into the protocol.
    const saved = await harness.submit();
    expect(saved?.stageDocument).not.toHaveProperty(
      'cardOptions.additionalProperties',
    );
  });

  /**
   * And nothing of the container it sat in either.
   *
   * A capability owns a CONTAINER, so switching it back on mounts controls
   * inside one that holds nothing yet. Writing each of those into the draft
   * where it lives assembles the container around them, and the save carries
   * `cardOptions: {}` — a key the researcher did not write. The schema happens
   * to tolerate an empty one here and refuses it elsewhere (a `skipLogic` of
   * nothing is a skip logic missing its required members), which is the same
   * reason absence is how a switched-off capability is spelled at all.
   */
  it('saves no container at all for a capability switched back on empty', async () => {
    const harness = renderStageEditor(openListSection());
    expect(
      await screen.findByRole('switch', { name: 'Card display' }),
    ).toBeChecked();

    await chooseAnotherRoster(harness);
    await waitFor(() =>
      expect(
        screen.getByRole('switch', { name: 'Card display' }),
      ).not.toBeChecked(),
    );

    // Back on, and the list asked for — so a control IS mounted under
    // `cardOptions`, holding nothing. Nothing is entered into it.
    await harness.user.click(
      screen.getByRole('switch', { name: 'Card display' }),
    );
    await harness.user.click(
      await screen.findByRole('button', { name: 'Choose the attributes' }),
    );

    const saved = await harness.submit();
    expect(saved).not.toBeNull();
    expect(saved?.stageDocument).not.toHaveProperty('cardOptions');
  });
});

/**
 * The switch itself, rather than something the capability describes changing
 * underneath it. Same clear, and the researcher confirmed this one.
 */
describe('a capability the researcher switches off', () => {
  /**
   * The first row added after switching it back on.
   *
   * A bound list resolves an insertion against the document the editor is
   * holding rather than against the rows it is rendering, so "the list is
   * empty now" has to be true there: a switch-off recorded only in the form
   * left the old rows in the document, and the researcher's first Add was
   * placed after them.
   *
   * The container shape, which is the one a capability really owns: the switch
   * is on `cardOptions` and the list sits at `cardOptions.additionalProperties`
   * inside it.
   */
  it('adds the first row to an empty list, and saves only that row', async () => {
    const harness = renderStageEditor(openListSection());
    await harness.user.click(
      await screen.findByRole('switch', { name: 'Card display' }),
    );
    await harness.user.click(
      await screen.findByRole('button', { name: 'Clear card details' }),
    );
    await waitFor(() =>
      expect(
        screen.getByRole('switch', { name: 'Card display' }),
      ).not.toBeChecked(),
    );

    await harness.user.click(
      screen.getByRole('switch', { name: 'Card display' }),
    );
    await harness.user.click(
      await screen.findByRole('button', { name: 'Choose the attributes' }),
    );
    await harness.user.click(
      await screen.findByRole('button', { name: 'Add new display property' }),
    );

    // Finds one row only: a second would have a second label.
    await chooseAttribute(harness.user, attributeField('Attribute'), 'name');
    await harness.user.type(
      screen.getByRole('textbox', { name: 'Label' }),
      'Name',
    );

    const saved = await harness.submit();
    expect(saved?.stageDocument.cardOptions).toEqual({
      additionalProperties: [
        {
          id: expect.stringMatching(/^[0-9a-f-]{36}$/u),
          variable: NAME,
          label: { 'en-US': 'Name' },
        },
      ],
    });
  });
});

/**
 * What a capability's values mean anything against is rarely a bare string: a
 * subject, a pair of limits, a whole settings container. The store assembles
 * such a value out of the fields registered inside it, so what is compared has
 * to be the value rather than the object carrying it — and what it is
 * compared against has to be the path's own content, so that a keystroke
 * somewhere else in the stage does not throw the researcher's settings away.
 */
describe('a capability that resets on a value with structure', () => {
  it('survives a re-render that changed nothing it depends on', async () => {
    const harness = renderStageEditor(openSectionAgainstASubject());
    await screen.findByRole('textbox', { name: 'Fuzziness' });

    // A keystroke somewhere else in the stage entirely — the name, which the
    // host draws outside every section.
    await harness.user.type(
      screen.getByRole('textbox', { name: 'Stage name' }),
      '!',
    );

    expect(
      screen.getByRole('switch', { name: 'Search options' }),
    ).toBeChecked();
    expect(screen.getByRole('textbox', { name: 'Fuzziness' })).toHaveValue(
      '0.4',
    );
    expect(
      harness.outline().find((section) => section.title === 'Search options')
        ?.state,
    ).not.toBe('Switched off');
  });

  it('still clears when the value itself changes', async () => {
    const harness = renderStageEditor(openSectionAgainstASubject());
    await screen.findByRole('textbox', { name: 'Fuzziness' });

    await harness.user.click(
      await screen.findByRole('radio', { name: 'family member' }),
    );

    await waitFor(() =>
      expect(
        screen.getByRole('switch', { name: 'Search options' }),
      ).not.toBeChecked(),
    );
  });
});

describe('the key a section is named by', () => {
  it('is on the section’s element, in the published list, and handed to the host’s header action', async () => {
    const harness = renderStageEditor({
      stageId: 'information-1',
      sections: (
        <SectionHeaderActionContext
          value={({ key, title }) => (
            <span data-testid={`action-${key}`}>{title}</span>
          )}
        >
          <BuilderSection sectionKey="filter-network" title="Quién cuenta">
            <Field name="label" label="Stage name" component={InputField} />
          </BuilderSection>
        </SectionHeaderActionContext>
      ),
    });

    await waitFor(() =>
      expect(harness.sectionKeys()).toEqual(['filter-network']),
    );
    const element = document.querySelector('[data-section-key]');
    expect(element?.getAttribute('data-section-key')).toBe('filter-network');
    expect(element).toContainElement(
      screen.getByTestId('action-filter-network'),
    );
    expect(screen.getByTestId('action-filter-network')).toHaveTextContent(
      'Quién cuenta',
    );
  });

  it('lists only the outer of two nested sections, and gives both their key and header action', async () => {
    const harness = renderStageEditor({
      stageId: 'information-1',
      sections: (
        <SectionHeaderActionContext
          value={({ key, title }) => (
            <span data-testid={`action-${key}`}>{title}</span>
          )}
        >
          <BuilderSection sectionKey="roster-source" title="Roster">
            <BuilderSection sectionKey="roster-search" title="Search">
              <Field name="label" label="Stage name" component={InputField} />
            </BuilderSection>
          </BuilderSection>
        </SectionHeaderActionContext>
      ),
    });

    await waitFor(() =>
      expect(harness.sectionKeys()).toEqual(['roster-source']),
    );
    expect(
      document.querySelector(
        '[data-section-key="roster-source"] [data-section-key="roster-search"]',
      ),
    ).toContainElement(screen.getByTestId('action-roster-search'));
  });
});
