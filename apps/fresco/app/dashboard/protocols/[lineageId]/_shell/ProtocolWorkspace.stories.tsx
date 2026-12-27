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
import { createEmptyProtocol } from '@codaco/protocol-builder-core/empty-protocol';
import {
  fixtureProtocol,
  fixtureStageId,
} from '@codaco/protocol-builder/testing/protocolFixture';
import {
  createDefaultFinishSessionStage,
  createProtocolObjectId,
  type CurrentProtocol,
} from '@codaco/protocol-validation';
import { withFrescoLocale } from '~/i18n/withFrescoLocale';
import { readStored, writeStored } from '~/lib/protocol-editing/browserStore';
import { createFakeClient } from '~/lib/protocol-editing/testing/createFakeClient';
import type {
  LeaseView,
  Person,
  SaveState,
  SourceId,
} from '~/lib/protocol-editing/viewModels';

import { at, storyParameters } from '../../_components/testing/storyParameters';
import StageEditorPage, { type StageAddress } from '../_stage/StageEditorPage';
import { ana, following, studySummary } from './__tests__/summaries';
import ProtocolMain from './ProtocolMain';
import WorkspaceStoryFrame from './testing/WorkspaceStoryFrame';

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
    <WorkspaceStoryFrame
      summary={{ ...studySummary, name }}
      source={source}
      client={client}
    >
      {address === null ? (
        <ProtocolMain>
          <Heading level="h1">Stages</Heading>
        </ProtocolMain>
      ) : (
        <StageEditorPage address={address} />
      )}
    </WorkspaceStoryFrame>
  );
};

const protocol = fixtureProtocol();
const sociogram = fixtureStageId('sociogram-1');
const lastStage = protocol.stages.at(-1)?.id ?? '';

/** A protocol with one stage, in which nothing is missing. */
const withoutIssues = createEmptyProtocol({ name: protocol.name });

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
    ...storyParameters,
    viewport: {
      options: {
        ...storyParameters.viewport.options,
        short: { name: 'Short', styles: { width: '1280px', height: '640px' } },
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

/** One of the two toolbars in the bar below the page. */
const toolbarOf = async (
  canvasElement: HTMLElement,
  name: 'Protocol actions' | 'Editing',
) =>
  within(
    await within(canvasElement).findByRole(
      'toolbar',
      { name },
      { timeout: 10_000 },
    ),
  );

/**
 * The whole menu is above the bottom bar, and the bar is in the window,
 * whatever the sections need.
 */
const expectFrameInView = async (canvasElement: HTMLElement) => {
  const menu = within(await menuOf(canvasElement));
  await expect(menu.getByRole('link', { name: 'All protocols' })).toBeVisible();
  const foot = menu.getByRole('button', { name: 'Collapse menu' });
  await expect(foot).toBeVisible();
  const actions = await toolbarOf(canvasElement, 'Protocol actions');
  const preview = actions.getByRole('button', {
    name: /^Preview( this stage)?$/,
  });
  await expect(preview).toBeVisible();
  await waitFor(async () => {
    const box = preview.getBoundingClientRect();
    await expect(box.bottom).toBeLessThanOrEqual(window.innerHeight);
    await expect(foot.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      box.top,
    );
  });
  return { menu, actions };
};

/** Text that is too wide is clipped, so each part of the menu is checked. */
const expectNothingCutOff = async (menu: HTMLElement) => {
  // The border of the menu covers one pixel of its content.
  await expect(menu.scrollWidth).toBeLessThanOrEqual(menu.offsetWidth);
  for (const part of [...menu.children, within(menu).getAllByRole('list')[0]]) {
    await expect(part?.scrollWidth).toBeLessThanOrEqual(part?.clientWidth ?? 0);
  }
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
    const { actions } = await expectFrameInView(canvasElement);
    await expect(
      actions.getByRole('button', { name: 'Publish' }),
    ).toBeVisible();
    await expect(within(canvasElement).getByText('Saved')).toBeVisible();
    within(canvasElement)
      .getByRole('link', { name: 'Skip to the protocol menu' })
      .focus();
    await userEvent.keyboard('{Enter}');
    await expect(await menuOf(canvasElement)).toHaveFocus();
    const button = actions.getByRole('button', { name: /issue/ });
    await userEvent.click(button);
    await screen.findByRole('dialog');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(button).toHaveFocus());
  },
};

