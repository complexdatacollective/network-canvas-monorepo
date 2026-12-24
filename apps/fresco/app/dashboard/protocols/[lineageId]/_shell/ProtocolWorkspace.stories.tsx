import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useState } from 'react';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';

import Heading from '@codaco/fresco-ui/typography/Heading';
import {
  fixtureProtocol,
  fixtureStageId,
} from '@codaco/protocol-builder/testing/protocolFixture';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { LeaveGuardProvider } from '~/components/navigation/LeaveGuard';
import { withFrescoLocale } from '~/i18n/withFrescoLocale';
import { createFakeClient } from '~/lib/protocol-editing/testing/createFakeClient';
import type {
  Issue,
  LeaseView,
  SourceId,
} from '~/lib/protocol-editing/viewModels';

import TopBar from '../../../_components/navigation/TopBar';
import StageEditorPage from '../_stage/StageEditorPage';
import { ana, studySummary } from './__tests__/summaries';
import ProtocolMain from './ProtocolMain';
import ProtocolWorkspace from './ProtocolWorkspace';

type ExampleProps = Readonly<{
  source: SourceId;
  name: string;
  protocol: CurrentProtocol;
  lease?: LeaseView;
  issues: readonly Issue[];
  /** The stage that is open, or null for the page with all stages. */
  stageId: string | null;
}>;

const Example = ({
  source,
  name,
  protocol,
  lease,
  issues,
  stageId,
}: ExampleProps) => {
  const [client] = useState(() => createFakeClient({ protocol, lease }));
  return (
    <LeaveGuardProvider>
      <div
        data-testid="dashboard-layout"
        className="max-tablet-landscape:has-data-protocol-workspace:scroll-pt-[calc(var(--top-bar-height)+4rem)] flex h-dvh scroll-pt-(--top-bar-height) scrollbar-gutter-both flex-col overflow-y-auto has-data-protocol-workspace:scroll-pb-20"
      >
        <TopBar />
        <ProtocolWorkspace
          summary={{ ...studySummary, name }}
          source={source}
          client={client}
          issues={issues}
          onPublish={() => undefined}
          onEditFromVersion={() => undefined}
        >
          {stageId === null ? (
            <ProtocolMain>
              <Heading level="h1">Stages</Heading>
            </ProtocolMain>
          ) : (
            <StageEditorPage address={{ stageId }} />
          )}
        </ProtocolWorkspace>
      </div>
    </LeaveGuardProvider>
  );
};

const at = (page: string) => ({
  nextjs: {
    appDirectory: true,
    navigation: { pathname: `/dashboard/protocols/study/${page}` },
  },
});

const protocol = fixtureProtocol();
const sociogram = fixtureStageId('sociogram-1');
const lastStage = protocol.stages.at(-1)?.id ?? '';

const issues: readonly Issue[] = [
  {
    id: 'one',
    place: { page: 'stage', stageId: sociogram },
    severity: 'blocks-publishing',
    dismissible: false,
    message: 'This stage has no prompt.',
  },
  {
    id: 'two',
    place: { page: 'codebook' },
    severity: 'advice',
    dismissible: true,
    message: 'The variable “age” is not used.',
  },
];

const following: LeaseView = {
  status: 'following',
  editor: ana,
  tab: 'other-user',
  openStageId: null,
  savedAt: null,
  canStartNow: false,
  requested: false,
};

const sixtyStages = (): CurrentProtocol => ({
  ...protocol,
  stages: [0, 1, 2]
    .flatMap((copy) =>
      protocol.stages.map((stage) =>
        copy === 0
          ? stage
          : Object.assign(structuredClone(stage), {
              id: `${stage.id}-${copy}`,
            }),
      ),
    )
    .slice(0, 60),
});

const longName =
  'Kommunikationsnetzwerkforschungsprojekt zur Gesundheitsversorgung in ländlichen und städtischen Regionen';

