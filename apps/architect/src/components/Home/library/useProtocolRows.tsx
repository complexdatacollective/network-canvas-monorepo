import { createElement, useCallback, useMemo, useRef, useState } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { type IntlShape, defineMessages } from '@codaco/app-i18n/messages';
import { AppMessage, useAppIntl } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { APP_SCHEMA_VERSION } from '~/config';
import { useAppDispatch } from '~/ducks/hooks';
import { deleteLibraryProtocol } from '~/ducks/modules/userActions/userActions';
import { useProtocolLibrary } from '~/hooks/useProtocolLibrary';
import type { StoredProtocolRow } from '~/utils/assetDB';
import { getProtocolAssetCount } from '~/utils/assetUtils';
import {
  downloadLegacyProtocolAsNetcanvas,
  downloadProtocolAsNetcanvas,
} from '~/utils/downloadNetcanvas';
import {
  getBundledLegacyArchitect,
  LEGACY_ARCHITECT_MAJOR,
} from '~/utils/legacyArchitect';
import {
  countLegacyAssets,
  type LegacyStoredProtocolRow,
} from '~/utils/legacyProtocolLibrary';
import { reportError } from '~/utils/reportError';

import { legacyProtocolMessages } from '../../legacyProtocolMessages';
import type { ResolveFocus } from '../useLeaving';
import { formatTimestamp } from './formatTimestamp';
import type { ProtocolInfo } from './ProtocolInfoDialog';
import type { ProtocolRowFields } from './ProtocolRow';
import { useProtocolDownload } from './useProtocolDownload';

const messages = defineMessages({
  deleteProtocol: {
    id: 'architect.home.libraryPanel.deleteProtocol',
    defaultMessage: 'Delete protocol?',
    description:
      'Title of the dialog that asks the researcher to confirm deleting a protocol from the start screen list.',
  },
  andItsAssetsWill: {
    id: 'architect.home.libraryPanel.andItsAssetsWill',
    defaultMessage:
      '"{value1}" and its assets will be permanently removed from this device. This cannot be undone.',
    description:
      'Body of the confirmation dialog for deleting a protocol from the start screen list. value1 is the protocol name; assets are its uploaded resource files.',
  },
  deleteFailed: {
    id: 'architect.home.libraryPanel.deleteFailed',
    defaultMessage: 'Delete failed',
    description:
      'Title of the error dialog shown when deleting a protocol from the start screen list fails.',
  },
  couldNotBeDeleted: {
    id: 'architect.home.libraryPanel.couldNotBeDeleted',
    defaultMessage: '"{value1}" could not be deleted.',
    description:
      'Body of the error dialog shown when deleting a protocol fails. value1 is the protocol name.',
  },
  rowMeta: {
    id: 'architect.home.library.rowMeta',
    defaultMessage:
      'Edited {updated}, {count, plural, one {# stage} other {# stages}}',
    description:
      'Summary line under the name of a protocol on the start screen. updated is when the protocol was last edited, either relative to now (“2 hours ago”) or as a date; count is the number of its stages (interview screens).',
  },
});

// An Architect 8 document is read without validation, so its codebook is
// whatever that library holds.
const countCodebookTypes = (
  codebook: Record<string, unknown>,
  entity: 'node' | 'edge',
): number => {
  const types = codebook[entity];
  return typeof types === 'object' && types !== null
    ? Object.keys(types).length
    : 0;
};
const formatRowMeta = (
  protocol: StoredProtocolRow | LegacyStoredProtocolRow,
  intl: IntlShape,
): string =>
  intl.formatMessage(messages.rowMeta, {
    count: protocol.protocol.stages.length,
    updated: formatTimestamp(protocol.updatedAt, intl),
  });

export type ProtocolRowItem = Record<string, unknown> &
  ProtocolRowFields & {
    id: string;
    textValue: string;
    updatedAt: number;
  };

