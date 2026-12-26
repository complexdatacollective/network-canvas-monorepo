import { ArrowLeft } from 'lucide-react';
import { Suspense } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { Button } from '@codaco/fresco-ui/Button';
import { Skeleton } from '@codaco/fresco-ui/Skeleton';
import PageHeader from '@codaco/fresco-ui/typography/PageHeader';
import DashboardMain from '~/app/dashboard/_components/DashboardMain';
import GuardedLink from '~/components/navigation/GuardedLink';
import { getServerIntl } from '~/i18n/server';
import { requirePageAuth } from '~/lib/auth/guards';
import { listTemplates } from '~/lib/protocol-templates/templates';
import { requireAppNotExpired } from '~/queries/appSettings';
import { isStorageReady } from '~/queries/storageProvider';

import TemplatesScreen from './_components/TemplatesScreen';

const messages = defineMessages({
  title: {
    id: 'fresco.templates.page.title',
    defaultMessage: 'Templates',
    description:
      'Heading of the page with the templates from which a new protocol can be made.',
  },
  lead: {
    id: 'fresco.templates.page.lead',
    defaultMessage:
      'Choose a template, then change anything in it to suit your study.',
    description: 'Introduction below the heading of the Templates page.',
  },
  back: {
    id: 'fresco.templates.page.back',
    defaultMessage: 'Back to all protocols',
    description:
      'Link that leads from the Templates page to the Protocols page.',
  },
});

export default async function TemplatesPage() {
  const intl = await getServerIntl();
  return (
    <DashboardMain>
      <div className="mx-auto w-full max-w-[96rem]">
        <PageHeader
          className="mb-6"
          headerText={intl.formatMessage(messages.title)}
          subHeaderText={intl.formatMessage(messages.lead)}
          actions={
            <Button
              variant="text"
              size="sm"
              asChild
              icon={<ArrowLeft aria-hidden className="rtl:-scale-x-100" />}
            >
              <GuardedLink href="/dashboard/protocols">
                {intl.formatMessage(messages.back)}
              </GuardedLink>
            </Button>
          }
        />
        <Suspense fallback={<Skeleton className="h-96 w-full rounded" />}>
          <Templates />
        </Suspense>
      </div>
    </DashboardMain>
  );
}

async function Templates() {
  await requireAppNotExpired();
  await requirePageAuth();
  const [templates, storageReady] = await Promise.all([
    listTemplates(),
    isStorageReady(),
  ]);
  return <TemplatesScreen templates={templates} storageReady={storageReady} />;
}
