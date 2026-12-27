import { AnimatePresence, motion } from 'motion/react';
import type { ReactNode } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import { ScrollArea } from '@codaco/fresco-ui/ScrollArea';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { documentationLinks } from '@codaco/protocol-builder/display/documentationLinks';
import ExternalLink from '@codaco/protocol-builder/display/ExternalLink';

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
      'Heading in the tab “Your protocols” of the start screen, shown in place of the list when the researcher has no saved protocols.',
  },
  protocolsAreListedHere: {
    id: 'architect.home.protocolsPanel.protocolsAreListedHere',
    defaultMessage:
      'Every protocol that you create or open is saved on this device and listed here.',
    description:
      'Sentence in the tab “Your protocols” of the start screen, under the heading “You have no saved protocols yet”.',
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
  /** The id of the element that names the list. */
  labelledBy: string;
};

/**
 * Every saved protocol, with where protocols are stored and the way to remove
 * them all.
 */
const ProtocolsPanel = ({ rows, labelledBy }: ProtocolsPanelProps) => {
  const intl = useAppIntl();
  const clearLibrary = useClearLibrary();
  const { group, rise } = useStartScreenMotion();

  return (
    <AnimatePresence mode="wait" initial={false}>
      {rows.length > 0 ? (
        <Part
          key="list"
          variants={rise()}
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
          </ScrollArea>
          <footer className="flex shrink-0 flex-col gap-1 border-t border-current/15 px-2 pt-2">
            <div className="max-tablet-portrait:flex-col max-tablet-portrait:items-start flex items-center justify-between gap-x-2">
              <Paragraph
                intent="caption"
                emphasis="muted"
                margin="none"
                className="text-balance"
              >
                {intl.formatMessage(messages.yourProtocolsAreSavedOnlyOn)}
              </Paragraph>
              <Button
                variant="text"
                size="sm"
                color="destructive"
                className="max-tablet-portrait:-ms-4 tablet-portrait:-me-4 shrink-0"
                onClick={(event) =>
                  void clearLibrary(captureFocus(event.currentTarget))
                }
              >
                {intl.formatMessage(messages.clearAllLocallySavedProtocols)}
              </Button>
            </div>
            <Paragraph intent="caption" emphasis="muted" margin="none">
              {intl.formatMessage(messages.becauseYourWorkIsStoredLocally, {
                code: renderCode,
                ExternalLink: renderSavingAndBackingUpLink,
              })}
            </Paragraph>
          </footer>
        </Part>
      ) : (
        <Part
          key="empty"
          variants={group()}
          className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-16 text-center"
        >
          <motion.div variants={rise()}>
            <Heading
              level="h3"
              // oxlint-disable-next-line jsx-a11y/heading-has-content -- Heading renders its children into this element
              render={<h2 />}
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
  );
};

export default ProtocolsPanel;
