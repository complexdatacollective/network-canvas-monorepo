import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useState } from 'react';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';

import { ASSET_KEY_PLACEHOLDER } from '@codaco/protocol-builder-core/sections/protocol-document';
import {
  fixtureAssetContentFor,
  fixtureProtocol,
} from '@codaco/protocol-builder/testing/protocolFixture';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { LeaveGuardProvider } from '~/components/navigation/LeaveGuard';
import { withFrescoLocale } from '~/i18n/withFrescoLocale';
import { createFakeClient } from '~/lib/protocol-editing/testing/createFakeClient';
import type { LeaseView, SourceId } from '~/lib/protocol-editing/viewModels';

import TopBar from '../../../_components/navigation/TopBar';
import { ana, studySummary } from '../_shell/__tests__/summaries';
import ProtocolWorkspace from '../_shell/ProtocolWorkspace';
import CodebookPage from './CodebookPage';
import DetailsPage from './DetailsPage';
import ResourcesPage from './ResourcesPage';

const pages = {
  codebook: CodebookPage,
  resources: ResourcesPage,
  details: DetailsPage,
};
type Page = keyof typeof pages;

type ExampleProps = Readonly<{
  page: Page;
  source: SourceId;
  protocol: CurrentProtocol;
  lease?: LeaseView;
  /** Why no file can be added, or null when files can be stored. */
  importUnavailable: string | null;
}>;

const Example = ({
  page,
  source,
  protocol,
  lease,
  importUnavailable,
}: ExampleProps) => {
  const [client] = useState(() => {
    const contents = fixtureAssetContentFor(protocol.assetManifest ?? {});
    const files: Record<string, Blob> = {};
    for (const [id, asset] of Object.entries(protocol.assetManifest ?? {})) {
      const file = 'source' in asset ? contents[asset.source] : undefined;
      if (file !== undefined) files[id] = file;
    }
    const fake = createFakeClient({
      protocol,
      lease,
      resources: files,
    });
    if (importUnavailable === null) return fake;
    const host = fake.host(source);
    const limited = {
      ...host,
      resources: {
        ...host.resources,
        importUnavailable: {
          subscribe: () => () => undefined,
          getSnapshot: () => importUnavailable,
        },
      },
    };
    return { ...fake, host: () => limited };
  });
  const Shown = pages[page];
  return (
    <LeaveGuardProvider>
      <div
        data-testid="dashboard-layout"
        className="max-tablet-landscape:has-data-protocol-workspace:scroll-pt-[calc(var(--top-bar-height)+4rem)] flex h-dvh scroll-pt-(--top-bar-height) scrollbar-gutter-both flex-col overflow-y-auto has-data-protocol-workspace:scroll-pb-20"
      >
        <TopBar />
        <ProtocolWorkspace
          summary={studySummary}
          source={source}
          client={client}
          issues={[]}
          onPublish={() => undefined}
          onEditFromVersion={() => undefined}
        >
          <Shown />
        </ProtocolWorkspace>
      </div>
    </LeaveGuardProvider>
  );
};

const at = (page: Page, source: SourceId = 'draft') => ({
  nextjs: {
    appDirectory: true,
    navigation: { pathname: `/dashboard/protocols/study/${source}/${page}` },
  },
});

const fixture = fixtureProtocol();
/** As the server sends it: without the values of the API keys. */
const protocol: CurrentProtocol = {
  ...fixture,
  assetManifest: Object.fromEntries(
    Object.entries(fixture.assetManifest ?? {}).map(([id, asset]) => [
      id,
      asset.type === 'apikey'
        ? { ...asset, value: ASSET_KEY_PLACEHOLDER }
        : asset,
    ]),
  ),
};

const following: LeaseView = {
  status: 'following',
  editor: ana,
  tab: 'other-user',
  openStageId: null,
  savedAt: null,
  canStartNow: false,
  requested: false,
};

const meta = {
  title: 'Dashboard/Protocol editor/Pages',
  component: Example,
  decorators: [withFrescoLocale],
  args: {
    page: 'details',
    source: 'draft',
    protocol,
    importUnavailable: null,
  },
  parameters: {
    layout: 'fullscreen',
    a11y: { test: 'error' },
    viewport: {
      options: {
        wide: { name: 'Wide', styles: { width: '1440px', height: '900px' } },
        phone: { name: 'Phone', styles: { width: '390px', height: '844px' } },
      },
    },
  },
  globals: { viewport: { value: 'wide' } },
} satisfies Meta<typeof Example>;

export default meta;
type Story = StoryObj<typeof meta>;

const title = (canvasElement: HTMLElement, name: string) =>
  within(canvasElement).findByRole(
    'heading',
    { level: 1, name },
    { timeout: 15_000 },
  );

/** Only parts of the page, such as a table, may scroll sideways. */
const expectNoSidewaysScroll = async (canvasElement: HTMLElement) => {
  const layout = within(canvasElement).getByTestId('dashboard-layout');
  await expect(layout.scrollWidth).toBeLessThanOrEqual(layout.clientWidth);
};

/** The bars above the page can be used while the table is scrolled. */
const expectBarsAboveTheTable = async (
  canvasElement: HTMLElement,
  bars: readonly HTMLElement[],
) => {
  const layout = within(canvasElement).getByTestId('dashboard-layout');
  layout.scrollTop = 900;
  // The codebook follows a scroll in the next frame.
  await new Promise((resolve) => {
    setTimeout(resolve, 300);
  });
  for (const bar of bars) {
    const { left, top, width, height } = bar.getBoundingClientRect();
    const shown = document.elementFromPoint(left + width / 2, top + height / 2);
    await expect(bar.contains(shown)).toBe(true);
  }
};

