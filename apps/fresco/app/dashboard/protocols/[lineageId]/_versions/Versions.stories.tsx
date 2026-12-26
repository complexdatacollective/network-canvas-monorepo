import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { omit } from 'es-toolkit';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { useState } from 'react';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';

import { fixtureProtocol } from '@codaco/protocol-builder/testing/protocolFixture';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { withFrescoLocale } from '~/i18n/withFrescoLocale';
import { createFakeClient } from '~/lib/protocol-editing/testing/createFakeClient';
import type {
  Issue,
  LeaseView,
  ProtocolChange,
  ProtocolSummary,
  PublishReview,
  SourceId,
} from '~/lib/protocol-editing/viewModels';

import { at, storyParameters } from '../../_components/testing/storyParameters';
import { reviewedProtocol } from '../_pages/__tests__/fixtures';
import { following, studySummary } from '../_shell/__tests__/summaries';
import WorkspaceStoryFrame from '../_shell/testing/WorkspaceStoryFrame';
import { useProtocolDialog } from '../_shell/useProtocolDialog';
import ComparePage from './ComparePage';
import OverviewPage from './OverviewPage';
import PublishDialog from './PublishDialog';

const earlier = fixtureProtocol();
const [first, second, third, , ...others] = earlier.stages;
if (!first || !second || !third) throw new Error('A stage is missing');

const [personType, person] =
  Object.entries(earlier.codebook.node ?? {})[0] ?? [];
const [attributeId] = Object.keys(person?.variables ?? {});
if (!personType || !person || !attributeId) {
  throw new Error('An attribute is missing');
}

/**
 * One stage has moved and has another name, the fourth is removed, and the
 * first node type has lost its first attribute.
 */
const draftProtocol: CurrentProtocol = {
  ...earlier,
  experiments: reviewedProtocol.experiments,
  description: 'A study of the people whom participants know in two countries.',
  codebook: {
    ...earlier.codebook,
    node: {
      ...earlier.codebook.node,
      [personType]: {
        ...person,
        variables: omit(person.variables ?? {}, [attributeId]),
      },
    },
  },
  stages: [
    second,
    third,
    Object.assign(structuredClone(first), {
      label: 'Your background and your migration history',
    }),
    ...others,
  ],
};

const notes: Partial<Record<number, string>> = {
  3: 'Adds the map stage and asks how each person was met.',
  2: 'Shortens the consent wording after the ethics review.',
};
const versions = studySummary.versions.map((version) => ({
  ...version,
  note: notes[version.versionNumber] ?? null,
  interviews:
    version.versionNumber === 1
      ? { total: 12, completed: 12, inProgress: 0, notExported: 0 }
      : version.interviews,
}));
const summary: ProtocolSummary = {
  ...studySummary,
  versions,
  live: versions[0] ?? null,
  interviews: { total: 30, completed: 26, inProgress: 4, notExported: 6 },
};

const change = (columns: Partial<ProtocolChange>): ProtocolChange => ({
  id: 'one',
  area: 'stage',
  kind: 'edited',
  label: 'About each person',
  what: 'Per Alter Form',
  before: null,
  after: null,
  detail: [],
  affectsData: false,
  place: null,
  ...columns,
});

const review: Partial<PublishReview> = {
  nextVersion: 4,
  liveVersion: 3,
  changes: [
    change({
      id: 'skip',
      area: 'path',
      label: 'Your background and migration history',
      what: 'Skip logic',
      before: 'Skipped when participant_consent is not Yes.',
      after: 'Skipped when participant_consent is No.',
    }),
    change({
      id: 'moved',
      area: 'path',
      kind: 'moved',
      label: 'How close you feel to each person',
      what: 'Ordinal Bin',
      after: 'After “About each person”',
    }),
    change({ id: 'form', detail: ['1 form field added'] }),
    change({
      id: 'option',
      area: 'codebook',
      label: 'relationship',
      what: 'Attribute of Person',
      detail: ['Option “neighbour” removed'],
      affectsData: true,
    }),
  ],
  dataChanges: ['The option “neighbour” of “relationship” was removed.'],
  staying: [
    { versionNumber: 3, inProgress: 2, completed: 7 },
    { versionNumber: 2, inProgress: 2, completed: 7 },
    { versionNumber: 1, inProgress: 0, completed: 12 },
  ],
};

