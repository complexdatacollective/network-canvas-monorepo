'use client';

import { Collapsible } from '@base-ui/react/collapsible';
import {
  BookMarked,
  FileText,
  History,
  Image,
  Languages,
  SlidersHorizontal,
  TriangleAlert,
  Waypoints,
} from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useMemo } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@codaco/fresco-ui/Tooltip';
import { cx } from '@codaco/fresco-ui/utils/cva';
import {
  mapItems,
  stagesOf,
} from '@codaco/protocol-builder/stagesMap/mapItems';
import GuardedLink from '~/components/navigation/GuardedLink';
import { protocolPath } from '~/lib/protocol-editing/paths';

import FollowerNote from '../_together/FollowerNote';
import AllProtocolsLink from './AllProtocolsLink';
import { useProtocol } from './ProtocolContext';
import { placeOf, type Section, sections } from './sections';
import SourceSelector from './SourceSelector';
import StageList from './StageList';

const messages = defineMessages({
  sections: {
    id: 'fresco.ProtocolMenu.sections',
    defaultMessage: 'Sections',
    description:
      'Accessible name of the navigation between the pages of one protocol, such as Stages and Codebook.',
  },
  overview: {
    id: 'fresco.ProtocolMenu.overview',
    defaultMessage: 'Overview',
    description:
      'Link to the page of a protocol with its versions and the links for participants.',
  },
  stages: {
    id: 'fresco.ProtocolMenu.stages',
    defaultMessage: 'Stages',
    description: 'Link to the page of a protocol with its stages.',
  },
  codebook: {
    id: 'fresco.ProtocolMenu.codebook',
    defaultMessage: 'Codebook',
    description:
      'Link to the page of a protocol with its node types, edge types and variables.',
  },
  resources: {
    id: 'fresco.ProtocolMenu.resources',
    defaultMessage: 'Resources',
    description:
      'Link to the page of a protocol with its images, videos, sounds, rosters and API keys.',
  },
  languages: {
    id: 'fresco.ProtocolMenu.languages',
    defaultMessage: 'Languages',
    description:
      'Link to the page of a protocol with the languages of the interview and the translations.',
  },
  summary: {
    id: 'fresco.ProtocolMenu.summary',
    defaultMessage: 'Summary',
    description:
      'Link to the page that shows a whole protocol in a form that can be printed.',
  },
  details: {
    id: 'fresco.ProtocolMenu.details',
    defaultMessage: 'Details',
    description: 'Link to the page with the name and settings of a protocol.',
  },
  hasIssue: {
    id: 'fresco.ProtocolMenu.hasIssue',
    defaultMessage: 'Has an issue',
    description:
      'Accessible name of the warning sign beside a page of a protocol that has something to correct.',
  },
  stageCount: {
    id: 'fresco.ProtocolMenu.stageCount',
    defaultMessage: '{count, plural, one {# stage} other {# stages}}',
    description:
      'Said by screen readers after “Stages” in the menu of a protocol. Other people see only the number.',
  },
});

const icons = {
  overview: History,
  stages: Waypoints,
  codebook: BookMarked,
  resources: Image,
  languages: Languages,
  summary: FileText,
  details: SlidersHorizontal,
} as const satisfies Record<Section, typeof History>;

export type ProtocolMenuProps = Readonly<{
  sectionsWithIssues: ReadonlySet<Section>;
}>;

/**
 * Where a person is in one protocol: its version and its sections. Beside the
 * page only the sections scroll, and they can be reduced to icons. In the
 * drawer all of it scrolls.
 */
