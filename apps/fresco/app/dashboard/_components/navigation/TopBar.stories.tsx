import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { Activity } from 'react';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';

import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { LeaveGuardProvider } from '~/components/navigation/LeaveGuard';
import { withFrescoLocale } from '~/i18n/withFrescoLocale';

import TopBar from './TopBar';

const at = (pathname: string) => ({
  nextjs: { appDirectory: true, navigation: { pathname } },
});

const meta = {
  title: 'Dashboard/Top bar',
  component: TopBar,
  decorators: [
    (Story) => (
      <LeaveGuardProvider>
        <Story />
        <main id="main-content" tabIndex={-1} className="p-6 outline-none">
          <Heading level="h1">Page</Heading>
          <Paragraph>The content of the page.</Paragraph>
        </main>
      </LeaveGuardProvider>
    ),
    withFrescoLocale,
  ],
  parameters: {
    layout: 'fullscreen',
    a11y: { test: 'error' },
    viewport: {
      options: {
        wide: { name: 'Wide', styles: { width: '1440px', height: '900px' } },
        tablet: {
          name: 'Tablet',
          styles: { width: '1024px', height: '768px' },
        },
        portrait: {
          name: 'Tablet, portrait',
          styles: { width: '768px', height: '1024px' },
        },
        phone: { name: 'Phone', styles: { width: '390px', height: '844px' } },
        shortPhone: {
          name: 'Short phone',
          styles: { width: '375px', height: '667px' },
        },
      },
    },
    ...at('/dashboard/protocols'),
  },
  globals: { viewport: { value: 'wide' } },
} satisfies Meta<typeof TopBar>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Every control is whole, inside the bar, and clear of the one before it. */
const expectControlsToFit = async (canvasElement: HTMLElement) => {
  await document.fonts.ready;
  const bar = within(canvasElement).getByRole('navigation', {
    name: 'Fresco',
  });
  await waitFor(async () => {
    const controls = [
      ...within(bar).getAllByRole('link'),
      ...within(bar).getAllByRole('combobox'),
      ...within(bar).getAllByRole('button'),
    ];
    const barBox = bar.getBoundingClientRect();
    const boxes = controls
      .map((control) => ({ control, box: control.getBoundingClientRect() }))
      .toSorted((a, b) => a.box.left - b.box.left);
    await expect(boxes).toHaveLength(8);
    let end = barBox.left;
    for (const { control, box } of boxes) {
      await expect(box.left).toBeGreaterThanOrEqual(end);
      await expect(control.scrollWidth).toBeLessThanOrEqual(
        control.clientWidth,
      );
      end = box.right;
    }
    await expect(end).toBeLessThanOrEqual(barBox.right);
  });
};

export const OnThePage: Story = {
  play: async ({ canvasElement }) => {
    await expectControlsToFit(canvasElement);
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole('link', { name: 'Protocols' }),
    ).toHaveAttribute('aria-current', 'page');
    await expect(
      canvas.getByRole('button', { name: 'Sign out' }),
    ).toHaveTextContent('Sign out');
  },
};

export const InsideAProtocol: Story = {
  parameters: at('/dashboard/protocols/one/draft/stages'),
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole('link', { name: 'Protocols' }),
    ).toHaveAttribute('aria-current', 'true');
  },
};

export const Tablet: Story = {
  globals: { viewport: { value: 'tablet' } },
  play: async ({ canvasElement }) => {
    await expectControlsToFit(canvasElement);
    const settings = within(canvasElement).getByRole('link', {
      name: 'Settings',
    });
    await userEvent.hover(settings);
    await waitFor(() => expect(screen.getByText('Settings')).toBeVisible());
    await userEvent.unhover(settings);
  },
};

export const TabletInGerman: Story = {
  globals: { viewport: { value: 'tablet' }, appLocale: 'de' },
  play: ({ canvasElement }) => expectControlsToFit(canvasElement),
};

export const PortraitTablet: Story = {
  globals: { viewport: { value: 'portrait' } },
  play: ({ canvasElement }) => expectControlsToFit(canvasElement),
};

