import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';

import {
  CONTENT_LABEL,
  INFORMATION_STAGE,
  pageContentField,
} from '../../testing/dynamicTextStories.tsx';
import { FieldStoryHost } from '../../testing/FieldStoryHost.tsx';

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Attribute menu',
  component: FieldStoryHost,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The list of what a text can show, opened from the Attribute button or by typing `{`. Values are grouped by whose they are: under each entity in context (the node, then the participant), its attributes, its Label and dynamic attributes, and the functions that read it; then the interview’s own values, then the functions that read no entity (Number of nodes, Today’s date). A function with settings shows them before it is put in. A value that cannot be shown here stays in its place, unavailable, with the reason.',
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
    await userEvent.click(canvas.getByRole('button', { name: 'Attribute' }));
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

    await userEvent.click(menu.getByRole('option', { name: /^ego_name/ }));
    await waitFor(async () => {
      await expect(
        editor.querySelector('[data-inline-value^="ego_"]'),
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
 * A function with settings shows them in place of the list, and is put in
 * with them: Number of nodes, counting the nodes of one type.
 */
export const AFunctionWithSettings: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await awaitPassiveEffects();

    const editor = await canvas.findByRole('textbox', { name: CONTENT_LABEL });
    await userEvent.click(editor);
    await userEvent.click(canvas.getByRole('button', { name: 'Attribute' }));
    const menu = within(
      await body.findByRole('dialog', { name: 'Insert an attribute' }),
    );
    await userEvent.click(
      menu.getByRole('option', { name: /Number of nodes \(node type\)/ }),
    );

    // The settings fit the list's popover: nothing is cut off at its edge.
    const popover = await body.findByRole('dialog', {
      name: 'Insert an attribute',
    });
    const insert = menu.getByRole('button', { name: 'Insert' });
    await expect(insert.getBoundingClientRect().right).toBeLessThanOrEqual(
      popover.getBoundingClientRect().right,
    );

    // Insert says what is missing, and puts nothing in.
    await expect(menu.getByText('Number of nodes')).toBeVisible();
    await userEvent.click(menu.getByRole('button', { name: 'Insert' }));
    await expect(menu.getByText('Choose a node type.')).toBeVisible();
    await expect(
      editor.querySelector('[data-inline-value^="function_"]'),
    ).toBeNull();

    const nodeType = menu.getByRole('radiogroup', { name: /Node type/ });
    const [first] = within(nodeType).getAllByRole('radio');
    if (first === undefined) throw new Error('The protocol has no node type.');
    await userEvent.click(first);
    await userEvent.click(menu.getByRole('button', { name: 'Insert' }));
    await waitFor(async () => {
      await expect(
        editor.querySelector('[data-inline-value^="function_"]'),
      ).not.toBeNull();
    });
  },
};

/**
 * A function's settings take the keyboard on their first setting. Tab moves
 * round the menu's own controls and never out of it, and Back returns to the
 * list with the keyboard in its search box.
 */
export const BackToTheList: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await awaitPassiveEffects();

    const editor = await canvas.findByRole('textbox', { name: CONTENT_LABEL });
    await userEvent.click(editor);
    await userEvent.click(canvas.getByRole('button', { name: 'Attribute' }));
    const popover = await body.findByRole('dialog', {
      name: 'Insert an attribute',
    });
    const menu = within(popover);
    await userEvent.click(
      menu.getByRole('option', { name: /Number of nodes \(node type\)/ }),
    );
    // The node type is the first setting: its first choice takes the
    // keyboard.
    const nodeType = menu.getByRole('radiogroup', { name: /Node type/ });
    await waitFor(() =>
      expect(nodeType.contains(document.activeElement)).toBe(true),
    );

    const insert = menu.getByRole('button', { name: 'Insert' });
    insert.focus();
    await userEvent.tab();
    await expect(popover.contains(document.activeElement)).toBe(true);
    await userEvent.tab({ shift: true });
    await expect(insert).toHaveFocus();

    await userEvent.click(menu.getByRole('button', { name: 'Back' }));
    await waitFor(() => expect(menu.getByRole('combobox')).toHaveFocus());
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
    await userEvent.click(canvas.getByRole('button', { name: 'Attribute' }));
    const menu = within(
      await body.findByRole('dialog', { name: 'Insert an attribute' }),
    );
    const create = menu.getByRole('option', {
      name: /Create dynamic attribute/,
    });
    await expect(create).toHaveAccessibleDescription(
      'Adds it to the participant.',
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
