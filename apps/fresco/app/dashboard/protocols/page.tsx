import { Suspense } from 'react';

import { Skeleton } from '@codaco/fresco-ui/Skeleton';
import PageHeader from '@codaco/fresco-ui/typography/PageHeader';
import DashboardMain from '~/app/dashboard/_components/DashboardMain';
import { getServerIntl } from '~/i18n/server';
import { requirePageAuth } from '~/lib/auth/guards';
import { listTemplates } from '~/lib/protocol-templates/templates';
import { getAppSetting, requireAppNotExpired } from '~/queries/appSettings';
import { listProtocols } from '~/queries/protocolSummary';
import { isStorageReady } from '~/queries/storageProvider';

import UpdateUploadThingTokenAlert from '../_components/UpdateUploadThingTokenAlert';
import ProtocolsList from './_components/ProtocolsList';
import { protocolsPageMessages } from './_components/protocolsPageMessages';

export default function ProtocolsPage() {
  return (
    <DashboardMain>
      <Suspense fallback={<ProtocolsLoading />}>
        <AuthenticatedProtocols />
      </Suspense>
    </DashboardMain>
  );
}

async function ProtocolsLoading() {
  const intl = await getServerIntl();
  return (
    <div className="mx-auto w-full max-w-[96rem]">
      <PageHeader
        className="mb-6"
        headerText={intl.formatMessage(protocolsPageMessages.title)}
        subHeaderText={intl.formatMessage(protocolsPageMessages.lead)}
      />
      <Skeleton className="h-96 w-full rounded" />
    </div>
  );
}

async function AuthenticatedProtocols() {
  await requireAppNotExpired();
  const { user } = await requirePageAuth();
  const [protocols, allowAnonymousRecruitment, storageReady] =
    await Promise.all([
      listProtocols(),
      getAppSetting('allowAnonymousRecruitment'),
      isStorageReady(),
    ]);
  return (
    <>
      <Suspense fallback={null}>
        <UpdateUploadThingTokenAlert />
      </Suspense>
      <ProtocolsList
        protocols={protocols}
        viewerId={user.userId}
        allowAnonymousRecruitment={allowAnonymousRecruitment}
        storageReady={storageReady}
        templates={protocols.length === 0 ? await listTemplates() : []}
      />
    </>
  );
}
