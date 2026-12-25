import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';

import StageEditor from '../../StageEditor.tsx';
import { chooseOption } from '../../testing/chooseOptionStories.ts';
import {
  fixtureStageId,
  fixtureVariableId,
} from '../../testing/protocolFixture.ts';
import { StageEditorStoryHost } from '../../testing/StageEditorStoryHost.tsx';
import { nameGeneratorRosterStageEditor } from './NameGeneratorRosterStageEditor.ts';

const meta = {
  title: 'Protocol Builder/Stage editors/Name Generator (roster)',
  component: StageEditorStoryHost,
  args: {
    stageId: fixtureStageId('name-generator-roster-1'),
    // Through the dispatcher rather than by naming the component, so the story
    // also shows that this editor claims the interface its stage is of.
    renderEditor: ({ actions, ...editor }) => (
      <StageEditor
        {...editor}
        registry={nameGeneratorRosterStageEditor}
        actions={actions}
      />
    ),
  },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The name generator a participant chooses people from an imported list with. The data file comes first, because what a card shows, what the list is ordered by and what a search matches are all chosen from the attributes in which its columns are stored.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof StageEditorStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Offering the participant one more attribute to reorder the roster by. */
export const OrderingTheRoster: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    // The columns arrive from the gateway, and the attributes in which they
    // are stored are offered once they have.
    await canvas.findByRole('table');

    const sortable = await canvas.findByRole('list', {
      name: /Sortable properties/,
    });
    const attribute = within(sortable).getByRole('combobox', {
      name: /Attribute/,
    });
    await chooseOption(canvasElement, attribute, 'name');
    await waitFor(() => expect(attribute).toHaveTextContent('name'));
    await userEvent.type(
      within(sortable).getByRole('textbox', { name: /Label/ }),
      'Name',
    );
    await userEvent.click(canvas.getByRole('button', { name: 'Save stage' }));

    await waitFor(async () => {
      await expect(
        canvas.getByRole('status', { name: 'Save status' }),
      ).toHaveTextContent('Saved “Name Generator Roster”.');
    });
    // The choice itself, in the document the host was handed: a save that
    // reported success while committing the stage it opened on would look
    // identical above.
    await expect(
      canvas.getByRole('region', { name: 'What the host was asked to commit' }),
    ).toHaveTextContent(
      `"variable": "${fixtureVariableId({ entity: 'node', typeName: 'person' }, 'name')}"`,
    );
  },
};

/**
 * Starting the roster in the order of the rows in its data file, from the last
 * to the first: the function Existing order, which the stage then has.
 */
export const StartingInTheOrderOfTheFile: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();
    await canvas.findByRole('table');

    const rules = await canvas.findByRole('list', { name: /Sort rule/ });
    const sortBy = within(rules).getByRole('combobox', { name: /^Sort by/ });
    await chooseOption(canvasElement, sortBy, 'Existing order');
    await waitFor(() =>
      expect(sortBy).toHaveAccessibleName('Sort by Existing order'),
    );
    await userEvent.selectOptions(
      within(rules).getByRole('combobox', { name: 'Direction' }),
      'desc',
    );
    await userEvent.click(canvas.getByRole('button', { name: 'Save stage' }));

    await waitFor(async () => {
      await expect(
        canvas.getByRole('status', { name: 'Save status' }),
      ).toHaveTextContent('Saved “Name Generator Roster”.');
    });
    await expect(
      canvas.getByRole('region', { name: 'What the host was asked to commit' }),
    ).toHaveTextContent('"function": "existingOrder"');
  },
};

/** Someone else holds the stage: every control is inert. */
export const Spectating: Story = {
  args: { readOnly: true },
};
