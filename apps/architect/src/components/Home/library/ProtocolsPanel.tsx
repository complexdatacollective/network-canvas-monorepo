import { AnimatePresence, motion } from 'motion/react';
import { type ReactNode, useState } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import { Button } from '@codaco/fresco-ui/Button';
import { ScrollArea } from '@codaco/fresco-ui/ScrollArea';
import Spinner from '@codaco/fresco-ui/Spinner';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { documentationLinks } from '@codaco/protocol-builder/display/documentationLinks';
import ExternalLink from '@codaco/protocol-builder/display/ExternalLink';
import type { LibraryStatus } from '~/hooks/useProtocolLibrary';

import Part from '../Part';
import { captureFocus } from '../useLeaving';
import { useStartScreenMotion } from '../useStartScreenMotion';
import ProtocolList from './ProtocolList';
import { useClearLibrary } from './useClearLibrary';
import type { ProtocolRowItem } from './useProtocolRows';

const messages = defineMessages({
  yourProtocolsAreSavedOnlyOn: {
    id: 'architect.home.libraryPanel.yourProtocolsAreSavedOnlyOn',
    defaultMessage:
      'Your protocols are saved only on this device. They are never uploaded to a server.',
    description:
      'First paragraph under the list of the researcher’s protocols on the start screen: protocols are kept only on this device and are never uploaded.',
  },
  becauseYourWorkIsStoredLocally: {
    id: 'architect.additional.home.libraryPanel.becauseYourWorkIsStoredLocally',
    defaultMessage:
      'Because your work is stored locally, clearing Architect\'s app data, or using "Clear all locally saved protocols", will permanently remove it. Download the protocol as a <code>.netcanvas</code> file to save a copy or move it to another device. See our guide to <ExternalLink>saving and backing up your work</ExternalLink> for more.',
    description:
      'Second paragraph under the list of the researcher’s protocols on the start screen, warning that protocols saved in the browser are lost if app data is cleared or the button “Clear all locally saved protocols” is used. code wraps the file extension .netcanvas; ExternalLink wraps the link to the saving and backing up guide.',
  },
  clearAllLocallySavedProtocols: {
    id: 'architect.home.libraryPanel.clearAllLocallySavedProtocols',
    defaultMessage: 'Clear all locally saved protocols',
    description:
      'Button under the list of the researcher’s protocols on the start screen. It asks for confirmation, and then deletes every protocol saved on this device.',
  },
  noProtocolsYet: {
    id: 'architect.home.protocolsPanel.noProtocolsYet',
    defaultMessage: 'You have no saved protocols yet',
    description:
      'Heading on the page “Open a protocol” of the start screen, shown in place of the list when the researcher has no saved protocols.',
  },
  protocolsAreListedHere: {
    id: 'architect.home.protocolsPanel.protocolsAreListedHere',
    defaultMessage:
      'Every protocol that you create or open is saved on this device and listed here.',
    description:
      'Sentence on the page “Open a protocol” of the start screen, under the heading “You have no saved protocols yet”.',
  },
  protocolsAreBeingRead: {
    id: 'architect.home.protocolsPanel.protocolsAreBeingRead',
    defaultMessage: 'Your protocols are being read.',
    description:
      'Sentence on the page “Open a protocol” of the start screen, shown while Architect is still reading the protocols that are saved on this device. It is in place of the list, or below the list when some of the protocols have been read already.',
  },
  protocolsCouldNotBeRead: {
    id: 'architect.home.protocolsPanel.protocolsCouldNotBeRead',
    defaultMessage: 'Your protocols could not be read',
    description:
      'Title of the error message on the page “Open a protocol” of the start screen, shown when Architect cannot read the protocols that are saved on this device.',
  },
  architectCouldNotReadProtocols: {
    id: 'architect.home.protocolsPanel.architectCouldNotReadProtocols',
    defaultMessage:
      'Architect could not read the protocols that are saved on this device. Architect has not deleted or changed them.',
    description:
      'Error message on the page “Open a protocol” of the start screen, under the title “Your protocols could not be read”. The button “Try again” follows it.',
  },
  onlyArchitect8ProtocolsAreListed: {
    id: 'architect.home.protocolsPanel.onlyArchitect8ProtocolsAreListed',
    defaultMessage: 'The list below contains only your Architect 8 protocols.',
    description:
      'Second paragraph of the error message on the page “Open a protocol” of the start screen, after “Architect could not read the protocols that are saved on this device.” It is shown when the protocols of the earlier version, Architect 8, could be read and are listed below the message.',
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

type ProtocolsPanelProps = {
  rows: ProtocolRowItem[];
  status: LibraryStatus;
  onReadAgain: () => void;
  /** The id of the element that names the list. */
  labelledBy: string;
};

/**
 * Every saved protocol, with where protocols are stored and the way to remove
 * them all. It says that there are none only if the library has been read, and
 * that the protocols are being read for as long as some may be missing.
 */
const ProtocolsPanel = ({
  rows,
  status,
  onReadAgain,
  labelledBy,
}: ProtocolsPanelProps) => {
  const intl = useAppIntl();
  const clearLibrary = useClearLibrary();
  const { group, rise, layout, layoutTransition } = useStartScreenMotion();
  // An error after another attempt is a new one, so that it is seen to appear
  // and is announced, also when the attempt has failed at once.
  const [attempt, setAttempt] = useState(0);
  const tryAgain = () => {
    setAttempt((count) => count + 1);
    onReadAgain();
  };
  // The list moves when the error above it appears or leaves.
  const list = { variants: rise(), layout, transition: layoutTransition };

  return (
    <>
      <AnimatePresence mode="popLayout" initial={false}>
        {status === 'unreadable' && (
          <Part key={attempt} variants={rise()} className="shrink-0 pb-4">
            <Alert variant="destructive" className="my-0">
              <AlertTitle headingLevel="h3">
                {intl.formatMessage(messages.protocolsCouldNotBeRead)}
              </AlertTitle>
              <AlertDescription className="flex flex-col items-start gap-3">
                <span>
                  {intl.formatMessage(messages.architectCouldNotReadProtocols)}
                </span>
                {rows.length > 0 && (
                  <span>
                    {intl.formatMessage(
                      messages.onlyArchitect8ProtocolsAreListed,
                    )}
                  </span>
                )}
                <Button size="sm" color="destructive" onClick={tryAgain}>
                  {intl.formatMessage(commonMessages.retry)}
                </Button>
              </AlertDescription>
            </Alert>
          </Part>
        )}
      </AnimatePresence>
      <AnimatePresence mode="wait" initial={false}>
        {rows.length > 0 && (
          <Part
            key="list"
            {...list}
            className="flex min-h-0 flex-1 flex-col gap-3"
          >
            <ScrollArea
              aria-labelledby={labelledBy}
              nameWhenScrollableOnly
              // As wide as the container: a row grows past its own width for a
              // moment as it appears, and the area would cut it off.
              className="-mx-4"
              viewportClassName="px-4"
            >
              <ProtocolList rows={rows} aria-labelledby={labelledBy} />
              {/* With the list, so that the list has the room in a low window. */}
              {status === 'read' && (
                <Paragraph
                  intent="caption"
                  emphasis="muted"
                  margin="none"
                  className="px-2 pt-3"
                >
                  {intl.formatMessage(messages.becauseYourWorkIsStoredLocally, {
                    code: renderCode,
                    ExternalLink: renderSavingAndBackingUpLink,
                  })}
                </Paragraph>
              )}
            </ScrollArea>
            {/* Not while some of the protocols may be missing from the list,
                because the button clears those too. */}
            <AnimatePresence mode="wait" initial={false}>
              {status === 'reading' && (
                <Part
                  key="reading"
                  role="status"
                  variants={rise()}
                  className="flex shrink-0 items-center gap-3 border-t border-current/15 px-2 pt-3"
                >
                  <Spinner size="sm" aria-hidden />
                  <Paragraph emphasis="muted" margin="none">
                    {intl.formatMessage(messages.protocolsAreBeingRead)}
                  </Paragraph>
                </Part>
              )}
              {status === 'read' && (
                <Part key="storage" variants={rise()} className="shrink-0">
                  <footer className="flex flex-col gap-1 border-t border-current/15 px-2 pt-2">
                    <div className="max-tablet-portrait:flex-col max-tablet-portrait:items-start flex items-center justify-between gap-x-2">
                      <Paragraph
                        intent="caption"
                        emphasis="muted"
                        margin="none"
                        className="text-balance"
                      >
                        {intl.formatMessage(
                          messages.yourProtocolsAreSavedOnlyOn,
                        )}
                      </Paragraph>
                      <Button
                        variant="text"
                        size="sm"
                        color="destructive"
                        className="max-tablet-portrait:-ms-4 max-tablet-portrait:h-auto max-tablet-portrait:text-start max-tablet-portrait:whitespace-normal tablet-portrait:-me-4 shrink-0"
                        onClick={(event) =>
                          void clearLibrary(captureFocus(event.currentTarget))
                        }
                      >
                        {intl.formatMessage(
                          messages.clearAllLocallySavedProtocols,
                        )}
                      </Button>
                    </div>
                  </footer>
                </Part>
              )}
            </AnimatePresence>
          </Part>
        )}
        {rows.length === 0 && status === 'reading' && (
          <Part
            key="reading"
            role="status"
            variants={group()}
            className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-16 text-center"
          >
            <motion.div variants={rise()} aria-hidden>
              <Spinner size="sm" />
            </motion.div>
            <motion.div variants={rise()}>
              <Paragraph emphasis="muted" margin="none">
                {intl.formatMessage(messages.protocolsAreBeingRead)}
              </Paragraph>
            </motion.div>
          </Part>
        )}
        {rows.length === 0 && status === 'read' && (
          <Part
            key="empty"
            variants={group()}
            className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-16 text-center"
          >
            <motion.div variants={rise()}>
              <Heading
                level="h3"
                // oxlint-disable-next-line jsx-a11y/heading-has-content -- Heading renders its children into this element
                render={<h3 />}
                margin="none"
              >
                {intl.formatMessage(messages.noProtocolsYet)}
              </Heading>
            </motion.div>
            <motion.div variants={rise()}>
              <Paragraph
                emphasis="muted"
                margin="none"
                className="max-w-md text-balance"
              >
                {intl.formatMessage(messages.protocolsAreListedHere)}
              </Paragraph>
            </motion.div>
          </Part>
        )}
      </AnimatePresence>
    </>
  );
};

export default ProtocolsPanel;
