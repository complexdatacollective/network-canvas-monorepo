'use client';

import { FileInput, LayoutTemplate, Plus, Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import Surface from '@codaco/fresco-ui/layout/Surface';
import PageHeader from '@codaco/fresco-ui/typography/PageHeader';
import GuardedLink from '~/components/navigation/GuardedLink';
import ProtocolDropZone from '~/components/ProtocolImport/ProtocolDropZone';
import { useProtocolImport } from '~/hooks/useProtocolImport';
import { protocolPath, TEMPLATES_PATH } from '~/lib/protocol-editing/paths';
import type { Template } from '~/lib/protocol-templates/templates';
import type { ListedProtocol } from '~/queries/protocolSummary';

import { DeleteProtocolsDialog } from './DeleteProtocolsDialog';
import FirstRun from './FirstRun';
import NewProtocolDialog from './NewProtocolDialog';
import { columnClasses } from './protocolColumns';
import ProtocolRow from './ProtocolRow';
import { protocolsPageMessages } from './protocolsPageMessages';

const messages = defineMessages({
  leadEmpty: {
    id: 'fresco.ProtocolsList.leadEmpty',
    defaultMessage:
      'You do not have any protocols yet. A protocol defines the stages of an interview.',
    description:
      'Introduction below the heading of the Protocols page when Fresco contains no protocols.',
  },
  templates: {
    id: 'fresco.ProtocolsList.templates',
    defaultMessage: 'Templates',
    description:
      'Link at the top of the Protocols page that leads to the templates from which a new protocol can be made.',
  },
  import: {
    id: 'fresco.ProtocolsList.import',
    defaultMessage: 'Import',
    description:
      'Button at the top of the Protocols page that opens the file chooser, to import a protocol file. A verb.',
  },
  newProtocol: {
    id: 'fresco.ProtocolsList.newProtocol',
    defaultMessage: 'New protocol',
    description:
      'Button at the top of the Protocols page that opens the dialog to create a protocol.',
  },
  find: {
    id: 'fresco.ProtocolsList.find',
    defaultMessage: 'Find a protocol',
    description:
      'Name and placeholder of the field that finds protocols by name on the Protocols page.',
  },
  count: {
    id: 'fresco.ProtocolsList.count',
    defaultMessage: '{count, plural, one {# protocol} other {# protocols}}',
    description:
      'Number of protocols in the list on the Protocols page, which changes while a researcher searches. count is that number.',
  },
  none: {
    id: 'fresco.ProtocolsList.none',
    defaultMessage: 'No protocols match “{search}”.',
    description:
      'Shown in place of the list of protocols when the search finds nothing. search is what the researcher typed.',
  },
  protocol: {
    id: 'fresco.ProtocolsList.protocol',
    defaultMessage: 'Protocol',
    description:
      'Heading of the column with the names of the protocols on the Protocols page.',
  },
  interviews: {
    id: 'fresco.ProtocolsList.interviews',
    defaultMessage: 'Interviews',
    description:
      'Heading of the column with the number of interviews of each protocol on the Protocols page.',
  },
  lastEdited: {
    id: 'fresco.ProtocolsList.lastEdited',
    defaultMessage: 'Last edited',
    description:
      'Heading of the column that says when each protocol was last edited on the Protocols page.',
  },
  dropHint: {
    id: 'fresco.ProtocolsList.dropHint',
    defaultMessage:
      'You can also drop a .netcanvas file anywhere on this page to import it.',
    description:
      'Hint below the list of protocols. .netcanvas is the file extension of a protocol file, which is not translated.',
  },
});

type ProtocolsListProps = Readonly<{
  protocols: readonly ListedProtocol[];
  viewerId: string;
  /** Whether participants can start an interview with a link of the protocol. */
  allowAnonymousRecruitment: boolean;
  storageReady: boolean;
  /** For a Fresco without protocols; empty otherwise. */
  templates: readonly Template[];
}>;

/** The Protocols page. */
export default function ProtocolsList({
  protocols,
  viewerId,
  allowAnonymousRecruitment,
  storageReady,
  templates,
}: ProtocolsListProps) {
  const intl = useAppIntl();
  const router = useRouter();
  const searchRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [deletion, setDeletion] = useState<{
    protocol: ListedProtocol;
    opener: HTMLElement | null;
    open: boolean;
  } | null>(null);

  const openDraft = (lineageId: string) =>
    router.push(protocolPath(lineageId, 'draft', { page: 'stages' }));
  const { importProtocols, dialogs } = useProtocolImport({
    storageReady,
    onOpenDraft: openDraft,
  });

  const searched = search.trim().toLocaleLowerCase(intl.locale);
  const found = protocols.filter(({ name }) =>
    name.toLocaleLowerCase(intl.locale).includes(searched),
  );
  const isEmpty = protocols.length === 0;

  return (
    <>
      <ProtocolDropZone
        onFilesAccepted={importProtocols}
        className="mx-auto w-full max-w-[96rem]"
      >
        {(browse) => (
          <>
            <PageHeader
              className="mb-6"
              headerText={intl.formatMessage(protocolsPageMessages.title)}
              subHeaderText={intl.formatMessage(
                isEmpty ? messages.leadEmpty : protocolsPageMessages.lead,
              )}
              data-testid="protocols-page-header"
              actions={
                isEmpty ? undefined : (
                  <>
                    <Button asChild icon={<LayoutTemplate aria-hidden />}>
                      <GuardedLink href={TEMPLATES_PATH}>
                        {intl.formatMessage(messages.templates)}
                      </GuardedLink>
                    </Button>
                    <Button icon={<FileInput aria-hidden />} onClick={browse}>
                      {intl.formatMessage(messages.import)}
                    </Button>
                    <Button
                      color="primary"
                      icon={<Plus aria-hidden />}
                      onClick={() => setIsCreating(true)}
                    >
                      {intl.formatMessage(messages.newProtocol)}
                    </Button>
                  </>
                )
              }
            />
            {isEmpty ? (
              <FirstRun
                storageReady={storageReady}
                templates={templates}
                onCreated={openDraft}
                onImport={browse}
              />
            ) : (
              <>
                <div className="mb-5 flex flex-wrap items-center gap-4">
                  <InputField
                    ref={searchRef}
                    type="search"
                    aria-label={intl.formatMessage(messages.find)}
                    placeholder={intl.formatMessage(messages.find)}
                    prefixComponent={<Search aria-hidden />}
                    value={search}
                    onChange={(value) => setSearch(value ?? '')}
                    className="w-96 max-w-full"
                  />
                  <p
                    aria-live="polite"
                    className="text-text/75 ms-auto text-sm whitespace-nowrap"
                  >
                    {intl.formatMessage(messages.count, {
                      count: found.length,
                    })}
                  </p>
                </div>
                <Surface
                  noContainer
                  maxWidth="none"
                  spacing="none"
                  shadow="sm"
                  className="@container"
                >
                  {found.length === 0 ? (
                    <p className="px-6 py-8 wrap-anywhere">
                      {intl.formatMessage(messages.none, {
                        search: search.trim(),
                      })}
                    </p>
                  ) : (
                    <>
                      <div
                        aria-hidden
                        className={`${columnClasses} border-outline text-text/75 border-b py-3 text-sm @max-[48rem]:hidden`}
                      >
                        <span>{intl.formatMessage(messages.protocol)}</span>
                        <span>{intl.formatMessage(messages.interviews)}</span>
                        <span>{intl.formatMessage(messages.lastEdited)}</span>
                      </div>
                      <ul className="divide-outline divide-y">
                        {found.map((protocol) => (
                          <ProtocolRow
                            key={protocol.lineageId}
                            protocol={protocol}
                            viewerId={viewerId}
                            hasParticipantLink={allowAnonymousRecruitment}
                            onDelete={(opener) =>
                              setDeletion({ protocol, opener, open: true })
                            }
                          />
                        ))}
                      </ul>
                    </>
                  )}
                </Surface>
                <p className="text-text/75 mt-5 text-sm">
                  {intl.formatMessage(messages.dropHint)}
                </p>
              </>
            )}
          </>
        )}
      </ProtocolDropZone>
      <NewProtocolDialog
        open={isCreating}
        onOpenChange={setIsCreating}
        onCreated={openDraft}
      />
      {deletion && (
        <DeleteProtocolsDialog
          open={deletion.open}
          protocol={deletion.protocol}
          onClose={(wasDeleted) => {
            setDeletion({
              ...deletion,
              // The button that opened the dialog goes with the protocol.
              opener: wasDeleted ? searchRef.current : deletion.opener,
              open: false,
            });
            if (wasDeleted) router.refresh();
          }}
          finalFocus={() => deletion.opener}
        />
      )}
      {dialogs}
    </>
  );
}
