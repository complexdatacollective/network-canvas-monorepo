import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';

import PlainTextField from './PlainTextField.tsx';

const LABEL = 'Stage name';

/**
 * The field with the value it writes shown beneath it, so that a story can
 * read what the field gives its form.
 */
function Control({
  initialValue = '',
  singleLine = false,
  disabled = false,
}: Readonly<{
  initialValue?: string;
  singleLine?: boolean;
  disabled?: boolean;
}>) {
  const [value, setValue] = useState(initialValue);

  return (
    <div className="max-w-2xl p-6">
      <p id="plain-text-label">{LABEL}</p>
      <PlainTextField
        id="plain-text"
        name="label"
        aria-labelledby="plain-text-label"
        aria-describedby="plain-text-value"
        value={value}
        onChange={(written) => setValue(written ?? '')}
        singleLine={singleLine}
        disabled={disabled}
      />
      <output id="plain-text-value" data-testid="written" className="block">
        {value}
      </output>
    </div>
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Plain text',
  component: Control,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The box for a string that cannot be formatted, such as a stage name in the translation table. It uses the same editor as formatted text, but its toolbar has only the undo and redo buttons (a one-line string has no toolbar), and typing a colon does not suggest emoji. The value is the words as they are typed: an asterisk stays an asterisk.',
      },
    },
  },
  args: { initialValue: 'Close ties' },
  tags: ['autodocs'],
} satisfies Meta<typeof Control>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A string that has been written. */
export const Written: Story = {};

/** Nothing written yet. */
export const Empty: Story = {
  args: { initialValue: '' },
};

/** Held elsewhere: the string can be read, and not changed. */
export const Disabled: Story = {
  args: { disabled: true },
};

/**
 * The toolbar has only the undo and redo buttons: no formatting, and no
 * emoji menu.
 */
export const OnlyUndoAndRedo: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await canvas.findByRole('textbox', { name: LABEL });
    const buttons = within(canvas.getByRole('toolbar'))
      .getAllByRole('button')
      .map((button) => button.getAttribute('aria-label'));
    await expect(buttons).toEqual(['Undo', 'Redo']);
  },
};

/**
 * Typed markdown and a typed colon are characters: the value is exactly what
 * was typed, and no emoji suggestions open.
 */
export const TypedCharactersStayCharacters: Story = {
  args: { initialValue: '' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const box = await canvas.findByRole('textbox', { name: LABEL });
    await userEvent.click(box);
    await userEvent.keyboard('**Close** :smi');

    await expect(canvas.getByTestId('written')).toHaveTextContent(
      '**Close** :smi',
    );
    await expect(
      // The list would be drawn outside the story, where popups are.
      within(canvasElement.ownerDocument.body).queryByRole('listbox', {
        name: 'Emoji suggestions',
      }),
    ).toBeNull();
  },
};

/** A string held to one line: Enter adds no line break. */
export const OneLine: Story = {
  args: { initialValue: '', singleLine: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const box = await canvas.findByRole('textbox', { name: LABEL });
    await expect(box).toHaveAttribute('aria-multiline', 'false');
    await userEvent.click(box);
    await userEvent.keyboard('Close ties{Enter}and weak ties');

    await expect(canvas.getByTestId('written').textContent).toBe(
      'Close tiesand weak ties',
    );
  },
};
