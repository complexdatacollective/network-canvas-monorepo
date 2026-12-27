'use client';

import { Split } from 'lucide-react';
import { type ReactNode, useLayoutEffect, useRef } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { ScrollArea } from '@codaco/fresco-ui/ScrollArea';
import { StageBadge } from '@codaco/fresco-ui/stages/StageBadge';
import { cx } from '@codaco/fresco-ui/utils/cva';
import type { MapItem } from '@codaco/protocol-builder/stagesMap/mapItems';
import { stageName } from '@codaco/protocol-builder/stagesMap/stageName';
import GuardedLink from '~/components/navigation/GuardedLink';
import { protocolPath } from '~/lib/protocol-editing/paths';

import { useProtocol } from './ProtocolContext';

const messages = defineMessages({
  label: {
    id: 'fresco.StageList.label',
    defaultMessage: 'Stages in this protocol',
    description:
      'Accessible name of the list of all stages of a protocol, in the menu beside an open stage.',
  },
  skipLogic: {
    id: 'fresco.StageList.skipLogic',
    defaultMessage: 'Skip logic',
    description:
      'Entry in the list of the stages of a protocol, above a stage that is skipped or shown depending on the answers of the participant.',
  },
});

const entry =
  'flex w-full items-start gap-2 rounded-xs px-1.5 py-1.5 text-start text-sm leading-5';

const Mark = ({ children }: Readonly<{ children: ReactNode }>) => (
  <span className="flex h-5 w-6.5 shrink-0 items-center justify-center">
    {children}
  </span>
);

/** The stages of the protocol, around the one that is open. */
export default function StageList({
  items,
  openStageId,
}: Readonly<{
  items: readonly MapItem[];
  openStageId: string | null;
}>) {
  const intl = useAppIntl();
  const { summary, source } = useProtocol();
  const label = intl.formatMessage(messages.label);
  const viewportRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    if (openStageId === null) return;
    const viewport = viewportRef.current;
    const open = viewport?.querySelector('[aria-current]');
    if (!viewport || !open) return;
    const { top, height } = open.getBoundingClientRect();
    viewport.scrollTop +=
      top +
      height / 2 -
      viewport.getBoundingClientRect().top -
      viewport.clientHeight / 2;
  }, [openStageId]);

  return (
    <ScrollArea
      ref={viewportRef}
      nameWhenScrollableOnly
      aria-label={label}
      className="ms-5 h-auto flex-initial"
      viewportClassName="scrollbar-thin border-outline border-s-2 py-0 ps-2"
    >
      <ol aria-label={label}>
        {items.map((item) => {
          if (item.kind !== 'stage') {
            return (
              <li key={item.id} className={entry}>
                <Mark>
                  <Split
                    aria-hidden
                    className="text-accent size-4 rotate-90 rtl:-rotate-90"
                  />
                </Mark>
                {item.kind === 'decision' && item.guards !== undefined ? (
                  intl.formatMessage(messages.skipLogic)
                ) : (
                  <span dir="auto" className="text-match-parent">
                    {item.label}
                  </span>
                )}
              </li>
            );
          }
          const isOpen = item.id === openStageId;
          return (
            <li key={item.id}>
              <GuardedLink
                href={protocolPath(summary.lineageId, source, {
                  page: 'stage',
                  stageId: item.id,
                })}
                aria-current={isOpen ? 'page' : undefined}
                className={cx(
                  entry,
                  'focusable focus-visible:-outline-offset-2',
                  isOpen
                    ? 'bg-primary/10 text-primary-ink font-bold'
                    : 'hover:bg-text/5',
                )}
              >
                <Mark>
                  <StageBadge type={item.type} size={26} />
                </Mark>
                <span
                  dir="auto"
                  className="text-match-parent min-w-0 wrap-anywhere"
                >
                  {stageName(item.label, intl)}
                </span>
              </GuardedLink>
            </li>
          );
        })}
      </ol>
    </ScrollArea>
  );
}
