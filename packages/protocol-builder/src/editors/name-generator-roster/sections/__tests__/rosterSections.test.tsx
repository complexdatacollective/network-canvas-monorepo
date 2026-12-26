import { act, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  testId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import type { Codebook } from '@codaco/protocol-validation';

import { functionRowValue } from '../../../../fields/dynamicText/entityGroups.ts';
import NameGeneratorPromptsSection from '../../../../sections/name-generator-prompts/NameGeneratorPromptsSection.tsx';
import { changeSubjectTo } from '../../../../sections/subject-picker/__tests__/changeSubject.ts';
import SubjectSection from '../../../../sections/subject-picker/SubjectSection.tsx';
import {
  chooseAttributeById,
  offeredAttributes,
  unavailableAttributes,
  unavailableReason,
} from '../../../../testing/attributePicker.ts';
import {
  fixtureStageId,
  fixtureTypeId,
  fixtureVariableId,
} from '../../../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../../../testing/renderStageEditor.tsx';
import { createStageHistoryProbe } from '../../../../testing/stageHistoryProbe.tsx';
import { writeInto } from '../../../__tests__/writeInto.ts';
import ExternalDataSourceSection from '../ExternalDataSourceSection.tsx';
import RosterCardProperties from '../RosterCardProperties.tsx';
import RosterColumnMapping from '../RosterColumnMapping.tsx';
import SearchOptionsSection from '../SearchOptionsSection.tsx';
import SortOptionsSection from '../SortOptionsSection.tsx';

/**
 * The data file whose inspection is held open, and what lets each reader of it
 * have its answer: the file's card and the column mapping each read it. The
 * harness's host answers at once, so a file that is still being read is held
 * here, for the one resource that a test names.
 */
let heldFile: string | undefined;
const heldReaders: (() => void)[] = [];

const releaseHeldFile = () => {
  heldFile = undefined;
  for (const release of heldReaders.splice(0)) release();
};

vi.mock('../../../../resources/client.tsx', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../../../../resources/client.tsx')>();
  const { useMemo } = await import('react');
  return {
    ...actual,
    useResourceClient: () => {
      const client = actual.useResourceClient();
      // Held for the life of the edit, as the real client is: a fresh object
      // every render would run every effect that reads a resource again.
      // oxlint-disable-next-line react-hooks/rules-of-hooks
      return useMemo(() => {
        const held = heldFile;
        if (held === undefined) return client;
        return {
          ...client,
          inspect: async (resourceId: string) => {
            if (resourceId === held && heldFile === held) {
              await new Promise<void>((resolve) => {
                heldReaders.push(resolve);
              });
            }
            return client.inspect(resourceId);
          },
        };
      }, [client]);
    },
  };
});

afterEach(() => {
  releaseHeldFile();
});

/**
 * A roster stage carrying exactly the configuration a test needs. The fixture's
 * own roster stage is the fully configured case; the rest are built here.
 */
const rosterWith = (fields: SectionDoc) => ({
  id: testId('roster-under-test'),
  type: 'NameGeneratorRoster' as const,
  fields: {
    label: 'Name Generator Roster',
    subject: { entity: 'node', types: [fixtureTypeId('node', 'person')] },
    panelTitle: { 'en-US': 'Available to add' },
    allAddedNotice: {
      'en-US': 'There is nothing left to add from this list.',
    },
    prompts: [
      {
        id: testId('prompt-1'),
        text: { 'en-US': 'Select people from the roster' },
      },
    ],
    ...fields,
  },
});

const PERSON = { entity: 'node', typeName: 'person' } as const;
const NAME = fixtureVariableId(PERSON, 'name');
const AGE = fixtureVariableId(PERSON, 'age');
/** A categorical attribute. */
const CONTACT_TYPE = fixtureVariableId(PERSON, 'contactType');

/**
 * The fixture's data file with the mapping that the fixture's roster stage
 * has: its `name` and `age` columns are stored in the attributes of those
 * names. Card, sort and search settings choose from these two attributes.
 */
const ROSTER_DATA = {
  dataSource: 'roster_data',
  columnMapping: [
    { column: 'name', variable: NAME },
    { column: 'age', variable: AGE },
  ],
};

/**
 * What a setting is called when it names an attribute to which no column is
 * mapped. `nickname` is not an attribute of the node type, so it is named by
 * the id that the setting holds.
 */
const UNMAPPED_NICKNAME =
  'nickname No column of the data file is mapped to this attribute.';

const COMPOSER_NAME = fixtureVariableId(PERSON, 'composerName');
const PERSON_TYPE = fixtureTypeId('node', 'person');

/**
 * A data file with a `score` column, which no attribute of the fixture's
 * person type is named after. Its values are numbers.
 */
const SCORED_ROSTER = {
  assets: {
    scored_roster_data: {
      name: 'Scored roster',
      type: 'network',
      source: 'scored-roster.json',
    },
  },
  assetBytes: {
    'scored-roster.json': JSON.stringify({
      nodes: [
        { attributes: { name: 'Ama', score: 12 } },
        { attributes: { name: 'Kofi', score: 7 } },
      ],
    }),
  },
} as const;

/** The attribute of the person type with this name, as the editor shows it. */
const personAttributeNamed = (
  harness: Readonly<{ editorCodebook(): Readonly<Codebook> }>,
  name: string,
) => {
  const variables = harness.editorCodebook().node?.[PERSON_TYPE]?.variables;
  const found = Object.entries(variables ?? {}).find(
    ([, variable]) => variable.name === name,
  );
  return found === undefined ? undefined : { id: found[0], variable: found[1] };
};

/** The rows of the table that maps the data file's columns to attributes. */
const mappingRows = async () => {
  const table = await screen.findByRole('table');
  return within(table)
    .getAllByRole('row')
    .filter((row) => within(row).queryAllByRole('cell').length > 0);
};

/**
 * The heading of the column that a mapping row is about. Below the heading,
 * the same cell shows some of the column's values, or what is wrong with it.
 */
const headingOf = (row: HTMLElement) => row.dataset.column;

/** The headings of the columns that the mapping table lists, in its order. */
const mappingHeadings = async () => (await mappingRows()).map(headingOf);

/** The row of the mapping table for the column with this heading. */
const mappingRow = async (heading: string) => {
  let found: HTMLElement | undefined;
  await waitFor(async () => {
    found = (await mappingRows()).find((row) => headingOf(row) === heading);
    expect(found).toBeDefined();
  });
  if (found === undefined) throw new Error(`no row for ${heading}`);
  return found;
};

/** The control that chooses a row's attribute. */
const attributeControlIn = (row: HTMLElement) =>
  within(row).getByRole('combobox', { name: /^Attribute/ });

/**
 * Creates an attribute from a mapping row, named after its column, choosing
 * its type in the step that then takes the picker's place.
 */
const createAttributeFor = async (
  { user }: Readonly<{ user: { click(element: Element): Promise<void> } }>,
  heading: string,
  type: string,
) => {
  await user.click(attributeControlIn(await mappingRow(heading)));
  await user.click(
    await screen.findByRole('option', {
      name: `Create a new attribute named “${heading}”`,
    }),
  );
  await user.click(
    within(await mappingRow(heading)).getByRole('menuitem', {
      name: new RegExp(`^${type}`),
    }),
  );
};

/** What a mapping row's attribute control shows: an attribute, or none. */
const attributeOf = (row: HTMLElement) => attributeControlIn(row).textContent;

/** Said of an attribute that a setting names and no column is mapped to. */
const UNMAPPED_REASON =
  'No column of the data file is mapped to this attribute.';

/**
 * The one picker inside a named list, for the section that shows two lists: the
 * picker of a sortable attribute is labelled "Attribute", and that of the
 * starting order "Sort by".
 */
const attributeCellIn = (listLabel: RegExp) =>
  within(screen.getByRole('list', { name: listLabel })).getByRole('combobox', {
    name: /^(?:Attribute|Sort by)/,
  });

/**
 * A locked attribute picker says that it is disabled and keeps its place in
 * the order of Tab: a disabled button could not take focus.
 */
const expectLocked = (picker: HTMLElement) =>
  expect(picker).toHaveAttribute('aria-disabled', 'true');

/** The part of a list's row that contains its attribute picker. */
const attributePickerIn = (listLabel: RegExp): HTMLElement => {
  const parent = attributeCellIn(listLabel).parentElement;
  if (parent === null) throw new Error('the picker is not on the page');
  return parent;
};

/**
 * Deletes the only row of a named list, through the row's own remove control
 * and the confirmation it opens. Scoped to the list, because a section showing
 * two of them offers a remove control in each.
 */
