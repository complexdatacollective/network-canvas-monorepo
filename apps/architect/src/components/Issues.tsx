import { map } from 'es-toolkit/compat';
import { TriangleAlert } from 'lucide-react';
import type React from 'react';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import { defineMessages, formatMessageError } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import useFormStore from '@codaco/fresco-ui/form/hooks/useFormStore';
import { resolveFieldErrorTarget } from '@codaco/fresco-ui/form/utils/focusFirstError';
import {
  ToolbarIconButton,
  ToolbarPopover,
  type ToolbarPopoverProps,
} from '@codaco/fresco-ui/SegmentedToolbar';
import { focusStageSection } from '@codaco/protocol-builder/form/stageSections';
import { useGoToProblem } from '@codaco/protocol-builder/localization/ProtocolLocalization';
import type {
  ElsewhereProblem,
  StageElsewhereStore,
  StageProblemsStore,
  StageSection,
  StageSectionsStore,
} from '@codaco/protocol-builder/stage-editor-contract';

import {
  flattenIssues,
  type IssueTarget,
  resolveIssueTarget,
} from '../utils/issues';
import scrollTo from '../utils/scrollTo';
import { ProtocolIssueList, useProtocolIssueCount } from './ProtocolIssues';
const messages = defineMessages({
  issueDetail: {
    id: 'architect.presentation.issueDetail',
    defaultMessage: '<fieldLabel>{field}</fieldLabel> - {issue}',
    description:
      'Complete presentation message. Preserve authored values; the translator controls spacing and punctuation.',
  },
  elsewhereHeading: {
    id: 'architect.issues.elsewhereHeading',
    defaultMessage:
      'Problems that your changes cause in other parts of the protocol',
    description:
      'Heading of the second list in the Issues panel of the stage editor. The list names problems in other stages, the codebook or the protocol’s settings that the unsaved changes to this stage would cause. These changes cannot be saved until the problems are fixed.',
  },
  issues: {
    id: 'architect.issues.issues',
    defaultMessage: 'Issues ({issueCount, number})',
    description:
      'Accessible name and tooltip of the warning icon button in the toolbar, and heading of the list it opens. The list contains the problems that must be fixed in the open stage and the notes about the protocol as a whole. issueCount is how many items the list contains.',
  },
  protocolHeading: {
    id: 'architect.issues.protocolHeading',
    defaultMessage: 'Notes about the whole protocol',
    description:
      'Heading of the last part of the Issues panel in the stage editor. It lists notes about the protocol as a whole rather than about the open stage, such as a note that the protocol cannot be downloaded yet or that not everything is translated yet.',
  },
});

/**
 * Where the Issues panel opens, and how wide it may grow: a reading width, as
 * other popups of text have. Without it a long problem (the ones in other
 * stages name the stage first) widens the panel to the whole window.
 */
const issuesPanelProps: ToolbarPopoverProps['contentProps'] = {
  side: 'top',
  className:
    'p-0 max-w-[min(var(--available-width),var(--container-2xl))] max-h-(--available-height) flex flex-col',
  showArrow: true,
};

/** The panel's own heading, which repeats the button's name. */
const IssuesHeading = ({ label }: { label: string }) => (
  <>
    <div className="flex items-center gap-4 px-5 py-2.5">
      <TriangleAlert className="size-4 shrink-0" aria-hidden />
      <span className="text-sm font-semibold tracking-wider uppercase">
        {label}
      </span>
    </div>
    <hr className="my-0" />
  </>
);

/**
 * The Issues control's button: an icon with the count in a badge, filled with
 * the warning colour so that it stands out while there is anything to fix.
 * The label, which includes the count, is its accessible name and tooltip.
 */
