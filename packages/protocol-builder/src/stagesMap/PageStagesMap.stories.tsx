import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import {
  type CurrentProtocol,
  CurrentProtocolSchema,
} from '@codaco/protocol-validation';
import transnational from '@codaco/protocols/templates/transnational-networks';

import { useEditorProtocol } from '../host/EditorHostProvider.tsx';
import {
  isRevealed,
  MapStoryHost,
  mapViewports,
  READ_ONLY_ACCESS,
  sampleProtocol,
} from '../testing/mapStories.tsx';
import { createMemoryEditorHost } from '../testing/memoryEditorHost.tsx';
import { longProtocol } from './__tests__/longProtocol.ts';
import PageStagesMap from './PageStagesMap.tsx';

const PROTOCOLS = {
  'one skip': CurrentProtocolSchema.parse(transnational),
  'several skips': sampleProtocol,
  '200 stages': longProtocol,
};

type ExampleProps = Readonly<{
  example: keyof typeof PROTOCOLS;
  isReadOnly: boolean;
  onAddStage: (position: number) => void;
  onOpenSkipLogic: (stageId: string) => void;
}>;

const wholeProtocol = (protocol: CurrentProtocol) => protocol;

const StoredMap = (
  actions: Pick<ExampleProps, 'onAddStage' | 'onOpenSkipLogic'>,
) => (
  <PageStagesMap
    protocol={useEditorProtocol(wholeProtocol)}
    coveredTop="4rem"
    coveredBottom="4rem"
    revealAfter={0}
    {...actions}
  />
);

const HostedMap = ({ example, isReadOnly, ...actions }: ExampleProps) => {
  const [host] = useState(() =>
    createMemoryEditorHost({
      protocol: PROTOCOLS[example],
      access: isReadOnly ? READ_ONLY_ACCESS : undefined,
    }),
  );
  return (
    <MapStoryHost host={host}>
      <div className="bg-surface-1 fixed inset-x-0 top-0 z-10 h-16" />
      <div className="pt-24 pb-24">
        <StoredMap {...actions} />
      </div>
      <div className="bg-surface-1 fixed inset-x-0 bottom-0 z-10 h-16" />
    </MapStoryHost>
  );
};

/** The map starts again when a control changes what it opens with. */
const Example = (props: ExampleProps) => (
  <HostedMap key={`${props.example} ${props.isReadOnly}`} {...props} />
);

const meta = {
  title: 'Stages map/PageStagesMap',
  component: Example,
  args: {
    example: 'several skips',
    isReadOnly: false,
    onAddStage: fn(),
    onOpenSkipLogic: fn(),
  },
  argTypes: {
    example: {
      control: 'select',
      options: Object.keys(PROTOCOLS),
      description: 'The protocol',
    },
    isReadOnly: { control: 'boolean' },
  },
  parameters: { layout: 'fullscreen', viewport: mapViewports },
} satisfies Meta<typeof Example>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The page scrolls, and bars cover its top and its bottom. */
export const Default: Story = {};

/** The stage that has the focus is never behind a bar. */
export const Keys: Story = {
  globals: { viewport: { value: 'wide' } },
  play: async ({ canvasElement }) => {
    const map = await within(canvasElement).findByRole(
      'region',
      { name: 'Map of the stages' },
      { timeout: 15_000 },
    );
    const card = (name: string) =>
      within(map).getByRole('button', { name: new RegExp(`^${name}, `, 'u') });
    const isClear = (element: HTMLElement) => {
      const { top, bottom } = element.getBoundingClientRect();
      return top >= 64 && bottom <= window.innerHeight - 64;
    };
    const first = card(sampleProtocol.stages[0]?.label ?? '');
    await waitFor(() => expect(isRevealed(map)).toBe(true));
    first.focus();
    await userEvent.keyboard('{End}');
    const last = card('Finish Interview');
    await expect(last).toHaveFocus();
    await waitFor(() => expect(isClear(last)).toBe(true));
    await expect(window.scrollY).toBeGreaterThan(0);
    await userEvent.keyboard('{Home}');
    await expect(first).toHaveFocus();
    await waitFor(() => expect(isClear(first)).toBe(true));
  },
};
