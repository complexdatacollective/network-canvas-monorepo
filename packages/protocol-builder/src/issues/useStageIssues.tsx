import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import { formatMessageError } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import useFormStore from '@codaco/fresco-ui/form/hooks/useFormStore';
import { resolveFieldErrorTarget } from '@codaco/fresco-ui/form/utils/focusFirstError';

import { scrollBelowBars } from '../display/scrollBelowBars.ts';
import { focusStageSection } from '../form/stageSections.ts';
import { useGoToProblem } from '../localization/ProtocolLocalization.tsx';
import type {
  ElsewhereProblem,
  StageElsewhereStore,
  StageProblemsStore,
  StageSection,
  StageSectionsStore,
} from '../stage-editor-contract.ts';
import {
  flattenIssues,
  type IssueTarget,
  resolveIssueTarget,
} from './fieldTargets.ts';
import { useProtocolIssues } from './useProtocolIssues.ts';

type StageIssueRow = Readonly<{
  id: string;
  /** The field, section or other place that the issue is in, where it has one. */
  place: string | undefined;
  issue: string;
  /** The id of the field's label, where the page has one. */
  anchorId?: string;
  /** Absent: the issue is about nothing that is on the page. */
  goTo?: () => void;
}>;

/** What the Issues panel lists of the open stage: nothing while it is empty. */
export type StageIssues = Readonly<{
  rows: readonly StageIssueRow[];
  /** What the unsaved changes cause in other parts of the protocol. */
  elsewhere: readonly StageIssueRow[];
}>;

type UseStageIssuesOptions = Readonly<{
  /**
   * What the protocol refused about the stage that no section answers for.
   * Listed with the field errors because the panel is the only place where
   * they can be read: they belong to no field, so no control shows them, and
   * to no section, so the list beside the form does not either.
   */
  problems: StageProblemsStore;
  /**
   * The stage's sections, for the problems that a section answers for but
   * that no field of it states beside itself: the protocol's checks of the
   * stage's text, a reference to a resource that the protocol does not have.
   * Listed with the rest, so that every refusal has a row that leads to it.
   */
  sections?: StageSectionsStore;
  /**
   * The problems that the stage's unsaved changes cause elsewhere in the
   * protocol: listed at once, in a group of their own, because a save is
   * refused for them and no part of this editor answers for them.
   */
  elsewhere?: StageElsewhereStore;
  /**
   * The room to leave between the host's bars and the field that a row leads
   * to: a CSS length, or a sum of lengths that can stand inside `calc()`.
   */
  clearance?: string;
}>;

type UseStageIssuesResult = Readonly<{
  /** What to give the Issues panel. */
  stage: StageIssues;
  /** The stage's issues and the notes about the whole protocol. */
  count: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Opens the panel, while the stage has an issue. */
  openIssues: () => void;
  /**
   * Whether the list is on screen with at least one of the stage's own
   * problems in it: what a message that sends the researcher to it can rely
   * on. The notes about the whole protocol do not count.
   */
  listed: boolean;
  /**
   * The `finalFocus` of the popup that shows the panel: a row sends the
   * researcher to its field, and the popup must not take focus back.
   */
  finalFocus: () => HTMLElement | boolean;
}>;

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

const NOTHING_LISTED: StageIssues = { rows: [], elsewhere: [] };

// The page offers nothing to subscribe to; see `getTargets` for when it is read.
const subscribeToNothing = () => () => undefined;

/**
 * The open stage's part of the Issues panel, and whether the panel is open.
 * Used inside the stage's form, which the popup that shows the panel need not
 * be in.
 */
