import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';

import { sociogramStageEditor } from '../../editors/sociogram/SociogramStageEditor.ts';
import StageEditor from '../../StageEditor.tsx';
import {
  fixtureLayoutId,
  fixtureTypeId,
  fixtureVariableId,
} from '../../testing/protocolFixture.ts';
import { StageEditorStoryHost } from '../../testing/StageEditorStoryHost.tsx';
import { testId } from '../../testing/testId.ts';

const PERSON = fixtureTypeId('node', 'person');
const FAMILY_MEMBER = fixtureTypeId('node', 'family member');
const PERSON_NAME = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'name',
);
const CONTACT_TYPE = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'contactType',
);
const FAMILY_NAME = fixtureVariableId(
  { entity: 'node', typeName: 'family member' },
  'fm_name',
);
const DELETED_ATTRIBUTE = testId('deleted-attribute');

const stageWithRules = (sortOrder: readonly Record<string, unknown>[]) => ({
  type: 'Sociogram' as const,
  fields: {
    label: { 'en-US': 'People and family' },
    subject: { entity: 'node', types: [PERSON, FAMILY_MEMBER] },
    background: { concentricCircles: 4, skewedTowardCenter: true },
    behaviours: { automaticLayout: true },
    layout: fixtureLayoutId('layout'),
    prompts: [
      {
        id: testId('typed-sort-prompt'),
        text: { 'en-US': 'Place everyone.' },
        sortOrder,
      },
    ],
  },
});

const meta = {
  title: 'Protocol Builder/Sections/Sort rules',
  component: StageEditorStoryHost,
  args: {
    stageId: testId('typed-sort-sociogram'),
    stage: stageWithRules([
      {
        id: testId('typed-sort-person'),
        type: PERSON,
        property: PERSON_NAME,
        direction: 'asc',
      },
      {
        id: testId('typed-sort-family'),
        type: FAMILY_MEMBER,
        property: FAMILY_NAME,
        direction: 'desc',
      },
    ]),
    renderEditor: ({ actions, ...editor }) => (
      <StageEditor
        {...editor}
        registry={sociogramStageEditor}
        actions={actions}
      />
    ),
  },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The sort rules of a Sociogram prompt on a stage that shows several node types. One list contains every rule. Each rule sorts by an attribute of one node type, by the order of nomination, or by node type. A rule that sorts by node type or by a categorical or ordinal attribute puts the values in order in a reorderable list.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof StageEditorStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

const openPrompt = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  await awaitPassiveEffects();
  await userEvent.click(canvas.getByRole('button', { name: 'Edit prompt' }));
  return within(await screen.findByRole('dialog'));
};

const saveStage = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(async () => {
    await expect(screen.queryByRole('dialog')).toBeNull();
  });
  await userEvent.click(canvas.getByRole('button', { name: 'Save stage' }));
  return canvas.getByRole('region', {
    name: 'What the host was asked to commit',
  });
};

const committedText = (committed: HTMLElement) =>
  committed.textContent?.replace(/\s+/gu, '') ?? '';

/**
 * One list for both node types. A rule added by node type orders the types,
 * and moving the first type down by keyboard saves the new order after the
 * two attribute rules.
 */
export const NodeTypeRule: Story = {
  play: async ({ canvasElement }) => {
    const dialog = await openPrompt(canvasElement);

    await waitFor(async () => {
      await expect(
        dialog.getByRole('switch', { name: 'Sort unplaced nodes' }),
      ).toBeChecked();
    });
    const attributes = dialog.getAllByRole('combobox', { name: 'Attribute' });
    await expect(attributes).toHaveLength(2);
    await expect(attributes[0]).toHaveDisplayValue('name');
    await expect(attributes[1]).toHaveDisplayValue('fm_name');

    await userEvent.click(
      dialog.getByRole('button', { name: 'Add new sort rule' }),
    );
    const added = dialog.getAllByRole('combobox', { name: 'Attribute' })[2];
    if (added === undefined) throw new Error('No third rule was added.');
    await userEvent.selectOptions(added, 'Node type');

    const order = await dialog.findByRole('list', {
      name: 'Order of node types',
    });
    await expect(
      within(order)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['person', 'family member']);
    within(order)
      .getByRole('button', { name: 'Reorder “person” (1 of 2)' })
      .focus();
    await userEvent.keyboard('{ArrowDown}');

    const committed = await saveStage(canvasElement);
    await waitFor(async () => {
      await expect(committedText(committed)).toContain(
        `"property":"@type","order":["${FAMILY_MEMBER}","${PERSON}"]`,
      );
    });
  },
};