const removeTheOnlyRow = async (
  harness: Readonly<{ user: { click(element: Element): Promise<void> } }>,
  listLabel: RegExp,
) => {
  const list = await screen.findByRole('list', { name: listLabel });
  await harness.user.click(
    within(list).getByRole('button', {
      name: /^(?:Remove item|Delete sort rule)$/,
    }),
  );
  await harness.user.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: 'Delete item',
    }),
  );
};

/**
 * The saved stage, opened again the way a host opens one.
 *
 * What a switch reads on REOPENING is a different question from what it reads
 * while the researcher is still editing, and only a fresh render over the saved
 * document can ask it: the switch keeps the researcher's decision for as long
 * as the section is on screen (see `BuilderSection`), so asking the same mount
 * would report that decision back rather than what the stage now holds. The
 * first render is unmounted first, or both would answer at once.
 *
 * `id` and `type` are taken back off: they are the stage's identity, which the
 * host owns and refuses to be handed as fields.
 */
const reopenSaved = (
  harness: Readonly<{ unmount(): void }>,
  saved: SectionDoc,
  sections: ReactNode,
) => {
  harness.unmount();
  const { id: _id, type: _type, ...fields } = saved;
  return renderStageEditor({
    stage: {
      id: testId('roster-under-test'),
      type: 'NameGeneratorRoster',
      fields,
    },
    sections,
  });
};

/**
 * A roster whose lists name `nickname`, to which no column of the stage's
 * data file is mapped — the state a stage reaches when another file is
 * chosen, or when the attribute is deleted from the codebook. `nickname` is
 * not an attribute of the node type at all, so it is named by its id.
 */
const lostColumnCardOptions = {
  additionalProperties: [
    {
      id: testId('card-nickname'),
      variable: 'nickname',
      label: { 'en-US': 'Nickname' },
    },
  ],
};

const rosterNamingALostColumn = () =>
  rosterWith({
    ...ROSTER_DATA,
    cardOptions: lostColumnCardOptions,
    sortOptions: {
      sortOrder: [
        {
          id: testId('sort-nickname'),
          property: 'nickname',
          direction: 'asc',
        },
      ],
      sortableProperties: [
        {
          id: testId('sortable-nickname'),
          variable: 'nickname',
          label: { 'en-US': 'Nickname' },
        },
      ],
    },
  });

