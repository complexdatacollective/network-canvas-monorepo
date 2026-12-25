'use client';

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
import { type ReactNode, useMemo } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { cx } from '@codaco/fresco-ui/utils/cva';
import GuardedLink from '~/components/navigation/GuardedLink';
import { mapItems, stagesOf } from '~/lib/protocol-editing/map/mapItems';
import { protocolPath } from '~/lib/protocol-editing/paths';

import FollowerNote from '../_together/FollowerNote';
import AllProtocolsLink from './AllProtocolsLink';
import { useProtocol } from './ProtocolContext';
import SaveStatus from './SaveStatus';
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
  issues: ReactNode;
  preview: ReactNode;
  /** Not shown while a stage is open for editing: Finished Editing is. */
  primaryAction: ReactNode;
}>;

/**
 * Everything that belongs to one protocol: its version, its sections and its
 * actions. Beside the page only the sections scroll, so that the actions are
 * always in view. In the drawer all of it scrolls, under the actions.
 */
export default function ProtocolMenu({
  sectionsWithIssues,
  issues,
  preview,
  primaryAction,
  drawer = false,
}: ProtocolMenuProps & { drawer?: boolean }) {
  const intl = useAppIntl();
  const { summary, source, version, protocol, readOnly } = useProtocol();
  const { section: current, stageId, isStageOpen } = placeOf(usePathname());
  const items = useMemo(
    () => (protocol === null ? null : mapItems(protocol)),
    [protocol],
  );
  const stageCount =
    items === null ? (version?.stageCount ?? 0) : stagesOf(items).length;
  const isEditingStage = isStageOpen && !readOnly;

  return (
    <>
      {drawer && (
        <div className="bg-surface sticky top-0 z-10 px-2 pt-1 pb-3">
          <AllProtocolsLink onSurface className="w-full" />
        </div>
      )}
      <div
        className={cx(
          'border-outline shrink-0 border-b',
          drawer
            ? 'px-2 pb-4'
            : 'px-4 pt-3 pb-3 [@media(max-height:800px)]:pt-2 [@media(max-height:800px)]:pb-2.5',
        )}
      >
        {!drawer && (
          <p className="font-heading mb-2.5 line-clamp-4 text-lg leading-tight font-extrabold wrap-anywhere [@media(max-height:800px)]:mb-2 [@media(max-height:800px)]:line-clamp-3 [@media(max-height:800px)]:text-base [@media(max-height:800px)]:leading-tight">
            <bdi>{summary.name}</bdi>
          </p>
        )}
        <SourceSelector section={current ?? 'stages'} />
        <FollowerNote />
        <div className="mt-2 empty:hidden [@media(max-height:800px)]:mt-1.5">
          <SaveStatus isStageOpen={isStageOpen} />
        </div>
      </div>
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
            return (
              <li
                key={section}
                className={
                  isOpened
                    ? 'flex min-h-48 flex-col [@media(max-height:800px)]:min-h-30'
                    : 'shrink-0'
                }
              >
                <GuardedLink
                  href={protocolPath(summary.lineageId, source, {
                    page: section,
                  })}
                  aria-current={
                    isCurrent ? (isOpened ? 'true' : 'page') : undefined
                  }
                  className={cx(
                    'focusable font-heading flex shrink-0 items-center gap-3 rounded-sm px-3 py-2 font-bold focus-visible:-outline-offset-2 [@media(max-height:800px)]:py-1.5 [@media(max-height:800px)]:text-sm',
                    isCurrent && !isOpened
                      ? 'bg-primary/10 text-primary'
                      : 'hover:bg-text/5',
                  )}
                >
                  <Icon aria-hidden className="size-5 shrink-0" />
                  <span className="min-w-0 flex-1 wrap-anywhere">
                    {intl.formatMessage(messages[section])}
                  </span>
                  {sectionsWithIssues.has(section) && (
                    <TriangleAlert
                      role="img"
                      aria-label={intl.formatMessage(messages.hasIssue)}
                      className="text-warning size-4 shrink-0"
                    />
                  )}
                  {section === 'stages' && stageCount > 0 && (
                    <>
                      <span
                        aria-hidden
                        className="text-text/75 text-sm font-normal tabular-nums"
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
                </GuardedLink>
                {isOpened && items !== null && (
                  <StageList items={items} openStageId={stageId} />
                )}
              </li>
            );
          })}
        </ul>
      </nav>
      <div
        className={cx(
          'border-outline bg-surface flex shrink-0 flex-col gap-2 border-t px-3 pt-2',
          drawer ? 'sticky -bottom-4 -mx-2 mt-auto -mb-4 pb-4' : 'pb-3',
        )}
      >
        {issues}
        {preview}
        {!isEditingStage && (
          <div className="flex flex-wrap gap-2">{primaryAction}</div>
        )}
      </div>
    </>
  );
}
