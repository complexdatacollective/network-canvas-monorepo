import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

import { Badge } from '../Badge';
import { Button } from '../Button';
import PageHeader from './PageHeader';

const meta = {
  title: 'Design System/Typography/PageHeader',
  component: PageHeader,
  args: {
    headerText: 'Protocols',
    subHeaderText: 'Upload and manage your interview protocols.',
  },
  argTypes: {
    actions: { control: false },
    status: { control: false },
  },
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'The heading of a page and one line about it. Pass `status` to show the state of what the page is about beside the heading, and `actions` for what can be done to the whole page. The actions move below the text where there is no room beside it.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof PageHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithActionsAndStatus: Story = {
  args: {
    status: <Badge>Draft</Badge>,
    actions: (
      <>
        <Button>Preview</Button>
        <Button color="primary">Publish</Button>
      </>
    ),
  },
  play: async ({ canvas }) => {
    const heading = canvas.getByRole('heading', { level: 1 });
    await expect(heading).toHaveAccessibleName('Protocols');
    await expect(
      canvas.getByRole('button', { name: 'Publish' }).getBoundingClientRect()
        .left,
    ).toBeGreaterThan(heading.getBoundingClientRect().right);
  },
};

export const Narrow: Story = {
  args: WithActionsAndStatus.args,
  decorators: [
    (Story) => (
      <div className="w-72">
        <Story />
      </div>
    ),
  ],
};

export const RightToLeft: Story = {
  globals: { appDirection: 'rtl' },
  args: {
    headerText: 'البروتوكولات',
    subHeaderText: 'ارفع بروتوكولات المقابلات وأدرها.',
    status: <Badge>مسودة</Badge>,
    actions: <Button color="primary">نشر</Button>,
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole('button', { name: 'نشر' }).getBoundingClientRect().right,
    ).toBeLessThan(
      canvas.getByRole('heading', { level: 1 }).getBoundingClientRect().left,
    );
  },
};
