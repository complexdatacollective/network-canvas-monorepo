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
import { cx } from '@codaco/fresco-ui/utils/cva';
import GuardedLink from '~/components/navigation/GuardedLink';
import { useGuardedRouter } from '~/components/navigation/LeaveGuard';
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
import ProtocolsSelectionBar from './ProtocolsSelectionBar';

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
  const { push } = useGuardedRouter();
  const searchRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');
  const [selection, setSelection] = useState<ReadonlySet<string>>(new Set());
  const [isCreating, setIsCreating] = useState(false);
  const [deletion, setDeletion] = useState<{
    protocols: readonly ListedProtocol[];
    open: boolean;
  } | null>(null);
  // A ref, because the dialog reads it before the page has rendered again.
  const focusAfterDeletion = useRef<HTMLElement>(null);
  const askToDelete = (
    toDelete: readonly ListedProtocol[],
    opener: HTMLElement | null,
  ) => {
    focusAfterDeletion.current = opener;
    setDeletion({ protocols: toDelete, open: true });
  };

  const openDraft = (lineageId: string) =>
    void push(protocolPath(lineageId, 'draft', { page: 'stages' }));
  const { importProtocols } = useProtocolImport({
    storageReady,
    onOpenDraft: openDraft,
  });

  const searched = search.trim().toLocaleLowerCase(intl.locale);
  const found = protocols.filter(({ name }) =>
    name.toLocaleLowerCase(intl.locale).includes(searched),
  );
  // A protocol that is not shown must not be deleted unseen.
  const selected = found.filter(({ lineageId }) => selection.has(lineageId));
  const select = (lineageId: string, isSelected: boolean) => {
    const next = new Set(selection);
    if (isSelected) next.add(lineageId);
    else next.delete(lineageId);
    setSelection(next);
  };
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
                    <Button
                      asChild
                      size="sm"
                      icon={<LayoutTemplate aria-hidden />}
                    >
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
                            isSelected={selection.has(protocol.lineageId)}
                            onSelect={(isSelected) =>
                              select(protocol.lineageId, isSelected)
                            }
                            onDelete={(opener) =>
                              askToDelete([protocol], opener)
                            }
                          />
                        ))}
                      </ul>
                    </>
                  )}
                </Surface>
                <p
                  className={cx(
                    'text-text/75 mt-5 text-sm',
                    // Space for the bar, which would cover the last protocol.
                    selected.length > 0 && 'mb-40',
                  )}
                >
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
      <ProtocolsSelectionBar
        selectedCount={selected.length}
        totalCount={found.length}
        onSelectAll={() =>
          setSelection(new Set(found.map(({ lineageId }) => lineageId)))
        }
        onDeselectAll={() => {
          setSelection(new Set());
          searchRef.current?.focus();
        }}
        onDelete={(opener) => askToDelete(selected, opener)}
      />
      {deletion && (
        <DeleteProtocolsDialog
          open={deletion.open}
          protocols={deletion.protocols}
          onClose={(wasDeleted) => {
            setDeletion({ ...deletion, open: false });
            if (!wasDeleted) return;
            // The button that opened the dialog goes with the protocols.
            focusAfterDeletion.current = searchRef.current;
            const deleted = new Set(
              deletion.protocols.map(({ lineageId }) => lineageId),
            );
            setSelection(
              new Set([...selection].filter((id) => !deleted.has(id))),
            );
            router.refresh();
          }}
          finalFocus={focusAfterDeletion}
        />
      )}
    </>
  );
}