export const NoIssues: Story = {
  args: { protocol: withoutIssues },
  play: async ({ canvasElement }) => {
    const { actions } = await expectFrameInView(canvasElement);
    await expect(
      actions.queryByRole('button', { name: /issue/i }),
    ).not.toBeInTheDocument();
  },
};

export const Follower: Story = {
  args: { lease: following },
  play: async ({ canvasElement }) => {
    const { menu, actions } = await expectFrameInView(canvasElement);
    await expect(menu.getByText(/Ana Ruiz Ortega is editing/)).toBeVisible();
    const editing = await toolbarOf(canvasElement, 'Editing');
    await expect(
      editing.getByRole('button', { name: 'Ask to edit' }),
    ).toBeEnabled();
    await expect(
      actions.queryByRole('button', { name: 'Publish' }),
    ).not.toBeInTheDocument();
    await expect(
      within(canvasElement).queryByText('Saved'),
    ).not.toBeInTheDocument();
  },
};

export const Version: Story = {
  args: { source: 'v3' },
  parameters: at('v3/stages'),
  play: async ({ canvasElement }) => {
    await expectFrameInView(canvasElement);
    const editing = await toolbarOf(canvasElement, 'Editing');
    await expect(
      editing.getByRole('button', { name: 'Edit from this version' }),
    ).toBeVisible();
  },
};

export const LongNames: Story = {
  args: { name: longName },
  globals: { viewport: { value: 'short' } },
  play: async ({ canvasElement }) => {
    await expectFrameInView(canvasElement);
    await expectNothingCutOff(await menuOf(canvasElement));
  },
};

const MENU_COLLAPSED = 'fresco:protocol-menu-collapsed';

/** The browser remembers that the menu is reduced to its icons. */
export const CollapsedMenu: Story = {
  beforeEach: () => {
    const before = readStored(MENU_COLLAPSED);
    writeStored(MENU_COLLAPSED, true);
    return () => writeStored(MENU_COLLAPSED, before);
  },
  play: async ({ canvasElement }) => {
    const aside = await menuOf(canvasElement);
    const menu = within(aside);
    const page = within(canvasElement).getByTestId('protocol-page');
    const versions = { name: /^Draft/ };
    const expectCollapsed = async () => {
      await waitFor(() =>
        expect(aside.getBoundingClientRect().width).toBeLessThan(80),
      );
      await waitFor(() =>
        expect(menu.queryByRole('button', versions)).not.toBeInTheDocument(),
      );
      // The icons still have the names of what they lead to.
      for (const name of ['All protocols', /^Overview/, /^Stages/]) {
        await expect(menu.getByRole('link', { name })).toBeVisible();
      }
      await expect(aside.scrollWidth).toBeLessThanOrEqual(aside.clientWidth);
    };

    await expectCollapsed();
    const pageWidth = page.getBoundingClientRect().width;
    const toggle = menu.getByRole('button', { name: 'Expand menu' });
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await userEvent.click(toggle);
    await expect(toggle).toHaveAccessibleName('Collapse menu');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await waitFor(() =>
      expect(menu.getByRole('button', versions)).toBeVisible(),
    );
    await waitFor(() =>
      expect(page.getBoundingClientRect().width).toBeLessThan(pageWidth - 150),
    );
    await expect(readStored(MENU_COLLAPSED)).toBe(false);

    await userEvent.click(toggle);
    await expect(toggle).toHaveAccessibleName('Expand menu');
    await expect(readStored(MENU_COLLAPSED)).toBe(true);
    await expectCollapsed();
  },
};

