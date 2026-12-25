import { TriangleAlert } from 'lucide-react';
import { type ReactNode, useId } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';

import type { IssueNoteProps } from './PlaceLink.tsx';
import ProtocolIssueList from './ProtocolIssueList.tsx';
import { useIssuesLabel, useProtocolIssues } from './useProtocolIssues.ts';
import type { StageIssues } from './useStageIssues.tsx';

const messages = defineMessages({
  issueDetail: {
    id: 'protocolBuilder.issues.issueDetail',
    defaultMessage: '<fieldLabel>{field}</fieldLabel> - {issue}',
    description:
      'One row of the Issues panel: the name of the field, section or other part of the protocol that has a problem, and the problem. Preserve authored values; the translator controls spacing and punctuation.',
  },
  elsewhereHeading: {
    id: 'protocolBuilder.issues.elsewhereHeading',
    defaultMessage:
      'Problems that your changes cause in other parts of the protocol',
    description:
      'Heading of the second list in the Issues panel of the stage editor. The list names problems in other stages, the codebook or the protocol’s settings that the unsaved changes to this stage would cause. These changes cannot be saved until the problems are fixed.',
  },
  protocolHeading: {
    id: 'protocolBuilder.issues.protocolHeading',
    defaultMessage: 'Notes about the whole protocol',
    description:
      'Heading of the last part of the Issues panel in the stage editor. It lists notes about the protocol as a whole rather than about the open stage, such as a note that the protocol cannot be downloaded yet or that not everything is translated yet.',
  },
});

const renderPlace = (children: ReactNode[]) => <span>{children}</span>;

const rowClass =
  "block w-full px-5 py-2.5 before:me-2.5 before:content-[counter(issue)_'.'] before:[counter-increment:issue]";

type RowProps = Readonly<{ row: StageIssues['rows'][number] }>;

/**
 * Three shapes, because a row can promise three different things. A field
 * with an id worth naming is an in-page LINK to it. A field on screen that
 * owns no id, or a section, is a button: the row still takes the researcher
 * there, and a keyboard can still reach it, which an `<a>` with no `href`
 * cannot. An issue that is about nothing on the page is neither.
 */
const RowContent = ({
  row: { place, issue, anchorId, goTo },
}: RowProps): ReactNode => {
  const intl = useAppIntl();
  const detail =
    place === undefined
      ? issue
      : intl.formatMessage(messages.issueDetail, {
          field: place,
          issue,
          fieldLabel: renderPlace,
        });
  if (goTo === undefined) return <span className={rowClass}>{detail}</span>;
  if (anchorId === undefined) {
    return (
      <button type="button" onClick={goTo} className={`${rowClass} text-start`}>
        {detail}
      </button>
    );
  }
  return (
    <a
      href={`#${anchorId}`}
      onClick={(event) => {
        event.preventDefault();
        goTo();
      }}
      className={`${rowClass} no-underline`}
    >
      {detail}
    </a>
  );
};

type IssuesPanelProps = IssueNoteProps &
  Readonly<{
    /** The open stage's issues (`useStageIssues`), listed before the notes. */
    stage?: StageIssues;
  }>;

/**
 * What the Issues popup shows: the open stage's problems, those that its
 * changes cause elsewhere, and the notes about the protocol as a whole. The
 * popup is a column with no padding, which limits the panel's height.
 */
export default function IssuesPanel({ stage, onNavigate }: IssuesPanelProps) {
  const intl = useAppIntl();
  const elsewhereHeadingId = useId();
  const { count: protocolIssueCount } = useProtocolIssues();
  const rows = stage?.rows ?? [];
  const elsewhere = stage?.elsewhere ?? [];
  const stageIssueCount = rows.length + elsewhere.length;
  const label = useIssuesLabel(stageIssueCount + protocolIssueCount);

  return (
    <>
      <div className="flex items-center gap-4 px-5 py-2.5">
        <TriangleAlert className="size-4 shrink-0" aria-hidden />
        <span className="text-sm font-semibold tracking-wider uppercase">
          {label}
        </span>
      </div>
      <hr className="my-0" />
      {/* One count for both lists, so the rows are numbered as the button
          counts them. */}
      <div className="flex min-h-0 flex-col overflow-y-auto [counter-reset:issue]">
        {rows.length > 0 && (
          <ol className="m-0 list-none overflow-y-auto p-0">
            {rows.map((row) => (
              <li
                key={row.id}
                data-testid="issue"
                className="hover:bg-surface-2 m-0 bg-transparent p-0 transition-colors duration-300 ease-in-out"
              >
                <RowContent row={row} />
              </li>
            ))}
          </ol>
        )}
        {elsewhere.length > 0 && (
          <>
            {rows.length > 0 && <hr className="my-0" />}
            <div className="px-5 py-2.5">
              <span id={elsewhereHeadingId} className="text-sm font-semibold">
                {intl.formatMessage(messages.elsewhereHeading)}
              </span>
            </div>
            <ol
              aria-labelledby={elsewhereHeadingId}
              className="m-0 list-none overflow-y-auto p-0"
            >
              {elsewhere.map((row) => (
                <li
                  key={row.id}
                  data-testid="issue-elsewhere"
                  className="m-0 bg-transparent p-0"
                >
                  <RowContent row={row} />
                </li>
              ))}
            </ol>
          </>
        )}
        {protocolIssueCount > 0 && (
          <>
            {stageIssueCount > 0 && (
              <>
                <hr className="my-0" />
                <div className="px-5 py-2.5">
                  <span className="text-sm font-semibold">
                    {intl.formatMessage(messages.protocolHeading)}
                  </span>
                </div>
              </>
            )}
            <ProtocolIssueList onNavigate={onNavigate} />
          </>
        )}
      </div>
    </>
  );
}
