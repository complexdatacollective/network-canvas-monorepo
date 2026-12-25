'use client';

import { TriangleAlert } from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
} from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { AppMessage, useAppIntl } from '@codaco/app-i18n/react';
import { useToast } from '@codaco/fresco-ui/Toast';
import { formatExportWarnings } from '@codaco/network-exporters/messages';
import { ensureError } from '@codaco/shared-consts';
import { commitInterviewExport } from '~/actions/interviews';
import ExportToastContent from '~/components/ExportProgress/ExportToastContent';
import ExportWarningToastContent from '~/components/ExportProgress/ExportWarningToastContent';
import { useDownload } from '~/hooks/useDownload';
import { runBatchedExport } from '~/lib/export/runBatchedExport';
import { captureClientException } from '~/lib/posthog-client';
import type { FrescoExportOptions } from '~/schemas/export';

const messages = defineMessages({
  exportError: {
    id: 'fresco.ExportProgressProvider.exportError',
    defaultMessage: 'The export could not be completed. Please try again.',
    description:
      'Body of the persistent error toast shown when exporting interview data failed for a reason other than cancelling.',
  },

  copyYourExportHasDownloaded: {
    id: 'fresco.ExportProgressProvider.copyYourExportHasDownloaded',
    defaultMessage: 'Your export has downloaded.',
    description:
      'Body of the success toast shown after an interview data export file has downloaded. Sentences about interviews that are not in the file can follow it.',
  },
  interviewsNotExported: {
    id: 'fresco.ExportProgressProvider.interviewsNotExported',
    defaultMessage:
      '{count, plural, one {# interview could not be exported.} other {# interviews could not be exported.}}',
    description:
      'Sentence in the toast that is shown after an export of interview data. count is the number of selected interviews that could not be exported because of an error. The sentence can follow another sentence, and the sentence about test interviews that were left out can follow it.',
  },
  testInterviewsLeftOut: {
    id: 'fresco.ExportProgressProvider.testInterviewsLeftOut',
    defaultMessage:
      '{count, plural, one {# test interview was left out.} other {# test interviews were left out.}}',
    description:
      'Last sentence in the toast that is shown after an export of interview data. count is the number of test interviews (interviews that Fresco generated) that the export did not include, because the researcher chose to leave them out.',
  },
  nothingExported: {
    id: 'fresco.ExportProgressProvider.nothingExported',
    defaultMessage: 'Nothing was exported',
    description:
      'Title of the persistent toast that is shown when an export contained no interviews, so that no file was downloaded.',
  },
  onlyTestInterviews: {
    id: 'fresco.ExportProgressProvider.onlyTestInterviews',
    defaultMessage:
      '{count, plural, one {The selected interview is a test interview} other {All # selected interviews are test interviews}}, and this export leaves out test interviews. To export {count, plural, one {it} other {them}}, turn off the option “Leave out test interviews”.',
    description:
      'Body of the toast that is shown when every selected interview was a test interview (an interview that Fresco generated) and the researcher chose to leave out test interviews. count is the number of selected interviews. “Leave out test interviews” is the name of an option in the export dialog.',
  },
  noInterviews: {
    id: 'fresco.ExportProgressProvider.noInterviews',
    defaultMessage: 'There were no interviews to export.',
    description:
      'Body of the toast that is shown when none of the selected interviews exist any longer, for example because another user deleted them.',
  },
  exportingInterviews: {
    id: 'fresco.ExportProgressProvider.exportingInterviews',
    defaultMessage: 'Exporting interviews',
    description:
      'Title of the progress toast shown while interview data is being prepared for export; the toast has a progress bar and a cancel button.',
  },
  exportDownloaded: {
    id: 'fresco.ExportProgressProvider.exportDownloaded',
    defaultMessage: 'Export downloaded',
    description:
      'Title of the toast shown when an interview data export file downloaded but the interviews could not be marked as exported afterwards. Export is a noun.',
  },
  yourExportDownloadedButItsStatusCould: {
    id: 'fresco.ExportProgressProvider.yourExportDownloadedButItsStatusCould',
    defaultMessage:
      'Your export downloaded, but its status could not be updated. Refresh to see the latest.',
    description:
      'Body of the toast shown when the export file downloaded but the exported status of the interviews could not be saved. Refresh means reload the page.',
  },
  exportComplete: {
    id: 'fresco.ExportProgressProvider.exportComplete',
    defaultMessage: 'Export complete',
    description:
      'Title of the success toast shown when an interview data export has finished and its file has downloaded. Export is a noun.',
  },
  exportCancelled: {
    id: 'fresco.ExportProgressProvider.exportCancelled',
    defaultMessage: 'Export cancelled',
    description:
      'Title of the toast shown after the researcher cancelled an interview data export that was in progress. Export is a noun.',
  },
  theExportWasCancelled: {
    id: 'fresco.ExportProgressProvider.theExportWasCancelled',
    defaultMessage: 'The export was cancelled.',
    description:
      'Body of the toast shown after the researcher cancelled an interview data export; no file is downloaded.',
  },
  exportFailed: {
    id: 'fresco.ExportProgressProvider.exportFailed',
    defaultMessage: 'Export failed',
    description:
      'Title of the persistent error toast shown when an interview data export failed. Export is a noun.',
  },
});