const problems: readonly Issue[] = [
  {
    id: 'prompt',
    severity: 'blocks-publishing',
    location: ['Stage “How these people know each other”', 'Prompt 2'],
    message: 'A required value is missing.',
    place: { page: 'stages' },
  },
  {
    id: 'file',
    severity: 'blocks-publishing',
    message: 'The file of the resource “District map” is missing.',
    place: { page: 'resources' },
  },
  {
    id: 'unused',
    severity: 'advice',
    message: 'The attribute “contact_frequency” is not used by any stage.',
    place: { page: 'codebook' },
  },
];

const participants = [
  { id: 'p1', identifier: 'P-001', label: null },
  { id: 'p2', identifier: 'P-002', label: 'Second interview' },
];

const Publish = () => {
  const [dialog, setDialog] = useProtocolDialog();
  return (
    <PublishDialog
      open={dialog === 'publish'}
      onOpenChange={(open) => void setDialog(open ? 'publish' : null)}
    />
  );
};

type ExampleProps = Readonly<{
  page: 'overview' | 'compare';
  source: SourceId;
  summary: ProtocolSummary;
  search: string;
  review: Partial<PublishReview>;
  lease?: LeaseView;
  /** Loses the answer to a publication, and the lease with it. */
  isAnswerLost?: boolean;
}>;

const Example = ({
  page,
  source,
  summary: shown,
  search,
  review: reviewed,
  lease,
  isAnswerLost = false,
}: ExampleProps) => {
  const [client] = useState(() => {
    const fake = createFakeClient({
      protocol: draftProtocol,
      review: reviewed,
      published: { 'row-3': earlier, 'row-2': earlier, 'row-1': null },
      lease,
    });
    if (!isAnswerLost) return fake;
    const confirm: typeof fake.publish.confirm = () => {
      fake.setLease(following);
      return Promise.resolve({
        data: null,
        error:
          'The server did not answer. Check your internet connection, then try again.',
      });
    };
    return { ...fake, publish: { ...fake.publish, confirm } };
  });
  return (
    <NuqsTestingAdapter searchParams={search} hasMemory>
      <WorkspaceStoryFrame summary={shown} source={source} client={client}>
        {page === 'overview' ? (
          <OverviewPage participants={participants} allowsAnonymous />
        ) : (
          <ComparePage />
        )}
        {source === 'draft' && <Publish />}
      </WorkspaceStoryFrame>
    </NuqsTestingAdapter>
  );
};

const meta = {
  title: 'Dashboard/Protocol editor/Versions',
  component: Example,
  decorators: [withFrescoLocale],
  args: { page: 'overview', source: 'draft', summary, search: '', review },
  parameters: {
    ...storyParameters,
    viewport: {
      options: {
        ...storyParameters.viewport.options,
        wide: { name: 'Wide', styles: { width: '1440px', height: '1000px' } },
      },
    },
    ...at('draft/overview'),
  },
  globals: { viewport: { value: 'wide' } },
} satisfies Meta<typeof Example>;

export default meta;
type Story = StoryObj<typeof meta>;

const slowly = { timeout: 15_000 };

const heading = (name: string) =>
  screen.findByRole('heading', { name }, slowly);

const dialogNamed = async (name: string) => {
  const dialog = await screen.findByRole('dialog', { name }, slowly);
  await waitFor(() => expect(dialog).toBeVisible());
  return within(dialog);
};

export const Overview: Story = {
  play: async () => {
    await heading('Overview');
    await expect(
      screen.getByRole('link', { name: 'Review protocol' }),
    ).toBeVisible();
    const menu = await screen.findByRole('button', {
      name: 'Actions: Version 2',
    });
    await userEvent.click(menu);
    await screen.findByRole('menuitem', { name: 'Edit from this version' });
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(menu).toHaveFocus());
  },
};

