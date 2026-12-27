import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { expect, fn, screen, userEvent } from 'storybook/test';

import { withFrescoLocale } from '~/i18n/withFrescoLocale';

import ImportProblemsDialog from './ImportProblemsDialog';
import { storyParameters } from './testing/storyParameters';

const files = [
  { assetId: 'a', name: 'map-of-neighbourhoods.png', type: 'image' },
  { assetId: 'b', name: 'Introduction, recorded in Spanish', type: 'audio' },
];

const protocol = {
  localization: { defaultLocale: 'en', locales: ['en'] },
  codebook: {
    node: {
      person: {
        name: 'Person',
        variables: { closeness: { name: 'closeness', options: [{}] } },
      },
    },
  },
  stages: [
    { id: 'welcome', label: 'Welcome' },
    { id: 'people', label: 'People you know' },
    { id: 'closeness', label: 'Closeness', prompts: [{}, { text: {} }] },
  ],
};

const meta = {
  title: 'Dashboard/Protocols/Import problems dialog',
  component: ImportProblemsDialog,
  decorators: [withFrescoLocale],
  parameters: storyParameters,
  globals: { viewport: { value: 'wide' } },
  args: {
    open: true,
    problems: {
      kind: 'draft',
      name: 'Care & Support Networks',
      lineageId: 'care',
      missing: { files, issues: [] },
      protocol,
    },
    onOpenDraft: fn(),
    onClose: fn(),
  },
} satisfies Meta<typeof ImportProblemsDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The file was imported as a draft, without some of its files. */
export const DraftWithMissingFiles: Story = {
  play: async ({ args }) => {
    await userEvent.click(
      await screen.findByRole('button', { name: 'Open the draft' }),
    );
    await expect(args.onOpenDraft).toHaveBeenCalledWith('care');
  },
};

/** The problems are listed by the stage or the codebook entry that has them. */
export const DraftWithProblems: Story = {
  args: {
    problems: {
      kind: 'draft',
      name: 'Care & Support Networks',
      lineageId: 'care',
      protocol,
      missing: {
        files: [],
        issues: [
          {
            path: ['stages', 2, 'prompts', 1, 'text'],
            message: 'This wording cannot be blank.',
            code: 'custom',
          },
          {
            path: ['codebook', 'node', 'person', 'variables', 'closeness'],
            message: 'This attribute needs two options.',
            code: 'custom',
          },
        ],
      },
    },
  },
  play: async () => {
    await expect(
      await screen.findByText('The content of the protocol has 2 problems.'),
    ).toBeVisible();
    await expect(
      screen.getByRole('list', { name: /Closeness/ }),
    ).toHaveTextContent('This wording cannot be blank.');
    await expect(screen.getByRole('list', { name: /Person/ })).toBeVisible();
  },
};

export const NotImportedWithoutItsFiles: Story = {
  args: {
    problems: { kind: 'filesMissing', name: 'Health Study 2024', files },
  },
};

export const NotImported: Story = {
  args: {
    problems: {
      kind: 'refused',
      canBeSeparate: true,
      name: 'Health Study 2024',
      refusal: {
        kind: 'content',
        problems: [
          {
            path: ['stages', 2, 'prompts', 0, 'text'],
            place: 'Stage “Closeness”, prompt 1',
            message: 'The prompt is empty.',
          },
        ],
      },
    },
  },
};

/** Fresco has a schema 8 protocol with the same content already. */
export const NotImportedAndNotSeparate: Story = {
  args: {
    problems: {
      kind: 'refused',
      canBeSeparate: false,
      name: 'Health Study 2024',
      refusal: {
        kind: 'other',
        message: 'Two attributes on “Person” are both named “support”.',
        reason: 'Duplicate name',
      },
    },
  },
  play: async () => {
    await expect(
      await screen.findByText(/import the corrected file/),
    ).toBeVisible();
    await expect(
      screen.queryByText(/as a separate protocol/),
    ).not.toBeInTheDocument();
  },
};
