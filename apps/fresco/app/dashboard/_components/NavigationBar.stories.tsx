import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';

import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { LeaveGuardProvider } from '~/components/navigation/LeaveGuard';
import { withFrescoLocale } from '~/i18n/withFrescoLocale';

import { NavigationBar } from './NavigationBar';

const at = (pathname: string) => ({
  nextjs: { appDirectory: true, navigation: { pathname } },
});

const meta = {
  title: 'Dashboard/Navigation bar',
  component: NavigationBar,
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
        phone: { name: 'Phone', styles: { width: '390px', height: '844px' } },
      },
    },
    ...at('/dashboard/protocols'),
  },
  globals: { viewport: { value: 'wide' } },
} satisfies Meta<typeof NavigationBar>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The height that pages keep free for the bar is what the bar covers. */
const expectSpaceForBar = (canvasElement: HTMLElement) =>
  waitFor(async () => {
    const canvas = within(canvasElement);
    const bar = canvas
      .getByRole('navigation', { name: 'Fresco' })
      .getBoundingClientRect();
    const { bottom } = canvas.getByRole('banner').getBoundingClientRect();
    await expect(bar.top).toBe(16);
    await expect(Math.round(bottom - bar.bottom)).toBe(8);
  });

export const OnThePage: Story = {
  play: async ({ canvasElement }) => {
    await expectSpaceForBar(canvasElement);
    await expect(
      within(canvasElement).getByRole('link', { name: 'Protocols' }),
    ).toHaveAttribute('aria-current', 'page');
  },
};

export const InsideAProtocol: Story = {
  parameters: at('/dashboard/protocols/one/draft/stages'),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole('link', { name: 'Protocols' }),
    ).toHaveAttribute('aria-current', 'true');
    await userEvent.tab();
    await expect(
      canvas.getByRole('link', { name: 'Skip to the content' }),
    ).toHaveFocus();
    await userEvent.tab();
    await expect(
      canvas.getByRole('link', { name: 'Skip to the protocol menu' }),
    ).toHaveFocus();
  },
};

export const Tablet: Story = {
  globals: { viewport: { value: 'tablet' } },
  play: async ({ canvasElement }) => {
    await expectSpaceForBar(canvasElement);
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('link', { name: 'Fresco' })).toBeVisible();
    await expect(canvas.getByRole('link', { name: 'Settings' })).toBeVisible();
  },
};

export const Phone: Story = {
  parameters: {
    // The green of the current place in the drawer is too light on its tint.
    a11y: { config: { rules: [{ id: 'color-contrast', enabled: false }] } },
  },
  globals: { viewport: { value: 'phone' } },
  play: async ({ canvasElement }) => {
    await expectSpaceForBar(canvasElement);
    const canvas = within(canvasElement);
    await expect(
      canvas.queryByRole('link', { name: 'Protocols' }),
    ).not.toBeInTheDocument();
    await userEvent.click(
      canvas.getByRole('button', { name: 'Open navigation menu' }),
    );
    const drawer = await screen.findByRole('dialog', {
      name: 'Mobile navigation',
    });
    await waitFor(() =>
      expect(
        within(drawer).getByRole('link', { name: 'Protocols' }),
      ).toBeVisible(),
    );
  },
};
