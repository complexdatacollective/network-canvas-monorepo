import { Map as MapIcon, UserRound } from 'lucide-react';

import { cx } from '@codaco/fresco-ui/utils/cva';

import type { CodebookSection } from './codebookSections';
import EntityIcon from './EntityIcon';

/**
 * What a section is drawn as in the list of sections and in its header. The
 * color of a type is the researcher's choice, so `onColor` puts it on the page's
 * own surface where what is behind the icon has a color.
 */
export const SectionIcon = ({
  section,
  onColor = false,
}: Readonly<{ section: CodebookSection; onColor?: boolean }>) => (
  <span
    aria-hidden
    className={cx(
      'flex size-6 shrink-0 items-center justify-center',
      onColor &&
        section.kind === 'type' &&
        section.subject.entity !== 'ego' &&
        'bg-surface text-surface-contrast size-8 rounded-full',
    )}
  >
    {section.kind === 'layout' ? (
      <MapIcon className="size-5" />
    ) : section.subject.entity === 'ego' ? (
      <UserRound className="size-5" />
    ) : (
      // The smallest icon is drawn larger than a line of text.
      <span className="shrink-0 scale-70">
        <EntityIcon
          entity={section.subject.entity}
          color={section.color}
          shape={section.shape}
          customShapes={section.customShapes}
          size="tiny"
        />
      </span>
    )}
  </span>
);
