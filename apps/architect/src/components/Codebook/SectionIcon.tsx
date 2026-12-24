import { Map as MapIcon, UserRound } from 'lucide-react';

import type { CodebookSection } from './codebookSections';
import EntityIcon from './EntityIcon';

/** What a section is drawn as in the list of sections and in its header. */
export const SectionIcon = ({
  section,
}: Readonly<{ section: CodebookSection }>) => (
  <span
    aria-hidden
    className="flex size-6 shrink-0 items-center justify-center"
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