export const StageOpen: Story = {
  args: { address: { stageId: sociogram } },
  parameters: at(`draft/stages/${encodeURIComponent(sociogram)}`),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await nameField(canvasElement);
    const { actions } = await expectFrameInView(canvasElement);
    await expect(
      actions.queryByRole('button', { name: 'Publish' }),
    ).not.toBeInTheDocument();

    const outline = canvas.getByRole('navigation', { name: 'Stage sections' });
    const form = canvasElement.querySelector('main form');
    if (form === null) throw new Error('The stage has no form');
    await expect(form.getBoundingClientRect().width).toBeGreaterThan(600);
    // Nothing has changed, so there is nothing to finish or to undo.
    const editing = await toolbarOf(canvasElement, 'Editing');
    await expect(
      editing.getByRole('button', { name: 'Return to Stages' }).offsetHeight,
    ).toBe(40);
    await expect(
      editing.queryByRole('button', { name: 'Finished Editing' }),
    ).not.toBeInTheDocument();
    await expect(
      editing.queryByRole('button', { name: 'Undo' }),
    ).not.toBeInTheDocument();
    await expect(outline.getBoundingClientRect().top).toBeLessThan(500);

    // A section is brought clear of the navigation bar and of the bottom bar.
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
        canvasElement.querySelector('[data-testid="protocol-page"]')?.scrollTop,
      ).toBeGreaterThan(0),
    );
    const leave = editing.getByRole('button', { name: 'Return to Stages' });
    await waitFor(async () => {
      const focused = document.activeElement?.getBoundingClientRect();
      const bar = canvas
        .getByRole('navigation', { name: 'Fresco' })
        .getBoundingClientRect();
      await expect(focused?.top).toBeGreaterThanOrEqual(bar.bottom);
      await expect(focused?.top).toBeLessThan(
        leave.getBoundingClientRect().top,
      );
    });
    await waitFor(() => expect(marked(outline)).toEqual([[last, 'location']]));
  },
};

/** The bar has a way to finish and to undo while the stage has changes. */
export const StageWithChanges: Story = {
  args: { address: { stageId: sociogram } },
  parameters: at(`draft/stages/${encodeURIComponent(sociogram)}`),
  play: async ({ canvasElement }) => {
    const editing = await toolbarOf(canvasElement, 'Editing');
    const field = await nameField(canvasElement);
    await waitFor(() => expect(field).toBeEnabled());
    await userEvent.type(field, ' again');
    const finish = await editing.findByRole('button', {
      name: 'Finished Editing',
    });
    const cancel = editing.getByRole('button', { name: 'Cancel' });
    await expect(finish.offsetHeight).toBe(cancel.offsetHeight);
    const changed = `${protocol.stages.find(({ id }) => id === sociogram)?.label} again`;
    await expect(field).toHaveValue(changed);

    const undo = await editing.findByRole('button', { name: 'Undo' });
    await waitFor(() => expect(undo).not.toHaveAttribute('aria-disabled'));
    await userEvent.click(undo);
    await waitFor(() => expect(field).not.toHaveValue(changed));
    await waitFor(() => expect(finish).not.toBeInTheDocument());
    await expect(cancel).toHaveAccessibleName('Return to Stages');
    await expect(undo).toHaveAttribute('aria-disabled', 'true');

    await userEvent.click(editing.getByRole('button', { name: 'Redo' }));
    await waitFor(() => expect(field).toHaveValue(changed));
    await expect(
      await editing.findByRole('button', { name: 'Finished Editing' }),
    ).toBeVisible();
  },
};

export const StageOpenForAFollower: Story = {
  args: { address: { stageId: sociogram }, lease: following },
  parameters: at(`draft/stages/${encodeURIComponent(sociogram)}`),
  play: async ({ canvasElement }) => {
    await nameField(canvasElement);
    const editing = await toolbarOf(canvasElement, 'Editing');
    await expect(
      await editing.findByRole('button', { name: 'Return to Stages' }),
    ).toBeVisible();
    await expect(
      editing.queryByRole('button', { name: 'Finished Editing' }),
    ).not.toBeInTheDocument();
  },
};