export const OverviewOnPhone: Story = {
  globals: { viewport: { value: 'phone' } },
  play: async () => {
    const title = await heading('Overview');
    const main = title.closest('main');
    await expect(main?.scrollWidth).toBe(main?.clientWidth);
  },
};

export const NeverPublished: Story = {
  args: {
    summary: {
      ...summary,
      live: null,
      versions: [],
      versionCount: 0,
      interviews: { total: 0, completed: 0, inProgress: 0, notExported: 0 },
      draft: summary.draft && {
        ...summary.draft,
        basedOnVersion: null,
      },
    },
  },
  play: async () => {
    await heading('Overview');
    await expect(
      screen.getByRole('button', { name: 'Copy link' }),
    ).toHaveAttribute('aria-disabled', 'true');
  },
};

export const UseForNewInterviews: Story = {
  play: async () => {
    const menu = await screen.findByRole(
      'button',
      { name: 'Actions: Version 2' },
      slowly,
    );
    await userEvent.click(menu);
    await userEvent.click(
      await screen.findByRole('menuitem', { name: 'Use for new interviews' }),
    );
    const dialog = await dialogNamed('Use version 2 for new interviews?');
    await userEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(menu).toHaveFocus());
    await userEvent.click(menu);
    await userEvent.click(
      await screen.findByRole('menuitem', { name: 'Use for new interviews' }),
    );
    await dialogNamed('Use version 2 for new interviews?');
  },
};

export const DiscardDraft: Story = {
  play: async () => {
    const button = await screen.findByRole(
      'button',
      { name: 'Discard draft' },
      slowly,
    );
    await userEvent.click(button);
    const dialog = await dialogNamed('Discard the draft?');
    await expect(
      dialog.getByRole('button', { name: 'Keep draft' }),
    ).toBeVisible();
  },
};

export const CreateLinks: Story = {
  play: async () => {
    await userEvent.click(
      await screen.findByRole('button', { name: 'Create links' }, slowly),
    );
    const dialog = await dialogNamed('Links for individual participants');
    await expect(
      dialog.getByRole('button', { name: 'Download links' }),
    ).toHaveAttribute('aria-disabled', 'true');
    const field = dialog.getByRole('combobox', { name: 'Participants' });
    await userEvent.click(field);
    const option = await screen.findByRole('option', {
      name: 'P-002 (Second interview)',
    });
    await waitFor(() => expect(option).toBeVisible());
    // The list is in front of the dialog, and can be used there.
    const { left, top, width, height } = option.getBoundingClientRect();
    await expect(
      option.contains(
        document.elementFromPoint(left + width / 2, top + height / 2),
      ),
    ).toBe(true);
    await userEvent.click(option);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(option).not.toBeInTheDocument());
    await expect(
      await dialog.findByRole('button', { name: 'Download 1 link' }),
    ).toBeEnabled();
  },
};

export const PublishReady: Story = {
  args: { search: '?dialog=publish' },
  play: async () => {
    await dialogNamed('Publish version 4');
    await userEvent.type(
      screen.getByRole('textbox', { name: /Version note/ }),
      'Asks how each person was met.',
    );
  },
};

const manyChanges = Array.from({ length: 15 }, (_, index) =>
  change({
    id: `stage-${index}`,
    label: `Questions, part ${index + 1}`,
    detail: ['1 form field added'],
  }),
);

export const PublishManyChanges: Story = {
  args: {
    search: '?dialog=publish',
    review: { ...review, changes: manyChanges, dataChanges: [] },
  },
  play: async () => {
    const dialog = await dialogNamed('Publish version 4');
    const toggle = dialog.getByRole('button', { name: 'Show all 15 changes' });
    await userEvent.click(toggle);
    await expect(dialog.getByText('Questions, part 15')).toBeInTheDocument();
    await expect(toggle).toHaveFocus();
    await userEvent.click(toggle);
    await expect(toggle).toHaveAccessibleName('Show all 15 changes');
  },
};

/** One change, no data that differs, and no interviews. */
export const PublishSmallChange: Story = {
  args: {
    search: '?dialog=publish',
    review: {
      ...review,
      changes: [
        change({
          label: 'About each person that you named',
          before: 'About each person',
          after: 'About each person that you named',
        }),
      ],
      dataChanges: [],
      staying: [],
    },
  },
  play: async () => {
    const dialog = await dialogNamed('Publish version 4');
    await expect(
      dialog.getByText('Previously “About each person”'),
    ).toBeVisible();
  },
};