/** The names of the places are too long here, so the menu replaces them. */
export const PortraitTabletInFrench: Story = {
  globals: { viewport: { value: 'portrait' }, appLocale: 'fr' },
  play: async ({ canvasElement }) => {
    await document.fonts.ready;
    const bar = within(canvasElement).getByRole('navigation', {
      name: 'Fresco',
    });
    const menu = await within(bar).findByRole('button', { name: 'Menu' });
    await waitFor(() => expect(menu).toBeVisible());
    await expect(within(bar).getAllByRole('link')).toHaveLength(1);
    await expect(within(bar).getAllByRole('button')).toHaveLength(1);
    await expect(menu.getBoundingClientRect().right).toBeLessThanOrEqual(
      bar.getBoundingClientRect().right,
    );
    await expect(bar.scrollWidth).toBeLessThanOrEqual(bar.clientWidth);

    canvasElement.style.width = '1000px';
    await expectControlsToFit(canvasElement);
    await expect(menu).not.toBeVisible();

    canvasElement.style.width = '';
    await waitFor(() => expect(menu).toBeVisible());

    // The bar fits when the menu closes, not while the menu is in use.
    await userEvent.click(menu);
    const content = await screen.findByRole('dialog', { name: 'Menu' });
    await userEvent.click(within(content).getByRole('combobox'));
    await userEvent.click(
      await screen.findByRole('option', { name: 'English' }),
    );
    await within(content).findByRole('link', { name: 'Interviews' });
    await expect(menu).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await expectControlsToFit(canvasElement);
  },
};

export const Phone: Story = {
  globals: { viewport: { value: 'phone' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.queryByRole('link', { name: 'Protocols' }),
    ).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole('button', { name: 'Menu' }));
    const menu = await screen.findByRole('dialog', { name: 'Menu' });
    await waitFor(() =>
      expect(
        within(menu).getByRole('link', { name: 'Protocols' }),
      ).toBeVisible(),
    );
    await expect(
      within(menu).getByRole('combobox', { name: /^Interface language/ }),
    ).toBeVisible();
  },
};

/** The list of languages from the menu fits in the window. */
export const LanguagesOnAShortPhone: Story = {
  globals: { viewport: { value: 'shortPhone' } },
  play: async ({ canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getByRole('button', { name: 'Menu' }),
    );
    const menu = await screen.findByRole('dialog', { name: 'Menu' });
    await userEvent.click(within(menu).getByRole('combobox'));
    const search = await screen.findByRole('combobox', { name: 'Search' });
    await waitFor(async () => {
      const list = screen.getByRole('listbox').getBoundingClientRect();
      await expect(list.height).toBeGreaterThan(80);
      await expect(list.bottom).toBeLessThanOrEqual(window.innerHeight);
      await expect(search.getBoundingClientRect().top).toBeGreaterThanOrEqual(
        0,
      );
    });
  },
};

export const SkipLinks: Story = {
  parameters: at('/dashboard/protocols/example/draft/stages'),
  decorators: [
    (Story) => (
      <>
        <Story />
        <aside id="protocol-menu" tabIndex={-1} aria-label="Example protocol">
          Protocol menu
        </aside>
      </>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.tab();
    await expect(
      canvas.getByRole('link', { name: 'Skip to the content' }),
    ).toHaveFocus();
    await userEvent.tab();
    const toMenu = canvas.getByRole('link', {
      name: 'Skip to the protocol menu',
    });
    await expect(toMenu).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await expect(canvas.getByRole('complementary')).toHaveFocus();
  },
};

/** The router keeps a page that was left in the document, hidden. */
export const SkipLinkAfterLeavingAProtocol: Story = {
  decorators: [
    (Story) => (
      <>
        <Story />
        <Activity mode="hidden">
          <aside id="protocol-menu" tabIndex={-1} aria-label="Example protocol">
            Protocol menu
          </aside>
        </Activity>
      </>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const menu = await canvas.findByText('Protocol menu');
    await expect(menu).not.toBeVisible();
    await userEvent.tab();
    await expect(
      canvas.getByRole('link', { name: 'Skip to the content' }),
    ).toHaveFocus();
    await userEvent.tab();
    await expect(canvas.getByRole('link', { name: 'Fresco' })).toHaveFocus();
  },
};
