'use client';

import { CircleAlert } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { type ComponentProps, useMemo, useState } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { reduced, springs } from '@codaco/fresco-ui/motion';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@codaco/fresco-ui/Popover';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import { EnclosingHeadingLevel } from '@codaco/fresco-ui/typography/EnclosingHeadingLevel';
import type { EditorPlace } from '@codaco/protocol-builder/host/editorHost';
import {
  EditorHostProvider,
  useEditorHost,
} from '@codaco/protocol-builder/host/EditorHostProvider';
import IssuesPanel from '@codaco/protocol-builder/issues/IssuesPanel';
import {
  useIssuesLabel,
  useProtocolIssues,
} from '@codaco/protocol-builder/issues/useProtocolIssues';
import GuardedLink from '~/components/navigation/GuardedLink';
import { protocolPath } from '~/lib/protocol-editing/paths';

import { useStageIssuesSlot } from '../_shell/PageSlots';
import { useProtocol } from '../_shell/ProtocolContext';

/** Opens a page of the protocol, after the question of an unsaved stage. */
const GuardedPlaceLink = ({
  place,
  ...props
}: { place: EditorPlace } & Omit<
  ComponentProps<typeof GuardedLink>,
  'href'
>) => {
  const { summary, source } = useProtocol();
  return (
    <GuardedLink
      href={protocolPath(summary.lineageId, source, place)}
      {...props}
    />
  );
};

/**
 * The issues of the draft and of the open stage, behind a button that counts
 * them. There is no button while there are no issues.
 */
export default function IssuesPopover({
  compact = false,
}: Readonly<{
  /** Beside the name of the protocol on a narrow screen: only the number. */
  compact?: boolean;
}>) {
  const intl = useAppIntl();
  const host = useEditorHost();
  const { source } = useProtocol();
  const isStill = usePrefersReducedMotion();
  const stage = useStageIssuesSlot();
  const { count: ofProtocol } = useProtocolIssues();
  const [isListOpen, setIsListOpen] = useState(false);
  const count = source === 'draft' ? (stage?.count ?? ofProtocol) : 0;
  const label = useIssuesLabel(count);
  const guardedHost = useMemo(
    () => ({ ...host, links: { ...host.links, Link: GuardedPlaceLink } }),
    [host],
  );
  if (isListOpen && count === 0) setIsListOpen(false);

  const open = stage?.open ?? isListOpen;
  const onOpenChange = stage?.onOpenChange ?? setIsListOpen;
  const close = () => onOpenChange(false);

  const list = (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger
        render={
          <button
            type="button"
            aria-label={compact ? label : undefined}
            className={
              compact
                ? 'focusable bg-surface text-text font-heading flex min-h-12 shrink-0 cursor-pointer items-center gap-1.5 rounded-sm px-3 text-sm font-bold shadow-md'
                : 'focusable font-heading hover:bg-text/5 mb-2 flex w-full cursor-pointer items-center gap-3 rounded-sm px-2 py-1.5 text-start text-sm font-bold focus-visible:-outline-offset-2'
            }
          >
            <CircleAlert aria-hidden className="text-warning size-5 shrink-0" />
            {compact ? intl.formatNumber(count) : label}
          </button>
        }
      />
      <PopoverContent
        aria-label={label}
        finalFocus={stage?.finalFocus}
        side={compact ? 'bottom' : 'top'}
        align={compact ? 'end' : 'start'}
        className="flex max-h-(--available-height) max-w-[min(var(--available-width),var(--container-lg))] flex-col p-0"
      >
        <EditorHostProvider host={guardedHost}>
          <EnclosingHeadingLevel level="h1">
            <IssuesPanel stage={stage?.stage} onNavigate={close} />
          </EnclosingHeadingLevel>
        </EditorHostProvider>
      </PopoverContent>
    </Popover>
  );
  if (compact) return count > 0 ? list : null;
  return (
    <AnimatePresence initial={false}>
      {count > 0 && (
        <motion.div
          key="issues"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={reduced(springs.snap, isStill)}
          className="-mb-2 shrink-0 overflow-clip"
        >
          {list}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
