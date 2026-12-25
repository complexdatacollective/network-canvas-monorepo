import { type Metadata } from 'next';
import { connection } from 'next/server';
import { Suspense } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { ExportProgressProvider } from '~/components/ExportProgressProvider';
import { LeaveGuardProvider } from '~/components/navigation/LeaveGuard';
import NetlifyBadge from '~/components/NetlifyBadge';
import { env } from '~/env';
import { getServerIntl } from '~/i18n/server';
import { getAppSetting } from '~/queries/appSettings';
import { getStorageProvider } from '~/queries/storageProvider';

import DashboardRouteFocus from './_components/navigation/DashboardRouteFocus';
import TopBar from './_components/navigation/TopBar';
import UploadThingModal from './_components/UploadThingModal';

export async function generateMetadata(): Promise<Metadata> {
  const intl = await getServerIntl();
  return {
    title: intl.formatMessage(messages.pageTitle),
    description: intl.formatMessage(messages.pageDescription),
  };
}

const Layout = ({ children }: { children: React.ReactNode }) => {
  return (
    <LeaveGuardProvider>
      <DashboardRouteFocus />
      <div
        data-testid="dashboard-layout"
        className="max-tablet-landscape:has-data-protocol-workspace:scroll-pt-[calc(var(--top-bar-height)+4rem)] flex h-dvh scroll-pt-(--top-bar-height) scrollbar-gutter-both flex-col overflow-y-auto has-data-protocol-workspace:scroll-pb-20 print:block print:h-auto print:overflow-visible"
      >
        <TopBar />
        <Suspense fallback={null}>
          <UploadThingTokenGate />
        </Suspense>
        <ExportProgressProvider>{children}</ExportProgressProvider>
        {env.SANDBOX_MODE && <NetlifyBadge />}
      </div>
    </LeaveGuardProvider>
  );
};

async function UploadThingTokenGate() {
  await connection();
  const storageProvider = await getStorageProvider();
  if (storageProvider === 's3') return null;
  const uploadThingToken =
    env.UPLOADTHING_TOKEN ?? (await getAppSetting('uploadThingToken'));
  if (!uploadThingToken) return <UploadThingModal />;
  return null;
}

export default Layout;

const messages = defineMessages({
  pageDescription: {
    id: 'fresco.dashboard.metadata.pageDescription',
    defaultMessage: 'Fresco.',
    description:
      'Short page description (meta description) of the researcher dashboard pages, used by browsers and search engines.',
  },

  pageTitle: {
    id: 'fresco.dashboard.metadata.pageTitle',
    defaultMessage: 'Network Canvas Fresco - Dashboard',
    description:
      'Browser tab title of the researcher dashboard pages. Network Canvas Fresco is the product name.',
  },
});
