import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import PageHeader from '@codaco/fresco-ui/typography/PageHeader';

import DashboardMain from '../_components/DashboardMain';
import Layout from '../layout';

const { pathname } = vi.hoisted(() => ({ pathname: { current: '' } }));
vi.mock('next/navigation', () => ({
  usePathname: () => pathname.current,
  useRouter: () => ({}),
}));
vi.mock('next/server', () => ({ connection: () => Promise.resolve() }));
vi.mock('~/env', () => ({ env: {} }));
vi.mock('~/i18n/server', () => ({ getServerIntl: vi.fn() }));
vi.mock('~/queries/appSettings', () => ({ getAppSetting: vi.fn() }));
vi.mock('~/queries/storageProvider', () => ({
  getStorageProvider: () => Promise.resolve('s3'),
}));
vi.mock('~/components/ExportProgressProvider', () => ({
  ExportProgressProvider: ({ children }: { children: React.ReactNode }) =>
    children,
}));
vi.mock('../_components/UploadThingModal', () => ({ default: () => null }));
vi.mock('../_components/NavigationBar', () => ({
  NavigationBar: () => <header />,
}));

const page = (name: string) => (
  <Layout>
    <DashboardMain key={name}>
      <PageHeader headerText={name} subHeaderText="About the page." />
      <a href={`#${name}`}>Leave {name}</a>
    </DashboardMain>
  </Layout>
);

describe('dashboard layout', () => {
  it('leaves the main landmark to the page, so a menu can be beside it', () => {
    pathname.current = '/dashboard/protocols/x/draft/overview';
    render(
      <Layout>
        <aside>Menu</aside>
        <main>Page</main>
      </Layout>,
    );
    expect(
      within(screen.getByRole('main')).queryByRole('complementary'),
    ).not.toBeInTheDocument();
  });

  it('moves focus to the heading of the next page when the link that was used is gone', async () => {
    pathname.current = '/dashboard/protocols';
    const { rerender } = render(page('Protocols'));
    screen.getByRole('link', { name: 'Leave Protocols' }).focus();

    pathname.current = '/dashboard/interviews';
    rerender(page('Interviews'));
    const heading = await screen.findByRole('heading', { name: 'Interviews' });
    await waitFor(() => expect(heading).toHaveFocus());
  });

  it('has a main landmark on every page outside one protocol', () => {
    const dashboard = path.join(import.meta.dirname, '..');
    const pages = globSync('**/page.tsx', { cwd: dashboard }).filter(
      (file) => !file.includes('[lineageId]'),
    );
    expect(pages).toContain('page.tsx');
    expect(
      pages.filter(
        (file) =>
          !readFileSync(path.join(dashboard, file), 'utf8').includes(
            '<DashboardMain>',
          ),
      ),
    ).toEqual([]);
  });
});
