import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { Button } from '@codaco/fresco-ui/Button';
import Surface from '@codaco/fresco-ui/layout/Surface';

import ImportRefusal from './ImportRefusal.tsx';

const meta = {
  title: 'Protocol file/ImportRefusal',
  component: ImportRefusal,
  args: {
    appName: 'Fresco',
    actions: (
      <div className="mt-6 flex justify-end">
        <Button color="primary">Choose another file</Button>
      </div>
    ),
    refusal: {
      kind: 'content',
      places: [
        {
          key: 'friends',
          name: 'Stage 2: Friends',
          problems: [
            {
              key: 'prompt',
              steps: ['Prompts', 'Prompt 2'],
              sentence: 'The prompt is empty.',
              inEnglish: false,
            },
            {
              key: 'other',
              steps: ['Filter'],
              sentence: 'Invalid input: expected string, received undefined',
              inEnglish: true,
            },
          ],
        },
        {
          key: 'arabic',
          name: 'المرحلة 4: العائلة',
          problems: [
            {
              key: 'name',
              steps: [],
              sentence: 'The stage has no title.',
              inEnglish: false,
            },
          ],
        },
      ],
    },
  },
  decorators: [
    (Story) => (
      <Surface className="mx-auto my-8 w-full max-w-2xl">
        <Story />
      </Surface>
    ),
  ],
} satisfies Meta<typeof ImportRefusal>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Problems in the content, under the parts of the protocol that have them. */
export const Content: Story = {};

/** Files that belong to the protocol and cannot be used. */
export const Files: Story = {
  args: {
    refusal: {
      kind: 'files',
      files: [
        { name: 'neighbourhood map.png', reason: 'missing' },
        { name: 'roster.csv', reason: 'unreadable' },
      ],
    },
  },
};

/** A problem that the application can only describe technically. */
export const Validation: Story = {
  args: {
    refusal: {
      kind: 'validation',
      technicalDetails:
        'stages[1].prompts[0].text: Invalid input: expected string, received undefined',
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole('button', { name: 'Technical details (English)' }),
    );
    const details = await canvas.findByText(/^stages\[1\]/);
    await waitFor(() => expect(details).toBeVisible());
  },
};
