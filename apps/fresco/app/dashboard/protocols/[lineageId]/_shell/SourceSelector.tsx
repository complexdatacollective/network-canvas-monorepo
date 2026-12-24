'use client';

import { ChevronDown, Lock } from 'lucide-react';
import { type ReactNode, useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@codaco/fresco-ui/DropdownMenu';
import { cx } from '@codaco/fresco-ui/utils/cva';
import { readDraftSummary } from '~/actions/draftSummary';
import StatusBadge from '~/app/dashboard/protocols/_components/status/StatusBadge';
import { useGuardedRouter } from '~/components/navigation/LeaveGuard';
import { parseSource, protocolPath } from '~/lib/protocol-editing/paths';
import type {
  DraftSummary,
  VersionSummary,
} from '~/lib/protocol-editing/viewModels';

import { useProtocol } from './ProtocolContext';
import type { Section } from './sections';
import { sourceMessages, useSourceName } from './useSourceName';

const messages = defineMessages({
  readOnly: {
    id: 'fresco.SourceSelector.readOnly',
    defaultMessage: 'Read only',
    description:
      'Shown beside the number of a published version of a protocol, which nobody can change.',
  },
  unpublished: {
    id: 'fresco.SourceSelector.unpublished',
    defaultMessage: 'Not published yet',
    description:
      'Shown below the draft of a protocol that has no published version.',
  },
  changes: {
    id: 'fresco.SourceSelector.changes',
    defaultMessage:
      '{count, plural, =0 {No changes since version {version, number}} one {# change since version {version, number}} other {# changes since version {version, number}}}',
    description:
      'Shown below the draft of a protocol. version is the number of the published version that the draft is based on.',
  },
  interviews: {
    id: 'fresco.SourceSelector.interviews',
    defaultMessage:
      '{count, plural, =0 {No interviews} one {# interview} other {# interviews}}',
    description:
      'Shown below a published version of a protocol whose date of publication is not known: the number of interviews that use it.',
  },
  published: {
    id: 'fresco.SourceSelector.published',
    defaultMessage:
      '{count, plural, =0 {{date}, no interviews} one {{date}, # interview} other {{date}, # interviews}}',
    description:
      'Shown below a published version of a protocol: the date on which it was published, and the number of interviews that use it.',
  },
  all: {
    id: 'fresco.SourceSelector.all',
    defaultMessage: 'All versions and links',
    description:
      'Item at the end of the menu that opens the draft or a version of a protocol. It leads to the overview, which has all versions and the links for participants.',
  },
});

const Choice = ({
  name,
  badge,
  detail,
}: Readonly<{ name: string; badge: ReactNode; detail: string }>) => (
  <span className="flex min-w-0 flex-col gap-0.5">
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-bold">
      {name} {badge}
    </span>
    <span className="text-sm">{detail}</span>
  </span>
);

const useDetails = () => {
  const intl = useAppIntl();
  return {
    ofDraft: ({ basedOnVersion, changedSincePublish }: DraftSummary) =>
      basedOnVersion === null
        ? intl.formatMessage(messages.unpublished)
        : intl.formatMessage(messages.changes, {
            count: changedSincePublish,
            version: basedOnVersion,
          }),
    ofVersion: ({ publishedAt, interviews }: VersionSummary) =>
      publishedAt === null
        ? intl.formatMessage(messages.interviews, { count: interviews.total })
        : intl.formatMessage(messages.published, {
            count: interviews.total,
            date: intl.formatDate(publishedAt, { dateStyle: 'long' }),
          }),
  };
};

/**
 * The draft of the page, and a way to read it again. The page has the draft as
 * it was when it opened, and does not follow the edits.
 */
const useLatestDraft = () => {
  const { client, summary } = useProtocol();
  const { lineageId, draft } = summary;
  const [read, setRead] = useState({ from: draft, latest: draft });

  const update = async () => {
    try {
      await client.saves.settled();
      const latest = await readDraftSummary(lineageId);
      if (latest) setRead({ from: draft, latest });
    } catch {
      // Without an answer, the draft that is shown stays.
    }
  };

  return { draft: read.from === draft ? read.latest : draft, update };
};

/** Says whether the draft or a version is shown, and opens another one. */
export default function SourceSelector({
  section,
}: Readonly<{
  /** The section that stays open when another source is chosen. */
  section: Section;
}>) {
  const intl = useAppIntl();
  const [open, setOpen] = useState(false);
  const { push } = useGuardedRouter();
  const { summary, source } = useProtocol();
  const { lineageId, versions } = summary;
  const { draft, update } = useLatestDraft();
  const nameOf = useSourceName();
  const details = useDetails();

  return (
    <DropdownMenu
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next && draft !== null) void update();
      }}
    >
      <DropdownMenuTrigger
        className={cx(
          'focusable flex w-full cursor-pointer items-center gap-2 rounded-sm border-2 px-3 py-2 text-start text-sm font-bold [@media(max-height:800px)]:py-1.5',
          source === 'draft'
            ? 'border-warning border-dashed'
            : 'border-outline',
          open && 'bg-primary/10 text-primary',
        )}
      >
        <span className="min-w-0 flex-1">{nameOf(source)}</span>
        {source !== 'draft' && (
          <span className="text-text/75 flex items-center gap-1.5 font-normal whitespace-nowrap">
            <Lock aria-hidden className="size-4 shrink-0" />
            {intl.formatMessage(messages.readOnly)}
          </span>
        )}
        <ChevronDown
          aria-hidden
          className={cx('size-4 shrink-0', open && 'rotate-180')}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        showArrow={false}
        keepMounted={false}
        className="w-80 max-w-[calc(100vw-2rem)]"
      >
        <DropdownMenuRadioGroup
          value={source}
          onValueChange={(value: string) => {
            const next = parseSource(value);
            if (next === null || next === source) return;
            setOpen(false);
            void push(protocolPath(lineageId, next, { page: section }));
          }}
        >
          {draft !== null && (
            <DropdownMenuRadioItem value="draft">
              <Choice
                name={nameOf('draft')}
                badge={<StatusBadge status="draft" />}
                detail={details.ofDraft(draft)}
              />
            </DropdownMenuRadioItem>
          )}
          {versions.map((version) => (
            <DropdownMenuRadioItem
              key={version.rowId}
              value={`v${version.versionNumber}`}
            >
              <Choice
                name={intl.formatMessage(sourceMessages.version, {
                  version: version.versionNumber,
                })}
                badge={version.isLive && <StatusBadge status="live" />}
                detail={details.ofVersion(version)}
              />
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() =>
            void push(protocolPath(lineageId, source, { page: 'overview' }))
          }
        >
          {intl.formatMessage(messages.all)}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