const IssuesTrigger = ({
  label,
  count,
  ref,
  ...props
}: Omit<
  React.ComponentProps<typeof ToolbarIconButton>,
  'icon' | 'aria-label' | 'aria-labelledby'
> & {
  label: string;
  count: string;
}) => (
  <ToolbarIconButton
    ref={ref}
    {...props}
    aria-label={label}
    tooltipSide="top"
    variant="default"
    color="warning"
    className="relative overflow-visible"
    icon={
      <>
        <TriangleAlert aria-hidden />
        <span
          aria-hidden
          className="bg-warning-contrast text-text text-2xs absolute inset-e-0 top-0 inline-flex min-w-4 items-center justify-center rounded-full px-1 leading-4 font-bold shadow-[0_1px_3px_color-mix(in_oklab,var(--shadow-color)_35%,transparent),0_2px_6px_color-mix(in_oklab,var(--shadow-color)_18%,transparent)]"
        >
          {count}
        </span>
      </>
    }
  />
);

/**
 * The Issues control for a toolbar outside the stage editor: the notes about
 * the protocol as a whole, while any is showing.
 */
export function useProtocolIssuesToolbarControl(): React.ReactNode {
  const intl = useAppIntl();
  const issueCount = useProtocolIssueCount();
  const [open, setOpen] = useState(false);

  // The last note dismissed shuts the panel, and the control goes with it.
  if (open && issueCount === 0) setOpen(false);
  if (issueCount === 0) return null;

  const label = intl.formatMessage(messages.issues, { issueCount });
  return (
    <ToolbarPopover
      key="protocol-issues"
      open={open}
      onOpenChange={setOpen}
      contentProps={issuesPanelProps}
      trigger={
        <IssuesTrigger label={label} count={intl.formatNumber(issueCount)} />
      }
    >
      <IssuesHeading label={label} />
      <ProtocolIssueList />
    </ToolbarPopover>
  );
}

type UseIssuesToolbarControlResult = {
  control: React.ReactNode;
  openIssues: () => void;
  hasIssues: boolean;
  /**
   * Whether the list is on screen with at least one of the stage's own
   * problems in it: what a message that sends the researcher to it can rely
   * on. The notes about the whole protocol do not count.
   */
  listed: boolean;
};

/** What each errored field looks like on screen, keyed by the store's key. */
type ResolvedTargets = Record<string, IssueTarget | null>;

/**
 * Whether two resolutions would render the same rows.
 *
 * Only what a row is DRAWN from is compared — whether the field was found at
 * all, what it is called, and the id the row links to. The element itself is
 * not: a re-render that found the same field again is not a change, and the
 * click handler resolves the element afresh anyway. Without this every read
 * of the page would be a new snapshot, which `useSyncExternalStore` takes for
 * a change, and the panel would re-render forever.
 */
const sameTargets = (a: ResolvedTargets, b: ResolvedTargets): boolean => {
  const fields = Object.keys(b);
  if (Object.keys(a).length !== fields.length) return false;
  return fields.every(
    (field) =>
      Object.hasOwn(a, field) &&
      (a[field] === null) === (b[field] === null) &&
      a[field]?.label === b[field]?.label &&
      a[field]?.anchorId === b[field]?.anchorId,
  );
};

/**
 * Resolves each issue's field on the page, handing back the previous
 * resolution while it would render the same rows, so repeated reads of an
 * unchanged page are one snapshot.
 */
const createTargetsReader = () => {
  let resolved: ResolvedTargets = {};
  return (issues: readonly { field: string | undefined }[]) => {
    const next: ResolvedTargets = {};
    for (const { field } of issues) {
      if (field === undefined) continue;
      next[field] ??= resolveIssueTarget(field);
    }
    if (!sameTargets(resolved, next)) resolved = next;
    return resolved;
  };
};

const NO_SECTION_LIST: readonly StageSection[] = [];

/** For a host that lists no sections. */
const NO_SECTIONS: StageSectionsStore = {
  subscribe: () => () => undefined,
  getSnapshot: () => NO_SECTION_LIST,
  getServerSnapshot: () => NO_SECTION_LIST,
};

const NO_PROBLEMS_ELSEWHERE: readonly ElsewhereProblem[] = [];

/** For a host whose editor reports no problems outside the stage. */
const NOWHERE_ELSE: StageElsewhereStore = {
  subscribe: () => () => undefined,
  getSnapshot: () => NO_PROBLEMS_ELSEWHERE,
  getServerSnapshot: () => NO_PROBLEMS_ELSEWHERE,
};

