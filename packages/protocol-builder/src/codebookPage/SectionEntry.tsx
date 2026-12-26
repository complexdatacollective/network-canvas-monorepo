import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Badge } from '@codaco/fresco-ui/Badge';

import {
  type CodebookSection,
  sectionRows,
  unusedRowCount,
} from './codebookSections.ts';
import { SectionIcon } from './SectionIcon.tsx';

const messages = defineMessages({
  unused: {
    id: 'protocolBuilder.codebook.sidebar.unused',
    defaultMessage: '{count, number} unused',
    description:
      'Badge on a node type, an edge type or the participant in the list of sections on the Codebook page: how many of its attributes, or how many layouts, nothing in the protocol uses. count is that number, which is at least one. Read by the researcher who designs the protocol.',
  },
});

/** What an entry in a list of the page's sections says about its section. */
const SectionEntry = ({ section }: Readonly<{ section: CodebookSection }>) => {
  const intl = useAppIntl();
  const unused = unusedRowCount(section);
  return (
    <>
      <SectionIcon section={section} />
      <span
        dir="auto"
        className="text-match-parent max-w-60 min-w-0 flex-1 truncate"
      >
        {section.name}
      </span>
      {unused > 0 && (
        <Badge tone="warning" className="shrink-0">
          {intl.formatMessage(messages.unused, { count: unused })}
        </Badge>
      )}
      <span className="shrink-0 text-current/70 tabular-nums">
        {intl.formatNumber(sectionRows(section).length)}
        <span className="sr-only" lang="en">
          {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text */}
          {section.kind === 'layouts' ? ' layouts' : ' attributes'}
        </span>
      </span>
    </>
  );
};

export default SectionEntry;
