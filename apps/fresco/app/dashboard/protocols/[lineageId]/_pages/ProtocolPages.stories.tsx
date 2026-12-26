import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useEffect, useState } from 'react';
import {
  expect,
  screen,
  userEvent,
  waitFor,
  within,
  spyOn,
} from 'storybook/test';

import { ASSET_KEY_PLACEHOLDER } from '@codaco/protocol-builder-core/sections/protocol-document';
import {
  fixtureAssetContentFor,
  fixtureProtocol,
} from '@codaco/protocol-builder/testing/protocolFixture';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { withFrescoLocale } from '~/i18n/withFrescoLocale';
import { createFakeClient } from '~/lib/protocol-editing/testing/createFakeClient';
import { withLastingHost } from '~/lib/protocol-editing/testing/withLastingHost';
import {
  createReviewStorage,
  withReviewStorage,
} from '~/lib/protocol-editing/testing/withReviewStorage';
import type { LeaseView, SourceId } from '~/lib/protocol-editing/viewModels';

import { at, storyParameters } from '../../_components/testing/storyParameters';
import { following, studySummary } from '../_shell/__tests__/summaries';
import WorkspaceStoryFrame from '../_shell/testing/WorkspaceStoryFrame';
import {
  reviewedProtocol,
  storedReview,
  translatedProtocol,
} from './__tests__/fixtures';
import CodebookPage from './CodebookPage';
import DetailsPage from './DetailsPage';
import LanguagesPage from './LanguagesPage';
import ResourcesPage from './ResourcesPage';
import ReviewPage from './ReviewPage';
import SummaryPage from './SummaryPage';

const pages = {
  codebook: CodebookPage,
  resources: ResourcesPage,
  languages: LanguagesPage,
  summary: SummaryPage,
  review: ReviewPage,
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
  /** Whether the browser has a review of the protocol. */
  isReviewed?: boolean;
  /** Receives the change of the right to edit, for a story to make. */
  onOpen?: (setLease: (lease: LeaseView) => void) => void;
}>;

const Example = ({
  page,
  source,
  protocol,
  lease,
  importUnavailable,
  isReviewed = false,
  onOpen,
}: ExampleProps) => {
  const [example] = useState(() => {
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
    const { storage } = createReviewStorage(
      isReviewed ? [storedReview(studySummary.lineageId)] : [],
      {
        address: 'https://models.example.org/v1',
        model: 'llama',
        apiKey: '',
      },
    );
    if (importUnavailable === null) {
      // Its host does not follow edits, so only a story of the lease uses it.
      const lasting = onOpen === undefined ? fake : withLastingHost(fake);
      return {
        client: withReviewStorage(lasting, storage),
        changeLease: fake.setLease,
      };
    }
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
    return {
      client: { ...fake, host: () => limited },
      changeLease: fake.setLease,
    };
  });
  const { client } = example;
  useEffect(() => onOpen?.(example.changeLease), [onOpen, example]);
  const Shown = pages[page];
  return (
    <WorkspaceStoryFrame source={source} client={client}>
      <Shown />
    </WorkspaceStoryFrame>
  );
};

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
  parameters: storyParameters,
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
  for (const id of ['dashboard-layout', 'protocol-page']) {
    const area = within(canvasElement).getByTestId(id);
    await expect(area.scrollWidth).toBeLessThanOrEqual(area.clientWidth);
  }
};

/** The bars above the page can be used while the table is scrolled. */
const expectBarsAboveTheTable = async (
  canvasElement: HTMLElement,
  bars: readonly HTMLElement[],
) => {
  // The page scrolls inside its frame, or on a phone with the whole dashboard.
  const scrollers = ['dashboard-layout', 'protocol-page'].map((id) =>
    within(canvasElement).getByTestId(id),
  );
  for (const scroller of scrollers) scroller.scrollTop = 900;
  await expect(scrollers.filter(({ scrollTop }) => scrollTop > 0)).toHaveLength(
    1,
  );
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
  parameters: at('draft/codebook'),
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
    await userEvent.click(
      canvas.getByRole('button', { name: 'Go to section' }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', { name: /^person/i }),
    );
    const section = canvas.getByRole('button', { name: /^person$/i });
    await waitFor(() => expect(section).toHaveFocus());
    const top = () => section.getBoundingClientRect().top;
    // The page scrolls smoothly, and passes the place where it should stop if
    // it goes too far.
    await waitFor(async () => {
      const before = top();
      await new Promise((resolve) => {
        setTimeout(resolve, 200);
      });
      expect(top()).toBe(before);
    });
    const { bottom } = canvas
      .getByRole('columnheader', { name: 'Attribute' })
      .getBoundingClientRect();
    await expect(top()).toBeGreaterThanOrEqual(bottom);
    await expect(top()).toBeLessThan(bottom + 40);
  },
};

