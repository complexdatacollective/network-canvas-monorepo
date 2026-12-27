import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import {
  type CurrentProtocol,
  CurrentProtocolSchema,
} from '@codaco/protocol-validation';
import transnational from '@codaco/protocols/templates/transnational-networks';
import { withFrescoLocale } from '~/i18n/withFrescoLocale';
import { createFakeClient } from '~/lib/protocol-editing/testing/createFakeClient';
import type { SourceId } from '~/lib/protocol-editing/viewModels';

import { at, storyParameters } from '../../_components/testing/storyParameters';
import WorkspaceStoryFrame from '../_shell/testing/WorkspaceStoryFrame';
import StagesPage from './StagesPage';

type ExampleProps = Readonly<{ source: SourceId; protocol: CurrentProtocol }>;

const Example = ({ source, protocol }: ExampleProps) => {
  const [client] = useState(() => createFakeClient({ protocol }));
  return (
    <WorkspaceStoryFrame source={source} client={client}>
      <StagesPage stageId={undefined} />
    </WorkspaceStoryFrame>
  );
};

const protocol = CurrentProtocolSchema.parse(transnational);

// The map itself has its stories in @codaco/protocol-builder.
const meta = {
  title: 'Dashboard/Protocol editor/Stages',
  component: Example,
  decorators: [withFrescoLocale],
  args: { source: 'draft', protocol },
  parameters: {
    ...storyParameters,
    ...at('draft/stages'),
  },
  globals: { viewport: { value: 'wide' } },
} satisfies Meta<typeof Example>;

export default meta;
type Story = StoryObj<typeof meta>;

const openMap = (canvasElement: HTMLElement) =>
  within(canvasElement).findByRole(
    'region',
    { name: 'Map of the stages' },
    { timeout: 15_000 },
  );

/** A change on the map can be undone in the bottom bar. */
export const Draft: Story = {
  play: async ({ canvasElement }) => {
    const map = await openMap(canvasElement);
    const card = await within(map).findByRole('button', {
      name: /^Language, /u,
    });
    card.focus();
    await userEvent.keyboard('{Control>}d{/Control}{Enter}');
    const editing = await within(canvasElement).findByRole('toolbar', {
      name: 'Editing',
    });
    await waitFor(() =>
      expect(
        within(editing).getByRole('button', { name: 'Undo' }),
      ).not.toHaveAttribute('aria-disabled', 'true'),
    );
  },
};

export const ReadOnly: Story = {
  args: { source: 'v3' },
  parameters: at('v3/stages'),
  play: async ({ canvasElement }) => {
    const map = await openMap(canvasElement);
    await within(map).findByRole('button', { name: /^Language, /u });
    await expect(
      within(map).queryByRole('button', { name: /^Add a stage/u }),
    ).not.toBeInTheDocument();
  },
};

export const Empty: Story = {
  args: { protocol: { ...protocol, stages: [] } },
  play: async ({ canvasElement }) => {
    await expect(
      await within(canvasElement).findByRole(
        'heading',
        { name: 'Add the first stage' },
        { timeout: 15_000 },
      ),
    ).toBeVisible();
  },
};
