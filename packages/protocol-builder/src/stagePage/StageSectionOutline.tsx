import { useSyncExternalStore } from 'react';

import Surface from '@codaco/fresco-ui/layout/Surface';

import type { StageSectionsStore } from '../stage-editor-contract.ts';
import StageSectionOutlineItem from './StageSectionOutlineItem.tsx';
import { useSkipLogicAddress } from './useSkipLogicAddress.ts';

/**
 * The stage editor's section list, rendered beside the editor.
 *
 * One control per section, so a researcher editing a long stage can see how
 * much of it is done and get to any part of it without scrolling. Where there
 * is room it sits alongside the form and stays put while the form scrolls;
 * where there is not, the same list becomes a row of chips above the form.
 * It is the same navigation either way — one implementation, one set of
 * semantics, and nothing that only works at one size.
 *
 * The page that draws it decides which column it goes in, and where in that
 * column it starts.
 */
export default function StageSectionOutline({
  sections,
  currentSection,
}: Readonly<{
  sections: StageSectionsStore;
  /** The key of the section that the open walkthrough's step is about. */
  currentSection?: string | undefined;
}>) {
  const entries = useSyncExternalStore(
    sections.subscribe,
    sections.getSnapshot,
    sections.getServerSnapshot,
  );
  useSkipLogicAddress(entries);

  if (entries.length === 0) return null;

  return (
    <nav
      aria-label="Stage sections"
      // `min-w-0`: a grid item's own minimum is its content, so without it the
      // strip of sections below the two-column breakpoint makes this column as
      // wide as the whole list — and the list's `overflow-x-auto` never has
      // anything to scroll, while the page does.
      //
      // It sticks to the bottom of the host's bar rather than to the top of
      // the page: the bar paints above this, so a list stuck at `top-0` loses
      // its first rows behind it (`hostBarsStyle`).
      //
      // Where the list STARTS is the page's: it pads the column so the first
      // row clears the title above the section cards. The padding is on the
      // column and not here, so this still comes to rest under the host's bar
      // rather than that far below it.
      className="min-w-0 @min-[60rem]:sticky @min-[60rem]:top-(--protocol-builder-covered-top,0px)"
    >
      {/*
        `contents` below the two-column breakpoint, so the row of chips above
        the form keeps the layout and background it has always had.

        `noContainer`: the wrapper Surface renders by default declares
        `@container`, and the `@min-[60rem]` breakpoints here are asked of the
        page's column, not of this 16rem card.
      */}
      <Surface
        noContainer
        spacing="xs"
        shadow="sm"
        className="@max-[60rem]:contents @min-[60rem]:max-h-[calc(var(--protocol-builder-page-height)-var(--protocol-builder-covered-top,0px))] @min-[60rem]:overflow-y-auto"
      >
        <ol className="flex list-none gap-2 overflow-x-auto p-0 @min-[60rem]:flex-col @min-[60rem]:overflow-visible">
          {entries.map((section) => (
            <li key={section.id} className="shrink-0">
              <StageSectionOutlineItem
                section={section}
                current={
                  section.sectionKey === currentSection ? 'step' : undefined
                }
              />
            </li>
          ))}
        </ol>
      </Surface>
    </nav>
  );
}