describe("a roster stage's data file", () => {
  it('lists the columns of the chosen file in the order of the file, with the attribute that stores each', async () => {
    renderStageEditor({
      stageId: fixtureStageId('name-generator-roster-1'),
      sections: (
        <>
          <ExternalDataSourceSection />
        </>
      ),
    });

    // Read from the file through the resource gateway, not from the codebook:
    // a roster is external data and its columns are whatever it contains.
    expect(await mappingHeadings()).toEqual(['name', 'age']);
    expect(attributeOf(await mappingRow('name'))).toBe('name');
    expect(attributeOf(await mappingRow('age'))).toBe('age');
  });

  it('refuses to save a roster stage with no data file', async () => {
    const harness = renderStageEditor({
      stage: rosterWith({}),
      sections: <ExternalDataSourceSection />,
    });

    expect(await harness.submit()).toBeNull();
    expect(
      screen.getByText('Choose the data file this roster lists people from.'),
    ).toBeInTheDocument();
  });

  /**
   * Choosing another file keeps the mapping (`useMaintainedColumnMapping`).
   * A column that the new file does not have is marked, and the stage cannot
   * be saved until its row is removed. Once it is, a card, sort or search
   * setting that names its attribute is refused, because no column is mapped
   * to that attribute any more.
   */
  it('marks a mapped column that a newly chosen file does not have, and refuses to save until it is removed', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('name-generator-roster-1'),
      // A second data file: the protocol ships one roster, and choosing it
      // again is not a change at all. It has a `name` column and no `age`.
      assets: {
        second_roster_data: {
          name: 'Second roster',
          type: 'network',
          source: 'second-roster.json',
        },
      },
      assetBytes: {
        'second-roster.json': JSON.stringify({
          nodes: [{ attributes: { name: 'Ama', nickname: 'A' } }],
        }),
      },
      sections: (
        <>
          <ExternalDataSourceSection />
        </>
      ),
    });

    await harness.user.click(
      await screen.findByRole('button', { name: 'Change the data file' }),
    );
    await harness.user.click(
      await screen.findByRole('button', { name: 'Second roster' }),
    );

    await waitFor(async () =>
      expect(await mappingHeadings()).toEqual(['name', 'nickname', 'age']),
    );
    expect(await mappingRow('age')).toHaveTextContent('Not in the data file');
    expect(attributeOf(await mappingRow('nickname'))).toBe('Not mapped');
    expect(await harness.submit()).toBeNull();
    expect(
      screen.getByText(
        'Some of the columns that are mapped are not in the data file. Remove their rows, or choose a data file that has these columns.',
      ),
    ).toBeInTheDocument();

    await harness.user.click(
      within(await mappingRow('age')).getByRole('button', { name: 'Remove' }),
    );

    // The fixture's card and sort settings name `age`, which no column is
    // mapped to now, so each is shown by name with the reason.
    expect(attributeCellIn(/Card display properties/)).toHaveTextContent('age');
    expect(
      await unavailableReason(
        harness.user,
        attributePickerIn(/Card display properties/),
        AGE,
      ),
    ).toBe(UNMAPPED_REASON);
    expect(await harness.submit()).toBeNull();

    await removeTheOnlyRow(harness, /Card display properties/);
    await removeTheOnlyRow(harness, /Sort rule/);
    await removeTheOnlyRow(harness, /Sortable properties/);
    await harness.user.click(
      screen.getByRole('checkbox', {
        name: 'age No column of the data file is mapped to this attribute.',
      }),
    );
    const request = await harness.submit();
    expect(request?.stageDocument.dataSource).toBe('second_roster_data');
    expect(request?.stageDocument.columnMapping).toEqual([
      { column: 'name', variable: NAME },
    ]);
    expect(request?.stageDocument.searchOptions).toEqual({
      fuzziness: 0.4,
      matchProperties: [NAME],
    });
  });

  /**
   * A mapping is made for one data file. Until a newly chosen file has been
   * read, the stage has only the old file's mapping, and saving it with the
   * new file would store columns that the new file may not have, so the save
   * waits for the file and says so. Once the file has been read, its columns
   * are mapped and the stage saves.
   */
  it('refuses to save while a newly chosen data file is still being read', async () => {
    heldFile = 'second_roster_data';
    const harness = renderStageEditor({
      stageId: fixtureStageId('name-generator-roster-1'),
      assets: {
        second_roster_data: {
          name: 'Second roster',
          type: 'network',
          source: 'second-roster.json',
        },
      },
      assetBytes: {
        'second-roster.json': JSON.stringify({
          nodes: [{ attributes: { age: 40, name: 'Ama' } }],
        }),
      },
      sections: (
        <>
          <ExternalDataSourceSection />
        </>
      ),
    });

    await harness.user.click(
      await screen.findByRole('button', { name: 'Change the data file' }),
    );
    await harness.user.click(
      await screen.findByRole('button', { name: 'Second roster' }),
    );
    await waitFor(() => expect(heldReaders.length).toBeGreaterThan(0));

    expect(await harness.submit()).toBeNull();
    expect(
      await screen.findByText(
        'The data file is still being read, so its columns are not mapped yet. Save again in a moment.',
      ),
    ).toBeInTheDocument();

    releaseHeldFile();
    await waitFor(async () =>
      expect(await mappingHeadings()).toEqual(['age', 'name']),
    );
    const request = await harness.submit();
    expect(request?.stageDocument.dataSource).toBe('second_roster_data');
    // In the order of the new file.
    expect(request?.stageDocument.columnMapping).toEqual([
      { column: 'age', variable: AGE },
      { column: 'name', variable: NAME },
    ]);
  });

  /**
   * A newly chosen file that cannot be read has no columns to map, so the
   * stage cannot be saved with it: the mapping that it has was made for the
   * old file.
   */
  it('refuses to save with a newly chosen data file that cannot be read', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('name-generator-roster-1'),
      assets: {
        broken_roster: {
          name: 'Broken Roster',
          type: 'network',
          source: 'broken.json',
        },
      },
      sections: (
        <>
          <ExternalDataSourceSection />
        </>
      ),
    });

    await harness.user.click(
      await screen.findByRole('button', { name: 'Change the data file' }),
    );
    await harness.user.click(
      await screen.findByRole('button', { name: 'Broken Roster' }),
    );
    expect(
      await screen.findByText('This data file could not be read'),
    ).toBeInTheDocument();

    expect(await harness.submit()).toBeNull();
    expect(
      await screen.findByText(
        'The data file could not be read, so its columns could not be mapped to attributes. Choose another data file, or try again later.',
      ),
    ).toBeInTheDocument();
  });

  /**
   * The mapping names attributes of the stage's node type, so another type
   * needs a mapping of its own. The data file is kept, and its columns are
   * mapped to the new type's attributes: the file's `name` column to the
   * `name` attribute that `family member` is given here, and its `age` column
   * to nothing, because `family member` has no `age` attribute.
   */
  it('maps the data file’s columns afresh when the node type changes', async () => {
    const FAMILY_MEMBER = fixtureTypeId('node', 'family member');
    const FAMILY_MEMBER_NAME = testVariableId('family member name');
    const harness = renderStageEditor({
      stage: rosterWith(ROSTER_DATA),
      sections: (
        <>
          <SubjectSection entity="node" />
          <ExternalDataSourceSection />
          <NameGeneratorPromptsSection />
        </>
      ),
    });

    await mappingRow('age');
    const familyMember = harness.protocolSections()[
      sectionId({ kind: 'codebookNode', typeId: FAMILY_MEMBER })
    ] as SectionDoc;
    harness.receiveCodebookUpdate({
      node: {
        [FAMILY_MEMBER]: {
          ...familyMember,
          variables: {
            ...(familyMember.variables as SectionDoc),
            [FAMILY_MEMBER_NAME]: { name: 'name', type: 'text' },
          },
        },
      },
    });
    await changeSubjectTo(harness.user, 'family member');
    // The questions were about the old type, so the change removed them.
    await harness.user.click(
      screen.getByRole('button', { name: 'Create new prompt' }),
    );
    await writeInto(
      harness,
      await screen.findByRole('textbox', { name: 'Prompt text' }),
      'Select family members from the roster',
    );
    await harness.user.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const request = await harness.submit();
    expect(request?.stageDocument.subject).toEqual({
      entity: 'node',
      types: [FAMILY_MEMBER],
    });
    expect(request?.stageDocument.dataSource).toBe('roster_data');
    expect(request?.stageDocument.columnMapping).toEqual([
      { column: 'name', variable: FAMILY_MEMBER_NAME },
    ]);
  });

  /**
   * A newly chosen file keeps the attributes that the old file's columns
   * were mapped to, and its own new columns are mapped automatically.
   */
  it('keeps the mapping when a file with the old file’s columns and more is chosen, and maps the new columns', async () => {
    const harness = renderStageEditor({
      stage: rosterWith({
        ...ROSTER_DATA,
        // `name` is stored in an attribute that is not called `name`, which
        // only the researcher could have chosen.
        columnMapping: [
          { column: 'name', variable: COMPOSER_NAME },
          { column: 'age', variable: AGE },
        ],
      }),
      assets: {
        wider_roster_data: {
          name: 'Wider roster',
          type: 'network',
          source: 'wider-roster.json',
        },
      },
      assetBytes: {
        'wider-roster.json': JSON.stringify({
          nodes: [
            {
              attributes: {
                name: 'Ama',
                age: 30,
                relationship_to_ego: 'Friend',
              },
            },
          ],
        }),
      },
      sections: (
        <>
          <ExternalDataSourceSection />
        </>
      ),
    });

    await harness.user.click(
      await screen.findByRole('button', { name: 'Change the data file' }),
    );
    await harness.user.click(
      await screen.findByRole('button', { name: 'Wider roster' }),
    );
    await waitFor(async () =>
      expect(await mappingHeadings()).toEqual([
        'name',
        'age',
        'relationship_to_ego',
      ]),
    );

    const request = await harness.submit();
    expect(request?.stageDocument.dataSource).toBe('wider_roster_data');
    // In the order in which the file's columns are read.
    expect(request?.stageDocument.columnMapping).toEqual([
      { column: 'name', variable: COMPOSER_NAME },
      { column: 'age', variable: AGE },
      {
        column: 'relationship_to_ego',
        variable: fixtureVariableId(PERSON, 'relationship_to_ego'),
      },
    ]);
  });

  /**
   * The new file is read some time after it is chosen, whatever else is done
   * meanwhile, and its columns are mapped then: that is still part of choosing
   * the file. Undo puts the old file's mapping back with the old file, and
   * mapping the columns again must not take the place of either.
   */
  it('undoes and redoes a change of file together with the mapping made for it', async () => {
    heldFile = 'wider_roster_data';
    const history = createStageHistoryProbe();
    const harness = renderStageEditor({
      stage: rosterWith({
        ...ROSTER_DATA,
        columnMapping: [{ column: 'name', variable: COMPOSER_NAME }],
      }),
      assets: {
        wider_roster_data: {
          name: 'Wider roster',
          type: 'network',
          source: 'wider-roster.json',
        },
      },
      assetBytes: {
        'wider-roster.json': JSON.stringify({
          nodes: [
            { attributes: { name: 'Ama', relationship_to_ego: 'Friend' } },
          ],
        }),
      },
      sections: <ExternalDataSourceSection />,
      actions: history.actions,
      submitLabel: 'Save stage',
    });
    await harness.user.click(
      await screen.findByRole('button', { name: 'Change the data file' }),
    );
    const before = history.form().liveDraft();
    expect(history.state().canUndo).toBe(false);
    await harness.user.click(
      await screen.findByRole('button', { name: 'Wider roster' }),
    );
    await waitFor(() =>
      expect(history.form().liveDraft().dataSource).toBe('wider_roster_data'),
    );
    // The file has not been read, so nothing new is mapped yet.
    expect(history.form().liveDraft().columnMapping).toHaveLength(1);
    await harness.user.click(document.body);
    await act(async () => {
      releaseHeldFile();
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(history.form().liveDraft().columnMapping).toHaveLength(2),
    );
    const after = history.form().liveDraft();

    expect(history.undo()).toBe(true);
    await waitFor(async () =>
      expect(await mappingHeadings()).toEqual(['name', 'age']),
    );
    expect(history.form().liveDraft()).toEqual(before);
    expect(history.state()).toEqual({
      canUndo: false,
      canRedo: true,
      unsaved: false,
    });

    expect(history.redo()).toBe(true);
    await waitFor(async () =>
      expect(await mappingHeadings()).toEqual(['name', 'relationship_to_ego']),
    );
    expect(history.form().liveDraft()).toEqual(after);
    expect(history.state()).toMatchObject({ canUndo: true, canRedo: false });
  });

  /**
   * A stage can be saved after another file is chosen and before that file
   * has been read, and the data file can be changed by an undo or by another
   * editor. Each leaves the stage naming one file with a mapping made for
   * another, which is marked in the same way as a replaced file.
   */
  it('marks a mapped column that the data file does not have when a stage is opened', async () => {
    const harness = renderStageEditor({
      assets: {
        second_roster_data: {
          name: 'Second roster',
          type: 'network',
          source: 'second-roster.json',
        },
      },
      assetBytes: {
        'second-roster.json': JSON.stringify({
          nodes: [{ attributes: { name: 'Ama', nickname: 'A' } }],
        }),
      },
      stage: rosterWith({
        dataSource: 'second_roster_data',
        // The mapping of the first file, which has an `age` column that the
        // second file does not have.
        columnMapping: ROSTER_DATA.columnMapping,
      }),
      sections: <RosterColumnMapping />,
    });

    expect(await mappingRow('age')).toHaveTextContent('Not in the data file');
    expect(await harness.submit()).toBeNull();

    await harness.user.click(
      within(await mappingRow('age')).getByRole('button', { name: 'Remove' }),
    );
    const request = await harness.submit();
    expect(request?.stageDocument.columnMapping).toEqual([
      { column: 'name', variable: NAME },
    ]);
  });

  it('keeps the mapping that a stage arrives with when the stage is opened', async () => {
    const harness = renderStageEditor({
      stage: rosterWith({
        dataSource: 'roster_data',
        // Only `age` is mapped, although the file also has a `name` column.
        columnMapping: [{ column: 'age', variable: AGE }],
      }),
      sections: <RosterColumnMapping />,
    });

    expect(attributeOf(await mappingRow('name'))).toBe('Not mapped');
    const request = await harness.submit();
    expect(request?.stageDocument.columnMapping).toEqual([
      { column: 'age', variable: AGE },
    ]);
  });

  it('keeps a mapping that maps no column', async () => {
    const harness = renderStageEditor({
      stage: rosterWith({ dataSource: 'roster_data', columnMapping: [] }),
      sections: <RosterColumnMapping />,
    });

    expect(attributeOf(await mappingRow('name'))).toBe('Not mapped');
    expect(attributeOf(await mappingRow('age'))).toBe('Not mapped');
    const request = await harness.submit();
    expect(request?.stageDocument.columnMapping).toEqual([]);
  });

  it('stores a mapping that maps no column when no column matches an attribute', async () => {
    const harness = renderStageEditor({
      stage: rosterWith({ dataSource: 'unmatched_roster_data' }),
      assets: {
        unmatched_roster_data: {
          name: 'Unmatched roster',
          type: 'network',
          source: 'unmatched-roster.json',
        },
      },
      assetBytes: {
        'unmatched-roster.json': JSON.stringify({
          nodes: [{ attributes: { colour: 'Red' } }],
        }),
      },
      sections: <RosterColumnMapping />,
    });

    await waitFor(async () =>
      expect(attributeOf(await mappingRow('colour'))).toBe('Not mapped'),
    );
    const request = await harness.submit();
    expect(request?.stageDocument.columnMapping).toEqual([]);
  });

  it('keeps the mapping when the researcher unmaps every column', async () => {
    const harness = renderStageEditor({
      stage: rosterWith(ROSTER_DATA),
      sections: <RosterColumnMapping />,
    });

    for (const heading of ['name', 'age']) {
      await harness.user.click(attributeControlIn(await mappingRow(heading)));
      await harness.user.click(
        await screen.findByRole('option', {
          name: 'Leave this column unmapped',
        }),
      );
      await waitFor(async () =>
        expect(attributeOf(await mappingRow(heading))).toBe('Not mapped'),
      );
    }
    const request = await harness.submit();
    expect(request?.stageDocument.columnMapping).toEqual([]);
  });

  it('maps the columns of a stage that has a data file and no mapping', async () => {
    const harness = renderStageEditor({
      stage: rosterWith({ dataSource: 'roster_data' }),
      sections: <RosterColumnMapping />,
    });

    await waitFor(async () =>
      expect(attributeOf(await mappingRow('age'))).toBe('age'),
    );
    const request = await harness.submit();
    // In the order in which the file's columns are read.
    expect(request?.stageDocument.columnMapping).toEqual([
      { column: 'name', variable: NAME },
      { column: 'age', variable: AGE },
    ]);
  });

  /**
   * The network exporter writes a categorical attribute to a CSV file as a
   * true or false column for each option, headed `<attribute>_<option>`.
   */
  it('maps a column headed with an attribute’s name and one of its options to that option', async () => {
    const harness = renderStageEditor({
      stage: rosterWith({ dataSource: 'exported_roster_data' }),
      assets: {
        exported_roster_data: {
          name: 'Exported roster',
          type: 'network',
          source: 'exported-roster.csv',
        },
      },
      assetBytes: {
        'exported-roster.csv': 'name,contactType_call\nAma,true\nKofi,false\n',
      },
      sections: <RosterColumnMapping />,
    });

    await waitFor(async () =>
      expect(attributeOf(await mappingRow('contactType_call'))).toBe(
        'contactType › Phone or video call',
      ),
    );
    const request = await harness.submit();
    expect(request?.stageDocument.columnMapping).toEqual([
      { column: 'name', variable: NAME },
      {
        column: 'contactType_call',
        variable: fixtureVariableId(PERSON, 'contactType'),
        option: 'call',
      },
    ]);
  });

  /**
   * A column that no attribute is named after can be stored in a new
   * attribute, named after its heading, of the type chosen as it is created.
   */
  it('creates an attribute for a column, of the type chosen as it is created', async () => {
    const harness = renderStageEditor({
      stage: rosterWith({ dataSource: 'scored_roster_data' }),
      assets: SCORED_ROSTER.assets,
      assetBytes: SCORED_ROSTER.assetBytes,
      sections: <RosterColumnMapping />,
    });

    expect(attributeOf(await mappingRow('score'))).toBe('Not mapped');
    await createAttributeFor(harness, 'score', 'Number');

    await waitFor(async () =>
      expect(attributeOf(await mappingRow('score'))).toBe('score'),
    );
    const created = personAttributeNamed(harness, 'score');
    expect(created?.variable).toMatchObject({ name: 'score', type: 'number' });

    const request = await harness.submit();
    expect(request?.stageDocument.columnMapping).toEqual([
      { column: 'name', variable: NAME },
      { column: 'score', variable: created?.id },
    ]);
    expect(
      harness.hostCodebook().node?.[PERSON_TYPE]?.variables?.[
        created?.id ?? ''
      ],
    ).toMatchObject({ name: 'score', type: 'number' });
  });

  it('offers a new attribute only the types that can store every value of its column', async () => {
    const harness = renderStageEditor({
      stage: rosterWith({ dataSource: 'scored_roster_data' }),
      assets: SCORED_ROSTER.assets,
      assetBytes: SCORED_ROSTER.assetBytes,
      sections: <RosterColumnMapping />,
    });

    await harness.user.click(attributeControlIn(await mappingRow('score')));
    await harness.user.click(
      await screen.findByRole('option', {
        name: 'Create a new attribute named “score”',
      }),
    );
    // Numbers are not Boolean values or dates.
    const row = within(await mappingRow('score'));
    expect(row.getByRole('menuitem', { name: /^Text/ })).toBeInTheDocument();
    expect(row.getByRole('menuitem', { name: /^Number/ })).toBeInTheDocument();
    expect(row.queryByRole('menuitem', { name: /^Boolean/ })).toBeNull();
    expect(row.queryByRole('menuitem', { name: /^Date/ })).toBeNull();

    // Back to the picker, with nothing created.
    await harness.user.click(
      row.getByRole('button', { name: 'Back to the attributes' }),
    );
    expect(attributeOf(await mappingRow('score'))).toBe('Not mapped');
    expect(attributeControlIn(await mappingRow('score'))).toHaveFocus();
    expect(personAttributeNamed(harness, 'score')).toBeUndefined();
  });

  it('lists every attribute that can store a column, whatever its type, and says why another cannot', async () => {
    const harness = renderStageEditor({
      stage: rosterWith({
        dataSource: 'roster_data',
        columnMapping: [],
      }),
      sections: <RosterColumnMapping />,
    });

    // Numbers can be stored in a text attribute as well as in a number one.
    await harness.user.click(attributeControlIn(await mappingRow('age')));
    for (const name of ['age', 'name']) {
      expect(await screen.findByRole('option', { name })).not.toHaveAttribute(
        'aria-disabled',
        'true',
      );
    }
    await harness.user.keyboard('{Escape}');

    // Names cannot be stored in a number attribute.
    await harness.user.click(attributeControlIn(await mappingRow('name')));
    const age = await screen.findByRole('option', { name: 'age' });
    expect(age).toHaveAttribute('aria-disabled', 'true');
    await harness.user.click(age);
    await waitFor(() =>
      expect(age).toHaveAccessibleDescription(
        expect.stringContaining('Some values in this column are not numbers.'),
      ),
    );
  });

  it('offers no new attribute for a column whose heading differs from an attribute’s name only in letter case', async () => {
    const harness = renderStageEditor({
      stage: rosterWith({ dataSource: 'cased_roster_data' }),
      assets: {
        cased_roster_data: {
          name: 'Cased roster',
          type: 'network',
          source: 'cased-roster.json',
        },
      },
      assetBytes: {
        'cased-roster.json': JSON.stringify({
          nodes: [{ attributes: { Name: 'Ama', score: 12 } }],
        }),
      },
      sections: <RosterColumnMapping />,
    });

    // The codebook refuses a second attribute called “name” in any case,
    // so a column called “Name” is not offered one.
    await harness.user.click(attributeControlIn(await mappingRow('Name')));
    await screen.findByRole('option', { name: 'name' });
    expect(
      screen.queryByRole('option', { name: /Create a new attribute named/ }),
    ).toBeNull();

    // A column whose name no attribute has is offered one.
    await harness.user.keyboard('{Escape}');
    await harness.user.click(attributeControlIn(await mappingRow('score')));
    expect(
      await screen.findByRole('option', {
        name: /Create a new attribute named “score”/,
      }),
    ).toBeInTheDocument();
  });

  it('shows the first values of each column under its heading, outside the names of its controls', async () => {
    renderStageEditor({
      stage: rosterWith({ dataSource: 'sampled_roster_data' }),
      assets: {
        sampled_roster_data: {
          name: 'Sampled roster',
          type: 'network',
          source: 'sampled-roster.json',
        },
      },
      assetBytes: {
        'sampled-roster.json': JSON.stringify({
          nodes: [
            { attributes: { score: 12 } },
            { attributes: { score: '' } },
            { attributes: { score: 7 } },
            { attributes: { score: 30 } },
            { attributes: { score: 41 } },
          ],
        }),
      },
      sections: <RosterColumnMapping />,
    });

    const row = await mappingRow('score');
    const [headingCell] = within(row).getAllByRole('cell');
    // The first two values that are not empty, and an ellipsis for the rest.
    expect(headingCell).toHaveTextContent(/^score12, 7, …$/);
    expect(attributeControlIn(row)).toHaveAccessibleName(/score Not mapped$/);
  });

  /**
   * A column is stored only in an attribute that can store every one of its
   * values: a column of names mapped to a number attribute is marked, with
   * the reason, and the stage cannot be saved until the column is mapped
   * elsewhere or left out.
   */
  it('refuses to save a column mapped to an attribute that cannot store its values', async () => {
    const harness = renderStageEditor({
      stage: rosterWith({
        dataSource: 'named_roster_data',
        columnMapping: [{ column: 'nickname', variable: AGE }],
      }),
      assets: {
        named_roster_data: {
          name: 'Named roster',
          type: 'network',
          source: 'named-roster.json',
        },
      },
      assetBytes: {
        'named-roster.json': JSON.stringify({
          nodes: [
            { attributes: { nickname: 'Ama' } },
            { attributes: { nickname: 'B' } },
          ],
        }),
      },
      sections: <RosterColumnMapping />,
    });

    const row = await mappingRow('nickname');
    expect(attributeControlIn(row)).toHaveAccessibleDescription(
      expect.stringContaining('Some values in this column are not numbers.'),
    );
    expect(await harness.submit()).toBeNull();
    expect(
      screen.getByText(
        'Some columns are mapped to attributes that cannot store their values. Choose another attribute for each marked row, or leave the column unmapped.',
      ),
    ).toBeInTheDocument();

    await harness.user.click(attributeControlIn(row));
    // Listed like any other attribute that cannot store the column.
    expect(await screen.findByRole('option', { name: 'age' })).toHaveAttribute(
      'data-unavailable',
    );
    await harness.user.click(
      await screen.findByRole('option', { name: 'Leave this column unmapped' }),
    );
    await waitFor(async () =>
      expect(attributeOf(await mappingRow('nickname'))).toBe('Not mapped'),
    );
    const request = await harness.submit();
    expect(request?.stageDocument.columnMapping).toEqual([]);
  });

  it('leaves a column out of the nodes when the researcher unmaps it', async () => {
    const harness = renderStageEditor({
      stage: rosterWith(ROSTER_DATA),
      sections: <RosterColumnMapping />,
    });

    await harness.user.click(attributeControlIn(await mappingRow('age')));
    await harness.user.click(
      await screen.findByRole('option', { name: 'Leave this column unmapped' }),
    );

    await waitFor(async () =>
      expect(attributeOf(await mappingRow('age'))).toBe('Not mapped'),
    );
    const request = await harness.submit();
    expect(request?.stageDocument.columnMapping).toEqual([
      { column: 'name', variable: NAME },
    ]);
  });

  /**
   * A data file is stored in the protocol without encryption, so validation
   * refuses a column stored in an encrypted attribute. The editor never maps
   * one, and lists the attribute only to say why it cannot be chosen.
   */
  it('never stores a column in an encrypted attribute', async () => {
    const SECRET = testVariableId('score secret');
    const harness = renderStageEditor({
      stage: rosterWith({ dataSource: 'scored_roster_data' }),
      assets: SCORED_ROSTER.assets,
      assetBytes: SCORED_ROSTER.assetBytes,
      sections: <RosterColumnMapping />,
    });

    await mappingRow('score');
    const person = harness.protocolSections()[
      sectionId({ kind: 'codebookNode', typeId: PERSON_TYPE })
    ] as SectionDoc;
    harness.receiveCodebookUpdate({
      node: {
        [PERSON_TYPE]: {
          ...person,
          variables: {
            ...(person.variables as SectionDoc),
            [SECRET]: { name: 'score', type: 'text', encrypted: true },
          },
        },
      },
    });

    // Named after the column, and still not matched to it.
    expect(attributeOf(await mappingRow('score'))).toBe('Not mapped');
    await harness.user.click(attributeControlIn(await mappingRow('score')));
    const option = await screen.findByRole('option', { name: 'score' });
    expect(option).toHaveAttribute('aria-disabled', 'true');
    // Choosing it says why, and stores nothing.
    await harness.user.click(option);
    await waitFor(() =>
      expect(option).toHaveAccessibleDescription(
        expect.stringContaining(
          'Encrypted attributes cannot store a column, because the data file is stored without encryption.',
        ),
      ),
    );
    expect(attributeOf(await mappingRow('score'))).toBe('Not mapped');
  });

  /**
   * A file the host cannot read — an imported protocol whose manifest names an
   * asset whose bytes are broken or gone, which the host answers `inspect`
   * about with a refusal.
   *
   * The columns are unknown, exactly as they are while no file has been chosen
   * and while one is still being read, so nothing can be offered and nothing
   * can be judged: `useOrphanedColumns` deliberately calls no row dangling on
   * the strength of a question nobody has answered. Left at that, the three
   * sections stand OPEN under their ordinary descriptions over empty controls —
   * a required Attribute cell asking for a choice among nothing, a search
   * section inviting the researcher to pick the attributes people would search
   * for when none are offered — while the stage still holds the settings the
   * unreadable file is merely hiding, and the only affordance left on a
   * stranded row is Remove, which destroys them.
   */
  it('shuts the sections chosen from a data file that could not be read', async () => {
    const harness = renderStageEditor({
      assets: {
        broken_roster: {
          name: 'Broken Roster',
          type: 'network',
          source: 'broken.json',
        },
      },
      stage: rosterWith({
        dataSource: 'broken_roster',
        columnMapping: [
          { column: 'name', variable: NAME },
          { column: 'age', variable: AGE },
        ],
        cardOptions: {
          additionalProperties: [
            {
              id: testId('card-age'),
              variable: AGE,
              label: { 'en-US': 'Age' },
            },
          ],
        },
        sortOptions: {
          sortOrder: [
            { id: testId('sort-age'), property: AGE, direction: 'asc' },
          ],
          sortableProperties: [
            {
              id: testId('sortable-age'),
              variable: AGE,
              label: { 'en-US': 'Age' },
            },
          ],
        },
        searchOptions: { fuzziness: 0.5, matchProperties: [NAME] },
      }),
      sections: (
        <>
          <RosterColumnMapping />
          <RosterCardProperties />
          <SortOptionsSection />
          <SearchOptionsSection />
        </>
      ),
    });

    // Said by each of the four (the column mapping says it as its hint), because each is asking the same question of
    // the same file and each has to answer it the same way.
    await waitFor(() =>
      expect(
        screen.getAllByText(
          'The chosen data file could not be read, so there is nothing to choose from. The settings that this stage already has are kept.',
        ),
      ).toHaveLength(4),
    );

    // Nothing is offered, so nothing is editable either: an empty required
    // cell over a value the researcher cannot see is the state the message
    // above is there to explain.
    expectLocked(attributeCellIn(/Card display properties/));
    expect(attributeCellIn(/Sortable properties/)).toBeDisabled();
    expect(
      screen.getByRole('group', { name: /Searchable attributes/ }),
    ).toBeDisabled();

    // And nothing is lost. The file is unreadable, not the configuration: the
    // stage saves exactly what it arrived holding, so a researcher who fixes
    // the file finds their settings where they left them.
    const request = await harness.submit();
    expect(request?.stageDocument.columnMapping).toEqual([
      { column: 'name', variable: NAME },
      { column: 'age', variable: AGE },
    ]);
    expect(request?.stageDocument.searchOptions).toEqual({
      fuzziness: 0.5,
      matchProperties: [NAME],
    });
    expect(request?.stageDocument.cardOptions).toEqual({
      additionalProperties: [
        {
          id: testId('card-age'),
          variable: AGE,
          label: { 'en-US': 'Age' },
        },
      ],
    });
  });
});

