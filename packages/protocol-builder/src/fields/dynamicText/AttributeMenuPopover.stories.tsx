import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { useAppIntl } from '@codaco/app-i18n/react';
import RichTextEditorField, {
  type RichTextInsertState,
} from '@codaco/fresco-ui/form/fields/RichTextEditor';

import type { RichTextContent } from '../../markdown/markdownAdapter.ts';
import { chooseFromInsertMenu } from '../../testing/insertMenuStories.ts';
import { attributeInsertItem } from './attributeInsertItem.tsx';
import {
  ATTRIBUTE_MENU_LABEL,
  AttributeMenuPopover,
} from './AttributeMenuPopover.tsx';

/** The popover, with one thing in the list to insert. */
const greetingMenu = (insert: RichTextInsertState) => (
  <AttributeMenuPopover insert={insert}>
    <button
      type="button"
      className="px-2 py-1"
      onClick={() =>
        insert.commands.insertContent({ type: 'text', text: 'hello' })
      }
    >
      Say hello
    </button>
  </AttributeMenuPopover>
);

function Editor() {
  const intl = useAppIntl();
  const [value, setValue] = useState<RichTextContent | undefined>(undefined);
  return (
    <div className="w-[560px]">
      <RichTextEditorField
        id="attribute-menu-popover"
        name="attribute-menu-popover"
        aria-label="Prompt"
        singleLine
        insertTools={{
          items: (insert) => [attributeInsertItem(intl, insert)],
          list: greetingMenu,
        }}
        changeMode="input"
        value={value}
        onChange={setValue}
      />
    </div>
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Attribute menu popover',
  component: Editor,
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'The popover that the Attribute item of a text editor’s Insert menu opens, with whatever list it is given inside: under the Insert button, or where `{` is typed. The Attribute menu uses it. Closed, it hands the caret back to where it was in the text.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof Editor>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Opened from the Insert menu, and what is chosen goes in at the caret. */
export const FromTheInsertMenu: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const editor = await canvas.findByRole('textbox', { name: 'Prompt' });
    await userEvent.click(editor);
    await userEvent.keyboard('Say ');

    await chooseFromInsertMenu(canvasElement, /^Attribute/);
    const menu = within(
      await body.findByRole('dialog', { name: ATTRIBUTE_MENU_LABEL }),
    );
    await userEvent.click(menu.getByRole('button', { name: 'Say hello' }));

    await waitFor(() => expect(editor).toHaveTextContent(/^Say hello$/));
    await waitFor(() => expect(editor).toHaveFocus());
  },
};

/**
 * Opened by typing `{`: what is chosen takes the brace's place. Closed with
 * Escape, the brace stays, and the caret is back after it, not at the start
 * of the text.
 */
export const FromABrace: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const editor = await canvas.findByRole('textbox', { name: 'Prompt' });
    await userEvent.click(editor);
    await userEvent.keyboard('Hi {{');
    const popup = await body.findByRole('dialog', {
      name: ATTRIBUTE_MENU_LABEL,
    });
    const menu = within(popup);
    // Tab stays in the menu, round its own controls: never out of it to the
    // toolbar or the page.
    const hello = menu.getByRole('button', { name: 'Say hello' });
    hello.focus();
    await userEvent.tab();
    await expect(hello).toHaveFocus();
    await userEvent.tab({ shift: true });
    await expect(hello).toHaveFocus();
    // Chosen, it takes the brace's place.
    await userEvent.click(menu.getByRole('button', { name: 'Say hello' }));
    await waitFor(() => expect(editor).toHaveTextContent(/^Hi hello$/));
    await waitFor(() => expect(editor).toHaveFocus());

    await userEvent.keyboard(' {{');
    // The popover mounts transparent and is drawn in on a later frame, even
    // with animations skipped: its visibility is waited for, not read once.
    const reopened = await body.findByRole('dialog', {
      name: ATTRIBUTE_MENU_LABEL,
    });
    await waitFor(() => expect(reopened).toBeVisible());

    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(body.queryByRole('dialog', { name: ATTRIBUTE_MENU_LABEL })).toBe(
        null,
      ),
    );
    await waitFor(() => expect(editor).toHaveFocus());
    await userEvent.keyboard('x');
    await waitFor(() => expect(editor).toHaveTextContent(/^Hi hello \{x$/));
  },
};
