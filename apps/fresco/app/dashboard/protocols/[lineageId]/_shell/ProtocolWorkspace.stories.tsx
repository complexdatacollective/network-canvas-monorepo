import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useEffect, useState } from 'react';
import {
  expect,
  fireEvent,
  screen,
  userEvent,
  waitFor,
  within,
} from 'storybook/test';

import Heading from '@codaco/fresco-ui/typography/Heading';
import {
  fixtureProtocol,
  fixtureStageId,
} from '@codaco/protocol-builder/testing/protocolFixture';
import {
  createDefaultFinishSessionStage,
  createProtocolObjectId,
  type CurrentProtocol,
} from '@codaco/protocol-validation';
import { LeaveGuardProvider } from '~/components/navigation/LeaveGuard';
import { withFrescoLocale } from '~/i18n/withFrescoLocale';
import { createFakeClient } from '~/lib/protocol-editing/testing/createFakeClient';
import type {
  LeaseView,
  Person,
  SaveState,
  SourceId,
} from '~/lib/protocol-editing/viewModels';

import TopBar from '../../../_components/navigation/TopBar';
import StageEditorPage, { type StageAddress } from '../_stage/StageEditorPage';
import { ana, studySummary } from './__tests__/summaries';
import ProtocolMain from './ProtocolMain';
import ProtocolWorkspace from './ProtocolWorkspace';

type ExampleProps = Readonly<{
  source: SourceId;
  name: string;
  protocol: CurrentProtocol;
  lease?: LeaseView;
  saves?: SaveState;
  /** The stage that is open, or null for the page with all stages. */
  address: StageAddress | null;
}>;

/** The client of the story on screen, for what another person does in it. */
const onScreen: { client: ReturnType<typeof createFakeClient> | null } = {
  client: null,
};
const server = () => {
  if (onScreen.client === null) throw new Error('The story has no client yet');
  return onScreen.client;
};