/** The list of stages scrolls to the open one, and the bar stays in view. */
export const SixtyStages: Story = {
  args: { protocol: sixtyStages(), address: { stageId: lastStage } },
  parameters: at(`draft/stages/${encodeURIComponent(lastStage)}`),
  globals: { viewport: { value: 'short' } },
  play: async ({ canvasElement }) => {
    const { menu } = await expectFrameInView(canvasElement);
    const current = menu
      .getAllByRole('link')
      .find((link) => link.getAttribute('aria-current') === 'page');
    if (current === undefined) throw new Error('No stage is marked as open');
    const list = await menu.findByRole('region', {
      name: 'Stages in this protocol',
    });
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
    const exit = canvas.getByRole('link', { name: 'All protocols' });
    await expect(exit).toBeVisible();
    await expect(exit.scrollWidth).toBeLessThanOrEqual(exit.clientWidth);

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
    await typeName(canvasElement, 'Your network');
    const scroller = within(canvasElement).getByTestId('dashboard-layout');
    await expect(scroller.scrollWidth).toBeLessThanOrEqual(
      scroller.clientWidth,
    );
    // The row of sections scrolls by itself, with all that is in it.
    const { scrollWidth, clientWidth } = document.documentElement;
    await expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    const editing = await toolbarOf(canvasElement, 'Editing');
    const finish = await editing.findByRole('button', {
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
    const menu = within(canvasElement).getByRole('complementary');
    const bottomBar = within(canvasElement).getByRole('toolbar', {
      name: 'Protocol actions',
    });
    await waitFor(async () => {
      const box = guide.getBoundingClientRect();
      await expect(box.height).toBeGreaterThan(200);
      await expect(box.left).toBeGreaterThanOrEqual(
        menu.getBoundingClientRect().right,
      );
      await expect(box.top).toBeGreaterThanOrEqual(
        bar.getBoundingClientRect().bottom,
      );
      await expect(box.bottom).toBeLessThanOrEqual(
        bottomBar.getBoundingClientRect().top,
      );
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
const editingLease: LeaseView = { status: 'editing', request: null };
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
  const editing = await toolbarOf(canvasElement, 'Editing');
  field.focus();
  fireEvent.change(field, { target: { value } });
  await waitFor(() =>
    expect(
      editing.getByRole('button', { name: 'Finished Editing' }),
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
    server().setLease(editingLease);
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
    const { menu } = await expectFrameInView(canvasElement);
    const editing = await toolbarOf(canvasElement, 'Editing');
    await expect(
      editing.getByRole('button', { name: 'Ask to edit' }),
    ).toHaveAttribute('aria-disabled', 'true');
    await expect(menu.getByText(/is open\.$/)).toBeVisible();
    await expectNothingCutOff(await menuOf(canvasElement));
  },
};

export const FollowerWhoCanStart: Story = {
  args: { lease: { ...following, canStartNow: true } },
  play: async ({ canvasElement }) => {
    const { actions } = await expectFrameInView(canvasElement);
    const editing = await toolbarOf(canvasElement, 'Editing');
    await userEvent.click(
      editing.getByRole('button', { name: 'Start editing' }),
    );
    await expect(
      await actions.findByRole('button', { name: 'Publish' }),
    ).toBeVisible();
  },
};

export const NobodyEdits: Story = {
  play: async ({ canvasElement }) => {
    await expectFrameInView(canvasElement);
    server().setLease({ status: 'free' });
    const editing = await toolbarOf(canvasElement, 'Editing');
    await expect(
      await editing.findByRole('button', { name: 'Start editing' }),
    ).toBeVisible();
  },
};

export const OwnOtherTab: Story = {
  args: { lease: { ...following, tab: 'own-other-tab' } },
  play: async ({ canvasElement }) => {
    await expectFrameInView(canvasElement);
    const editing = await toolbarOf(canvasElement, 'Editing');
    await expect(
      editing.getByRole('button', { name: 'Edit here instead' }),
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
    const actions = await toolbarOf(canvasElement, 'Protocol actions');
    const button = await actions.findByRole('button', { name: /issue/ });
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