export const Codebook: Story = {
  args: { page: 'codebook' },
  parameters: at('codebook'),
  play: async ({ canvasElement }) => {
    await title(canvasElement, 'Codebook');
    const canvas = within(canvasElement);
    const [use] = canvas.getAllByRole('button', { name: /^used in/ });
    if (use === undefined) throw new Error('Nothing is used');
    await userEvent.click(use);
    await screen.findByRole('dialog', { name: 'Used in' });
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(use).toHaveFocus());
    await expectBarsAboveTheTable(canvasElement, [
      canvas.getByRole('link', { name: 'Interviews' }),
    ]);
  },
};

export const CodebookForAFollower: Story = {
  args: { page: 'codebook', lease: following },
  parameters: at('codebook'),
  play: async ({ canvasElement }) => {
    await title(canvasElement, 'Codebook');
    const [add] = within(canvasElement).getAllByRole('button', {
      name: 'Add attribute',
    });
    if (add === undefined) throw new Error('No type is listed');
    await expect(add).toHaveAttribute('aria-disabled', 'true');
    add.focus();
    await expect(await screen.findByRole('tooltip')).toHaveTextContent(
      /Ana Ruiz Ortega is editing/,
    );
  },
};

export const CodebookOnAPhone: Story = {
  args: { page: 'codebook' },
  parameters: at('codebook'),
  globals: { viewport: { value: 'phone' } },
  play: async ({ canvasElement }) => {
    await title(canvasElement, 'Codebook');
    await expectNoSidewaysScroll(canvasElement);
    await expectBarsAboveTheTable(canvasElement, [
      within(canvasElement).getByRole('button', {
        name: /Transnational Networks/,
      }),
    ]);
  },
};

export const Resources: Story = {
  args: { page: 'resources' },
  parameters: at('resources'),
  play: async ({ canvasElement }) => {
    await title(canvasElement, 'Resources');
    await expect(
      await within(canvasElement).findByRole('button', { name: 'Upload file' }),
    ).toBeEnabled();
  },
};

export const ResourcesWithoutStorage: Story = {
  args: {
    page: 'resources',
    importUnavailable:
      'Files cannot be added, because file storage is not set up.',
  },
  parameters: at('resources'),
  play: async ({ canvasElement }) => {
    await title(canvasElement, 'Resources');
    await expect(
      await within(canvasElement).findByRole('button', { name: 'Upload file' }),
    ).toHaveAttribute('aria-disabled', 'true');
  },
};

export const ResourcesForAFollower: Story = {
  args: { page: 'resources', lease: following },
  parameters: at('resources'),
  play: async ({ canvasElement }) => {
    await title(canvasElement, 'Resources');
    await expect(
      await within(canvasElement).findByRole('button', { name: 'Upload file' }),
    ).toHaveAttribute('aria-disabled', 'true');
  },
};

export const ResourcesOnAPhone: Story = {
  args: { page: 'resources' },
  parameters: at('resources'),
  globals: { viewport: { value: 'phone' } },
  play: async ({ canvasElement }) => {
    await title(canvasElement, 'Resources');
    await expectNoSidewaysScroll(canvasElement);
    // The last choice of the filter can be reached, although they do not fit.
    const last = within(canvasElement).getByRole('button', { name: 'API key' });
    last.scrollIntoView({ block: 'center', inline: 'center' });
    const { left, top, width, height } = last.getBoundingClientRect();
    await expect(
      last.contains(
        document.elementFromPoint(left + width / 2, top + height / 2),
      ),
    ).toBe(true);
  },
};

export const Details: Story = {
  parameters: at('details'),
  play: async ({ canvasElement }) => {
    await title(canvasElement, 'Details');
    const review = within(canvasElement).getByRole('switch', {
      name: 'Automated Protocol Review',
    });
    review.focus();
    await userEvent.keyboard(' ');
    await waitFor(() => expect(review).toBeChecked());
    await userEvent.keyboard(' ');
    await waitFor(() => expect(review).not.toBeChecked());
  },
};

export const DetailsWithoutAName: Story = {
  parameters: at('details'),
  play: async ({ canvasElement }) => {
    await title(canvasElement, 'Details');
    const canvas = within(canvasElement);
    await userEvent.clear(
      canvas.getByRole('textbox', { name: /Protocol name/ }),
    );
    await userEvent.tab();
    await expect(
      await canvas.findByText('Protocol name is required'),
    ).toBeVisible();
  },
};

export const DetailsForAFollower: Story = {
  args: { lease: following },
  parameters: at('details'),
  play: async ({ canvasElement }) => {
    await title(canvasElement, 'Details');
    const review = within(canvasElement).getByRole('switch', {
      name: 'Automated Protocol Review',
    });
    review.focus();
    await expect(review).toHaveFocus();
    await expect(review).toHaveAccessibleDescription(/is editing/);
  },
};

export const DetailsOfAVersion: Story = {
  args: { source: 'v3' },
  parameters: at('details', 'v3'),
  play: async ({ canvasElement }) => {
    await title(canvasElement, 'Details');
    await expect(
      within(canvasElement).getByRole('region', { name: 'About this version' }),
    ).toBeVisible();
  },
};

export const DetailsOnAPhone: Story = {
  parameters: at('details'),
  globals: { viewport: { value: 'phone' } },
  play: async ({ canvasElement }) => {
    await title(canvasElement, 'Details');
    await expectNoSidewaysScroll(canvasElement);
  },
};

/** Codebook, Resources and Details cannot show an older format. */
export const OlderSchema: Story = {
  args: { source: 'v1' },
  parameters: at('details', 'v1'),
  play: async ({ canvasElement }) => {
    await expect(
      await title(canvasElement, 'This page cannot be shown'),
    ).toBeVisible();
  },
};
