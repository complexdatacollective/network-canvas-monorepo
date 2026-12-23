import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';

import { WordingRow } from '../../form/WordingRow.tsx';
import { nameGeneratorWordingMessages } from '../../sections/name-generator-wording/nameGeneratorWording.tsx';
import {
  CONTENT_LABEL,
  INFORMATION_STAGE,
  pageContentField,
} from '../../testing/dynamicTextStories.tsx';
import { FieldStoryHost } from '../../testing/FieldStoryHost.tsx';
import { chooseFromInsertMenu } from '../../testing/insertMenuStories.ts';
import { fixtureStageId } from '../../testing/protocolFixture.ts';

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Attribute menu',
  component: FieldStoryHost,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The list of what a text can show, opened from Attribute in the Insert menu or by typing `{`. Values are grouped by whose they are: under each entity in context (the node, then the participant), its attributes, its dynamic attributes (a node’s label first), and the functions that read it; then, under Interview, the interview’s own attributes and the functions that read no entity (Number of nodes, Today’s date). Built-in wording lists its contextual attributes first: the values that Network Canvas supplies where the wording is shown, such as the stage’s node type; one that the wording must show is marked until it does. A function goes into the text at once; one with parameters takes the keyboard in its first parameter, written in the pill itself. A value that cannot be shown here is dimmed in its place, and choosing it shows the reason.',
      },
    },
  },
  args: {
    stageId: INFORMATION_STAGE,
    sectionTitle: 'Content',
    children: pageContentField,
  },
  tags: ['autodocs'],
} satisfies Meta<typeof FieldStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Opened from the toolbar: each group under its heading. */
export const FromTheToolbar: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await awaitPassiveEffects();

    const editor = await canvas.findByRole('textbox', { name: CONTENT_LABEL });
    await userEvent.click(editor);
    await chooseFromInsertMenu(canvasElement, /^Attribute/);
    const menu = within(
      await body.findByRole('dialog', { name: 'Insert an attribute' }),
    );
    await expect(menu.getByText('Participant')).toBeVisible();
    await expect(menu.getByText('Interview')).toBeVisible();
    await expect(
      menu.getByRole('option', { name: /Today’s date/ }),
    ).toBeVisible();
    // The participant has no dynamic attributes yet, but one can be made.
    await expect(
      menu.getByRole('option', { name: /Create dynamic attribute/ }),
    ).toBeVisible();

    // The highlight stays on a row while the pointer is over a heading.
    const initials = menu.getByRole('option', { name: /^Initials/ });
    await userEvent.hover(initials);
    await waitFor(() => expect(initials).toHaveAttribute('data-highlighted'));
    await userEvent.hover(menu.getByText('Participant'));
    await awaitPassiveEffects();
    await expect(initials).toHaveAttribute('data-highlighted');

    await userEvent.click(menu.getByRole('option', { name: /^ego_name/ }));
    await waitFor(async () => {
      await expect(
        editor.querySelector('[data-inline-value^="ego_"]'),
      ).not.toBeNull();
    });
  },
};

/**
 * Built-in wording: a name generator's notice for when the participant has
 * named too few people. Its contextual attributes come first, the values
 * that Network Canvas supplies where the notice is shown; the notice must
 * show the minimum number of nodes, which is marked until it does. Whether
 * a person is the participant, or another contextual attribute with cases,
 * is listed but chosen through Logic.
 */
export const BuiltInWording: Story = {
  args: {
    stageId: fixtureStageId('name-generator-1'),
    sectionTitle: 'Customize built-in wording',
    children: (
      <WordingRow
        setting={{
          path: 'minNodesNotice',
          label: nameGeneratorWordingMessages.minNoticeLabel,
        }}
      />
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await awaitPassiveEffects();

    const editor = await canvas.findByRole('textbox', {
      name: /Minimum not reached/,
    });
    await userEvent.click(editor);
    await userEvent.keyboard('Add more people');
    await expect(
      canvas.getByRole('button', { name: 'Insert' }),
    ).toHaveAccessibleDescription(
      'This wording is missing something that it requires.',
    );
    await chooseFromInsertMenu(canvasElement, /^Attribute/);
    const menu = within(
      await body.findByRole('dialog', { name: 'Insert an attribute' }),
    );
    await expect(menu.getByText('Contextual attributes')).toBeVisible();
    await expect(menu.getByText('Interview')).toBeVisible();
    await expect(menu.queryByText('Placeholders')).toBeNull();
    await expect(menu.queryByText('Choices and numbers')).toBeNull();
    const minimum = menu.getByRole('option', {
      name: /^Minimum number of nodes/,
    });
    await expect(minimum).toHaveTextContent('Required in this wording');
    await expect(
      menu.getByRole('option', { name: /^Node type/ }),
    ).toBeVisible();

    await userEvent.click(minimum);
    await waitFor(async () => {
      await expect(
        editor.querySelector('[data-inline-value="count"]'),
      ).not.toBeNull();
    });
  },
};

/** Typing `{` opens the same list where the caret is. */
export const FromABrace: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await awaitPassiveEffects();

    const editor = await canvas.findByRole('textbox', { name: CONTENT_LABEL });
    await userEvent.click(editor);
    await userEvent.keyboard('{{');
    await expect(
      await body.findByRole('dialog', { name: 'Insert an attribute' }),
    ).toBeVisible();
  },
};

