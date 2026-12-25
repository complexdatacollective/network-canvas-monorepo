import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';

import { narrativeSections } from '../../editors/narrative/__tests__/narrativeFixtures.tsx';
import { useStageValue } from '../../form/stageFormHooks.ts';
import NodePanelsSection from '../../sections/panels/NodePanelsSection.tsx';
import {
  fixtureLayoutId,
  fixtureTypeId,
  loadFixtureStage,
} from '../../testing/protocolFixture.ts';
import {
  renderStageEditor,
  type StageEditorHarness,
} from '../../testing/renderStageEditor.tsx';
import { testId } from '../../testing/testId.ts';

const PERSON = fixtureTypeId('node', 'person');
const RULE_EDITOR = 'Construct a Rule';

const filter = {
  rules: [
    {
      id: testId('stored rule'),
      type: 'node',
      options: { type: PERSON, operator: 'EXISTS' },
    },
  ],
};

/** A stage whose one row has a filter, and how to open the row. */
const ROWS = {
  panel: {
    stage: 'name-generator-1',
    fields: {
      panels: [
        {
          id: testId('panel'),
          title: { 'en-US': 'People' },
          dataSource: 'existing',
          filter,
        },
      ],
    },
    sections: <NodePanelsSection />,
    edit: 'Edit panel',
    key: 'panels',
  },
  preset: {
    stage: 'narrative-1',
    fields: {
      presets: [
        {
          id: testId('preset'),
          label: { 'en-US': 'Preset' },
          layout: fixtureLayoutId('layout'),
          filter,
        },
      ],
    },
    sections: narrativeSections,
    edit: 'Edit preset',
    key: 'presets',
  },
} as const;

/** What the open stage has under `functions`, as it is being edited. */
function StageFunctions() {
  const functions = useStageValue('functions');
  return (
    <output data-testid="stage-functions" hidden>
      {functions === undefined ? '' : JSON.stringify(functions)}
    </output>
  );
}

const functionsOfStage = (): unknown => {
  const { textContent } = screen.getByTestId('stage-functions');
  return textContent === '' ? undefined : JSON.parse(textContent ?? '');
};

const openRow = async (row: keyof typeof ROWS) => {
  const { stage: handle, fields, sections, edit } = ROWS[row];
  const stage = loadFixtureStage(handle);
  const harness = renderStageEditor({
    stage: {
      id: stage.id,
      type: stage.type,
      fields: { ...stage.fields, ...fields } as SectionDoc,
    },
    sections: (
      <>
        {sections}
        <StageFunctions />
      </>
    ),
  });
  await harness.user.click(screen.getByRole('button', { name: edit }));
  return { harness, dialog: await screen.findByRole('dialog') };
};

/** Makes the rule in the rule editor compare Node number, and saves it. */
const chooseNodeNumber = async (
  { user }: Pick<StageEditorHarness, 'user'>,
  editor: HTMLElement,
) => {
  await user.click(within(editor).getByRole('radio', { name: /^Function/ }));
  await user.click(
    await within(editor).findByRole('option', { name: /^Node number/ }),
  );
  await user.selectOptions(
    await within(editor).findByRole('combobox', { name: /Operator/ }),
    'EXISTS',
  );
  await user.click(
    within(editor).getByRole('button', { name: 'Finish and Close' }),
  );
  await waitFor(() =>
    expect(screen.queryByRole('dialog', { name: RULE_EDITOR })).toBeNull(),
  );
};

/** Adds a rule to the row's filter that compares the function Node number. */
const addFunctionRule = async (
  { user }: StageEditorHarness,
  dialog: HTMLElement,
) => {
  await user.click(
    within(dialog).getByRole('button', { name: 'Add new filter rule' }),
  );
  const editor = await screen.findByRole('dialog', { name: RULE_EDITOR });
  await chooseNodeNumber({ user }, editor);
  // Kept on the stage while the dialog is still open.
  expect(functionsOfStage()).toBeDefined();
  await user.click(
    await within(dialog).findByRole('radio', { name: 'All rules must match' }),
  );
};

const closed = () =>
  waitFor(() => expect(screen.queryAllByRole('dialog')).toHaveLength(0));

/**
 * The function that a rule of a row compares is kept on the stage, while the
 * rule itself waits in the row's dialog until the row is saved. The two follow
 * the dialog's Save and Cancel together.
 */
describe.each(['panel', 'preset'] as const)(
  'a rule on a function in the filter of a %s',
  (row) => {
    it('keeps its function when the dialog is saved', async () => {
      const { harness, dialog } = await openRow(row);
      await addFunctionRule(harness, dialog);
      await harness.user.click(
        within(dialog).getByRole('button', { name: 'Save' }),
      );
      await closed();

      const saved = (await harness.submit())?.stageDocument;
      const [id, ...others] = Object.keys(saved?.functions ?? {});
      expect(others).toEqual([]);
      expect(saved?.functions).toEqual({
        [id!]: { function: 'nodeNumber', about: 'node' },
      });
      expect(saved?.[ROWS[row].key]).toEqual([
        expect.objectContaining({
          filter: {
            join: 'AND',
            rules: [
              filter.rules[0],
              expect.objectContaining({
                type: 'function',
                options: { function: id, operator: 'EXISTS' },
              }),
            ],
          },
        }),
      ]);
    });

    it('is not reported as broken once its function is on the stage', async () => {
      const { harness, dialog } = await openRow(row);
      const { user } = harness;
      await user.click(
        within(dialog).getByRole('button', { name: /^Edit rule:/ }),
      );
      const editor = await screen.findByRole('dialog', { name: RULE_EDITOR });
      await chooseNodeNumber(harness, editor);
      expect(functionsOfStage()).toBeDefined();
      expect(
        await within(dialog).findByText(/Node number has an answer/),
      ).toBeInTheDocument();
      await waitFor(() =>
        expect(
          within(dialog).queryByText(/cannot be used as it stands/),
        ).toBeNull(),
      );
    });

    it('leaves no function when the dialog is cancelled', async () => {
      const { harness, dialog } = await openRow(row);
      await addFunctionRule(harness, dialog);
      await harness.user.click(
        within(dialog).getByRole('button', { name: 'Cancel' }),
      );
      await harness.user.click(
        within(
          await screen.findByRole('dialog', { name: 'Discard your changes?' }),
        ).getByRole('button', { name: 'Discard changes' }),
      );
      await closed();

      // The save would drop a function that nothing uses, so the stage is read
      // before it.
      expect(functionsOfStage()).toBeUndefined();
      const saved = (await harness.submit())?.stageDocument;
      expect(saved).toBeDefined();
      expect(saved).not.toHaveProperty('functions');
      expect(saved?.[ROWS[row].key]).toEqual([
        expect.objectContaining({ filter }),
      ]);
    });
  },
);