export const PublishOnPhone: Story = {
  args: { search: '?dialog=publish' },
  globals: { viewport: { value: 'phone' } },
  play: async () => {
    await dialogNamed('Publish version 4');
  },
};

export const PublishFromEarlierVersion: Story = {
  args: {
    search: '?dialog=publish',
    review: { ...review, basedOnOlderThanLive: { based: 2, live: 3 } },
  },
  play: async () => {
    const dialog = await dialogNamed('Publish version 4');
    await expect(
      dialog.getByText('The draft is based on an earlier version'),
    ).toBeVisible();
  },
};

export const PublishFirstVersion: Story = {
  args: {
    search: '?dialog=publish',
    review: { nextVersion: 1 },
  },
  play: async () => {
    const dialog = await dialogNamed('Publish version 1');
    await expect(dialog.getByText(/^Participants can take part/)).toBeVisible();
    await expect(dialog.queryByText(/since version/)).not.toBeInTheDocument();
  },
};

export const PublishRefused: Story = {
  args: {
    search: '?dialog=publish',
    review: { ...review, issues: problems },
  },
  play: async () => {
    const dialog = await dialogNamed('Version 4 cannot be published yet');
    for (const { message } of problems) {
      await expect(dialog.getByText(message)).toBeVisible();
    }
  },
};

/** The height of a medium button, which only primary actions have. */
const MEDIUM = 48;

export const NothingToPublish: Story = {
  args: {
    search: '?dialog=publish',
    review: { ...review, unchanged: true },
  },
  play: async () => {
    const dialog = await dialogNamed('No changes to publish');
    // The dialog is also closed with the icon button, which comes first.
    const close = dialog.getAllByRole('button', { name: 'Close' }).at(-1);
    await expect(close?.offsetHeight).toBe(MEDIUM);
  },
};

export const NoLongerEditing: Story = {
  args: {
    search: '?dialog=publish',
    lease: following,
  },
  play: async () => {
    const dialog = await dialogNamed('You are no longer editing');
    // The dialog is also closed with the icon button, which comes first.
    const close = dialog.getAllByRole('button', { name: 'Close' }).at(-1);
    await expect(close?.offsetHeight).toBe(MEDIUM);
  },
};

export const PublicationNotConfirmed: Story = {
  args: { search: '?dialog=publish', isAnswerLost: true },
  play: async () => {
    const dialog = await dialogNamed('Publish version 4');
    const publish = { name: 'Publish version 4' };
    await userEvent.click(await dialog.findByRole('button', publish));
    const notice = await dialog.findByText(
      'Fresco cannot confirm that the version is published',
    );
    await expect(notice).toBeInTheDocument();
    await expect(dialog.getByRole('button', publish)).toBeEnabled();
  },
};

export const PublicationNotConfirmedOnPhone: Story = {
  ...PublicationNotConfirmed,
  globals: { viewport: { value: 'phone' } },
};

export const Compare: Story = {
  args: { page: 'compare' },
  parameters: at('draft/compare'),
  play: async () => {
    await heading('Order and skip logic');
    const field = screen.getByRole('combobox', { name: 'Compare with' });
    await userEvent.selectOptions(field, 'v2');
    await screen.findByText(/changes since version 2\./);
    await expect(field).toHaveFocus();
  },
};

export const CompareOnPhone: Story = {
  args: { page: 'compare' },
  parameters: at('draft/compare'),
  globals: { viewport: { value: 'phone' } },
  play: async () => {
    const title = await heading('Order and skip logic');
    const main = title.closest('main');
    await expect(main?.scrollWidth).toBe(main?.clientWidth);
  },
};

export const CompareWithOlderSchema: Story = {
  args: { page: 'compare', search: '?with=v1' },
  parameters: at('draft/compare'),
  play: async () => {
    await screen.findByText('These versions cannot be compared', {}, slowly);
  },
};