const meta = {
  title: 'Dashboard/Protocol editor/Workspace',
  component: Example,
  decorators: [withFrescoLocale],
  args: {
    source: 'draft',
    name: studySummary.name,
    protocol,
    issues,
    stageId: null,
  },
  parameters: {
    layout: 'fullscreen',
    a11y: { test: 'error' },
    viewport: {
      options: {
        wide: { name: 'Wide', styles: { width: '1440px', height: '900px' } },
        short: { name: 'Short', styles: { width: '1280px', height: '640px' } },
        phone: { name: 'Phone', styles: { width: '390px', height: '844px' } },
      },
    },
    ...at('draft/stages'),
  },
  globals: { viewport: { value: 'wide' } },
} satisfies Meta<typeof Example>;

export default meta;
type Story = StoryObj<typeof meta>;

const menuOf = (canvasElement: HTMLElement) =>
  within(canvasElement).findByRole('complementary', {}, { timeout: 10_000 });

/** The whole foot of the menu is in the window, whatever the sections need. */
const expectFootInView = async (canvasElement: HTMLElement) => {
  const menu = within(await menuOf(canvasElement));
  const preview = menu.getByRole('button', { name: /^Preview( this stage)?$/ });
  await waitFor(() =>
    expect(preview.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      window.innerHeight,
    ),
  );
  return menu;
};

const nameField = (canvasElement: HTMLElement) =>
  within(canvasElement).findByRole(
    'textbox',
    { name: 'Stage name' },
    { timeout: 15_000 },
  );

export const Draft: Story = {
  play: async ({ canvasElement }) => {
    const menu = await expectFootInView(canvasElement);
    await expect(menu.getByRole('button', { name: 'Publish' })).toBeVisible();
    within(canvasElement)
      .getByRole('link', { name: 'Skip to the protocol menu' })
      .focus();
    await userEvent.keyboard('{Enter}');
    await expect(await menuOf(canvasElement)).toHaveFocus();
    const button = menu.getByRole('button', { name: /issues/ });
    await userEvent.click(button);
    await screen.findByRole('dialog');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(button).toHaveFocus());
  },
};

export const NoIssues: Story = {
  args: { issues: [] },
  play: async ({ canvasElement }) => {
    const menu = await expectFootInView(canvasElement);
    await expect(
      menu.queryByRole('button', { name: /issue/i }),
    ).not.toBeInTheDocument();
  },
};

export const Follower: Story = {
  args: { lease: following },
  play: async ({ canvasElement }) => {
    const menu = await expectFootInView(canvasElement);
    await expect(menu.getByText(/Ana Ruiz Ortega is editing/)).toBeVisible();
  },
};

export const Version: Story = {
  args: { source: 'v3' },
  parameters: at('v3/stages'),
  play: async ({ canvasElement }) => {
    const menu = await expectFootInView(canvasElement);
    await expect(
      menu.getByRole('button', { name: 'Edit from this version' }),
    ).toBeVisible();
  },
};

export const LongNames: Story = {
  args: { name: longName },
  globals: { viewport: { value: 'short' } },
  play: async ({ canvasElement }) => {
    await expectFootInView(canvasElement);
    const menu = await menuOf(canvasElement);
    await expect(menu.scrollWidth).toBeLessThanOrEqual(menu.clientWidth);
  },
};

