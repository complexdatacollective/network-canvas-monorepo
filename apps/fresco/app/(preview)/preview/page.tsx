import type { Metadata } from 'next';
import { Suspense } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import PreviewLoader, {
  PreviewLoading,
} from '~/components/preview/PreviewLoader';
import { getServerIntl } from '~/i18n/server';
import { requirePageAuth } from '~/lib/auth/guards';
import { requireAppNotExpired } from '~/queries/appSettings';

const messages = defineMessages({
  title: {
    id: 'fresco.preview.metadata.title',
    defaultMessage: 'Network Canvas Fresco - Preview',
    description:
      'Title of the browser window in which a researcher tries out a protocol. Keep "Network Canvas Fresco" unchanged in all languages.',
  },
});

export async function generateMetadata(): Promise<Metadata> {
  const intl = await getServerIntl();
  return { title: intl.formatMessage(messages.title) };
}

export default function PreviewPage() {
  return (
    <Suspense fallback={<PreviewLoading />}>
      <SignedInPreview />
    </Suspense>
  );
}

async function SignedInPreview() {
  await requireAppNotExpired();
  await requirePageAuth();
  return <PreviewLoader />;
}
