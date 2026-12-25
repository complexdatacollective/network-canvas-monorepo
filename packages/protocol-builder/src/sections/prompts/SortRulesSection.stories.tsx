import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import { testId } from '@codaco/protocol-builder-core/testing/testId';

import { sociogramStageEditor } from '../../editors/sociogram/SociogramStageEditor.ts';
import StageEditor from '../../StageEditor.tsx';
import {
  fixtureLayoutId,
  fixtureTypeId,
  fixtureVariableId,
} from '../../testing/protocolFixture.ts';
import { StageEditorStoryHost } from '../../testing/StageEditorStoryHost.tsx';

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
    label: 'People and family',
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
          'The sort rules of a Sociogram prompt on a stage that shows several node types. One list contains every rule. Each rule sorts by an attribute or a dynamic attribute of one node type, by a function such as Existing order, or by node type. A rule that sorts by node type or by a categorical or ordinal attribute puts the values in order in a reorderable list.',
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

/** Every rule's “Sort by” picker, named by its label and its current choice. */
const sortByPickers = (dialog: ReturnType<typeof within>) =>
  dialog.queryAllByRole('combobox', { name: /^Sort by/u });

const OPEN_PICKER = '[data-attribute-picker-popup][data-open]';

const chooseSortBy = async (picker: HTMLElement, name: string) => {
  await userEvent.click(picker);
  const popup = await waitFor(() => {
    const open = document.querySelector<HTMLElement>(OPEN_PICKER);
    if (open === null) throw new Error('The “Sort by” list did not open.');
    return open;
  });
  await waitFor(() =>
    expect(
      within(popup).getByRole('combobox', {
        name: 'Find an attribute or function',
      }),
    ).toHaveFocus(),
  );
  const option = within(popup).getByRole('option', { name });
  option.scrollIntoView({ block: 'nearest' });
  await userEvent.click(option);
  await waitFor(() => expect(document.querySelector(OPEN_PICKER)).toBeNull());
};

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
    const attributes = sortByPickers(dialog);
    await expect(attributes).toHaveLength(2);
    await expect(attributes[0]).toHaveAccessibleName('Sort by name');
    await expect(attributes[1]).toHaveAccessibleName('Sort by fm_name');

    await userEvent.click(
      dialog.getByRole('button', { name: 'Add new sort rule' }),
    );
    const added = sortByPickers(dialog)[2];
    if (added === undefined) throw new Error('No third rule was added.');
    await chooseSortBy(added, 'Node type');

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
    const [attribute] = sortByPickers(dialog);
    if (attribute === undefined) throw new Error('No rule was added.');
    await chooseSortBy(attribute, 'contactType');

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
 * A rule by Existing order. The prompt stores which function the rule sorts by,
 * and the stage has the function.
 */
export const ExistingOrder: Story = {
  args: { stage: stageWithRules([]) },
  play: async ({ canvasElement }) => {
    const dialog = await openPrompt(canvasElement);

    await userEvent.click(
      dialog.getByRole('switch', { name: 'Sort unplaced nodes' }),
    );
    await userEvent.click(
      await dialog.findByRole('button', { name: 'Add new sort rule' }),
    );
    const [sortBy] = sortByPickers(dialog);
    if (sortBy === undefined) throw new Error('No rule was added.');
    await chooseSortBy(sortBy, 'Existing order');
    await userEvent.selectOptions(
      await dialog.findByRole('combobox', { name: 'Direction' }),
      'desc',
    );

    const committed = await saveStage(canvasElement);
    await waitFor(async () => {
      await expect(committedText(committed)).toMatch(
        /"function":"[\da-f-]{36}","direction":"desc"/,
      );
    });
    await expect(committedText(committed)).toMatch(
      /"functions":\{"[\da-f-]{36}":\{"function":"existingOrder","about":"node"\}\}/,
    );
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

    const reason =
      'This rule points at an attribute no longer in the codebook. Choose another or delete the rule.';
    await waitFor(async () => {
      await expect(sortByPickers(dialog)[0]).toHaveAccessibleName(
        `Sort by ${DELETED_ATTRIBUTE}`,
      );
    });
    await expect(sortByPickers(dialog)[0]).toHaveAccessibleDescription(
      expect.stringContaining(reason),
    );
    await userEvent.click(dialog.getByRole('button', { name: 'Save' }));
    // The picker states the reason under the rule, and the refused save
    // states it again above the list.
    await waitFor(async () => {
      await expect(dialog.getAllByText(reason)).toHaveLength(2);
    });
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
      await expect(sortByPickers(dialog)).toHaveLength(0);
    });
    const committed = await saveStage(canvasElement);
    await waitFor(async () => {
      await expect(committedText(committed)).toContain('"Placeeveryone."');
    });
    await expect(committedText(committed)).not.toContain(DELETED_ATTRIBUTE);
  },
};
