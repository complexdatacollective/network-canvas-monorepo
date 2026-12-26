import { createElement } from 'react';

import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import { AppErrorMessage, AppMessage } from '@codaco/app-i18n/react';
import type { DialogContextType } from '@codaco/fresco-ui/dialogs/DialogProvider';
import {
  DownloadRefusalMessage,
  DownloadRefusalTitle,
} from '@codaco/protocol-builder/issues/describeProtocolProblems';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { exportNetcanvas } from '~/ducks/modules/userActions/userActions';
import type { AppDispatch } from '~/ducks/store';

import { getStoredProtocol } from './protocolLibrary';
import { reportError } from './reportError';
const utilityMessages = defineMessages({
  someAssetsCouldNotBeExported: {
    id: 'architect.utility.utils.downloadActiveProtocol.someAssetsCouldNotBeExported',
    defaultMessage: 'Some resources could not be read',
    description:
      'Title of the dialog shown when downloading the protocol is refused because some uploaded resources could not be read.',
  },
  oK: {
    id: 'architect.utility.utils.downloadActiveProtocol.oK',
    defaultMessage: 'OK',
    description:
      'Label of the button that closes the dialog explaining why a protocol download failed or was refused.',
  },
  yourProtocolCouldNotBeDownloaded: {
    id: 'architect.utility.utils.downloadActiveProtocol.yourProtocolCouldNotBeDownloaded',
    defaultMessage: 'Your protocol could not be downloaded',
    description:
      'Title of the dialog shown when downloading the protocol fails unexpectedly.',
  },
  somethingWentWrongWhilePreparingThe: {
    id: 'architect.utility.utils.downloadActiveProtocol.somethingWentWrongWhilePreparingThe',
    defaultMessage:
      'Something went wrong while preparing the file. Please try again.',
    description:
      'Body of the dialog shown when downloading the protocol fails unexpectedly while the file is being built. The researcher can try again.',
  },
});
/** Why a protocol could not be bundled, when it was none of the known reasons. */
export const preparingTheFileFailedMessage =
  utilityMessages.somethingWentWrongWhilePreparingThe;

const finalMessages = defineMessages({
  unresolvedAssets: {
    id: 'architect.final.utils.downloadActiveProtocol.unresolvedAssets',
    defaultMessage:
      'These resources could not be read, so your protocol was not downloaded: {assetList}. Add the files again in Resources, then download it.',
    description:
      "Body of the dialog shown when downloading the protocol is refused because some uploaded resources cannot be read. assetList is the list of those resources' names.",
  },
});

const runDownload = async (
  dispatch: AppDispatch,
  openDialog: DialogContextType['openDialog'],
  readProtocol: () => Promise<{
    protocol?: CurrentProtocol;
    protocolId?: string;
  }>,
): Promise<boolean> => {
  try {
    const result = await dispatch(
      exportNetcanvas(await readProtocol()),
    ).unwrap();
    if (result.status === 'download-refused') {
      void openDialog({
        type: 'acknowledge',
        intent: 'destructive',
        title: createElement(DownloadRefusalTitle),
        description: createElement(DownloadRefusalMessage, {
          problem: result.problem,
        }),
        actions: {
          primary: {
            label: createElement(AppMessage, { message: utilityMessages.oK }),
            value: true,
          },
        },
      });
      return false;
    }
    if (result.status === 'unresolved-assets') {
      void openDialog({
        type: 'acknowledge',
        intent: 'destructive',
        title: createElement(AppMessage, {
          message: utilityMessages.someAssetsCouldNotBeExported,
        }),
        description: createElement(AppErrorMessage, {
          error: createMessageError(finalMessages.unresolvedAssets, {
            assetList: { list: result.assetNames },
          }),
        }),
        actions: {
          primary: {
            label: createElement(AppMessage, { message: utilityMessages.oK }),
            value: true,
          },
        },
      });
      return false;
    }
    return true;
  } catch (error) {
    // The normalized error goes to the reporter, never into the dialog: these
    // messages are internal (RTK's `.unwrap()` rethrows a serialized error,
    // stack trace and all) and mean nothing to a researcher.
    reportError(error);
    void openDialog({
      type: 'acknowledge',
      intent: 'destructive',
      title: createElement(AppMessage, {
        message: utilityMessages.yourProtocolCouldNotBeDownloaded,
      }),
      description: createElement(AppMessage, {
        message: utilityMessages.somethingWentWrongWhilePreparingThe,
      }),
      actions: {
        primary: {
          label: createElement(AppMessage, { message: utilityMessages.oK }),
          value: true,
        },
      },
    });
    return false;
  }
};

/**
 * Downloads the open protocol as a .netcanvas file, reporting failure to the
 * researcher.
 *
 * A protocol whose resources cannot all be read is not downloaded at all. The
 * alternative — writing the file without them — hands the researcher a backup
 * that no version of Architect can open, because the stages referring to those
 * resources would have nothing to refer to. Nothing is lost by refusing: the
 * protocol is still in the library exactly as it was.
 *
 * `protocol` overrides what is written into the file. Pass it only where the
 * canonical protocol is not what the researcher is being offered — rescuing an
 * uncommitted stage draft, which lives outside `activeProtocol`.
 *
 * Nor is one no host would import (`DownloadRefusedError`): its finish
 * stage has no heading or text in its default language, or two labels
 * participants choose between read the same.
 */
export const downloadActiveProtocol = (
  dispatch: AppDispatch,
  openDialog: DialogContextType['openDialog'],
  protocol?: CurrentProtocol,
): Promise<boolean> =>
  runDownload(dispatch, openDialog, () => Promise.resolve({ protocol }));

/**
 * Downloads the open protocol as it is saved in the library, rather than as
 * this tab holds it — the same file the start screen's Download writes.
 *
 * For a tab another tab has taken the protocol from. This tab's copy is a
 * snapshot from when it last owned the protocol (or opened it), and the other
 * tab has been saving over the library row since: the snapshot can be out of
 * date, and can name resources the other tab has since removed, which would
 * refuse the whole download. The saved copy is what the researcher would get
 * from anywhere else.
 */
export const downloadSavedProtocol = (
  dispatch: AppDispatch,
  openDialog: DialogContextType['openDialog'],
  protocolId: string,
): Promise<boolean> =>
  runDownload(dispatch, openDialog, async () => {
    const row = await getStoredProtocol(protocolId);
    if (!row) throw new Error('No saved copy of the open protocol to export');
    // The row's own id, not whichever protocol is active once the read
    // resolves: its assets are stored under this id.
    return { protocol: row.protocol, protocolId };
  });
