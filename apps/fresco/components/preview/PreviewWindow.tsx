'use client';

import type { ReactNode } from 'react';
import { useCallback, useRef, useState } from 'react';
import { z } from 'zod/mini';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { ThemedRegion } from '@codaco/fresco-ui/ThemedRegion';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import type { PreviewPayload } from '@codaco/protocol-builder/preview/messages';
import { PreviewSession } from '@codaco/protocol-builder/preview/PreviewSession';
import Link from '~/components/Link';
import { captureClientException } from '~/lib/posthog-client';
import { protocolHomePath } from '~/lib/protocol-editing/paths';

import {
  type FrescoPreviewPayload,
  isFrescoPreviewPayload,
} from './frescoPreviewPayload';
import PreviewHeader from './PreviewHeader';

const messages = defineMessages({
  endedTitle: {
    id: 'fresco.PreviewWindow.endedTitle',
    defaultMessage: 'This preview has ended',
    description:
      'Heading of the preview window when the page that opened it was closed, so that the preview cannot continue.',
  },
  endedDescription: {
    id: 'fresco.PreviewWindow.endedDescription',
    defaultMessage: 'Open it again from <link>the protocol</link>.',
    description:
      'Shown in the preview window when the preview cannot continue. “it” is the preview. The link leads to the page of the protocol.',
  },
});

/** The protocol of the last preview in this window, which a reload keeps. */
const LINEAGE_KEY = 'fresco:preview-protocol';

const ResourcesSchema = z.object({
  files: z.record(z.string(), z.string()),
  keys: z.record(z.string(), z.string()),
});

type Resources = z.infer<typeof ResourcesSchema>;

async function readResources({
  lineageId,
  source,
}: FrescoPreviewPayload): Promise<Resources> {
  const response = await fetch(
    `/api/protocol-preview/${encodeURIComponent(lineageId)}/${source}`,
  );
  if (!response.ok) {
    throw new Error('The resources of the preview could not be read');
  }
  return ResourcesSchema.parse(await response.json());
}

/** Reads them once, but again after a failure. */
const readOnce = (payload: FrescoPreviewPayload) => {
  let reading: Promise<Resources> | undefined;
  return () => {
    reading ??= readResources(payload).catch((error: unknown) => {
      reading = undefined;
      throw error;
    });
    return reading;
  };
};

const reportError = (error: unknown, context: string) => {
  captureClientException(error, { context });
};

const renderProtocolLink = (chunks: ReactNode) => {
  const lineageId = window.sessionStorage.getItem(LINEAGE_KEY);
  return (
    <Link
      href={
        lineageId === null
          ? '/dashboard/protocols'
          : protocolHomePath(lineageId)
      }
    >
      {chunks}
    </Link>
  );
};

const Ended = () => {
  const intl = useAppIntl();
  return (
    <main className="flex h-full flex-col items-center justify-center gap-4 p-8 text-center">
      <Heading level="h1" margin="none">
        {intl.formatMessage(messages.endedTitle)}
      </Heading>
      <Paragraph margin="none">
        {intl.formatMessage(messages.endedDescription, {
          link: renderProtocolLink,
        })}
      </Paragraph>
    </main>
  );
};

/** The whole page of the window in which a protocol is tried out. */
export default function PreviewWindow() {
  const [launch, setLaunch] = useState<FrescoPreviewPayload | null>(null);
  const resources = useRef<() => Promise<Resources>>(() =>
    Promise.reject(new Error('The preview has no protocol yet')),
  );

  const receive = (payload: PreviewPayload) => {
    if (!isFrescoPreviewPayload(payload)) return;
    resources.current = readOnce(payload);
    window.sessionStorage.setItem(LINEAGE_KEY, payload.lineageId);
    setLaunch(payload);
  };

  const assetUrl = useCallback(async (id: string) => {
    const url = (await resources.current()).files[id];
    if (!url) throw new Error(`There is no file for the resource ${id}`);
    return url;
  }, []);

  const readBlob = useCallback(async (id: string) => {
    const url = (await resources.current()).files[id];
    if (!url) return null;
    const response = await fetch(url);
    return response.ok ? response.blob() : null;
  }, []);

  return (
    <PreviewSession
      appName="Fresco"
      reportError={reportError}
      onReady={receive}
      readApiKeys={async () => (await resources.current()).keys}
      assetUrl={assetUrl}
      readBlob={readBlob}
      ended={<Ended />}
      renderPage={({ content, restart }) => (
        <div className="flex h-dvh flex-col">
          {launch !== null && restart !== null && (
            <PreviewHeader launch={launch} onRestart={restart} />
          )}
          <ThemedRegion theme="interview" className="min-h-0 flex-1">
            {content}
          </ThemedRegion>
        </div>
      )}
    />
  );
}
