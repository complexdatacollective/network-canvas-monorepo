import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';

import { CaseLabel } from './CaseLabel.tsx';

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Name of a case',
  component: CaseLabel,
  parameters: {
    docs: {
      description: {
        component:
          'The name of a case of conditional text or of a conditional section, among words in another language. The interface’s own words are in the interface’s language, and the label of an answer is in the language of the protocol.',
      },
    },
  },
  args: { label: 'Otherwise' },
  // Around it is the protocol's text, in Arabic.
  decorators: [
    (Story) => (
      <div lang="ar" dir="rtl">
        <Story />
      </div>
    ),
  ],
  tags: ['autodocs'],
} satisfies Meta<typeof CaseLabel>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The interface's own words, in the interface's language. */
export const InterfaceWords: Story = {
  play: async ({ canvasElement }) => {
    const label = within(canvasElement).getByText('Otherwise');
    await expect(label).toHaveAttribute('lang', 'en');
    await expect(label).toHaveAttribute('dir', 'ltr');
  },
};

/** The label of an answer, in the language in which the protocol gives it. */
export const Answer: Story = {
  args: { label: { text: 'Diario', lang: 'es', dir: 'ltr' } },
  play: async ({ canvasElement }) => {
    const label = within(canvasElement).getByText('Diario');
    await expect(label).toHaveAttribute('lang', 'es');
    await expect(label).toHaveAttribute('dir', 'ltr');
  },
};