const Example = ({
  source,
  name,
  protocol,
  lease,
  saves,
  address,
}: ExampleProps) => {
  const [client] = useState(() => createFakeClient({ protocol, lease, saves }));
  useEffect(() => {
    onScreen.client = client;
  }, [client]);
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
          onPublish={() => undefined}
          onEditFromVersion={() => undefined}
        >
          {address === null ? (
            <ProtocolMain>
              <Heading level="h1">Stages</Heading>
            </ProtocolMain>
          ) : (
            <StageEditorPage address={address} />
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

/** A protocol with one stage, in which nothing is missing. */
const localization: CurrentProtocol['localization'] = {
  defaultLocale: 'en',
  locales: ['en'],
};
const withoutIssues: CurrentProtocol = {
  ...protocol,
  localization,
  assetManifest: {},
  codebook: {},
  stages: [
    createDefaultFinishSessionStage({
      id: createProtocolObjectId(),
      localization,
    }),
  ],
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

const languageChooser: CurrentProtocol['stages'][number] = {
  id: createProtocolObjectId(),
  type: 'LanguageChooser',
  label: 'Choose a language',
};
/** Nothing is written in English until the heading of the chooser is changed. */
const threeLanguages: CurrentProtocol = {
  ...withoutIssues,
  localization: { defaultLocale: 'en', locales: ['en', 'fr', 'ar'] },
  stages: [
    languageChooser,
    createDefaultFinishSessionStage({
      id: createProtocolObjectId(),
      localization: { defaultLocale: 'fr', locales: ['fr', 'ar'] },
    }),
  ],
};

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
    address: null,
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

/** The sections that are marked in the outline of a stage, and how. */
const marked = (outline: HTMLElement) =>
  within(outline)
    .getAllByRole('button')
    .filter((entry) => entry.hasAttribute('aria-current'))
    .map((entry) => [entry, entry.getAttribute('aria-current')]);

export const Draft: Story = {
  play: async ({ canvasElement }) => {
    const menu = await expectFootInView(canvasElement);
    await expect(menu.getByRole('button', { name: 'Publish' })).toBeVisible();
    within(canvasElement)
      .getByRole('link', { name: 'Skip to the protocol menu' })
      .focus();
    await userEvent.keyboard('{Enter}');
    await expect(await menuOf(canvasElement)).toHaveFocus();
    const button = menu.getByRole('button', { name: /issue/ });
    await userEvent.click(button);
    await screen.findByRole('dialog');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(button).toHaveFocus());
  },
};

export const NoIssues: Story = {
  args: { protocol: withoutIssues },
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
  args: { address: { stageId: sociogram } },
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
    await waitFor(() =>
      expect(marked(outline)).toEqual([
        [within(outline).getAllByRole('button')[0], 'location'],
      ]),
    );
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
    await waitFor(() => expect(marked(outline)).toEqual([[last, 'location']]));
  },
};

export const StageOpenForAFollower: Story = {
  args: { address: { stageId: sociogram }, lease: following },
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
  args: { protocol: sixtyStages(), address: { stageId: lastStage } },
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
  args: { address: { stageId: sociogram }, name: longName },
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

export const NewStage: Story = {
  args: { address: { type: '', at: 2 } },
  parameters: at('draft/stages/new'),
  play: async () => {
    const chooser = await screen.findByRole(
      'dialog',
      { name: 'Select an Interface Type' },
      { timeout: 15_000 },
    );
    await expect(
      await within(chooser).findByRole('button', { name: /^Sociogram/ }),
    ).toBeVisible();
  },
};

export const NewStageOnAPhone: Story = {
  ...NewStage,
  globals: { viewport: { value: 'phone' } },
};

const openWalkthrough = async (canvasElement: HTMLElement) => {
  await nameField(canvasElement);
  const canvas = within(canvasElement);
  await userEvent.click(
    await canvas.findByRole('button', { name: 'Walkthrough' }),
  );
  const guide = await screen.findByRole('region', {
    name: 'What a sociogram is',
  });
  const outline = canvas.getByRole('navigation', { name: 'Stage sections' });
  for (
    let step = 0;
    step < 10 && marked(outline)[0]?.[1] !== 'step';
    step += 1
  ) {
    await userEvent.click(within(guide).getByRole('button', { name: 'Next' }));
  }
  await expect(marked(outline).map(([, how]) => how)).toEqual(['step']);
  return guide;
};

/** The guide is beside the form, and marks the section that it is about. */
export const WalkthroughOpen: Story = {
  args: { address: { stageId: sociogram } },
  parameters: at(`draft/stages/${encodeURIComponent(sociogram)}`),
  play: async ({ canvasElement }) => {
    const guide = await openWalkthrough(canvasElement);
    const bar = within(canvasElement).getByRole('navigation', {
      name: 'Fresco',
    });
    await waitFor(async () => {
      const box = guide.getBoundingClientRect();
      await expect(box.height).toBeGreaterThan(200);
      await expect(box.top).toBeGreaterThanOrEqual(
        bar.getBoundingClientRect().bottom,
      );
      await expect(box.bottom).toBeLessThanOrEqual(window.innerHeight);
      await expect(box.right).toBeLessThanOrEqual(window.innerWidth);
    });
  },
};

export const WalkthroughOnAPhone: Story = {
  args: { address: { stageId: sociogram } },
  parameters: at(`draft/stages/${encodeURIComponent(sociogram)}`),
  globals: { viewport: { value: 'phone' } },
  play: async ({ canvasElement }) => {
    const guide = await openWalkthrough(canvasElement);
    const { scrollWidth, clientWidth } = document.documentElement;
    await expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    await waitFor(async () => {
      const box = guide.getBoundingClientRect();
      await expect(box.height).toBeGreaterThan(200);
      await expect(box.bottom).toBeLessThanOrEqual(window.innerHeight);
    });
  },
};

/** The state of the draft is visible although the menu is closed. */
export const NotSavedOnAPhone: Story = {
  args: { name: longName, saves: { failed: true, retry: () => undefined } },
  globals: { viewport: { value: 'phone' } },
  play: async ({ canvasElement }) => {
    const alert = await within(canvasElement).findByRole(
      'alert',
      {},
      { timeout: 10_000 },
    );
    await expect(alert).toBeVisible();
    await expect(alert).toHaveTextContent('Not saved');
    await expect(
      within(canvasElement).getByRole('button', { name: 'Try again' }),
    ).toBeVisible();
    const { scrollWidth, clientWidth } = document.documentElement;
    await expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
  },
};

export const FollowerOnAPhone: Story = {
  args: { lease: following },
  globals: { viewport: { value: 'phone' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole(
      'button',
      { name: /^Open the menu/ },
      { timeout: 10_000 },
    );
    // The menu itself is not displayed.
    await waitFor(() =>
      expect(
        canvas.getAllByRole('status').map(({ textContent }) => textContent),
      ).toContainEqual(expect.stringMatching(/Ana Ruiz Ortega.? is editing/)),
    );
  },
};

const atLanguageChooser = at(
  `draft/stages/${encodeURIComponent(languageChooser.id)}`,
);

const showLanguages: Story['play'] = async ({ canvasElement }) => {
  await nameField(canvasElement);
  const canvas = within(canvasElement);
  await expect(
    canvas.getByRole('button', { name: 'Remove Arabic' }),
  ).toBeEnabled();
  await expect(
    canvas.queryByRole('link', { name: 'Open translation table' }),
  ).not.toBeInTheDocument();
  await expectNoOverflow(canvasElement);
};

export const LanguageChooserOpen: Story = {
  args: { protocol: threeLanguages, address: { stageId: languageChooser.id } },
  parameters: atLanguageChooser,
  play: showLanguages,
};

export const LanguageChooserOpenOnAPhone: Story = {
  ...LanguageChooserOpen,
  globals: { viewport: { value: 'phone' } },
};

/** The heading that would be deleted with its language is not saved. */
export const RemovingALanguageOfAnUnsavedHeading: Story = {
  args: { protocol: threeLanguages, address: { stageId: languageChooser.id } },
  parameters: atLanguageChooser,
  play: async ({ canvasElement }) => {
    await nameField(canvasElement);
    const canvas = within(canvasElement);
    const heading = await canvas.findByRole('textbox', { name: /^Heading/ });
    await waitFor(() => expect(heading).not.toHaveAttribute('readonly'));
    await userEvent.clear(heading);
    await userEvent.type(heading, 'Pick your language');
    await userEvent.selectOptions(
      canvas.getByRole('combobox', { name: 'Default language' }),
      'French',
    );
    const remove = canvas.getByRole('button', { name: 'Remove English' });
    await waitFor(() => expect(remove).not.toHaveAttribute('aria-disabled'));
    await userEvent.click(remove);
    await expect(
      await screen.findByText(
        /^The 1 translation written in English will be deleted\./,
      ),
    ).toBeVisible();
    await userEvent.click(
      screen.getByRole('button', { name: 'Remove language' }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    await expect(remove).not.toBeInTheDocument();
    // The heading in the language that is left is another control.
    await waitFor(() =>
      expect(
        canvas.getByRole('textbox', { name: /^Heading/ }),
      ).toHaveTextContent('Choisissez une langue'),
    );
  },
};

const lin: Person = {
  userId: 'lin',
  username:
    'Hanna-Lieselotte Brandenburger-Schwarzenbach (Universität Duisburg-Essen)',
};
const asked = (person: Person): LeaseView => ({
  status: 'editing',
  request: { person, requestedAt: '2026-04-01T09:00:00.000Z' },
});
const editing: LeaseView = { status: 'editing', request: null };
const information = fixtureStageId('information-1');
const atInformation = at(`draft/stages/${encodeURIComponent(information)}`);

const requestCard = () =>
  screen.findByRole('alertdialog', {}, { timeout: 10_000 });
const changesTable = () =>
  screen.findByRole(
    'region',
    { name: 'Your unsaved changes' },
    { timeout: 10_000 },
  );
const typeName = async (canvasElement: HTMLElement, value: string) => {
  const field = await nameField(canvasElement);
  field.focus();
  fireEvent.change(field, { target: { value } });
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Finished Editing' }),
    ).not.toHaveAttribute('aria-disabled'),
  );
  return field;
};
const saveStageAsAnotherPerson = (label: string) => {
  const stored = server().host('draft').protocol.getSnapshot().protocol;
  server().setProtocol({
    ...stored,
    stages: stored.stages.map((stage) =>
      stage.id === information ? { ...stage, label } : stage,
    ),
  });
};
const expectNoOverflow = async (canvasElement: HTMLElement) => {
  const scroller = within(canvasElement).getByTestId('dashboard-layout');
  await expect(scroller.scrollWidth).toBeLessThanOrEqual(scroller.clientWidth);
};

/** The request waits at the edge, while the person goes on typing. */
export const RequestToEdit: Story = {
  args: { address: { stageId: information } },
  parameters: atInformation,
  play: async ({ canvasElement }) => {
    const field = await typeName(canvasElement, 'Welcome to our study');
    server().setLease(asked(ana));
    const card = within(await requestCard());
    await expect(field).toHaveFocus();
    await expect(
      card.getByText(/changes that you have not saved/),
    ).toBeVisible();
    await expect(
      card.getByRole('button', { name: 'Save and hand over' }),
    ).toBeVisible();
    await expect(
      card.getByRole('button', { name: 'Keep editing' }),
    ).toBeVisible();
  },
};

export const RequestToEditOnAPhone: Story = {
  args: { lease: asked(lin) },
  globals: { viewport: { value: 'phone' } },
  play: async ({ canvasElement }) => {
    const card = await requestCard();
    const box = card.getBoundingClientRect();
    await expect(box.left).toBeGreaterThanOrEqual(0);
    await expect(box.right).toBeLessThanOrEqual(window.innerWidth);
    await expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth);
    await expectNoOverflow(canvasElement);
  },
};

const takeOver: Story['play'] = async ({ canvasElement }) => {
  await typeName(canvasElement, 'Welcome to our study');
  server().setLease(following);
  const table = within(await changesTable());
  await expect(table.getByText('Welcome to our study')).toBeVisible();
  await expect(
    table.getByRole('button', { name: 'Restore my changes' }),
  ).toHaveAttribute('aria-disabled', 'true');
  const canvas = within(canvasElement);
  await waitFor(() =>
    expect(canvas.getByRole('textbox', { name: 'Stage name' })).toBeDisabled(),
  );
  await expect(
    canvas.queryByText(/so you can read this stage/),
  ).not.toBeInTheDocument();
  await expectNoOverflow(canvasElement);
};

/** A stage without changes of this person, while another person edits. */
export const StageOfAFollower: Story = {
  args: { address: { stageId: information }, lease: following },
  parameters: atInformation,
  play: async ({ canvasElement }) => {
    await expect(await nameField(canvasElement)).toBeDisabled();
    await expect(
      within(canvasElement).getByText(
        'Ana Ruiz Ortega is editing this protocol, so you can read this stage but not change it.',
      ),
    ).toBeVisible();
    await expectNoOverflow(canvasElement);
  },
};

/** Another person has started to edit while the stage had changes. */
export const TakenOver: Story = {
  args: { address: { stageId: information } },
  parameters: atInformation,
  play: takeOver,
};

export const TakenOverOnAPhone: Story = {
  args: { address: { stageId: information } },
  parameters: atInformation,
  globals: { viewport: { value: 'phone' } },
  play: takeOver,
};

/** The right to edit is back, and another person has changed the stage. */
export const ChangedByBoth: Story = {
  args: { address: { stageId: information } },
  parameters: atInformation,
  play: async ({ canvasElement }) => {
    await typeName(canvasElement, 'Welcome to our study');
    server().setLease(following);
    await changesTable();
    saveStageAsAnotherPerson('Introduction');
    server().setLease(editing);
    const table = within(await changesTable());
    await expect(
      await table.findByText('Also changed by another person'),
    ).toBeVisible();
    await waitFor(() =>
      expect(
        table.getByRole('button', { name: 'Restore my changes' }),
      ).not.toHaveAttribute('aria-disabled'),
    );
  },
};

/** Another person took over and removed the stage that this person changed. */
export const RemovedStage: Story = {
  args: { address: { stageId: information } },
  parameters: atInformation,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const name = await typeName(canvasElement, 'Welcome to our study');
    server().setLease(following);
    await changesTable();
    canvas
      .getByRole('heading', { name: 'Interviewer guidance' })
      .scrollIntoView();
    server().setProtocol({
      ...protocol,
      stages: protocol.stages.filter(({ id }) => id !== information),
    });
    const notice = await canvas.findByRole('alert', {
      name: /^This stage was removed/,
    });
    await waitFor(async () => {
      const { top, bottom } = notice.getBoundingClientRect();
      await expect(top).toBeGreaterThan(0);
      await expect(bottom).toBeLessThanOrEqual(window.innerHeight);
    });
    await expect(
      screen.queryByRole('button', { name: 'Restore my changes' }),
    ).not.toBeInTheDocument();
    await expect(
      within(await changesTable()).getByRole('button', {
        name: 'Download the stage',
      }),
    ).toBeEnabled();
    await expect(name).toHaveValue('Welcome to our study');
    await expectNoOverflow(canvasElement);
  },
};

export const RemovedStageOnAPhone: Story = {
  ...RemovedStage,
  globals: { viewport: { value: 'phone' } },
};

/** The other person has removed the open stage, and then chosen Undo. */
export const RemovedStageAddedAgain: Story = {
  args: { address: { stageId: information } },
  parameters: atInformation,
  play: async (context) => {
    await RemovedStage.play?.(context);
    server().setProtocol(protocol);
    await expect(
      await screen.findByText(/^This stage was removed and added again/),
    ).toBeVisible();
    await expect(
      within(await changesTable()).getByText('Welcome to our study'),
    ).toBeVisible();
    await expectNoOverflow(context.canvasElement);
  },
};

/** With the open stage, the last save, and the request that was sent. */
export const FollowerWhoAsked: Story = {
  args: {
    lease: {
      ...following,
      editor: lin,
      openStageId: sociogram,
      savedAt: '2026-04-01T09:00:00.000Z',
      requested: true,
    },
  },
  play: async ({ canvasElement }) => {
    const menu = await expectFootInView(canvasElement);
    await expect(menu.getByText(/is open\.$/)).toBeVisible();
    const aside = await menuOf(canvasElement);
    await expect(aside.scrollWidth).toBeLessThanOrEqual(aside.clientWidth);
  },
};

export const FollowerWhoCanStart: Story = {
  args: { lease: { ...following, canStartNow: true } },
  play: async ({ canvasElement }) => {
    const menu = await expectFootInView(canvasElement);
    await userEvent.click(menu.getByRole('button', { name: 'Start editing' }));
    await expect(
      await menu.findByRole('button', { name: 'Publish' }),
    ).toBeVisible();
  },
};

export const NobodyEdits: Story = {
  play: async ({ canvasElement }) => {
    const menu = await expectFootInView(canvasElement);
    server().setLease({ status: 'free' });
    await expect(
      await menu.findByRole('button', { name: 'Start editing' }),
    ).toBeVisible();
  },
};

export const OwnOtherTab: Story = {
  args: { lease: { ...following, tab: 'own-other-tab' } },
  play: async ({ canvasElement }) => {
    const menu = await expectFootInView(canvasElement);
    await expect(
      menu.getByRole('button', { name: 'Edit here instead' }),
    ).toBeVisible();
  },
};

const seeDeleted: Story['play'] = async ({ canvasElement }) => {
  await typeName(canvasElement, 'Welcome to our study');
  server().setLease({ status: 'deleted' });
  await expect(
    await screen.findByRole('heading', { name: 'This protocol was deleted' }),
  ).toBeVisible();
  await expect(
    screen.getByRole('button', { name: 'Download a copy' }),
  ).toBeVisible();
  await expectNoOverflow(canvasElement);
};

/** Another person has deleted the protocol while a stage had changes. */
export const Deleted: Story = {
  args: { address: { stageId: information } },
  parameters: atInformation,
  play: seeDeleted,
};

export const DeletedOnAPhone: Story = {
  args: { address: { stageId: information }, name: longName },
  parameters: atInformation,
  globals: { viewport: { value: 'phone' } },
  play: seeDeleted,
};

const seeDiscarded: Story['play'] = async ({ canvasElement }) => {
  await typeName(canvasElement, 'Welcome to our study');
  server().setLease({ status: 'discarded' });
  await expect(
    await screen.findByRole('heading', { name: 'The draft was discarded' }),
  ).toBeVisible();
  await expect(
    screen.getByRole('link', { name: 'Open the protocol' }),
  ).toBeVisible();
  await expectNoOverflow(canvasElement);
};

/** Another person has discarded the draft, and only published versions remain. */
export const Discarded: Story = {
  args: { address: { stageId: information } },
  parameters: atInformation,
  play: seeDiscarded,
};

export const DiscardedOnAPhone: Story = {
  args: { address: { stageId: information }, name: longName },
  parameters: atInformation,
  globals: { viewport: { value: 'phone' } },
  play: seeDiscarded,
};

/** The menu is a closed drawer, and the issues open beside it. */
export const IssuesOnAPhone: Story = {
  globals: { viewport: { value: 'phone' } },
  play: async ({ canvasElement }) => {
    const button = await within(canvasElement).findByRole(
      'button',
      { name: /issue/ },
      { timeout: 10_000 },
    );
    await userEvent.click(button);
    const list = await screen.findByRole('dialog', { name: /issue/ });
    await waitFor(() => expect(list).toBeVisible());
    const box = list.getBoundingClientRect();
    await expect(box.left).toBeGreaterThanOrEqual(0);
    await expect(box.right).toBeLessThanOrEqual(window.innerWidth);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(button).toHaveFocus());
    await userEvent.click(button);
  },
};
