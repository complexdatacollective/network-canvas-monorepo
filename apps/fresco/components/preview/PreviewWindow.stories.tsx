import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';

import { fixtureStageId } from '@codaco/protocol-builder/testing/protocolFixture';
import { LeaveGuardProvider } from '~/components/navigation/LeaveGuard';

import { launchPayload } from './__tests__/launchPayload';
import type { FrescoPreviewPayload } from './frescoPreviewPayload';
import PreviewWindow from './PreviewWindow';

type StoryArgs = Readonly<{
  /** What the page that opened the window sends, or null when it has gone. */
  payload: FrescoPreviewPayload | null;
  /** What the page that opened the window does when it is asked. */
  opener: 'answers' | 'prepares' | 'silent';
  /** Whether the server gives the files and the keys. */
  hasResources: boolean;
}>;

const PROTOCOL = {
  ...launchPayload().protocol,
  name: 'Transnational Networks',
};

const startAt = (handle: Parameters<typeof fixtureStageId>[0]) =>
  PROTOCOL.stages.findIndex(({ id }) => id === fixtureStageId(handle));

const launch = (change: Partial<FrescoPreviewPayload> = {}) =>
  launchPayload({
    protocol: PROTOCOL,
    startStage: startAt('information-1'),
    ...change,
  });

/** The addresses that the preview asked for, in the story that is shown. */
let requests: string[] = [];

const meta = {
  title: 'Preview/PreviewWindow',
  render: () => (
    <LeaveGuardProvider>
      <PreviewWindow />
    </LeaveGuardProvider>
  ),
  args: { payload: launch(), opener: 'answers', hasResources: true },
  parameters: {
    layout: 'fullscreen',
    nextjs: { appDirectory: true },
    docs: {
      description: {
        component:
          'The page of the window in which a researcher tries out a draft or a version of a protocol.',
      },
    },
  },
  beforeEach: ({ args: { payload, opener, hasResources } }) => {
    requests = [];
    window.sessionStorage.clear();

    const originalFetch = window.fetch;
    window.fetch = (input, init) => {
      const { url } = new Request(input, init);
      requests.push(url);
      if (!url.includes('/api/protocol-preview/')) {
        return originalFetch(input, init);
      }
      return Promise.resolve(
        hasResources
          ? Response.json({ files: {}, keys: {} })
          : new Response(null, { status: 500 }),
      );
    };

    // The story is its own opener, so that the messages have a real source.
    const originalOpener: unknown = window.opener;
    window.opener = payload && window;
    let repeated: ReturnType<typeof setInterval> | undefined;
    const prepare = () =>
      window.postMessage({ type: 'preview:preparing' }, window.location.origin);
    const answer = ({ data }: MessageEvent<unknown>) => {
      const isRequest =
        typeof data === 'object' &&
        data !== null &&
        'type' in data &&
        data.type === 'preview:ready';
      if (!isRequest) return;
      if (opener === 'answers') {
        window.postMessage(payload, window.location.origin);
      }
      if (opener === 'prepares') {
        clearInterval(repeated);
        repeated = setInterval(prepare, 1_000);
      }
    };
    window.addEventListener('message', answer);
    return () => {
      window.removeEventListener('message', answer);
      clearInterval(repeated);
      window.opener = originalOpener;
      window.fetch = originalFetch;
    };
  },
} satisfies Meta<StoryArgs>;

export default meta;
type Story = StoryObj<typeof meta>;

const header = async () =>
  within(await screen.findByRole('banner', {}, { timeout: 10_000 }));

/** The draft, without example data. */
export const Draft: Story = {
  play: async () => {
    const shown = await header();
    await expect(shown.getByText('Draft of version 4')).toBeVisible();
    await expect(
      shown.getByText('Nothing that you enter here is saved.'),
    ).toBeVisible();
    await expect(
      await screen.findByRole('heading', { name: 'Welcome' }),
    ).toBeVisible();
    await userEvent.click(shown.getByRole('button', { name: 'Start again' }));
    await expect(
      await screen.findByRole('heading', { name: 'Welcome' }),
    ).toBeVisible();
  },
};

export const Version: Story = {
  args: { payload: launch({ source: 'v2', version: 2 }) },
  play: async () => {
    await expect((await header()).getByText('Version 2')).toBeVisible();
  },
};

export const WithExampleData: Story = {
  args: {
    payload: launch({
      startStage: startAt('sociogram-1'),
      useSyntheticData: true,
    }),
  },
  play: async () => {
    await expect(
      (await header()).getByText(/^This preview uses example data\./),
    ).toBeVisible();
  },
};

export const LongName: Story = {
  args: {
    payload: launch({
      protocol: {
        ...PROTOCOL,
        name: 'Friendship, support and exchange of information among people who moved to another country, second wave (Transnationale_Unterstützungsnetzwerke_2026_überarbeitet)',
      },
    }),
  },
  play: async () => {
    await header();
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      window.innerWidth,
    );
  },
};

/** An interview that is finished is not sent to the server. */
export const Finished: Story = {
  args: { payload: launch({ startStage: startAt('finish') }) },
  play: async () => {
    await header();
    await userEvent.click(
      await screen.findByRole(
        'button',
        { name: 'Finish' },
        { timeout: 10_000 },
      ),
    );
    const dialog = within(await screen.findByRole('dialog'));
    await userEvent.click(dialog.getByRole('button', { name: /finish/i }));
    await expect(
      await screen.findByRole('button', { name: 'Start the preview again' }),
    ).toBeVisible();
    await expect(
      requests.filter((url) => !url.includes('/api/protocol-preview/')),
    ).toEqual([]);
  },
};

/** The page that opened the window still reads the files of the protocol. */
export const Preparing: Story = {
  args: { opener: 'prepares' },
  play: async () => {
    // Longer than the window waits for a page that does not answer.
    await new Promise((resolve) => setTimeout(resolve, 6_000));
    await expect(screen.getByText('Loading preview…')).toBeVisible();
    await expect(
      screen.queryByRole('heading', { name: 'This preview has ended' }),
    ).not.toBeInTheDocument();
  },
};

/** The page that opened the window has gone, as after a reload. */
export const Ended: Story = {
  args: { payload: null },
  play: async () => {
    await expect(
      await screen.findByRole('heading', { name: 'This preview has ended' }),
    ).toBeVisible();
    await expect(
      screen.getByRole('link', { name: 'the protocol' }),
    ).toBeVisible();
  },
};

/** The page that opened the window shows something else now. */
export const EndedWithoutAnswer: Story = {
  args: { opener: 'silent' },
  play: async () => {
    await expect(
      await screen.findByRole(
        'heading',
        { name: 'This preview has ended' },
        { timeout: 10_000 },
      ),
    ).toBeVisible();
    await expect(screen.queryByRole('banner')).not.toBeInTheDocument();
  },
};

/** The server did not give the keys that the protocol needs. */
export const Failed: Story = {
  args: { hasResources: false },
  play: async () => {
    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: "Couldn't build the preview" }),
      ).toBeVisible(),
    );
  },
};