describe("what a roster's cards show", () => {
  it('shows the card details a stage arrives with, and saves them unchanged', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('name-generator-roster-1'),
      sections: (
        <>
          <ExternalDataSourceSection />
        </>
      ),
    });

    // The columns arrive from the gateway, so nothing on this stage can be
    // judged until they have: a section rendered before them offers nothing.
    await mappingRow('age');
    // The stage's name, the type it lists, what it asks, how it behaves
    // and its messages belong to sections this mount does
    // not include.
    await harness.roundTrip({
      unowned: [
        'subject',
        'prompts',
        'behaviours',
        'minNodesNotice',
        'maxNodesNotice',
        'allAddedNotice',
      ],
    });
  });

  it('offers the attributes that the data file’s columns are mapped to', async () => {
    const harness = renderStageEditor({
      stage: rosterWith({
        ...ROSTER_DATA,
        cardOptions: {
          additionalProperties: [
            {
              id: testId('card-age'),
              label: { 'en-US': 'Age' },
              variable: AGE,
            },
          ],
        },
      }),
      sections: <RosterCardProperties />,
    });

    // The attributes that the stage's columns are mapped to, by name, and no
    // other attribute of the node type.
    await waitFor(() =>
      expect(attributeCellIn(/Card display properties/)).not.toHaveAttribute(
        'aria-disabled',
      ),
    );
    expect(
      await offeredAttributes(
        harness.user,
        attributePickerIn(/Card display properties/),
      ),
    ).toEqual([AGE, NAME]);
  });

  /**
   * A row's own cells only display their errors, so a card detail with an
   * attribute and no label reaches the protocol as `{ variable: AGE }` and
   * fails the roster stage's schema against a path.
   */
  it('refuses to save a card detail with no label', async () => {
    const harness = renderStageEditor({
      stage: rosterWith({
        ...ROSTER_DATA,
        cardOptions: {
          additionalProperties: [{ id: testId('card-age'), variable: AGE }],
        },
      }),
      sections: <RosterCardProperties />,
    });

    expect(await harness.submit()).toBeNull();
    expect(
      screen.getByText('Every row needs a value in each column.'),
    ).toBeInTheDocument();
  });

  /**
   * The column is not half-missing: the row holds a name, and the name is
   * exactly the problem. Left to the options alone the cell renders BLANK —
   * nothing in the list carries the id — so the researcher sees an empty
   * required cell, cannot find out what it points at, and saves the dangling
   * reference straight back. `cardOptions.additionalProperties` accepts it,
   * and the interview renders a card detail with nothing under it.
   */
  it('says which column a card detail points at when the file lacks it', async () => {
    const harness = renderStageEditor({
      stage: rosterNamingALostColumn(),
      sections: <RosterCardProperties />,
    });

    // Readable as the current choice rather than blank...
    await waitFor(() =>
      expect(attributeCellIn(/Card display properties/)).toHaveTextContent(
        'nickname',
      ),
    );
    // ...and never choosable afresh.
    expect(
      await unavailableReason(
        harness.user,
        attributePickerIn(/Card display properties/),
        'nickname',
      ),
    ).toBe(UNMAPPED_REASON);
  });

  it('refuses to save a card detail naming a column the file does not have', async () => {
    const harness = renderStageEditor({
      stage: rosterNamingALostColumn(),
      sections: <RosterCardProperties />,
    });

    await waitFor(() =>
      expect(attributeCellIn(/Card display properties/)).toHaveTextContent(
        'nickname',
      ),
    );

    expect(await harness.submit()).toBeNull();
    expect(
      screen.getByText(
        'No column of the data file is mapped to the attribute in this row. Choose another attribute or delete the row.',
      ),
    ).toBeInTheDocument();
  });

  /**
   * The refusal has to be one the researcher can act on, so the way out is
   * part of the behaviour. Choosing an attribute clears the label beside it —
   * a label describes the column it sits next to, and this row now names a
   * different one — so the way out is both halves of the row, and the save
   * goes through once they are both answered.
   */
  it('saves once the card detail is pointed at a column the file has', async () => {
    // Only the card detail names the lost column, so fixing it is the whole
    // of what the save waits for.
    const harness = renderStageEditor({
      stage: rosterWith({
        ...ROSTER_DATA,
        cardOptions: lostColumnCardOptions,
      }),
      sections: <RosterCardProperties />,
    });

    await waitFor(() =>
      expect(attributeCellIn(/Card display properties/)).toHaveTextContent(
        'nickname',
      ),
    );
    expect(await harness.submit()).toBeNull();

    await chooseAttributeById(
      harness.user,
      attributePickerIn(/Card display properties/),
      AGE,
    );
    await harness.user.type(
      screen.getByRole('textbox', { name: /Label/ }),
      'Age',
    );

    const request = await harness.submit();
    expect(request?.stageDocument.cardOptions).toEqual({
      additionalProperties: [
        {
          id: testId('card-nickname'),
          variable: AGE,
          label: { 'en-US': 'Age' },
        },
      ],
    });
    // Pointed elsewhere, so the id it used to hold stops being offered at all.
    expect(
      await unavailableAttributes(
        harness.user,
        attributePickerIn(/Card display properties/),
      ),
    ).toEqual([]);
  });

  /**
   * Deleting the last row is a decision — this roster's cards show nothing but
   * a name — and the schema says that by the key not being there. An empty
   * array would round-trip as a configured-but-empty list.
   */
  it('writes no card details once the last one is deleted', async () => {
    const harness = renderStageEditor({
      stage: rosterWith({
        ...ROSTER_DATA,
        cardOptions: {
          additionalProperties: [
            {
              id: testId('card-age'),
              variable: AGE,
              label: { 'en-US': 'Age' },
            },
          ],
        },
      }),
      sections: <RosterCardProperties />,
    });

    await removeTheOnlyRow(harness, /Card display properties/);
    // The list's shared empty state, which is what Architect leaves here.
    await screen.findByText('No items available.');

    const request = await harness.submit();
    expect(request).not.toBeNull();
    // `hasOwn` rather than a comparison against undefined: a key left standing
    // over an empty container is exactly the failure this is about, and
    // `toBeUndefined` passes for a `cardOptions` holding `{}`.
    expect(Object.hasOwn(request?.stageDocument ?? {}, 'cardOptions')).toBe(
      false,
    );
  });
});