/**
 * A function goes in at once. Initials takes the keyboard in its attribute,
 * with the menu of the participant's text attributes open; the attribute
 * chosen there completes the pill.
 */
export const AFunctionWithParameters: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await awaitPassiveEffects();

    const editor = await canvas.findByRole('textbox', { name: CONTENT_LABEL });
    await userEvent.click(editor);
    await chooseFromInsertMenu(canvasElement, /^Attribute/);
    const menu = within(
      await body.findByRole('dialog', { name: 'Insert an attribute' }),
    );
    await userEvent.click(
      menu.getByRole('option', { name: /^Initials \(attribute\)/ }),
    );

    // In the text at once, with the keyboard in its attribute.
    const pill = await waitFor(() => {
      const found = editor.querySelector<HTMLElement>(
        '[data-inline-value^="function_"]',
      );
      if (found === null) throw new Error('The function is not in the text.');
      return found;
    });
    // The attribute's value menu is open, and has the keyboard.
    const values = await body.findByRole('listbox', { name: 'Choose a value' });
    await waitFor(() =>
      expect(
        body.getByRole('combobox', { name: 'Find a value' }),
      ).toHaveFocus(),
    );
    const [name] = within(values).getAllByRole('option', { name: 'ego_name' });
    if (name === undefined) throw new Error('The participant has no name.');
    await userEvent.click(name);
    await waitFor(() => expect(pill).toHaveTextContent(/Initials/));
    // The attribute chosen, the keyboard is back in the pill.
    await waitFor(() =>
      expect(pill.contains(pill.ownerDocument.activeElement)).toBe(true),
    );
    await expect(
      body.queryByRole('listbox', { name: 'Choose a value' }),
    ).toBeNull();
  },
};

/**
 * A function whose parameters are left incomplete is taken back as if it
 * had never been put in, and a screen reader is told why.
 */
export const AnIncompleteFunctionIsTakenBack: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await awaitPassiveEffects();

    const editor = await canvas.findByRole('textbox', { name: CONTENT_LABEL });
    await userEvent.click(editor);
    await chooseFromInsertMenu(canvasElement, /^Attribute/);
    const menu = within(
      await body.findByRole('dialog', { name: 'Insert an attribute' }),
    );
    await userEvent.click(
      menu.getByRole('option', { name: /^Initials \(attribute\)/ }),
    );
    await body.findByRole('listbox', { name: 'Choose a value' });
    // The menu is drawn before it takes the keyboard: an Escape sent sooner
    // would go to the pill's slot and leave the pill with the menu open.
    await waitFor(() =>
      expect(
        body.getByRole('combobox', { name: 'Find a value' }),
      ).toHaveFocus(),
    );

    // Escape closes the menu, and a second Escape leaves the pill.
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(
        body.queryByRole('listbox', { name: 'Choose a value' }),
      ).toBeNull(),
    );
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(
        editor.querySelector('[data-inline-value^="function_"]'),
      ).toBeNull(),
    );
    await expect(
      await canvas.findByText(
        'Initials was removed, because it needs an attribute.',
      ),
    ).toBeInTheDocument();
  },
};

/**
 * Each entity’s dynamic attributes end with a row that creates one on its
 * type. The row opens the dialog that creates it, and the new dynamic
 * attribute is put in once it exists.
 */
export const CreateADynamicAttribute: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await awaitPassiveEffects();

    const editor = await canvas.findByRole('textbox', { name: CONTENT_LABEL });
    await userEvent.click(editor);
    await chooseFromInsertMenu(canvasElement, /^Attribute/);
    const menu = within(
      await body.findByRole('dialog', { name: 'Insert an attribute' }),
    );
    const create = menu.getByRole('option', {
      name: /Create dynamic attribute/,
    });
    await expect(create).toHaveAccessibleDescription(
      'The new dynamic attribute is added to the participant.',
    );
    await userEvent.click(create);

    const dialog = within(
      await body.findByRole('dialog', { name: 'Create a dynamic attribute' }),
    );
    await userEvent.type(
      dialog.getByRole('textbox', { name: 'Name' }),
      'Nickname',
    );
    await userEvent.click(dialog.getByRole('textbox', { name: 'Value' }));
    await userEvent.keyboard('Pal');
    await userEvent.click(
      dialog.getByRole('button', { name: 'Create and insert' }),
    );
    await waitFor(async () => {
      await expect(
        editor.querySelector('[data-inline-value^="ego_dynamic_"]'),
      ).not.toBeNull();
    });
  },
};
