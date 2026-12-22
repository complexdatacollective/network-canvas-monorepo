import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  fixtureStageIds,
  fixtureStageId,
  fixtureTypeId,
  fixtureVariableId,
} from '../../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../../testing/renderStageEditor.tsx';
import { writeInto } from '../../__tests__/writeInto.ts';
import { nameGeneratorRosterStageEditor } from '../NameGeneratorRosterStageEditor.ts';

/** Where a host would insert a new one: over the stage the fixture holds. */
const ROSTER_INDEX = fixtureStageIds().indexOf(
  fixtureStageId('name-generator-roster-1'),
);

const stageNameInput = (): HTMLElement =>
  screen.getByRole('textbox', { name: 'Stage name' });

/** The headings in the first cell of each row of the column mapping table. */
const mappingHeadings = (): string[] => {
  const section = screen.getByRole('region', { name: 'Roster configuration' });
  return within(section)
    .queryAllByRole('row')
    .slice(1)
    .map(
      (row) =>
        within(row).getAllByRole('cell')[0]?.firstElementChild?.textContent ??
        '',
    );
};

/**
 * The whole journey a researcher makes to a saveable roster, which is what
 * this editor is FOR and what no section test can ask.
 *
 * The section order, the fixture round trip and the whole-schema round trip
 * are the family's, in `editors/__tests__/censusBinEditors.test.tsx`. What is
 * here is the sequence: the type this stage adds, the data file the people
 * come from, and the question that offers them — with the three sections that
 * describe the list itself waiting on the file, because every one of them is
 * chosen from its columns.
 */
describe('creating a roster name generator', () => {
  it('saves the new stage once it has a data file and a question to ask', async () => {
    const harness = renderStageEditor({
      create: { type: 'NameGeneratorRoster', position: ROSTER_INDEX },
      registry: nameGeneratorRosterStageEditor,
    });

    await waitFor(() =>
      expect(stageNameInput()).toHaveValue('Roster Name Generator'),
    );
    // Nothing about the list can be decided before the file it is a list of,
    // which the section says by being unusable rather than by a sentence of
    // its own — as Architect's does.
    expect(
      screen.getByRole('switch', { name: 'Roster sorting' }),
    ).toBeDisabled();

    await harness.user.click(screen.getByRole('radio', { name: 'person' }));
    await harness.user.click(
      await screen.findByRole('button', { name: /Select/ }),
    );
    await harness.user.click(
      await screen.findByRole('button', { name: 'Roster' }),
    );
    // The file's columns, in the order of the file, once it has been read.
    await waitFor(() => expect(mappingHeadings()).toEqual(['name', 'age']));

    await harness.user.click(
      screen.getByRole('button', { name: 'Create new prompt' }),
    );
    await writeInto(
      harness,
      await screen.findByRole('textbox', { name: 'Prompt text' }),
      'Select people from the roster',
    );
    await harness.user.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const request = await harness.submit();
    expect(request?.stageDocument).toMatchObject({
      type: 'NameGeneratorRoster',
      subject: { entity: 'node', types: [fixtureTypeId('node', 'person')] },
      dataSource: 'roster_data',
      // Mapped automatically once the file has been read: each column is
      // stored in the attribute of the same name, in the order of the file.
      columnMapping: [
        {
          column: 'name',
          variable: fixtureVariableId(
            { entity: 'node', typeName: 'person' },
            'name',
          ),
        },
        {
          column: 'age',
          variable: fixtureVariableId(
            { entity: 'node', typeName: 'person' },
            'age',
          ),
        },
      ],
    });
    // The heading over the people it offers, which the researcher was never
    // asked for: the interview shows Network Canvas's, so the stage holds none.
    expect(request?.stageDocument).not.toHaveProperty('panelTitle');
    expect(request?.stageDocument.prompts).toEqual([
      {
        id: expect.any(String) as unknown as string,
        text: { 'en-US': 'Select people from the roster' },
      },
    ]);
    // A roster whose cards, order and search were never configured saves none
    // of the three, rather than three empty containers.
    for (const key of ['cardOptions', 'sortOptions', 'searchOptions']) {
      expect(Object.hasOwn(request?.stageDocument ?? {}, key)).toBe(false);
    }
  });

  it('lists the sections the data file unlocks in page order', async () => {
    const harness = renderStageEditor({
      create: { type: 'NameGeneratorRoster', position: ROSTER_INDEX },
      registry: nameGeneratorRosterStageEditor,
    });

    await waitFor(() =>
      expect(stageNameInput()).toHaveValue('Roster Name Generator'),
    );
    const order = harness.outline().map((section) => section.title);

    await harness.user.click(screen.getByRole('radio', { name: 'person' }));
    await harness.user.click(
      await screen.findByRole('button', { name: /Select/ }),
    );
    await harness.user.click(
      await screen.findByRole('button', { name: 'Roster' }),
    );
    await waitFor(() => expect(mappingHeadings()).toEqual(['name', 'age']));

    expect(harness.outline().map((section) => section.title)).toEqual(order);
  });

  /**
   * The roster IS the panel, so this generator has no side panels — the schema
   * gives `panels` to the other two and to nothing else, and a heading
   * qualified by panels this stage cannot have would name a stage nobody could
   * author.
   */
  it('offers no side panels, and proposes a name that claims none', async () => {
    const harness = renderStageEditor({
      create: { type: 'NameGeneratorRoster', position: ROSTER_INDEX },
      registry: nameGeneratorRosterStageEditor,
    });

    await harness.user.click(screen.getByRole('radio', { name: 'person' }));
    await waitFor(() =>
      expect(stageNameInput()).toHaveValue('Person Roster Name Generator'),
    );
    expect(harness.outline().map((section) => section.title)).not.toContain(
      'Side panels',
    );
  });
});
