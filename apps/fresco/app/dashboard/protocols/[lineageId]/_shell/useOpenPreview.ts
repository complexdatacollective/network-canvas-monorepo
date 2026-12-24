import { useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import type { PreviewLaunch } from '@codaco/protocol-builder/host/editorHost';
import { useEditorHost } from '@codaco/protocol-builder/host/EditorHostProvider';
import type { CurrentProtocol } from '@codaco/protocol-validation';

const messages = defineMessages({
  blockedTitle: {
    id: 'fresco.useOpenPreview.blockedTitle',
    defaultMessage: 'The preview window was blocked',
    description:
      'Title of the dialog shown when the browser did not allow the new window of the preview.',
  },
  blockedDescription: {
    id: 'fresco.useOpenPreview.blockedDescription',
    defaultMessage:
      'Your browser did not open the window for the preview. Allow pop-up windows for this site, and then choose Preview again.',
    description:
      'Body of the dialog shown when the browser did not allow the new window of the preview.',
  },
  failedTitle: {
    id: 'fresco.useOpenPreview.failedTitle',
    defaultMessage: 'The preview could not be opened',
    description:
      'Title of the dialog shown when a preview of the interview cannot start.',
  },
  failedDescription: {
    id: 'fresco.useOpenPreview.failedDescription',
    defaultMessage: 'Something went wrong. Please try again.',
    description:
      'Body of the dialog shown when a preview of the interview cannot start and the cause is not known.',
  },
  ok: {
    id: 'fresco.useOpenPreview.ok',
    defaultMessage: 'OK',
    description: 'Button that closes a dialog about the preview.',
  },
});

type Target = CurrentProtocol | Readonly<{ blocked: string }> | null;

/** Opens a preview of the interview, or says why it did not open. */
export const useOpenPreview = () => {
  const intl = useAppIntl();
  const { openDialog } = useDialog();
  const { preview, recordEvent } = useEditorHost();
  const [isOpening, setIsOpening] = useState(false);

  const explain = (title: string, description: string) =>
    openDialog({
      type: 'acknowledge',
      intent: 'info',
      title,
      description,
      actions: {
        primary: { label: intl.formatMessage(messages.ok), value: true },
      },
    });

  const open = async (
    startStageId: string | null,
    read: () => Target | Promise<Target>,
  ) => {
    const options = preview.options.getSnapshot();
    let refusal: string | null = null;
    const launchOf = (target: Target): PreviewLaunch | null => {
      if (target === null) return null;
      if ('blocked' in target) {
        refusal = target.blocked;
        return null;
      }
      const startStage =
        startStageId === null
          ? 0
          : target.stages.findIndex(({ id }) => id === startStageId);
      return { protocol: target, startStage, ...options };
    };
    // A browser opens a window only while it handles the click, so the window
    // opens at once and waits for the protocol.
    const found = read();
    const launch =
      found instanceof Promise ? found.then(launchOf) : launchOf(found);
    const { kind } =
      launch === null
        ? { kind: 'withdrawn' as const }
        : await preview.open(launch);
    if (refusal !== null) {
      await explain(intl.formatMessage(messages.failedTitle), refusal);
      return;
    }
    if (kind === 'withdrawn') return;
    if (kind === 'popup-blocked') {
      await explain(
        intl.formatMessage(messages.blockedTitle),
        intl.formatMessage(messages.blockedDescription),
      );
      return;
    }
    recordEvent({
      name: 'protocol_previewed',
      useSyntheticData: options.useSyntheticData,
    });
  };

  /** From a stage, or from the first one when the id is null. */
  const openPreview = async (
    startStageId: string | null,
    read: () => Target | Promise<Target>,
  ) => {
    setIsOpening(true);
    try {
      await open(startStageId, read);
    } catch {
      await explain(
        intl.formatMessage(messages.failedTitle),
        intl.formatMessage(messages.failedDescription),
      );
    } finally {
      setIsOpening(false);
    }
  };

  return { isOpening, openPreview };
};