describe('how a roster is ordered', () => {
  it('offers the mapped attributes, and Existing order as the only function', async () => {
    const harness = renderStageEditor({
      stage: rosterWith({
        ...ROSTER_DATA,
        sortOptions: {
          sortOrder: [
            {
              id: testId('sort-age'),
              property: AGE,
              direction: 'desc',
            },
          ],
        },
      }),
      sections: <SortOptionsSection />,
    });

    await waitFor(() =>
      expect(attributeCellIn(/Sort rule/)).not.toHaveAttribute('aria-disabled'),
    );
    expect(
      await offeredAttributes(harness.user, attributePickerIn(/Sort rule/)),
    ).toEqual([AGE, NAME, functionRowValue('existingOrder', 'node')]);
  });

  /**
   * The order of the rows in the file, which is what the function gives here. A
   * roster has one rule, so its choice says nothing of another.
   */
  it('stores a starting order by Existing order, with the function in the stage', async () => {
    const harness = renderStageEditor({
      stage: rosterWith({
        ...ROSTER_DATA,
        sortOptions: {
          sortOrder: [
            { id: testId('sort-age'), property: AGE, direction: 'asc' },
          ],
        },
      }),
      sections: <SortOptionsSection />,
    });

    await waitFor(() =>
      expect(attributeCellIn(/Sort rule/)).not.toHaveAttribute('aria-disabled'),
    );
    await harness.user.click(attributeCellIn(/Sort rule/));
    const existingOrder = await screen.findByRole('option', {
      name: 'Existing order',
    });
    expect(existingOrder).toHaveAccessibleDescription(
      'The order of the rows in the data file.',
    );
    await harness.user.click(existingOrder);
    await harness.user.selectOptions(
      await screen.findByRole('combobox', { name: 'Direction' }),
      'desc',
    );

    const saved = (await harness.submit())?.stageDocument;
    const functions = Object.entries(Object(saved?.functions));
    expect(functions).toEqual([
      [expect.any(String), { function: 'existingOrder', about: 'node' }],
    ]);
    expect(saved?.sortOptions).toEqual({
      sortOrder: [
        {
          id: testId('sort-age'),
          function: functions[0]?.[0],
          direction: 'desc',
        },
      ],
    });
    // Only one rule: there is no button to add another.
    expect(
      screen.queryByRole('button', { name: 'Add new sort rule' }),
    ).not.toBeInTheDocument();
  });

  it('moves focus to the button that adds a rule once the rule is deleted', async () => {
    const harness = renderStageEditor({
      stage: rosterWith({
        ...ROSTER_DATA,
        sortOptions: {
          sortOrder: [
            { id: testId('sort-age'), property: AGE, direction: 'asc' },
          ],
        },
      }),
      sections: <SortOptionsSection />,
    });

    await removeTheOnlyRow(harness, /Sort rule/);
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Add new sort rule' }),
      ).toHaveFocus(),
    );
  });

  /**
   * A sort rule that names an attribute but no direction reaches the protocol
   * as `{ property: AGE }` and fails `SortRuleSchema`.
   */
  it('refuses to save a sort rule with no direction', async () => {
    const harness = renderStageEditor({
      stage: rosterWith({
        ...ROSTER_DATA,
        sortOptions: {
          sortOrder: [{ id: testId('sort-age'), property: AGE, direction: '' }],
        },
      }),
      sections: <SortOptionsSection />,
    });

    expect(await harness.submit()).toBeNull();
    expect(
      screen.getByText(
        'Choose what to sort by, and a direction, for every sort rule.',
      ),
    ).toBeInTheDocument();
  });

  it('refuses a starting order naming a column the file does not have', async () => {
    const harness = renderStageEditor({
      stage: rosterNamingALostColumn(),
      sections: <SortOptionsSection />,
    });

    await waitFor(() =>
      expect(attributeCellIn(/Sort rule/)).toHaveTextContent('nickname'),
    );

    expect(await harness.submit()).toBeNull();
    expect(
      screen.getAllByText(
        'No column of the data file is mapped to the attribute in this row. Choose another attribute or delete the row.',
      ).length,
    ).toBeGreaterThan(0);
  });

  /**
   * Emptying one of the two lists is not emptying the capability: the
   * researcher chose what participants may sort by, and only the starting
   * order went.
   */
  it('keeps the sortable attributes when only the starting order is emptied', async () => {
    const harness = renderStageEditor({
      stage: rosterWith({
        ...ROSTER_DATA,
        sortOptions: {
          sortOrder: [
            { id: testId('sort-age'), property: AGE, direction: 'asc' },
          ],
          sortableProperties: [
            {
              id: testId('sortable-age'),
              variable: AGE,
              label: { 'en-US': 'Age' },
            },
          ],
        },
      }),
      sections: <SortOptionsSection />,
    });

    await removeTheOnlyRow(harness, /Sort rule/);
    await screen.findByText('No items available.');

    const request = await harness.submit();
    expect(request?.stageDocument.sortOptions).toEqual({
      sortableProperties: [
        {
          id: testId('sortable-age'),
          variable: AGE,
          label: { 'en-US': 'Age' },
        },
      ],
    });

    // The capability still holds a decision, so it is still switched on.
    reopenSaved(harness, request!.stageDocument, <SortOptionsSection />);
    expect(
      await screen.findByRole('switch', { name: 'Sort behavior' }),
    ).toBeChecked();
  });

  /**
   * The other end of the same rule: with both lists emptied the capability
   * holds nothing, so it leaves the stage entirely rather than staying behind
   * as a `sortOptions` of two empty arrays.
   */
  it('writes no sorting at all once both lists are emptied', async () => {
    const harness = renderStageEditor({
      stage: rosterWith({
        ...ROSTER_DATA,
        sortOptions: {
          sortOrder: [
            { id: testId('sort-age'), property: AGE, direction: 'asc' },
          ],
          sortableProperties: [
            {
              id: testId('sortable-age'),
              variable: AGE,
              label: { 'en-US': 'Age' },
            },
          ],
        },
      }),
      sections: <SortOptionsSection />,
    });

    await removeTheOnlyRow(harness, /Sort rule/);
    await removeTheOnlyRow(harness, /Sortable properties/);
    await waitFor(() =>
      expect(screen.getAllByText('No items available.')).toHaveLength(2),
    );

    // Still on, because the researcher has not said otherwise.
    expect(screen.getByRole('switch', { name: 'Sort behavior' })).toBeChecked();

    const request = await harness.submit();
    expect(request).not.toBeNull();
    expect(Object.hasOwn(request?.stageDocument ?? {}, 'sortOptions')).toBe(
      false,
    );

    reopenSaved(harness, request!.stageDocument, <SortOptionsSection />);
    expect(
      await screen.findByRole('switch', { name: 'Sort behavior' }),
    ).not.toBeChecked();
  });

  it('writes nothing for a roster kept in the file’s own order', async () => {
    const harness = renderStageEditor({
      stage: rosterWith(ROSTER_DATA),
      sections: <SortOptionsSection />,
    });

    const request = await harness.submit();
    expect(request).not.toBeNull();
    expect(request?.stageDocument.sortOptions).toBeUndefined();
  });
});