type ExportContextValue = {
  startExport: (
    interviewIds: string[],
    exportOptions: FrescoExportOptions,
  ) => void;
};

const ExportContext = createContext<ExportContextValue | null>(null);

export function useExportProgress() {
  const ctx = useContext(ExportContext);
  if (!ctx) {
    throw new Error(
      'useExportProgress must be used within ExportProgressProvider',
    );
  }
  return ctx;
}

export function ExportProgressProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { add, update, close } = useToast();
  const download = useDownload();
  const intl = useAppIntl();

  // Tracks whether an export is in flight, so the beforeunload warning can
  // reflect it without re-registering the listener per render.
  const exportingRef = useRef(false);

  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (!exportingRef.current) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, []);

  const startExport = useCallback(
    (interviewIds: string[], exportOptions: FrescoExportOptions) => {
      const controller = new AbortController();
      exportingRef.current = true;

      const toastId = add({
        title: <AppMessage message={messages.exportingInterviews} />,
        description: (
          <ExportToastContent
            stage="fetching"
            progress={0}
            onCancel={() => controller.abort()}
          />
        ),
        timeout: 0,
      });

      void (async () => {
        try {
          const { blob, exportedIds, failedIds, excludedIds, warnings } =
            await runBatchedExport(
              interviewIds,
              exportOptions,
              controller.signal,
              (completed, total) => {
                update(toastId, {
                  description: (
                    <ExportToastContent
                      stage="generating"
                      current={completed}
                      total={total}
                      progress={total > 0 ? (completed / total) * 100 : 0}
                      onCancel={() => controller.abort()}
                    />
                  ),
                });
              },
            );

          const notExported = failedIds.length > 0 && (
            <>
              {' '}
              <AppMessage
                message={messages.interviewsNotExported}
                values={{ count: failedIds.length }}
              />
            </>
          );
          const leftOut = excludedIds.length > 0 && (
            <>
              {' '}
              <AppMessage
                message={messages.testInterviewsLeftOut}
                values={{ count: excludedIds.length }}
              />
            </>
          );

          if (exportedIds.length === 0) {
            close(toastId);
            if (failedIds.length > 0) {
              add({
                variant: 'destructive',
                title: <AppMessage message={messages.exportFailed} />,
                description: (
                  <>
                    {notExported}
                    {leftOut}
                  </>
                ),
                timeout: 0,
              });
            } else {
              add({
                title: <AppMessage message={messages.nothingExported} />,
                description:
                  excludedIds.length > 0 ? (
                    <AppMessage
                      message={messages.onlyTestInterviews}
                      values={{ count: excludedIds.length }}
                    />
                  ) : (
                    <AppMessage message={messages.noInterviews} />
                  ),
                icon: <TriangleAlert className="size-5" aria-hidden />,
                timeout: 0,
              });
            }
            return;
          }

          const date = new Date().toISOString().slice(0, 10);
          const objectUrl = URL.createObjectURL(blob);
          download(objectUrl, `fresco-export-${date}.zip`);
          setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);

          // One toast per kind of warning. Each stays until dismissed: the
          // researcher needs to read what was affected, and the success toast
          // is gone in a few seconds. Raised before the status update so that
          // a failure there cannot hide them.
          for (const group of formatExportWarnings(intl, warnings)) {
            add({
              title: group.title,
              description: <ExportWarningToastContent group={group} />,
              icon: <TriangleAlert className="size-5" aria-hidden />,
              timeout: 0,
            });
          }

          // Mark exported only after the user has the complete file.
          const commit = await commitInterviewExport(exportedIds);

          close(toastId);
          if (commit.error) {
            add({
              title: <AppMessage message={messages.exportDownloaded} />,
              description: (
                <>
                  <AppMessage
                    message={messages.yourExportDownloadedButItsStatusCould}
                  />
                  {notExported}
                  {leftOut}
                </>
              ),
              timeout: 8000,
            });
          } else {
            add({
              title: <AppMessage message={messages.exportComplete} />,
              description: (
                <>
                  <AppMessage message={messages.copyYourExportHasDownloaded} />
                  {notExported}
                  {leftOut}
                </>
              ),
              variant: 'success',
              timeout: 8000,
            });
          }
        } catch (error) {
          if (controller.signal.aborted) {
            close(toastId);
            add({
              title: <AppMessage message={messages.exportCancelled} />,
              description: (
                <AppMessage message={messages.theExportWasCancelled} />
              ),
              timeout: 5000,
            });
            return;
          }
          const e = ensureError(error);
          captureClientException(e);
          close(toastId);
          add({
            variant: 'destructive',
            title: <AppMessage message={messages.exportFailed} />,
            description: <AppMessage message={messages.exportError} />,
            timeout: 0,
          });
        } finally {
          exportingRef.current = false;
        }
      })();
    },
    [add, update, close, download, intl],
  );

  return (
    <ExportContext.Provider value={{ startExport }}>
      {children}
    </ExportContext.Provider>
  );
}