/**
 * A categorical attribute starts a rule that orders its options in codebook
 * order. Moving the last option to the top saves the new order.
 */
export const CategoricalValueOrder: Story = {
  args: { stage: stageWithRules([]) },
  play: async ({ canvasElement }) => {
    const dialog = await openPrompt(canvasElement);

    await userEvent.click(
      dialog.getByRole('switch', { name: 'Sort unplaced nodes' }),
    );
    await userEvent.click(
      await dialog.findByRole('button', { name: 'Add new sort rule' }),
    );
    await userEvent.selectOptions(
      dialog.getByRole('combobox', { name: 'Attribute' }),
      'contactType',
    );

    const order = await dialog.findByRole('list', { name: 'Order of values' });
    await expect(
      dialog.queryByRole('combobox', { name: 'Direction' }),
    ).toBeNull();
    const handle = within(order).getByRole('button', {
      name: 'Reorder “Text or messaging” (3 of 3)',
    });
    handle.focus();
    await userEvent.keyboard('{ArrowUp}');
    within(order)
      .getByRole('button', { name: 'Reorder “Text or messaging” (2 of 3)' })
      .focus();
    await userEvent.keyboard('{ArrowUp}');

    const committed = await saveStage(canvasElement);
    await waitFor(async () => {
      await expect(committedText(committed)).toContain(
        `"type":"${PERSON}","property":"${CONTACT_TYPE}","order":["text","in_person","call"]`,
      );
    });
  },
};

/**
 * A rule that names a deleted attribute is shown as it is, and the prompt
 * cannot be saved until the rule is changed or deleted. Deleting the rule asks
 * for confirmation first.
 */
export const RuleNamingDeletedAttribute: Story = {
  args: {
    stage: stageWithRules([
      {
        id: testId('typed-sort-deleted'),
        type: PERSON,
        property: DELETED_ATTRIBUTE,
        direction: 'asc',
      },
    ]),
  },
  play: async ({ canvasElement }) => {
    const dialog = await openPrompt(canvasElement);

    await expect(
      await dialog.findByRole('combobox', { name: 'Attribute' }),
    ).toHaveDisplayValue(
      `${DELETED_ATTRIBUTE} — this attribute is no longer in the codebook`,
    );
    await userEvent.click(dialog.getByRole('button', { name: 'Save' }));
    await expect(
      await dialog.findByText(
        'This rule points at an attribute no longer in the codebook. Choose another or delete the rule.',
      ),
    ).toBeVisible();
    await expect(screen.getByRole('dialog')).toBeVisible();

    await userEvent.click(
      dialog.getByRole('button', { name: 'Delete sort rule' }),
    );
    const confirm = await screen.findByRole('dialog', {
      name: 'Delete this item?',
    });
    await userEvent.click(
      within(confirm).getByRole('button', { name: 'Delete item' }),
    );
    await waitFor(async () => {
      await expect(
        dialog.queryByRole('combobox', { name: 'Attribute' }),
      ).toBeNull();
    });
    const committed = await saveStage(canvasElement);
    await waitFor(async () => {
      await expect(committedText(committed)).toContain('"Placeeveryone."');
    });
    await expect(committedText(committed)).not.toContain(DELETED_ATTRIBUTE);
  },
};