// The page offers nothing to subscribe to; see `getTargets` for when it is read.
const subscribeToNothing = () => () => undefined;

export function useIssuesToolbarControl(
  /**
   * What the protocol refused about the stage that no section answers for.
   * Listed with the field errors because this panel is the only place in
   * Architect they can be read: they belong to no field, so no control shows
   * them, and to no section, so the list beside the form does not either.
   */
  problems: StageProblemsStore,
  /**
   * The stage's sections, for the problems that a section answers for but
   * that no field of it states beside itself: the protocol's checks of the
   * stage's text, a reference to a resource that the protocol does not have.
   * Listed with the rest, so that every refusal has a row that leads to it.
   */
  sections: StageSectionsStore = NO_SECTIONS,
  /**
   * The problems the stage's unsaved changes cause elsewhere in the protocol:
   * listed at once, in a group of their own, because a save is refused for
   * them and no part of this editor answers for them.
   */
  elsewhere: StageElsewhereStore = NOWHERE_ELSE,
): UseIssuesToolbarControlResult {
  const intl = useAppIntl();
  // The stage form's field errors are already flat and keyed by field name.
  // The panel surfaces them once a save has been ATTEMPTED, which the form
  // itself records: `errorFocusRequest` ticks once per submission the form
  // refused, whether its own field validation refused it or the host's submit
  // answered with errors. A successful save clears the errors, so the control
  // goes with them. It is also shown while the editor reports what a save
  // would be refused for before any save (a stage opened with a problem), so
  // the problem that keeps the stage from being previewed is listed.
  const fieldErrors = useFormStore((state) => state.errors.fieldErrors);
  const errorFocusRequest = useFormStore((state) => state.errorFocusRequest);
  const submitFailed = errorFocusRequest > 0;
  const stageProblems = useSyncExternalStore(
    problems.subscribe,
    problems.getSnapshot,
    problems.getServerSnapshot,
  );
  const sectionSnapshot = useSyncExternalStore(
    sections.subscribe,
    sections.getSnapshot,
    sections.getServerSnapshot,
  );
  const elsewhereSnapshot = useSyncExternalStore(
    elsewhere.subscribe,
    elsewhere.getSnapshot,
    elsewhere.getServerSnapshot,
  );
  // Decoded here, like every other row, so a row already on screen follows a
  // change of language.
  const elsewhereIssues = useMemo(
    () =>
      elsewhereSnapshot.map(({ key, placeName, problem }) => ({
        id: `elsewhere:${key}`,
        place: formatMessageError(placeName, intl) ?? placeName,
        issue: formatMessageError(problem, intl) ?? problem,
      })),
    [elsewhereSnapshot, intl],
  );
  const flatIssues = useMemo(
    () =>
      [
        ...flattenIssues(fieldErrors).map((issue) => ({
          ...issue,
          section: undefined,
        })),
        // Named by their section, and leading to it: no field states them.
        ...sectionSnapshot.flatMap((section) =>
          section.problems.map((problem, index) => ({
            id: `section:${section.id}#${index}`,
            issue: problem,
            field: undefined,
            section: { id: section.id, title: section.title },
          })),
        ),
        // No field of their own: `field` is what a row is resolved and named
        // by, and nothing on screen is what these are about.
        ...stageProblems.map((problem, index) => ({
          id: `stage#${index}`,
          issue: problem,
          field: undefined,
          section: undefined,
        })),
        // Decoded here rather than where they were raised, so a refusal
        // already on screen follows a change of language. One that was never
        // encoded is already in the reader's language and passes through.
      ].map((issue) => ({
        ...issue,
        // Kept as it was raised: it says which language a problem with
        // wording is in (see `handleClickIssue`).
        refusal: issue.issue,
        issue: formatMessageError(issue.issue, intl) ?? issue.issue,
      })),
    [fieldErrors, intl, sectionSnapshot, stageProblems],
  );
  const stageHasIssues = flatIssues.length > 0 || elsewhereIssues.length > 0;
  // What the editor reports before any save: the problems that no field
  // states, the field errors on screen, and the problems the changes cause
  // elsewhere, which are what keep a stage from being previewed or saved.
  const reported =
    stageProblems.length > 0 ||
    elsewhereIssues.length > 0 ||
    Object.keys(fieldErrors).length > 0 ||
    sectionSnapshot.some((section) => section.problems.length > 0);
  const stageListed = stageHasIssues && (submitFailed || reported);
  // The notes about the protocol as a whole are listed after the stage's own
  // problems. They never open the panel by themselves: a save or a preview is
  // not refused for them.
  const protocolIssueCount = useProtocolIssueCount();
  const hasIssues = stageListed || protocolIssueCount > 0;
  const issueCount =
    (stageListed ? flatIssues.length + elsewhereIssues.length : 0) +
    protocolIssueCount;

  const [open, setOpen] = useState(false);

  // Where the popover hands focus back on close. Base UI restores focus to the
  // trigger by default, which is right for a panel the researcher dismissed
  // and wrong for one whose entire purpose is to SEND them to a control: it
  // left them on "Issues (2)" with the invalid field somewhere below, and —
  // once the panel auto-opens on a failed save — on whatever control
  // `focusFirstError` had already chosen, whichever issue they clicked.
  // `false` leaves focus where a row put it: a section is focused as a
  // region, and handing it back as the popover's final focus would send focus
  // on to the first control inside it.
  const finalFocusRef = useRef<HTMLElement | false | null>(null);

  const openIssues = useCallback(() => {
    if (stageHasIssues) setOpen(true);
  }, [stageHasIssues]);

  const goToProblem = useGoToProblem();

  const handleClickIssue = useCallback(
    (e: React.MouseEvent<HTMLElement>, field: string, refusal: string) => {
      e.preventDefault();
      // The same way a refused save goes to its problem: one with the
      // wording in another language than the one being edited is shown in
      // that language first, and the control below is then the one that has
      // the problem.
      let arrived = false;
      const switched = goToProblem(refusal, () => {
        // The same resolution an invalid submit uses, so an issue row and a
        // failed save agree about which control owns a field's error —
        // including composite fields that name their own target and Base UI
        // switches, which no plain selector reaches.
        const control = resolveFieldErrorTarget(field);
        const destination = control ?? resolveIssueTarget(field)?.element;
        if (!destination) return;
        arrived = true;
        finalFocusRef.current = control ?? null;
        // Focus first, then scroll, as `focusFirstError` does: a control that
        // scrolls its own internals into view on focus cannot then leave the
        // page somewhere other than where this put it.
        control?.focus({ preventScroll: true });
        scrollTo(destination);
      });
      // Once the other language is drawn, focus is put where the problem
      // is, and is not handed back to the toolbar.
      if (switched) finalFocusRef.current = false;
      if (switched || arrived) setOpen(false);
    },
    [goToProblem],
  );

  /** Leads to a section whose problem no field states, as its outline entry does. */
  const handleClickSection = useCallback(
    (e: React.MouseEvent<HTMLElement>, sectionId: string, refusal: string) => {
      e.preventDefault();
      finalFocusRef.current = false;
      goToProblem(refusal, () => focusStageSection(sectionId));
      setOpen(false);
    },
    [goToProblem],
  );

  // A save that failed with issues opens the panel. Compared during render
  // rather than opened from an effect: the form records the refusal and its
  // errors in one update, so this render already has both, and the panel then
  // opens in the same commit that reports the failure instead of one frame
  // later. Only a NEW refusal opens it: a panel the researcher dismissed
  // stays dismissed while the same failed save stands, and a problem that
  // their next change brings (a field they are still adding) is counted on
  // the button without the panel taking the keyboard from them.
  const [answeredRefusal, setAnsweredRefusal] = useState(errorFocusRequest);
  if (errorFocusRequest !== answeredRefusal) {
    setAnsweredRefusal(errorFocusRequest);
    if (stageHasIssues) {
      setOpen(true);
    }
  }

  // With nothing to show there is nothing to be open, and the panel shuts:
  // problems that come back later are new, and do not reopen a panel that
  // nobody opened for them. The control below renders nothing in that state.
  if (open && !hasIssues) setOpen(false);
  const isOpen = open && hasIssues;

  // Every OPEN clears the focus target above, so a panel that is merely
  // dismissed (Escape, a click outside) still returns focus to its trigger.
  // Without this, the control chosen by the last row click would keep taking
  // focus from every later dismissal. Keyed on the panel actually being open,
  // so the researcher's own open, `openIssues` and the automatic open above
  // are all covered, and a row click's target still survives the close it
  // causes.
  useEffect(() => {
    if (isOpen) {
      finalFocusRef.current = null;
    }
  }, [isOpen]);

  /**
   * What each errored field looks like on screen: the name the researcher
   * knows it by, and an id worth linking to.
   *
   * Read from the FIELDS, which are in the page the whole time, rather than
   * from the rows. The rows used to be rewritten in place from a ref callback
   * precisely because Base UI mounts the popover's portal in a later commit
   * than the one that opens the panel; resolving against the editor instead
   * means the first render of a row already carries its label, and the row's
   * `href` can name something that exists.
   *
   * The page is the source, so it is read as an external store: on every
   * render — which includes every open, so a field inside a section the
   * researcher has since expanded is nowhere to be found the first time and
   * named properly the second — and once more by React after the commit that
   * brings a change of issues, in case that commit changed the fields too.
   * Nothing notifies of a change to the page itself; the reads at those
   * moments are what keep the rows current.
   */
  const elsewhereHeadingId = useId();
  const [readTargets] = useState(createTargetsReader);
  const getTargets = useCallback(
    () => readTargets(flatIssues),
    [readTargets, flatIssues],
  );
  const targets = useSyncExternalStore(subscribeToNothing, getTargets);

  const control = useMemo<React.ReactNode>(() => {
    if (!hasIssues) return null;
    const label = intl.formatMessage(messages.issues, { issueCount });

    return (
      <ToolbarPopover
        key="stage-issues"
        open={isOpen}
        onOpenChange={setOpen}
        contentProps={{
          ...issuesPanelProps,
          finalFocus: () => {
            const target = finalFocusRef.current;
            if (target === null || target === false) return target ?? true;
            // The panel hands focus back once it has finished closing,
            // which can be after the researcher has moved on from the
            // control that the row sent them to (to the list of a field
            // they have just put in, say): focus is then left where it is.
            const active = target.ownerDocument.activeElement;
            const stayed =
              active === null ||
              active === target ||
              active === target.ownerDocument.body;
            return stayed ? target : false;
          },
        }}
        trigger={
          <IssuesTrigger label={label} count={intl.formatNumber(issueCount)} />
        }
      >
        <IssuesHeading label={label} />
        {/*
          One count for both lists, so the rows are numbered as the
          control counts them.
        */}
        <div className="flex min-h-0 flex-col overflow-y-auto [counter-reset:issue]">
          {stageListed && flatIssues.length > 0 && (
            <ol className="m-0 list-none overflow-y-auto p-0">
              {map(flatIssues, ({ id, field, section, issue, refusal }) => {
                // Row identity (`id`) and the field it is about are separate:
                // several rows can share one field, and the target below is
                // resolved once per field.
                const target = field === undefined ? null : targets[field];
                // The frame below names a field or a section, and a refusal
                // about the stage as a whole has neither.
                const named =
                  section?.title ??
                  (field === undefined
                    ? undefined
                    : // The name on screen, and the store's own key only when
                      // the field is nowhere to be found — at which point the
                      // key is all there is to tell one row from another.
                      (target?.label ?? field));
                const detail =
                  named === undefined
                    ? issue
                    : intl.formatMessage(messages.issueDetail, {
                        field: named,
                        issue,
                        fieldLabel: (children) => <span>{children}</span>,
                      });
                return (
                  <li
                    key={id}
                    data-testid="issue"
                    className="hover:bg-surface-2 m-0 bg-transparent p-0 transition-colors duration-300 ease-in-out"
                  >
                    {/*
                    Three shapes, because a row can promise three different
                    things. A field with an id worth naming is an in-page LINK
                    to it, which is what a row has always looked like. A field
                    on screen that owns no id is a button — the row still takes
                    the researcher there, and a keyboard can still reach it,
                    which an `<a>` with no `href` cannot. A field that is not
                    in the DOM at all is neither: it used to be an `<a
                    href="#field_prompts">` pointing at an id nothing renders,
                    announced as a link and offered to "open in a new tab",
                    and it went nowhere when taken. A refusal about no field
                    at all takes that last shape too: nowhere to send anybody.
                  */}
                    {section !== undefined ? (
                      <button
                        type="button"
                        onClick={(e) =>
                          handleClickSection(e, section.id, refusal)
                        }
                        className="block w-full px-5 py-2.5 text-start before:me-2.5 before:content-[counter(issue)_'.'] before:[counter-increment:issue]"
                      >
                        {detail}
                      </button>
                    ) : field === undefined ||
                      target === null ||
                      target === undefined ? (
                      <span className="block w-full px-5 py-2.5 before:me-2.5 before:content-[counter(issue)_'.'] before:[counter-increment:issue]">
                        {detail}
                      </span>
                    ) : target.anchorId === undefined ? (
                      <button
                        type="button"
                        onClick={(e) => handleClickIssue(e, field, refusal)}
                        className="block w-full px-5 py-2.5 text-start before:me-2.5 before:content-[counter(issue)_'.'] before:[counter-increment:issue]"
                      >
                        {detail}
                      </button>
                    ) : (
                      <a
                        href={`#${target.anchorId}`}
                        onClick={(e) => handleClickIssue(e, field, refusal)}
                        className="block w-full px-5 py-2.5 no-underline before:me-2.5 before:content-[counter(issue)_'.'] before:[counter-increment:issue]"
                      >
                        {detail}
                      </a>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
          {stageListed && elsewhereIssues.length > 0 && (
            <>
              {flatIssues.length > 0 && <hr className="my-0" />}
              <div className="px-5 py-2.5">
                <span id={elsewhereHeadingId} className="text-sm font-semibold">
                  {intl.formatMessage(messages.elsewhereHeading)}
                </span>
              </div>
              {/*
                Plain rows, which lead nowhere: going to the other stage
                would leave this editor, and because the save is refused the
                change that causes the problem would be lost with it. The row
                says where the problem is; it is fixed here, by changing what
                causes it.
              */}
              <ol
                aria-labelledby={elsewhereHeadingId}
                className="m-0 list-none overflow-y-auto p-0"
              >
                {elsewhereIssues.map(({ id, place, issue }) => (
                  <li
                    key={id}
                    data-testid="issue-elsewhere"
                    className="m-0 bg-transparent p-0"
                  >
                    <span className="block w-full px-5 py-2.5 before:me-2.5 before:content-[counter(issue)_'.'] before:[counter-increment:issue]">
                      {intl.formatMessage(messages.issueDetail, {
                        field: place,
                        issue,
                        fieldLabel: (children) => <span>{children}</span>,
                      })}
                    </span>
                  </li>
                ))}
              </ol>
            </>
          )}
          {protocolIssueCount > 0 && (
            <>
              {stageListed && (
                <>
                  <hr className="my-0" />
                  <div className="px-5 py-2.5">
                    <span className="text-sm font-semibold">
                      {intl.formatMessage(messages.protocolHeading)}
                    </span>
                  </div>
                </>
              )}
              <ProtocolIssueList />
            </>
          )}
        </div>
      </ToolbarPopover>
    );
  }, [
    elsewhereHeadingId,
    elsewhereIssues,
    flatIssues,
    handleClickIssue,
    handleClickSection,
    hasIssues,
    isOpen,
    issueCount,
    protocolIssueCount,
    stageListed,
    targets,
    intl,
  ]);

  return {
    control,
    openIssues,
    hasIssues: stageHasIssues,
    listed: stageListed,
  };
}
