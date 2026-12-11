import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import { dynamicValueNameFor } from '@codaco/protocol-validation';

import { useStageDynamicValues } from '../../localization/useDynamicValueSite.ts';
import {
  EGO_NAME_VALUE,
  INFORMATION_STAGE,
  pageText,
  seedPageWithLogic,
  SHOWN_WHEN_MET,
} from '../../testing/dynamicTextStories.tsx';
import { FieldStoryHost } from '../../testing/FieldStoryHost.tsx';
import { DynamicMessageSummary } from './DynamicMessageSummary.tsx';

/** A line whose greeting changes with whether the participant gave a name. */
const greeting = `Hello {${dynamicValueNameFor({ kind: 'condition', conditionId: '7d6b0d58-4c0d-4b38-9a4f-3c1f3b0f9a01' })}, select, true {**{${EGO_NAME_VALUE}}**} other {there}}, and welcome.`;

/** The page of the stage, summarised as a protocol summary shows it. */
function PageSummary({ message = pageText }: { message?: string }) {
  const site = useStageDynamicValues();
  return (
    <div data-testid="summary">
      <DynamicMessageSummary
        message={message}
        markdown
        multiline
        locale="en-US"
        site={site}
      />
    </div>
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Summary',
  component: FieldStoryHost,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Text that a participant reads, drawn where it cannot be edited, such as a row’s preview or the protocol summary: markdown as the participant will read it, each value as the pill that the editor shows, and each logic block with the content of each case under its label.',
      },
    },
  },
  args: {
    stageId: INFORMATION_STAGE,
    sectionTitle: 'Summary',
    children: <PageSummary />,
    seedEdit: seedPageWithLogic,
  },
  tags: ['autodocs'],
} satisfies Meta<typeof FieldStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The page's values as pills, and its logic block with each case labelled. */
export const APageWithLogic: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const summary = await canvas.findByTestId('summary');
    await waitFor(async () => {
      await expect(summary.querySelector('h1')).toHaveTextContent('Welcome');
    });
    await expect(
      summary.querySelector('data[value="Today’s date"]'),
    ).not.toBeNull();
    await expect(
      summary.querySelector('data[data-attribute-type="text"]'),
    ).not.toBeNull();
    const block = summary.querySelector('[data-logic-summary]');
    await expect(block).toHaveTextContent(SHOWN_WHEN_MET);
    await expect(block).toHaveTextContent('Otherwise');
  },
};

/**
 * Inline logic is drawn as its editor draws it: a pill that shows each
 * version, separated by slashes, with their values as pills.
 */
export const ALineWithInlineLogic: Story = {
  args: { children: <PageSummary message={greeting} /> },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const summary = await canvas.findByTestId('summary');
    const pill = await waitFor(() => {
      const found = summary.querySelector('[data-inline-logic-summary]');
      if (found === null) throw new Error('No inline logic yet');
      return found;
    });
    await expect(pill).toHaveTextContent(/there$/);
    await expect(
      pill.querySelector('strong data[data-attribute-type="text"]'),
    ).not.toBeNull();
    await expect(summary).toHaveTextContent(/^Hello .+, and welcome\.$/);
  },
};
