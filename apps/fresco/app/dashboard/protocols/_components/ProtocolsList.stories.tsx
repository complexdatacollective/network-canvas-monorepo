import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import {
  expect,
  mocked,
  screen,
  userEvent,
  waitFor,
  within,
} from 'storybook/test';

import { getDeletionSummary } from '~/actions/protocols';
import { ExportProgressProvider } from '~/components/ExportProgressProvider';
import { withFrescoLocale } from '~/i18n/withFrescoLocale';

import DashboardMain from '../../_components/DashboardMain';
import ProtocolsList from './ProtocolsList';
import { exampleTemplates } from './testing/exampleTemplates';
import {
  care,
  healthStudy,
  isolation,
  transnational,
  viewer,
} from './testing/listedProtocols';
import { storyParameters } from './testing/storyParameters';

const longName =
  'Personal networks of internationally mobile health professionals and their families, second wave (follow-up interviews)';

const meta = {
  title: 'Dashboard/Protocols/List',
  component: ProtocolsList,
  decorators: [
    (Story) => (
      <ExportProgressProvider>
        <DashboardMain>
          <Story />
        </DashboardMain>
      </ExportProgressProvider>
    ),
    withFrescoLocale,
  ],
  parameters: storyParameters,
  globals: { viewport: { value: 'wide' } },
  args: {
    protocols: [transnational, care, isolation, healthStudy],
    viewerId: viewer.userId,
    allowAnonymousRecruitment: true,
    storageReady: true,
    templates: exampleTemplates,
  },
} satisfies Meta<typeof ProtocolsList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Protocols: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole('listitem')).toHaveLength(4);
    await userEvent.type(
      canvas.getByRole('searchbox', { name: 'Find a protocol' }),
      'networks',
    );
    await expect(await canvas.findByText('2 protocols')).toBeVisible();
    await userEvent.clear(canvas.getByRole('searchbox'));
    await expect(await canvas.findByText('4 protocols')).toBeVisible();
  },
};

/** In a narrow window, each protocol is a block, and nothing is cut off. */
export const OnAPhone: Story = {
  globals: { viewport: { value: 'phone' } },
  args: {
    protocols: [{ ...transnational, name: longName }, isolation, healthStudy],
  },
  play: async ({ canvasElement }) => {
    const { documentElement } = canvasElement.ownerDocument;
    await expect(documentElement.scrollWidth).toBeLessThanOrEqual(
      documentElement.clientWidth,
    );
  },
};

export const Selected: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole('checkbox', { name: `Select ${care.name}` }),
    );
    await userEvent.click(
      canvas.getByRole('checkbox', { name: `Select ${isolation.name}` }),
    );
    await waitFor(() => expect(canvas.getByText('2 selected')).toBeVisible());
    await expect(
      canvas.getByRole('button', { name: 'Select all 4' }),
    ).toBeVisible();
  },
};

export const SelectedOnAPhone: Story = {
  ...Selected,
  globals: { viewport: { value: 'phone' } },
};

export const LongName: Story = {
  args: { protocols: [{ ...transnational, name: longName }, care] },
};

export const NothingFound: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByRole('searchbox'), 'nothing');
    await expect(
      await canvas.findByText('No protocols match “nothing”.'),
    ).toBeVisible();
  },
};

const menuButton = (canvasElement: HTMLElement, name: string) =>
  within(canvasElement).getByRole('button', { name: `Actions for ${name}` });

export const MenuClosesWithEscape: Story = {
  play: async ({ canvasElement }) => {
    const button = menuButton(canvasElement, transnational.name);
    await userEvent.click(button);
    const menu = await screen.findByRole('menu');
    await waitFor(() => expect(menu).toBeVisible());
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByRole('menu')).not.toBeInTheDocument(),
    );
    await expect(button).toHaveFocus();
  },
};

export const MenuOfAnOlderProtocol: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(menuButton(canvasElement, healthStudy.name));
    const item = await screen.findByRole('menuitem', {
      name: /Duplicate as a new protocol/,
    });
    await expect(item).toHaveAttribute('aria-disabled', 'true');
    await expect(item).toHaveAccessibleDescription(
      'Upgrade the protocol first',
    );
  },
};

/** The dialog gives the focus back to the button of the menu. */
export const DeletionIsCancelled: Story = {
  beforeEach: () => {
    mocked(getDeletionSummary).mockReturnValue(new Promise(() => undefined));
  },
  play: async ({ canvasElement }) => {
    const button = menuButton(canvasElement, care.name);
    await userEvent.click(button);
    await userEvent.click(
      await screen.findByRole('menuitem', { name: 'Delete protocol' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: `Delete ${care.name}?`,
    });
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Cancel' }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(button).toHaveFocus());
  },
};

/** While a file is over the page. */
export const FileOverThePage: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File(['x'], 'study.netcanvas'));
    canvas
      .getByRole('list')
      .dispatchEvent(
        new DragEvent('dragenter', { bubbles: true, dataTransfer }),
      );
    await expect(
      await canvas.findByText('Drop the file here to import it'),
    ).toBeVisible();
  },
};

export const FirstProtocol: Story = {
  args: { protocols: [] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole('searchbox')).not.toBeInTheDocument();
    await expect(
      canvas.getByRole('heading', { name: 'Create a new protocol' }),
    ).toBeVisible();
  },
};

export const FirstProtocolOnAPhone: Story = {
  ...FirstProtocol,
  globals: { viewport: { value: 'phone' } },
};
