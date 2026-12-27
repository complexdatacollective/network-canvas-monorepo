'use client';

import { useSyncExternalStore } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import type { StageSectionsStore } from '@codaco/protocol-builder/stage-editor-contract';
import StageSectionOutlineItem from '@codaco/protocol-builder/stagePage/StageSectionOutlineItem';
import { useSkipLogicAddress } from '@codaco/protocol-builder/stagePage/useSkipLogicAddress';
import { useWalkthroughState } from '@codaco/protocol-builder/walkthrough/walkthroughStore';

import { useSectionInView } from './useSectionInView';

const messages = defineMessages({
  label: {
    id: 'fresco.StageOutline.label',
    defaultMessage: 'Stage sections',
    description:
      'Accessible name of the list of the sections of the open stage. Each entry leads to that part of the form.',
  },
});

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
  useSkipLogicAddress(entries);
  const guided = useWalkthroughState((state) => state.section);
  const inView = useSectionInView(entries);
  if (entries.length === 0) return null;
  const guidedId = entries.find(({ sectionKey }) => sectionKey === guided)?.id;
  const currentId = guidedId ?? inView;
  const how = guidedId === undefined ? 'location' : 'step';
  return (
    <nav aria-label={intl.formatMessage(messages.label)} className="min-w-0">
      <ul className="border-outline flex gap-2 overflow-x-auto p-1 @min-[52rem]:flex-col @min-[52rem]:gap-0.5 @min-[52rem]:overflow-visible @min-[52rem]:border-s-2 @min-[52rem]:py-0 @min-[52rem]:ps-2">
        {entries.map((section) => (
          <li
            key={section.id}
            className="@max-[52rem]:bg-surface shrink-0 rounded-sm"
          >
            <StageSectionOutlineItem
              section={section}
              current={section.id === currentId ? how : undefined}
            />
          </li>
        ))}
      </ul>
    </nav>
  );
}