export const CodebookForAFollower: Story = {
  args: { page: 'codebook', lease: following },
  parameters: at('draft/codebook'),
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
  parameters: at('draft/codebook'),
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
  parameters: at('draft/resources'),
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
  parameters: at('draft/resources'),
  play: async ({ canvasElement }) => {
    await title(canvasElement, 'Resources');
    await expect(
      await within(canvasElement).findByRole('button', { name: 'Upload file' }),
    ).toHaveAttribute('aria-disabled', 'true');
  },
};

export const ResourcesForAFollower: Story = {
  args: { page: 'resources', lease: following },
  parameters: at('draft/resources'),
  play: async ({ canvasElement }) => {
    await title(canvasElement, 'Resources');
    await expect(
      await within(canvasElement).findByRole('button', { name: 'Upload file' }),
    ).toHaveAttribute('aria-disabled', 'true');
  },
};

export const ResourcesOnAPhone: Story = {
  args: { page: 'resources' },
  parameters: at('draft/resources'),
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

const openTranslationTable = async (canvasElement: HTMLElement) => {
  await userEvent.click(
    await within(canvasElement).findByRole('link', {
      name: 'Open translation table',
    }),
  );
  return within(
    await screen.findByRole('dialog', { name: 'Translation table' }),
  );
};

const typeTranslation = async (
  table: Awaited<ReturnType<typeof openTranslationTable>>,
  name: RegExp,
  translation: string,
) => {
  await userEvent.click(await table.findByRole('button', { name }));
  const editor = await table.findByRole('textbox', { name });
  await waitFor(() => expect(editor).toHaveFocus());
  await userEvent.type(editor, translation);
};

const SPANISH_WELCOME = /^Stage · .*Welcome.*Configure content Spanish$/;

const missingTranslations = (canvasElement: HTMLElement) =>
  within(canvasElement).queryAllByText('Missing translations');

/** Translations of two stages are one change, which one Undo takes back. */
export const Languages: Story = {
  args: { page: 'languages', protocol: translatedProtocol },
  parameters: at('draft/languages'),
  play: async ({ canvasElement }) => {
    await title(canvasElement, 'Languages');
    const canvas = within(canvasElement);
    await waitFor(() =>
      expect(missingTranslations(canvasElement)).toHaveLength(2),
    );
    await expect(
      canvas.getByRole('button', { name: 'Add languages' }).offsetHeight,
    ).toBe(
      canvas.getByRole('link', { name: 'Open translation table' }).offsetHeight,
    );
    const table = await openTranslationTable(canvasElement);
    await typeTranslation(table, SPANISH_WELCOME, 'Gracias por participar.');
    await typeTranslation(
      table,
      /^Stage · .*About the study.*Configure content Spanish$/,
      'Este estudio trata de su apoyo.',
    );
    await userEvent.click(table.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Translation table' }),
      ).toBeNull(),
    );
    await waitFor(() =>
      expect(missingTranslations(canvasElement)).toHaveLength(1),
    );

    const editing = await canvas.findByRole('toolbar', { name: 'Editing' });
    const undo = await within(editing).findByRole('button', { name: 'Undo' });
    await waitFor(() => expect(undo).not.toHaveAttribute('aria-disabled'));
    await userEvent.click(undo);
    // Undo leads to the place of the change, which is the table.
    const reopened = await screen.findByRole('dialog', {
      name: 'Translation table',
    });
    await userEvent.click(
      within(reopened).getByRole('button', { name: 'Cancel' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() =>
      expect(missingTranslations(canvasElement)).toHaveLength(2),
    );
    await expect(undo).toHaveAttribute('aria-disabled', 'true');
  },
};

/** The table asks before translations that are not saved are lost. */
export const TranslationsNotSaved: Story = {
  args: { page: 'languages', protocol: translatedProtocol },
  parameters: at('draft/languages'),
  play: async ({ canvasElement }) => {
    await title(canvasElement, 'Languages');
    const table = await openTranslationTable(canvasElement);
    await typeTranslation(table, SPANISH_WELCOME, 'Gracias por participar.');
    await userEvent.click(table.getByRole('button', { name: 'Cancel' }));
    await screen.findByRole('dialog', { name: 'Unsaved Changes' });
    await expect(table.getByText('Gracias por participar.')).toBeVisible();
    await userEvent.click(
      screen.getByRole('button', { name: 'Close Without Saving' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await expect(missingTranslations(canvasElement)).toHaveLength(2);
  },
};

export const RemovingALanguage: Story = {
  args: { page: 'languages', protocol: translatedProtocol },
  parameters: at('draft/languages'),
  play: async ({ canvasElement }) => {
    await title(canvasElement, 'Languages');
    await userEvent.click(
      await within(canvasElement).findByRole('button', {
        name: 'Remove Arabic',
      }),
    );
    await expect(
      await screen.findByText(/The 1 translation written in Arabic/),
    ).toBeVisible();
    await userEvent.click(
      screen.getByRole('button', { name: 'Remove language' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await expect(
      within(canvasElement).queryByRole('button', { name: 'Remove Arabic' }),
    ).toBeNull();
  },
};

export const LanguagesForAFollower: Story = {
  args: { page: 'languages', protocol: translatedProtocol, lease: following },
  parameters: at('draft/languages'),
  play: async ({ canvasElement }) => {
    await title(canvasElement, 'Languages');
    const add = await within(canvasElement).findByRole('button', {
      name: 'Add languages',
    });
    await expect(add).toHaveAttribute('aria-disabled', 'true');
    add.focus();
    await expect(await screen.findByRole('tooltip')).toHaveTextContent(
      /Ana Ruiz Ortega is editing/,
    );
  },
};

const expectTableToBeRead = async (
  canvasElement: HTMLElement,
  reason: RegExp,
) => {
  await title(canvasElement, 'Languages');
  const table = await openTranslationTable(canvasElement);
  await expect(
    await table.findByText(reason, { selector: '[role=status] *' }),
  ).toBeVisible();
  const cell = await table.findByRole('button', { name: SPANISH_WELCOME });
  cell.focus();
  await userEvent.keyboard('{Enter}');
  await expect(cell).toHaveFocus();
  await expect(table.queryByRole('textbox')).toBeNull();
  await expect(table.getByRole('button', { name: 'Save' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  await userEvent.click(table.getByRole('button', { name: 'Cancel' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
};

export const TranslationsForAFollower: Story = {
  args: { page: 'languages', protocol: translatedProtocol, lease: following },
  parameters: at('draft/languages'),
  play: ({ canvasElement }) =>
    expectTableToBeRead(canvasElement, /Ana Ruiz Ortega is editing/),
};

export const TranslationsOfAVersion: Story = {
  args: { page: 'languages', source: 'v3', protocol: translatedProtocol },
  parameters: at('v3/languages'),
  play: ({ canvasElement }) =>
    expectTableToBeRead(canvasElement, /published version 3/),
};

export const LanguagesOnAPhone: Story = {
  args: { page: 'languages', protocol: translatedProtocol },
  parameters: at('draft/languages'),
  globals: { viewport: { value: 'phone' } },
  play: async ({ canvasElement }) => {
    await title(canvasElement, 'Languages');
    await expectNoSidewaysScroll(canvasElement);
  },
};

const DRAWN_AT = Date.UTC(2026, 0, 2, 12);

/**
 * The cover shows the time at which it was drawn, and the mirror check
 * compares the words of two drawings.
 */
const stopTheClock = () => {
  const RealDate = Date;
  globalThis.Date = new Proxy(RealDate, {
    construct: (target, args) =>
      Reflect.construct(target, args.length === 0 ? [DRAWN_AT] : args),
  });
  return () => {
    globalThis.Date = RealDate;
  };
};

export const Summary: Story = {
  beforeEach: stopTheClock,
  args: { page: 'summary', protocol: reviewedProtocol },
  parameters: at('draft/summary'),
  play: async ({ canvasElement }) => {
    await title(canvasElement, 'Summary');
    const canvas = within(canvasElement);
    const actions = canvas.getByRole('toolbar', { name: 'Protocol actions' });
    await expect(
      within(actions).getByRole('button', { name: 'Print' }),
    ).toBeEnabled();
    await expect(
      canvas.getByRole('link', { name: 'Review protocol' }),
    ).toHaveAttribute('href', '/dashboard/protocols/study/draft/review');
  },
};

export const SummaryOnAPhone: Story = {
  beforeEach: stopTheClock,
  args: { page: 'summary', protocol: reviewedProtocol },
  parameters: at('draft/summary'),
  globals: { viewport: { value: 'phone' } },
  play: async ({ canvasElement }) => {
    await title(canvasElement, 'Summary');
    await expectNoSidewaysScroll(canvasElement);
  },
};

const REVIEW_BUTTON = 'Review protocol';
const REVIEWED_BUTTON = 'Review protocol (1 problem to decide)';

const openReview = async (canvasElement: HTMLElement) => {
  await title(canvasElement, 'Protocol review');
  const button = await within(canvasElement).findByRole('button', {
    name: REVIEWED_BUTTON,
  });
  await userEvent.click(button);
  await userEvent.click(
    await screen.findByRole('button', { name: /says little/ }),
  );
  const fix = await screen.findByRole('button', { name: 'Fix for me' });
  return { button, fix };
};

/** Nothing is reviewed, so the button opens the dialog that starts a review. */
export const Review: Story = {
  args: { page: 'review', protocol: reviewedProtocol },
  parameters: at('draft/review'),
  play: async ({ canvasElement }) => {
    await title(canvasElement, 'Protocol review');
    const canvas = within(canvasElement);
    await expect(canvas.getByText(window.location.origin)).toBeVisible();
    const button = await canvas.findByRole('button', { name: REVIEW_BUTTON });
    await userEvent.click(button);
    await screen.findByRole('dialog');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(button).toHaveFocus());
  },
};

const startReview = async (canvasElement: HTMLElement) => {
  await title(canvasElement, 'Protocol review');
  await userEvent.click(
    await within(canvasElement).findByRole('button', { name: REVIEW_BUTTON }),
  );
  const start = () => screen.queryByRole('button', { name: 'Start review' });
  while (start() === null) {
    const heading = screen.queryByRole('dialog')?.textContent;
    await userEvent.click(
      await screen.findByRole('button', { name: 'Continue' }),
    );
    await waitFor(() =>
      expect(screen.getByRole('dialog').textContent).not.toBe(heading),
    );
  }
  await userEvent.click(
    await screen.findByRole('button', { name: 'Start review' }),
  );
};

/** The dialog starts the review, and the panel shows its progress. */
export const ReviewRunning: Story = {
  args: { page: 'review', protocol: reviewedProtocol },
  parameters: at('draft/review'),
  beforeEach: () => {
    // The server of the model never answers.
    const request = spyOn(window, 'fetch').mockImplementation(
      () => new Promise(() => undefined),
    );
    return () => request.mockRestore();
  },
  play: async ({ canvasElement }) => {
    await startReview(canvasElement);
    await expect(
      await within(canvasElement).findByRole('button', {
        name: /Reviewing…/,
        hidden: true,
      }),
    ).toBeVisible();
    await expect(
      await screen.findByRole('dialog', { name: 'Protocol review' }),
    ).toBeVisible();
  },
};

let startEditingAsAna: () => void = () => undefined;

/** Another person starts to edit while the model writes the review. */
export const ReviewNotSaved: Story = {
  args: {
    page: 'review',
    protocol: reviewedProtocol,
    onOpen: (change) => {
      startEditingAsAna = () => change(following);
    },
  },
  parameters: {
    ...at('draft/review'),
    // A toast's title is an `h4` wherever the toast appears.
    a11y: {
      test: 'error',
      config: { rules: [{ id: 'heading-order', enabled: false }] },
    },
  },
  beforeEach: () => {
    const request = spyOn(window, 'fetch').mockImplementation(() => {
      startEditingAsAna();
      return Promise.resolve(
        Response.json({
          choices: [{ message: { content: '{"findings":[]}' } }],
        }),
      );
    });
    return () => request.mockRestore();
  },
  play: async ({ canvasElement }) => {
    await startReview(canvasElement);
    await expect(
      await screen.findByText('The review was not saved'),
    ).toBeVisible();
  },
};

export const ReviewWithAProblem: Story = {
  args: { page: 'review', protocol: reviewedProtocol, isReviewed: true },
  parameters: at('draft/review'),
  play: async ({ canvasElement }) => {
    const { button, fix } = await openReview(canvasElement);
    await waitFor(() => expect(fix).not.toHaveAttribute('aria-disabled'));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(button).toHaveFocus());
    await userEvent.click(button);
    await expect(
      await screen.findByRole('dialog', { name: 'Protocol review' }),
    ).toBeVisible();
  },
};

/** The review can be read, and the panel says why a fix cannot be applied. */
export const ReviewForAFollower: Story = {
  args: {
    page: 'review',
    protocol: reviewedProtocol,
    isReviewed: true,
    lease: following,
  },
  parameters: at('draft/review'),
  play: async ({ canvasElement }) => {
    const { fix } = await openReview(canvasElement);
    const reason = /^Ana Ruiz Ortega is editing this protocol/;
    await expect(await screen.findByText(reason)).toBeVisible();
    await expect(fix).toHaveAttribute('aria-disabled', 'true');
    await expect(fix).toHaveAccessibleDescription(reason);
  },
};

export const ReviewOfAVersion: Story = {
  args: {
    page: 'review',
    source: 'v3',
    protocol: reviewedProtocol,
    isReviewed: true,
  },
  parameters: at('v3/review'),
  play: async ({ canvasElement }) => {
    const { fix } = await openReview(canvasElement);
    await expect(await screen.findByText(/published version 3/)).toBeVisible();
    await expect(fix).toHaveAttribute('aria-disabled', 'true');
  },
};

export const ReviewNotStartedByAFollower: Story = {
  args: { page: 'review', protocol: reviewedProtocol, lease: following },
  parameters: at('draft/review'),
  play: async ({ canvasElement }) => {
    await title(canvasElement, 'Protocol review');
    const button = await within(canvasElement).findByRole('button', {
      name: REVIEW_BUTTON,
    });
    button.focus();
    await expect(await screen.findByRole('tooltip')).toHaveTextContent(
      /Ana Ruiz Ortega is editing/,
    );
  },
};

export const ReviewTurnedOff: Story = {
  args: { page: 'review', protocol: translatedProtocol },
  parameters: at('draft/review'),
  play: async ({ canvasElement }) => {
    await title(canvasElement, 'Protocol review');
    await expect(
      within(canvasElement).getByRole('link', {
        name: 'experimental features',
      }),
    ).toBeVisible();
  },
};

export const ReviewOnAPhone: Story = {
  args: { page: 'review', protocol: reviewedProtocol, isReviewed: true },
  parameters: at('draft/review'),
  globals: { viewport: { value: 'phone' } },
  play: async ({ canvasElement }) => {
    await openReview(canvasElement);
    await expectNoSidewaysScroll(canvasElement);
  },
};

export const Details: Story = {
  parameters: at('draft/details'),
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
  parameters: at('draft/details'),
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
  parameters: at('draft/details'),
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
  parameters: at('v3/details'),
  play: async ({ canvasElement }) => {
    await title(canvasElement, 'Details');
    await expect(
      within(canvasElement).getByRole('region', { name: 'About this version' }),
    ).toBeVisible();
  },
};

export const DetailsOnAPhone: Story = {
  parameters: at('draft/details'),
  globals: { viewport: { value: 'phone' } },
  play: async ({ canvasElement }) => {
    await title(canvasElement, 'Details');
    await expectNoSidewaysScroll(canvasElement);
  },
};

/** Every page except Overview and Stages cannot show an older format. */
export const OlderSchema: Story = {
  args: { source: 'v1' },
  parameters: at('v1/details'),
  play: async ({ canvasElement }) => {
    await expect(
      await title(canvasElement, 'This page cannot be shown'),
    ).toBeVisible();
  },
};
