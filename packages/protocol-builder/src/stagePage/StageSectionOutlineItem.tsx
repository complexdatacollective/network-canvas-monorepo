import { AlertCircle, Check, Circle, Lock, MinusCircle } from 'lucide-react';
import type { ComponentProps } from 'react';

import { formatMessageError } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { cx } from '@codaco/fresco-ui/utils/cva';

import { focusStageSection } from '../form/stageSections.ts';
import type {
  StageSection,
  StageSectionStatus,
} from '../stage-editor-contract.ts';
import SectionOutlineItem from './SectionOutlineItem.tsx';

/**
 * What each state of a section is CALLED, read out after the section's own
 * name and never shown on screen (the same state is drawn as a color and an
 * icon). It is screen-reader text, so it stays English in every language. The
 * record is keyed by the state itself so it stays exhaustive: a state added to
 * `StageSectionStatus` with no words for it is a section a screen-reader user
 * is told nothing about, and this is what turns that into a typecheck failure
 * rather than a silence.
 */
const STATUS_LABELS = {
  error: 'Has a problem',
  incomplete: 'Not finished',
  complete: 'Finished',
  switchedOff: 'Switched off',
  unavailable: 'Not available yet',
} satisfies Record<StageSectionStatus, string>;

/**
 * Status is carried by an icon AND by words, never by colour alone: the five
 * states are the difference between "you still have work here" and "this is
 * done", which nobody should have to distinguish by hue.
 */
const STATUS_PRESENTATION: Record<
  StageSectionStatus,
  Readonly<{ label: string; icon: typeof Check; className: string }>
> = {
  error: {
    label: STATUS_LABELS.error,
    icon: AlertCircle,
    className: 'text-destructive-ink',
  },
  incomplete: {
    label: STATUS_LABELS.incomplete,
    icon: Circle,
    className: 'text-current/60',
  },
  complete: {
    label: STATUS_LABELS.complete,
    icon: Check,
    className: 'text-success',
  },
  switchedOff: {
    label: STATUS_LABELS.switchedOff,
    icon: MinusCircle,
    className: 'text-current/40',
  },
  unavailable: {
    label: STATUS_LABELS.unavailable,
    icon: Lock,
    className: 'text-current/40',
  },
};

/**
 * One section of the open stage in a list of them: its state, its title, and
 * what is wrong with it. It moves to the section.
 */
export default function StageSectionOutlineItem({
  section,
  current,
}: Readonly<{
  section: StageSection;
  current: ComponentProps<typeof SectionOutlineItem>['current'];
}>) {
  const intl = useAppIntl();
  const presentation = STATUS_PRESENTATION[section.status];
  const StatusIcon = presentation.icon;
  // The control's own words come first, one problem at a time. A control
  // showing a message beside itself has already said what is wrong in the
  // vocabulary of the thing being edited, and repeating the schema's version
  // of THAT underneath would be two accounts of one fault — so the editor
  // publishes only the problems no field of the section is already stating.
  // Every one of those is read out: a reference to a resource the protocol
  // does not have, a type a collaborator deleted, because for those this is
  // the only place it is written down.
  //
  // The problems are DECODED here rather than read as they were stored: the
  // editor has no reader, so each one arrives as an encoded descriptor — or as
  // a plain sentence a host or the protocol schema wrote, which the same call
  // passes through untouched.
  const statusLabel = presentation.label;
  // Joined with a space rather than through `formatList`: these are whole
  // sentences in sequence, not the members of a list, and "a, b and c" would
  // read them as one thing that is three ways wrong.
  const problems = section.problems
    .map((sentence) => formatMessageError(sentence, intl) ?? sentence)
    .join(' ');
  const spokenStatus = problems ? `${statusLabel}.` : statusLabel;
  const spokenProblems = problems ? ` ${problems}` : null;

  return (
    <SectionOutlineItem
      onClick={() => focusStageSection(section.id)}
      current={current}
    >
      <StatusIcon
        aria-hidden
        className={cx(
          'mt-0.5 size-4 shrink-0 self-start',
          presentation.className,
        )}
      />
      <span className="min-w-0 wrap-anywhere">{section.title}</span>
      {/*
        The status, and — when the problem is one only the schema can see —
        what it is. A dangling resource reference has no field showing a
        message beside it, so this list is the only place it is written down,
        and reading it must not depend on seeing the colour of an icon.
      */}
      <span className="sr-only">
        {/* The status is English screen-reader text; the problems are
            decoded sentences in the researcher's language, so they stay
            outside the English span. */}
        <span lang="en">{spokenStatus}</span>
        {spokenProblems}
      </span>
    </SectionOutlineItem>
  );
}