describe('how a participant searches a roster', () => {
  it('matches against the mapped attributes', async () => {
    renderStageEditor({
      stage: rosterWith({
        ...ROSTER_DATA,
        searchOptions: { fuzziness: 0.5, matchProperties: [NAME] },
      }),
      sections: <SearchOptionsSection />,
    });

    expect(await screen.findByRole('checkbox', { name: 'name' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'age' })).not.toBeChecked();
  });

  it('shows both settings, each with its notice, in the section itself', async () => {
    renderStageEditor({
      stage: rosterWith({
        ...ROSTER_DATA,
        searchOptions: { fuzziness: 0.5, matchProperties: [NAME] },
      }),
      sections: <SearchOptionsSection />,
    });

    const search = within(
      await screen.findByRole('region', { name: 'Search behavior' }),
    );
    expect(search.queryAllByRole('region')).toHaveLength(0);
    expect(
      search.getByRole('group', { name: /Searchable attributes/ }),
    ).toBeInTheDocument();
    expect(
      search.getByText(
        'Every attribute you choose is searched on each keystroke, so a long roster searches faster with fewer of them.',
      ),
    ).toBeInTheDocument();
    expect(search.getByText('Search accuracy')).toBeInTheDocument();
    expect(
      search.getByText(
        'If the roster contains many similar nodes, selecting "Exact" or "High accuracy" will help narrow down searches. In contrast, a low accuracy search will allow for typos and spelling mistakes.',
      ),
    ).toBeInTheDocument();
  });

  it('records what the researcher chose to search on', async () => {
    const harness = renderStageEditor({
      stage: rosterWith({
        ...ROSTER_DATA,
        searchOptions: { fuzziness: 0.5, matchProperties: [NAME] },
      }),
      sections: <SearchOptionsSection />,
    });

    await harness.user.click(
      await screen.findByRole('checkbox', { name: 'age' }),
    );

    const request = await harness.submit();
    expect(request?.stageDocument.searchOptions).toMatchObject({
      matchProperties: [NAME, AGE],
    });
  });

  it('writes nothing for a roster the participant cannot search', async () => {
    const harness = renderStageEditor({
      stage: rosterWith(ROSTER_DATA),
      sections: <SearchOptionsSection />,
    });

    const request = await harness.submit();
    expect(request).not.toBeNull();
    expect(request?.stageDocument.searchOptions).toBeUndefined();
  });

  /**
   * Switching search on and saving straight away is the commonest way to reach
   * it. The attributes start empty and say so in the section's own words; the
   * tolerance starts on the setting the scale shows (see `DEFAULT_TOLERANCE`),
   * so the only thing left to refuse is the half nobody has chosen.
   */
  it('refuses a search switched on and left empty, in the section’s own words', async () => {
    const harness = renderStageEditor({
      stage: rosterWith(ROSTER_DATA),
      sections: <SearchOptionsSection />,
    });

    await harness.user.click(
      await screen.findByRole('switch', { name: 'Search behavior' }),
    );
    await screen.findByRole('group', { name: /Searchable attributes/ });

    await waitFor(() =>
      expect(harness.outline()).toEqual([
        { title: 'Search behavior', state: 'Not finished' },
      ]),
    );

    expect(await harness.submit()).toBeNull();
    expect(
      screen.getByText(
        'Choose at least one attribute for a search to match against.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Choose how closely a search must match.'),
    ).not.toBeInTheDocument();
  });

  /**
   * The scale rests its thumb on "High accuracy" before anything is chosen.
   * The field used to stay empty beneath it, so the researcher saw a tolerance
   * the stage did not hold, and "Finished Editing" refused the stage for having
   * none until the thumb was moved away and back.
   */
  it('starts a search switched on at the tolerance the scale shows, and saves it', async () => {
    const harness = renderStageEditor({
      stage: rosterWith(ROSTER_DATA),
      sections: <SearchOptionsSection />,
    });

    await harness.user.click(
      await screen.findByRole('switch', { name: 'Search behavior' }),
    );
    expect(
      await screen.findByRole('slider', { name: /Search accuracy/ }),
    ).toHaveAttribute('aria-valuetext', 'High accuracy');

    await harness.user.click(
      await screen.findByRole('checkbox', { name: 'name' }),
    );

    const request = await harness.submit();
    expect(request?.stageDocument.searchOptions).toEqual({
      matchProperties: [NAME],
      fuzziness: 0.25,
    });
  });

  /**
   * The way a researcher actually reaches it: the data file is chosen first,
   * its columns are mapped automatically, and only then is search switched
   * on, so the tolerance has never been set. The scale must show the
   * tolerance that a save writes.
   */
  it('starts at the tolerance the scale shows after the data file is chosen', async () => {
    const harness = renderStageEditor({
      stage: rosterWith({}),
      sections: (
        <>
          <ExternalDataSourceSection />
        </>
      ),
    });

    await harness.user.click(
      await screen.findByRole('button', { name: 'Select a data file' }),
    );
    await harness.user.click(
      await screen.findByRole('button', { name: 'Roster' }),
    );
    await harness.user.click(
      await screen.findByRole('switch', { name: 'Search behavior' }),
    );
    expect(
      await screen.findByRole('slider', { name: /Search accuracy/ }),
    ).toHaveAttribute('aria-valuetext', 'High accuracy');

    await harness.user.click(
      await screen.findByRole('checkbox', { name: 'name' }),
    );
    const request = await harness.submit();
    expect(request?.stageDocument.searchOptions).toEqual({
      matchProperties: [NAME],
      fuzziness: 0.25,
    });
  });

  it('starts at the tolerance the scale shows when search is switched off and on again', async () => {
    const harness = renderStageEditor({
      stage: rosterWith({
        ...ROSTER_DATA,
        searchOptions: { fuzziness: 0.75, matchProperties: [NAME] },
      }),
      sections: <SearchOptionsSection />,
    });

    await harness.user.click(
      await screen.findByRole('switch', { name: 'Search behavior' }),
    );
    await harness.user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Turn off search',
      }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole('slider', { name: /Search accuracy/ }),
      ).not.toBeInTheDocument(),
    );

    await harness.user.click(
      screen.getByRole('switch', { name: 'Search behavior' }),
    );
    expect(
      await screen.findByRole('slider', { name: /Search accuracy/ }),
    ).toHaveAttribute('aria-valuetext', 'High accuracy');

    await harness.user.click(
      await screen.findByRole('checkbox', { name: 'age' }),
    );
    const request = await harness.submit();
    expect(request?.stageDocument.searchOptions).toEqual({
      matchProperties: [AGE],
      fuzziness: 0.25,
    });
  });

  it('keeps the tolerance a stage was saved with', async () => {
    const harness = renderStageEditor({
      stage: rosterWith({
        ...ROSTER_DATA,
        searchOptions: { fuzziness: 0.75, matchProperties: [NAME] },
      }),
      sections: <SearchOptionsSection />,
    });

    expect(
      await screen.findByRole('slider', { name: /Search accuracy/ }),
    ).toHaveAttribute('aria-valuetext', 'Low accuracy');

    const request = await harness.submit();
    expect(request?.stageDocument.searchOptions).toEqual({
      matchProperties: [NAME],
      fuzziness: 0.75,
    });
  });

  /**
   * The other half of the same hole. A stage arriving with attributes and no
   * tolerance is refused by the schema as `searchOptions.fuzziness`, and used
   * to pass here because the empty tolerance excused itself whenever it was
   * the missing half.
   */
  it('refuses attributes chosen with no tolerance', async () => {
    const harness = renderStageEditor({
      stage: rosterWith({
        ...ROSTER_DATA,
        searchOptions: { matchProperties: [NAME] },
      }),
      sections: <SearchOptionsSection />,
    });

    await screen.findByRole('checkbox', { name: 'name' });

    expect(await harness.submit()).toBeNull();
    expect(
      screen.getByText('Choose how closely a search must match.'),
    ).toBeInTheDocument();
  });

  /**
   * A checked column the data file does not carry, which is the hole the card
   * and sort lists already answer for their own rows. A checkbox group is the
   * worst place for it: a row at least shows an empty cell, whereas a checked
   * attribute the option list does not carry is simply not rendered — so the
   * researcher sees a search that looks fully configured, and saves a search
   * matching against a column that is not there without ever being told.
   *
   * The stage arrives holding it. Choosing another data file reaches the
   * same state (see "maps the new file’s columns when the file changes").
   */
  it('names a checked attribute the data file does not have', async () => {
    renderStageEditor({
      stage: rosterWith({
        ...ROSTER_DATA,
        searchOptions: { fuzziness: 0.5, matchProperties: ['nickname'] },
      }),
      sections: <SearchOptionsSection />,
    });

    const orphan = await screen.findByRole('checkbox', {
      name: UNMAPPED_NICKNAME,
    });
    // On screen and checked, so what the search matches is readable...
    expect(orphan).toBeChecked();
    // ...and the columns the file does carry are still offered beside it.
    expect(screen.getByRole('checkbox', { name: 'name' })).toBeInTheDocument();
  });

  it('refuses to save a search matching an attribute the file does not have', async () => {
    const harness = renderStageEditor({
      stage: rosterWith({
        ...ROSTER_DATA,
        searchOptions: { fuzziness: 0.5, matchProperties: ['nickname'] },
      }),
      sections: <SearchOptionsSection />,
    });

    await screen.findByRole('checkbox', {
      name: UNMAPPED_NICKNAME,
    });

    expect(await harness.submit()).toBeNull();
    expect(
      screen.getByText(
        'One of the checked attributes has no column of the data file mapped to it. Uncheck that attribute and choose another.',
      ),
    ).toBeInTheDocument();
  });

  it('refuses to save a search matching an attribute that is not a Text or Number attribute', async () => {
    const harness = renderStageEditor({
      stage: rosterWith({
        ...ROSTER_DATA,
        columnMapping: [
          { column: 'name', variable: NAME },
          { column: 'contactType', variable: CONTACT_TYPE },
        ],
        searchOptions: { fuzziness: 0.5, matchProperties: [CONTACT_TYPE] },
      }),
      sections: <SearchOptionsSection />,
    });

    expect(
      await screen.findByRole('checkbox', {
        name: /Only Text and Number attributes can be searched\.$/,
      }),
    ).toBeChecked();

    expect(await harness.submit()).toBeNull();
    expect(
      screen.getByText(
        'One of the checked attributes cannot be searched, because it is not a Text or Number attribute. Uncheck that attribute and choose another.',
      ),
    ).toBeInTheDocument();
  });

  /**
   * Unchecking is the one way out the refusal names, and taking it destroys the
   * control that was clicked: the orphan is offered only while it is still
   * checked, so the click removes the checkbox in the same commit and the
   * refusal that named the problem goes with it. Focus then falls to `<body>`,
   * and a researcher working from the keyboard or a screen reader is returned
   * to the top of the document with nothing said about what they just did.
   */
  it('keeps focus in the search after unchecking an attribute the file does not have', async () => {
    const harness = renderStageEditor({
      stage: rosterWith({
        ...ROSTER_DATA,
        searchOptions: {
          fuzziness: 0.5,
          matchProperties: [NAME, 'nickname'],
        },
      }),
      sections: <SearchOptionsSection />,
    });

    const orphan = await screen.findByRole('checkbox', {
      name: UNMAPPED_NICKNAME,
    });
    await harness.user.click(orphan);

    // Gone for good, which is what keeps a lost column from being chosen
    // afresh — and is why focus had nowhere of its own to return to.
    expect(orphan).not.toBeInTheDocument();
    expect(document.activeElement).not.toBe(document.body);
    expect(
      screen.getByRole('group', { name: /Searchable attributes/ }),
    ).toContainElement(document.activeElement as HTMLElement);
  });

  /**
   * The schema takes any number, so a protocol authored elsewhere can hold a
   * tolerance that is not one of the four this section names. The scale renders
   * from its option list, so such a value would be no position at all: the
   * control reads as unanswered, the thumb parks on the middle option, and the
   * first interaction near it records that option over a setting nobody asked
   * to change.
   */
  it('shows a tolerance the stage was saved with, off the four settings', async () => {
    renderStageEditor({
      stage: rosterWith({
        ...ROSTER_DATA,
        searchOptions: { fuzziness: 0.4, matchProperties: [NAME] },
      }),
      sections: <SearchOptionsSection />,
    });

    expect(await screen.findByRole('slider')).toHaveAttribute(
      'aria-valuetext',
      'Saved setting (0.4)',
    );
  });

  /**
   * And it is not a fifth tolerance: it is only ever on offer while the stage
   * still holds it, so a researcher who moves to a named setting cannot get
   * back to it by picking it again.
   */
  it('stops offering it once a named setting is chosen', async () => {
    const harness = renderStageEditor({
      stage: rosterWith({
        ...ROSTER_DATA,
        searchOptions: { fuzziness: 0.4, matchProperties: [NAME] },
      }),
      sections: <SearchOptionsSection />,
    });

    const slider = await screen.findByRole('slider');
    slider.focus();
    await harness.user.keyboard('{ArrowRight}');

    await waitFor(() =>
      expect(screen.getByRole('slider')).toHaveAttribute(
        'aria-valuetext',
        'Medium accuracy',
      ),
    );
    expect(screen.queryByText('Saved setting (0.4)')).toBeNull();

    const request = await harness.submit();
    expect(request?.stageDocument.searchOptions).toMatchObject({
      fuzziness: 0.5,
    });
  });
});
