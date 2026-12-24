'use client';

import { CircleAlert } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { reduced, springs } from '@codaco/fresco-ui/motion';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@codaco/fresco-ui/Popover';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import GuardedLink from '~/components/navigation/GuardedLink';
import { protocolPath } from '~/lib/protocol-editing/paths';
import type { Issue } from '~/lib/protocol-editing/viewModels';

import { useProtocol } from './ProtocolContext';

const messages = defineMessages({
  count: {
    id: 'fresco.IssuesButton.count',
    defaultMessage: '{count, plural, one {# issue} other {# issues}}',
    description:
      'Button that opens the list of issues in the draft of a protocol. It exists only while there is at least one issue.',
  },
  list: {
    id: 'fresco.IssuesButton.list',
    defaultMessage: 'Issues in the draft',
    description:
      'Accessible name of the list of issues in the draft of a protocol.',
  },
});

/** Opens the list of issues. It is there only while there are issues. */
export default function IssuesButton({
  issues,
}: Readonly<{ issues: readonly Issue[] }>) {
  const intl = useAppIntl();
  const still = usePrefersReducedMotion();
  const { summary, source } = useProtocol();
  return (
    <AnimatePresence initial={false}>
      {issues.length > 0 && (
        <motion.div
          key="issues"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={reduced(springs.snap, still)}
          className="-mb-2 shrink-0 overflow-clip"
        >
          <Popover>
            <PopoverTrigger className="focusable font-heading hover:bg-text/5 mb-2 flex w-full cursor-pointer items-center gap-3 rounded-sm px-2 py-1.5 text-start text-sm font-bold focus-visible:-outline-offset-2">
              <CircleAlert
                aria-hidden
                className="text-warning size-5 shrink-0"
              />
              {intl.formatMessage(messages.count, { count: issues.length })}
            </PopoverTrigger>
            <PopoverContent
              aria-label={intl.formatMessage(messages.list)}
              align="start"
              className="max-w-sm"
            >
              <ul className="flex flex-col gap-3 text-sm">
                {issues.map(({ id, message, detail, place }) => (
                  <li key={id}>
                    {place === null ? (
                      message
                    ) : (
                      <GuardedLink
                        href={protocolPath(summary.lineageId, source, place)}
                        className="focusable text-link rounded-xs underline underline-offset-2"
                      >
                        {message}
                      </GuardedLink>
                    )}
                    {detail !== undefined && (
                      <span className="text-text/75 block">{detail}</span>
                    )}
                  </li>
                ))}
              </ul>
            </PopoverContent>
          </Popover>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
