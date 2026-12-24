'use client';

import { Split } from 'lucide-react';
import {
  type ReactNode,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { StageBadge } from '@codaco/fresco-ui/stages/StageBadge';
import { cx } from '@codaco/fresco-ui/utils/cva';
import GuardedLink from '~/components/navigation/GuardedLink';
import type { MapItem } from '~/lib/protocol-editing/map/mapItems';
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
  unnamed: {
    id: 'fresco.StageList.unnamed',
    defaultMessage: 'Stage without a name',
    description:
      'Shown in the list of the stages of a protocol for a stage that has no name.',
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
  const listRef = useRef<HTMLOListElement>(null);
  const [more, setMore] = useState({ above: false, below: false });

  const look = useCallback(() => {
    const list = listRef.current;
    if (list === null) return;
    const { scrollTop, clientHeight, scrollHeight } = list;
    const above = scrollTop > 2;
    const below = scrollTop + clientHeight < scrollHeight - 2;
    setMore((known) =>
      known.above === above && known.below === below ? known : { above, below },
    );
  }, []);

  useLayoutEffect(() => {
    if (openStageId === null) return;
    const list = listRef.current;
    const open = list?.querySelector('[aria-current]');
    if (!list || !open) return;
    const { top, height } = open.getBoundingClientRect();
    list.scrollTop +=
      top +
      height / 2 -
      list.getBoundingClientRect().top -
      list.clientHeight / 2;
  }, [openStageId]);

  // The names can take another number of lines when the font has loaded, and
  // the list gets another height when the window does.
  useLayoutEffect(() => {
    const list = listRef.current;
    if (list === null) return undefined;
    const observer = new ResizeObserver(look);
    observer.observe(list);
    for (const position of items.keys()) {
      const item = list.children[position];
      if (item !== undefined) observer.observe(item);
    }
    return () => observer.disconnect();
  }, [look, items]);

  return (
    <ol
      ref={listRef}
      onScroll={look}
      tabIndex={0}
      aria-label={intl.formatMessage(messages.label)}
      className="border-outline focusable relative ms-5 min-h-0 scrollbar-thin overflow-y-auto border-s-2 ps-2"
      style={{
        maskImage: `linear-gradient(to bottom, ${more.above ? 'transparent' : 'black'}, black 2rem, black calc(100% - 2rem), ${more.below ? 'transparent' : 'black'})`,
      }}
    >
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
              {item.kind === 'group'
                ? item.label
                : intl.formatMessage(messages.skipLogic)}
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
                  ? 'bg-primary/10 text-primary font-bold'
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
                {item.label === ''
                  ? intl.formatMessage(messages.unnamed)
                  : item.label}
              </span>
            </GuardedLink>
          </li>
        );
      })}
    </ol>
  );
}