export function useStageIssues({
  problems,
  sections = NO_SECTIONS,
  elsewhere = NOWHERE_ELSE,
  clearance = '1rem',
}: UseStageIssuesOptions): UseStageIssuesResult {
  const intl = useAppIntl();
  // The stage form's field errors are already flat and keyed by field name.
  // The panel surfaces them once a save has been ATTEMPTED, which the form
  // itself records: `errorFocusRequest` ticks once per submission the form
  // refused, whether its own field validation refused it or the host's submit
  // answered with errors. A successful save clears the errors, so the list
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
  // change of language. These rows lead nowhere: going to the other stage
  // would leave this editor, and because the save is refused the change that
  // causes the problem would be lost with it. The row says where the problem
  // is; it is fixed here, by changing what causes it.
  const elsewhereRows = useMemo(
    () =>
      elsewhereSnapshot.map(({ key, placeName, problem }): StageIssueRow => ({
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
        // wording is in (see `goToField`).
        refusal: issue.issue,
        issue: formatMessageError(issue.issue, intl) ?? issue.issue,
      })),
    [fieldErrors, intl, sectionSnapshot, stageProblems],
  );
  const stageHasIssues = flatIssues.length > 0 || elsewhereRows.length > 0;
  // What the editor reports before any save: the problems that no field
  // states, the field errors on screen, and the problems the changes cause
  // elsewhere, which are what keep a stage from being previewed or saved.
  const reported =
    stageProblems.length > 0 ||
    elsewhereRows.length > 0 ||
    Object.keys(fieldErrors).length > 0 ||
    sectionSnapshot.some((section) => section.problems.length > 0);
  const listed = stageHasIssues && (submitFailed || reported);
  // The notes about the protocol as a whole are listed after the stage's own
  // problems. They never open the panel by themselves: a save or a preview is
  // not refused for them.
  const { count: protocolIssueCount } = useProtocolIssues();
  const count =
    (listed ? flatIssues.length + elsewhereRows.length : 0) +
    protocolIssueCount;

  const [open, setOpen] = useState(false);

  // Where the popup hands focus back on close. Base UI restores focus to the
  // trigger by default, which is right for a panel the researcher dismissed
  // and wrong for one whose entire purpose is to SEND them to a control.
  // `false` leaves focus where a row put it: a section is focused as a
  // region, and handing it back as the popup's final focus would send focus
  // on to the first control inside it.
  const finalFocusRef = useRef<HTMLElement | false | null>(null);

  const openIssues = useCallback(() => {
    if (stageHasIssues) setOpen(true);
  }, [stageHasIssues]);

  const goToProblem = useGoToProblem();

  const goToField = useCallback(
    (field: string, refusal: string) => {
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
        scrollBelowBars(destination, clearance);
      });
      // Once the other language is drawn, focus is put where the problem
      // is, and is not handed back to the button.
      if (switched) finalFocusRef.current = false;
      if (switched || arrived) setOpen(false);
    },
    [clearance, goToProblem],
  );

  /** Leads to a section whose problem no field states, as its outline entry does. */
  const goToSection = useCallback(
    (sectionId: string, refusal: string) => {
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
  // nobody opened for them.
  if (open && count === 0) setOpen(false);
  const isOpen = open && count > 0;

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

  const finalFocus = useCallback(() => {
    const target = finalFocusRef.current;
    if (target === null || target === false) return target ?? true;
    // The popup hands focus back once it has finished closing, which can be
    // after the researcher has moved on from the control that the row sent
    // them to (to the list of a field they have just put in, say): focus is
    // then left where it is.
    const active = target.ownerDocument.activeElement;
    const stayed =
      active === null ||
      active === target ||
      active === target.ownerDocument.body;
    return stayed ? target : false;
  }, []);

  /**
   * What each errored field looks like on screen: the name the researcher
   * knows it by, and an id worth linking to.
   *
   * The page is the source, so it is read as an external store: on every
   * render — which includes every open, so a field inside a section the
   * researcher has since expanded is nowhere to be found the first time and
   * named properly the second — and once more by React after the commit that
   * brings a change of issues, in case that commit changed the fields too.
   * Nothing notifies of a change to the page itself; the reads at those
   * moments are what keep the rows current.
   */
  const [readTargets] = useState(createTargetsReader);
  const getTargets = useCallback(
    () => readTargets(flatIssues),
    [readTargets, flatIssues],
  );
  const targets = useSyncExternalStore(
    subscribeToNothing,
    getTargets,
    getTargets,
  );

  const stage = useMemo((): StageIssues => {
    if (!listed) return NOTHING_LISTED;
    return {
      rows: flatIssues.map(({ id, field, section, issue, refusal }) => {
        if (section !== undefined) {
          return {
            id,
            place: section.title,
            issue,
            goTo: () => goToSection(section.id, refusal),
          };
        }
        if (field === undefined) return { id, place: undefined, issue };
        const target = targets[field];
        // The store's own key only when the field is nowhere to be found — at
        // which point the key is all there is to tell one row from another.
        if (!target) return { id, place: field, issue };
        return {
          id,
          place: target.label ?? field,
          issue,
          anchorId: target.anchorId,
          goTo: () => goToField(field, refusal),
        };
      }),
      elsewhere: elsewhereRows,
    };
  }, [elsewhereRows, flatIssues, goToField, goToSection, listed, targets]);

  return {
    stage,
    count,
    open: isOpen,
    onOpenChange: setOpen,
    openIssues,
    listed,
    finalFocus,
  };
}
