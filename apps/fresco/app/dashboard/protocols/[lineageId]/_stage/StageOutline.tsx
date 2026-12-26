'use client';

import { AlertCircle, Check, Circle, Lock, MinusCircle } from 'lucide-react';
import { useEffect, useSyncExternalStore } from 'react';

import { defineMessages, formatMessageError } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { cx } from '@codaco/fresco-ui/utils/cva';
import { focusStageSection } from '@codaco/protocol-builder/form/stageSections';
import type {
  StageSectionsStore,
  StageSectionStatus,
} from '@codaco/protocol-builder/stage-editor-contract';
import { useWalkthroughState } from '@codaco/protocol-builder/walkthrough/walkthroughStore';
import { SKIP_LOGIC_PART } from '~/lib/protocol-editing/paths';

import { useSectionInView } from './useSectionInView';

const messages = defineMessages({
  label: {
    id: 'fresco.StageOutline.label',
    defaultMessage: 'Stage sections',
    description:
      'Accessible name of the list of the sections of the open stage. Each entry leads to that part of the form.',
  },
  error: {
    id: 'fresco.StageOutline.error',
    defaultMessage: 'Has a problem',
    description:
      'Said by screen readers after the name of a section of the open stage that has something to correct.',
  },
  incomplete: {
    id: 'fresco.StageOutline.incomplete',
    defaultMessage: 'Not finished',
    description:
      'Said by screen readers after the name of a section of the open stage in which something is still missing.',
  },
  complete: {
    id: 'fresco.StageOutline.complete',
    defaultMessage: 'Finished',
    description:
      'Said by screen readers after the name of a section of the open stage in which nothing is missing.',
  },
  switchedOff: {
    id: 'fresco.StageOutline.switchedOff',
    defaultMessage: 'Switched off',
    description:
      'Said by screen readers after the name of an optional section of the open stage that is not used.',
  },
  unavailable: {
    id: 'fresco.StageOutline.unavailable',
    defaultMessage: 'Not available yet',
    description:
      'Said by screen readers after the name of a section of the open stage that needs an earlier choice first.',
  },
});

const presentation = {
  error: { icon: AlertCircle, className: 'text-destructive-ink' },
  incomplete: { icon: Circle, className: 'text-text/60' },
  complete: { icon: Check, className: 'text-success' },
  switchedOff: { icon: MinusCircle, className: 'text-text/60' },
  unavailable: { icon: Lock, className: 'text-text/60' },
} as const satisfies Record<
  StageSectionStatus,
  Readonly<{ icon: typeof Check; className: string }>
>;

/** Goes to the skip logic when the address asks for it. */
const useSkipLogicAddress = (sectionId: string | undefined) => {
  useEffect(() => {
    if (sectionId === undefined) return;
    if (window.location.hash === `#${SKIP_LOGIC_PART}`) {
      focusStageSection(sectionId);
    }
  }, [sectionId]);
};

/**
 * Leads to each section of the open stage, and says what is left to do in it:
 * a column beside the form, or a row above it where there is no room.
 */
export default function StageOutline({
  sections,
}: Readonly<{ sections: StageSectionsStore }>) {
  const intl = useAppIntl();
  const entries = useSyncExternalStore(
    sections.subscribe,
    sections.getSnapshot,
    sections.getServerSnapshot,
  );
  useSkipLogicAddress(
    entries.find(({ sectionKey }) => sectionKey === 'skip-logic')?.id,
  );
  const guided = useWalkthroughState((state) => state.section);
  const inView = useSectionInView(entries);
  if (entries.length === 0) return null;
  const guidedId = entries.find(({ sectionKey }) => sectionKey === guided)?.id;
  const currentId = guidedId ?? inView;
  return (
    <nav aria-label={intl.formatMessage(messages.label)} className="min-w-0">
      <ul className="border-outline flex gap-2 overflow-x-auto p-1 @min-[52rem]:flex-col @min-[52rem]:gap-0.5 @min-[52rem]:overflow-visible @min-[52rem]:border-s-2 @min-[52rem]:py-0 @min-[52rem]:ps-2">
        {entries.map(({ id, title, status, problems }) => {
          const { icon: Icon, className } = presentation[status];
          return (
            <li key={id} className="relative shrink-0">
              <button
                type="button"
                aria-current={
                  id !== currentId ? undefined : guidedId ? 'step' : 'location'
                }
                onClick={() => focusStageSection(id)}
                className="focusable hover:bg-text/5 @max-[52rem]:bg-surface aria-[current]:text-primary flex w-full cursor-pointer items-start gap-2 rounded-sm px-3 py-2 text-start text-sm leading-5 aria-[current]:font-bold @min-[52rem]:px-1.5"
              >
                <Icon
                  aria-hidden
                  className={cx('mt-0.5 size-4 shrink-0', className)}
                />
                <span className="min-w-0 @max-[52rem]:whitespace-nowrap @min-[52rem]:wrap-anywhere">
                  {title}
                </span>
                <span className="sr-only">
                  {[
                    intl.formatMessage(messages[status]),
                    ...problems.map(
                      (problem) => formatMessageError(problem, intl) ?? problem,
                    ),
                  ].join('. ')}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