export const StageOpen: Story = {
  args: { stageId: sociogram },
  parameters: at(`draft/stages/${encodeURIComponent(sociogram)}`),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await nameField(canvasElement);
    const menu = await expectFootInView(canvasElement);
    await expect(
      menu.queryByRole('button', { name: 'Publish' }),
    ).not.toBeInTheDocument();

    const outline = canvas.getByRole('navigation', { name: 'Stage sections' });
    const form = canvasElement.querySelector('form');
    if (form === null) throw new Error('The stage has no form');
    await expect(form.getBoundingClientRect().width).toBeGreaterThan(600);
    await expect(outline.getBoundingClientRect().top).toBeLessThan(500);

    // A section is brought clear of the bar and of the toolbars.
    const last = within(outline).getAllByRole('button').at(-1);
    if (last === undefined) throw new Error('The stage has no sections');
    await userEvent.click(last);
    await waitFor(() =>
      expect(
        canvasElement.querySelector('[data-testid="dashboard-layout"]')
          ?.scrollTop,
      ).toBeGreaterThan(0),
    );
    await waitFor(() => {
      const focused = document.activeElement?.getBoundingClientRect();
      const bar = canvas
        .getByRole('navigation', { name: 'Fresco' })
        .getBoundingClientRect();
      return expect(focused?.top).toBeGreaterThanOrEqual(bar.bottom);
    });
  },
};

export const StageOpenForAFollower: Story = {
  args: { stageId: sociogram, lease: following },
  parameters: at(`draft/stages/${encodeURIComponent(sociogram)}`),
  play: async ({ canvasElement }) => {
    await nameField(canvasElement);
    await expect(
      await within(canvasElement).findByRole('button', {
        name: 'Close the stage',
      }),
    ).toBeVisible();
  },
};

/** The list of stages scrolls to the open one, and the foot stays in view. */
export const SixtyStages: Story = {
  args: { protocol: sixtyStages(), stageId: lastStage },
  parameters: at(`draft/stages/${encodeURIComponent(lastStage)}`),
  globals: { viewport: { value: 'short' } },
  play: async ({ canvasElement }) => {
    const menu = await expectFootInView(canvasElement);
    const current = menu
      .getAllByRole('link')
      .find((link) => link.getAttribute('aria-current') === 'page');
    if (current === undefined) throw new Error('No stage is marked as open');
    const list = current.closest('ol');
    if (list === null) throw new Error('The stage is not in a list');
    await waitFor(() => {
      const box = current.getBoundingClientRect();
      const listBox = list.getBoundingClientRect();
      return Promise.all([
        expect(box.top).toBeGreaterThanOrEqual(listBox.top),
        expect(box.bottom).toBeLessThanOrEqual(listBox.bottom + 1),
      ]);
    });
    await expect(list.scrollTop).toBeGreaterThan(0);
  },
};

export const Phone: Story = {
  globals: { viewport: { value: 'phone' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const opener = await canvas.findByRole(
      'button',
      { name: `Open the menu of ${studySummary.name}` },
      { timeout: 10_000 },
    );
    await expect(canvas.queryByRole('complementary')).not.toBeInTheDocument();

    canvas.getByRole('link', { name: 'Skip to the protocol menu' }).focus();
    await userEvent.keyboard('{Enter}');
    await expect(opener).toHaveFocus();

    await userEvent.click(opener);
    const drawer = await screen.findByRole('dialog', {
      name: studySummary.name,
    });
    await waitFor(() =>
      expect(
        within(drawer).getByRole('link', { name: /Codebook/ }),
      ).toBeVisible(),
    );
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(opener).toHaveFocus());
  },
};

export const StageOpenOnAPhone: Story = {
  args: { stageId: sociogram, name: longName },
  parameters: at(`draft/stages/${encodeURIComponent(sociogram)}`),
  globals: { viewport: { value: 'phone' } },
  play: async ({ canvasElement }) => {
    await nameField(canvasElement);
    const scroller = within(canvasElement).getByTestId('dashboard-layout');
    await expect(scroller.scrollWidth).toBeLessThanOrEqual(
      scroller.clientWidth,
    );
    // The row of sections scrolls by itself, with all that is in it.
    const { scrollWidth, clientWidth } = document.documentElement;
    await expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    const finish = await within(canvasElement).findByRole('button', {
      name: 'Finished Editing',
    });
    await waitFor(() =>
      expect(finish.getBoundingClientRect().right).toBeLessThanOrEqual(
        window.innerWidth,
      ),
    );
  },
};