/** How the start screen opens a protocol of either library. */
export type ProtocolLibraryActions = {
  /** Open a protocol of this app's library. */
  onOpenProtocol: (id: string) => void;
  /**
   * Open a protocol of Architect 8's library: the choice dialog, unless the
   * researcher already chose to keep it in Architect 8.
   */
  onOpenLegacyProtocol: (id: string, finalFocus?: ResolveFocus) => void;
  /** Offer to upgrade a protocol of Architect 8's library. */
  onUpgradeLegacyProtocol: (id: string, finalFocus?: ResolveFocus) => void;
  /** Open a protocol of Architect 8's library in Architect 8. */
  onOpenInLegacyArchitect: (id: string) => void;
};

/**
 * The saved protocols of both libraries as rows, most recently edited first,
 * with everything that a row's menu does.
 */
export const useProtocolRows = ({
  onOpenProtocol,
  onOpenLegacyProtocol,
  onUpgradeLegacyProtocol,
  onOpenInLegacyArchitect,
}: ProtocolLibraryActions) => {
  const intl = useAppIntl();
  const dispatch = useAppDispatch();
  const { openDialog } = useDialog();
  const { protocols, legacyProtocols, isLoaded, status, readAgain } =
    useProtocolLibrary();
  const { downloadProtocol, downloadingKeys } = useProtocolDownload();
  // The dialog opens when the files of the protocol have been counted, unless
  // it has been closed since, or another protocol has been asked for: only the
  // request that is still the current one may open it.
  const [infoDialog, setInfoDialog] = useState<{
    request: symbol | null;
    info: ProtocolInfo | null;
    open: boolean;
  }>({ request: null, info: null, open: false });
  // The info dialog is rendered once for all the rows, so the row that asked
  // for it has to be remembered separately. A resolver rather than an element:
  // by the time the dialog closes the menu item that opened it is long gone,
  // and the dialog's own opener capture would have nothing usable to return to.
  const infoFocusRef = useRef<ResolveFocus | null>(null);

  const deleteProtocol = useCallback(
    async (protocol: StoredProtocolRow, resolveFocus: ResolveFocus) => {
      const confirmed = await openDialog({
        type: 'choice',
        intent: 'destructive',
        title: createElement(AppMessage, { message: messages.deleteProtocol }),
        description: createElement(AppMessage, {
          message: messages.andItsAssetsWill,
          values: {
            value1: protocol.name,
          },
        }),
        actions: {
          primary: {
            label: createElement(AppMessage, {
              message: commonMessages.delete,
            }),
            value: true,
          },
          cancel: {
            label: createElement(AppMessage, {
              message: commonMessages.cancel,
            }),
            value: false,
          },
        },
        // Both branches need this, for opposite reasons. The dialog's own
        // remembered opener is the menu item, which has already unmounted by
        // the time focus is returned; and on the confirm branch the Actions
        // trigger goes too, which is why `resolveFocus` falls through to the
        // list rather than naming one element.
        finalFocus: resolveFocus,
      });
      if (!confirmed) {
        return;
      }
      try {
        await dispatch(deleteLibraryProtocol(protocol.id)).unwrap();
      } catch (error) {
        reportError(error);
        void openDialog({
          type: 'acknowledge',
          intent: 'destructive',
          title: createElement(AppMessage, { message: messages.deleteFailed }),
          description: createElement(AppMessage, {
            message: messages.couldNotBeDeleted,
            values: {
              value1: protocol.name,
            },
          }),
          finalFocus: resolveFocus,
        });
      }
    },
    [dispatch, openDialog],
  );
  const showInfo = useCallback(
    async (
      {
        countAssets,
        ...protocol
      }: Omit<ProtocolInfo, 'assetCount'> & {
        countAssets: () => Promise<number>;
      },
      resolveFocus: ResolveFocus,
    ) => {
      infoFocusRef.current = resolveFocus;
      const request = Symbol('protocol information');
      setInfoDialog((current) => ({ ...current, request }));
      const assetCount = await countAssets();
      setInfoDialog((current) =>
        current.request === request
          ? { request: null, info: { ...protocol, assetCount }, open: true }
          : current,
      );
    },
    [],
  );

  const rows = useMemo<ProtocolRowItem[]>(() => {
    const ownItems: ProtocolRowItem[] = protocols.map((protocol) => ({
      id: protocol.id,
      textValue: protocol.name,
      name: protocol.name,
      description: protocol.protocol.description,
      meta: formatRowMeta(protocol, intl),
      updatedAt: protocol.updatedAt,
      downloading: downloadingKeys.has(protocol.id),
      onOpen: () => onOpenProtocol(protocol.id),
      onDownload: (resolveFocus) =>
        void downloadProtocol(
          {
            key: protocol.id,
            name: protocol.name,
            download: () =>
              downloadProtocolAsNetcanvas(
                protocol.protocol,
                protocol.name,
                protocol.id,
              ),
          },
          resolveFocus,
        ),
      onDelete: (resolveFocus) => void deleteProtocol(protocol, resolveFocus),
      onShowInfo: (resolveFocus) =>
        void showInfo(
          {
            name: protocol.name,
            description: protocol.protocol.description,
            stageCount: protocol.protocol.stages.length,
            nodeTypeCount: Object.keys(protocol.protocol.codebook.node ?? {})
              .length,
            edgeTypeCount: Object.keys(protocol.protocol.codebook.edge ?? {})
              .length,
            countAssets: () => getProtocolAssetCount(protocol.id),
            createdAt: protocol.createdAt,
            updatedAt: protocol.updatedAt,
          },
          resolveFocus,
        ),
    }));

    // Architect 8's protocols. This app never writes that library, so they
    // have no Delete; opening one offers the choice, and the menu holds both
    // ways out of it directly.
    const legacyArchitect = getBundledLegacyArchitect();
    const legacyItems: ProtocolRowItem[] = legacyProtocols.map((row) => {
      const key = `legacy:${row.id}`;
      const description =
        typeof row.protocol.description === 'string'
          ? row.protocol.description
          : undefined;
      return {
        id: key,
        textValue: row.name,
        name: row.name,
        description,
        meta: formatRowMeta(row, intl),
        badges: [
          intl.formatMessage(legacyProtocolMessages.schemaBadge, {
            version: row.schemaVersion,
          }),
        ],
        updatedAt: row.updatedAt,
        downloading: downloadingKeys.has(key),
        onOpen: (resolveFocus) => onOpenLegacyProtocol(row.id, resolveFocus),
        openItem: legacyArchitect
          ? {
              label: intl.formatMessage(
                legacyProtocolMessages.openInArchitect,
                {
                  version: LEGACY_ARCHITECT_MAJOR,
                },
              ),
              onSelect: () => onOpenInLegacyArchitect(row.id),
            }
          : null,
        upgradeItem: {
          label: intl.formatMessage(legacyProtocolMessages.upgradeToSchema, {
            version: APP_SCHEMA_VERSION,
          }),
          onSelect: (resolveFocus) =>
            onUpgradeLegacyProtocol(row.id, resolveFocus),
        },
        onDownload: (resolveFocus) =>
          void downloadProtocol(
            {
              key,
              name: row.name,
              download: () => downloadLegacyProtocolAsNetcanvas(row),
            },
            resolveFocus,
          ),
        onShowInfo: (resolveFocus) =>
          void showInfo(
            {
              name: row.name,
              description,
              stageCount: row.protocol.stages.length,
              nodeTypeCount: countCodebookTypes(row.protocol.codebook, 'node'),
              edgeTypeCount: countCodebookTypes(row.protocol.codebook, 'edge'),
              countAssets: () => countLegacyAssets(row.id),
              createdAt: row.createdAt,
              updatedAt: row.updatedAt,
            },
            resolveFocus,
          ),
      };
    });

    // One list, most recently edited first, whichever library a row is in.
    return [...ownItems, ...legacyItems].toSorted(
      (a, b) => b.updatedAt - a.updatedAt,
    );
  }, [
    intl,
    protocols,
    legacyProtocols,
    downloadingKeys,
    onOpenProtocol,
    onOpenLegacyProtocol,
    onOpenInLegacyArchitect,
    onUpgradeLegacyProtocol,
    downloadProtocol,
    deleteProtocol,
    showInfo,
  ]);
  return {
    rows,
    isLoaded,
    status,
    readAgain,
    infoDialog: {
      open: infoDialog.open,
      info: infoDialog.info,
      onClose: () =>
        setInfoDialog((current) => ({
          ...current,
          request: null,
          open: false,
        })),
      finalFocus: () => infoFocusRef.current?.() ?? null,
    },
  };
};