export default function ProtocolMenu({
  sectionsWithIssues,
  layout,
}: ProtocolMenuProps & { layout: 'sidebar' | 'icons' | 'drawer' }) {
  const intl = useAppIntl();
  const { summary, source, version, protocol } = useProtocol();
  const { section: current, stageId, isStageOpen } = placeOf(usePathname());
  const items = useMemo(
    () => (protocol === null ? null : mapItems(protocol)),
    [protocol],
  );
  const stageCount =
    items === null ? (version?.stageCount ?? 0) : stagesOf(items).length;

  const drawer = layout === 'drawer';
  const iconOnly = layout === 'icons';
  const place = (
    <>
      <SourceSelector section={current ?? 'stages'} />
      <FollowerNote />
    </>
  );

  return (
    <>
      {drawer && (
        <div className="bg-surface sticky top-0 z-10 px-2 pt-1 pb-3">
          <AllProtocolsLink onSurface className="w-full" />
        </div>
      )}
      {drawer ? (
        <div className="border-text/15 shrink-0 border-b px-2 pb-4">
          {place}
        </div>
      ) : (
        // As wide as the open menu while the menu becomes narrow around it.
        <Collapsible.Panel className="border-text/15 h-(--collapsible-panel-height) w-(--menu-expanded) shrink-0 overflow-clip border-b opacity-100 transition-[height,opacity] duration-200 data-ending-style:h-0 data-ending-style:opacity-0 data-starting-style:h-0 data-starting-style:opacity-0 motion-reduce:transition-none">
          <div className="px-4 pt-3 pb-3 [@media(max-height:800px)]:pt-2 [@media(max-height:800px)]:pb-2.5">
            <p className="font-heading mb-2.5 line-clamp-4 text-lg leading-tight font-extrabold wrap-anywhere [@media(max-height:800px)]:mb-2 [@media(max-height:800px)]:line-clamp-3 [@media(max-height:800px)]:text-base [@media(max-height:800px)]:leading-tight">
              <bdi>{summary.name}</bdi>
            </p>
            {place}
          </div>
        </Collapsible.Panel>
      )}
      <nav
        aria-label={intl.formatMessage(messages.sections)}
        className="contents"
      >
        <ul
          className={cx(
            'flex flex-col gap-0.5 py-2 [@media(max-height:800px)]:gap-0',
            !drawer && 'min-h-0 flex-1 scrollbar-thin overflow-y-auto px-2',
          )}
        >
          {sections.map((section) => {
            const Icon = icons[section];
            const isCurrent = section === current;
            const isOpened = section === 'stages' && isStageOpen;
            const showsStages = isOpened && !iconOnly;
            const name = intl.formatMessage(messages[section]);
            return (
              <li
                key={section}
                className={
                  showsStages
                    ? 'flex min-h-48 flex-col [@media(max-height:800px)]:min-h-30'
                    : 'shrink-0'
                }
              >
                <Tooltip disabled={!iconOnly}>
                  <TooltipTrigger
                    render={
                      <GuardedLink
                        href={protocolPath(summary.lineageId, source, {
                          page: section,
                        })}
                        aria-current={
                          isCurrent ? (isOpened ? 'true' : 'page') : undefined
                        }
                      />
                    }
                    className={cx(
                      'focusable font-heading relative flex shrink-0 items-center gap-3 rounded-sm px-3 py-2 font-bold focus-visible:-outline-offset-2 [@media(max-height:800px)]:py-1.5 [@media(max-height:800px)]:text-sm',
                      isCurrent && !showsStages
                        ? 'bg-primary/10 text-primary-ink'
                        : 'hover:bg-text/5',
                    )}
                  >
                    <Icon aria-hidden className="size-5 shrink-0" />
                    <span
                      className={
                        // Wide enough that a word stays whole while the menu opens.
                        iconOnly ? 'sr-only' : 'min-w-32 flex-1 wrap-anywhere'
                      }
                    >
                      {name}
                    </span>
                    {sectionsWithIssues.has(section) && (
                      <TriangleAlert
                        role="img"
                        aria-label={intl.formatMessage(messages.hasIssue)}
                        className={cx(
                          'text-warning shrink-0',
                          iconOnly
                            ? 'absolute inset-e-1 top-0.5 size-3.5'
                            : 'size-4',
                        )}
                      />
                    )}
                    {section === 'stages' && stageCount > 0 && (
                      <>
                        <span
                          aria-hidden
                          className={cx(
                            'text-text/75 text-sm font-normal tabular-nums',
                            iconOnly && 'hidden',
                          )}
                        >
                          {intl.formatNumber(stageCount)}
                        </span>
                        <span className="sr-only">
                          {intl.formatMessage(messages.stageCount, {
                            count: stageCount,
                          })}
                        </span>
                      </>
                    )}
                  </TooltipTrigger>
                  <TooltipContent side="inline-end">{name}</TooltipContent>
                </Tooltip>
                {showsStages && items !== null && (
                  <StageList items={items} openStageId={stageId} />
                )}
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
