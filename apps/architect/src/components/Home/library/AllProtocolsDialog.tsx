import { type ReactNode, useId } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import Dialog from '@codaco/fresco-ui/dialogs/Dialog';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { documentationLinks } from '@codaco/protocol-builder/display/documentationLinks';
import ExternalLink from '@codaco/protocol-builder/display/ExternalLink';

import { libraryMessages } from './libraryMessages';
import ProtocolList from './ProtocolList';
import type { ResolveFocus } from './ProtocolRow';
import { useClearLibrary } from './useClearLibrary';
import type { ProtocolRowItem } from './useProtocolRows';

const messages = defineMessages({
  yourProtocolsAreSavedOnlyOn: {
    id: 'architect.home.libraryPanel.yourProtocolsAreSavedOnlyOn',
    defaultMessage:
      'Your protocols are saved only on this device. They are never uploaded to a server.',
    description:
      'First paragraph in the dialog with all of the researcher’s protocols: protocols are kept only on this device and are never uploaded.',
  },
  becauseYourWorkIsStoredLocally: {
    id: 'architect.additional.home.libraryPanel.becauseYourWorkIsStoredLocally',
    defaultMessage:
      'Because your work is stored locally, clearing Architect\'s app data, or using "Clear all locally saved protocols", will permanently remove it. Download the protocol as a <code>.netcanvas</code> file to save a copy or move it to another device. See our guide to <ExternalLink>saving and backing up your work</ExternalLink> for more.',
    description:
      'Paragraph in the dialog with all of the researcher’s protocols warning that protocols saved in the browser are lost if app data is cleared or the button “Clear all locally saved protocols” is used. code wraps the file extension .netcanvas; ExternalLink wraps the link to the saving and backing up guide.',
  },
  clearAllLocallySavedProtocols: {
    id: 'architect.home.libraryPanel.clearAllLocallySavedProtocols',
    defaultMessage: 'Clear all locally saved protocols',
    description:
      'Button in the dialog with all of the researcher’s protocols. It asks for confirmation, and then deletes every protocol saved on this device.',
  },
});

// Rich-text tag renderers live at module scope so they keep one identity across
// renders (an inline arrow returning JSX is a component defined during render).
const renderCode = (chunks: ReactNode[]) => <code>{chunks}</code>;

const renderSavingAndBackingUpLink = (chunks: ReactNode[]) => (
  <ExternalLink href={documentationLinks.savingAndBackingUp}>
    {chunks}
  </ExternalLink>
);

type AllProtocolsDialogProps = {
  open: boolean;
  onClose: () => void;
  rows: ProtocolRowItem[];
  finalFocus: ResolveFocus;
};

/**
 * Every saved protocol, with where protocols are stored and the way to remove
 * them all.
 */
const AllProtocolsDialog = ({
  open,
  onClose,
  rows,
  finalFocus,
}: AllProtocolsDialogProps) => {
  const intl = useAppIntl();
  const titleId = useId();
  const clearLibrary = useClearLibrary();

  return (
    <Dialog
      open={open}
      closeDialog={onClose}
      finalFocus={finalFocus}
      title={
        <span id={titleId}>
          {intl.formatMessage(libraryMessages.yourProtocols)}
        </span>
      }
      footer={
        <>
          <Button
            variant="text"
            color="destructive"
            onClick={() => void clearLibrary()}
          >
            {intl.formatMessage(messages.clearAllLocallySavedProtocols)}
          </Button>
          <Button onClick={onClose}>
            {intl.formatMessage(commonMessages.close)}
          </Button>
        </>
      }
    >
      <Paragraph intent="smallText">
        {intl.formatMessage(messages.yourProtocolsAreSavedOnlyOn)}
      </Paragraph>
      <Paragraph intent="smallText">
        {intl.formatMessage(messages.becauseYourWorkIsStoredLocally, {
          code: renderCode,
          ExternalLink: renderSavingAndBackingUpLink,
        })}
      </Paragraph>
      <ProtocolList
        id="all-protocols"
        rows={rows}
        aria-labelledby={titleId}
        showDescriptions
      />
    </Dialog>
  );
};

export default AllProtocolsDialog;
