import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import type { LocaleTag } from '@codaco/protocol-validation';

import {
  type ProtocolLocalization,
  type ResolvedTranslation,
  resolveTranslation,
} from './localizedText.ts';
import { problemLocaleOf } from './problemLanguage.ts';

export type EditingLanguage = Readonly<{
  /** The protocol's declared languages; undefined until its settings are read. */
  localization: ProtocolLocalization | undefined;
  /**
   * The language every localized field edits and every preview shows. One for
   * the whole editor, so a researcher translating a stage works through it in
   * one language instead of switching field by field. Starts at the protocol's
   * default language.
   */
  locale: LocaleTag | undefined;
  /**
   * The language that text is edited and shown in: `locale` once the
   * protocol's settings are read, and English until then. For a control
   * that always needs a language; `locale` says whether the settings have
   * been read.
   */
  editingLocale: LocaleTag;
  setLocale: (locale: LocaleTag) => void;
}>;

/** The language of text before the protocol's languages are read. */
const UNREAD_LOCALE: LocaleTag = 'en';

const NO_LANGUAGE: EditingLanguage = Object.freeze({
  localization: undefined,
  locale: undefined,
  editingLocale: UNREAD_LOCALE,
  setLocale: () => undefined,
});

const EditingLanguageContext = createContext<EditingLanguage>(NO_LANGUAGE);

/**
 * Leads the researcher to a problem: `refusal` is the sentence that states
 * it, and `arrive` puts focus on what has the problem. Returns whether the
 * editor switched language first.
 */
type GoToProblem = (refusal: string | undefined, arrive: () => void) => boolean;

/** Told the refusal that the editor is switching language for. */
type ProblemArrivalListener = (refusal: string) => void;

type ProblemNavigation = Readonly<{
  goToProblem: GoToProblem;
  subscribe: (listener: ProblemArrivalListener) => () => void;
}>;

const NO_PROBLEM_NAVIGATION: ProblemNavigation = Object.freeze({
  goToProblem: (_refusal: string | undefined, arrive: () => void) => {
    arrive();
    return false;
  },
  subscribe: () => () => undefined,
});

const ProblemNavigationContext = createContext<ProblemNavigation>(
  NO_PROBLEM_NAVIGATION,
);

export type ProtocolLocalizationProviderProps = Readonly<{
  localization: ProtocolLocalization | undefined;
  /** The language to edit first; the default language when unset or undeclared. */
  initialLocale?: LocaleTag;
  children?: ReactNode;
}>;

export function ProtocolLocalizationProvider({
  localization,
  initialLocale,
  children,
}: ProtocolLocalizationProviderProps) {
  const [selected, setSelected] = useState<LocaleTag | undefined>(
    initialLocale,
  );
  // A language removed from the protocol while it was selected falls back to
  // the default rather than leaving every field editing a language that is no
  // longer declared.
  const locale =
    localization === undefined
      ? undefined
      : selected !== undefined && localization.locales.includes(selected)
        ? selected
        : localization.defaultLocale;
  const setLocale = useCallback((next: LocaleTag) => setSelected(next), []);

  const value = useMemo(
    () => ({
      localization,
      locale,
      editingLocale: locale ?? UNREAD_LOCALE,
      setLocale,
    }),
    [localization, locale, setLocale],
  );

  // Where focus goes once the language that a problem is in is drawn: run
  // after the commit that draws it, once the controls of that language have
  // mounted, which is after every effect of theirs.
  const arrival = useRef<
    Readonly<{ locale: LocaleTag; arrive: () => void }> | undefined
  >(undefined);
  const listeners = useRef(new Set<ProblemArrivalListener>());
  useEffect(() => {
    const pending = arrival.current;
    if (pending === undefined || pending.locale !== locale) return;
    arrival.current = undefined;
    pending.arrive();
  });

  const goToProblem = useCallback<GoToProblem>(
    (refusal, arrive) => {
      const problemLocale =
        refusal === undefined ? undefined : problemLocaleOf(refusal);
      if (
        refusal === undefined ||
        problemLocale === undefined ||
        problemLocale === locale ||
        localization?.locales.includes(problemLocale) !== true
      ) {
        arrive();
        return false;
      }
      for (const listener of listeners.current) listener(refusal);
      arrival.current = { locale: problemLocale, arrive };
      setSelected(problemLocale);
      return true;
    },
    [localization, locale],
  );
  const subscribe = useCallback((listener: ProblemArrivalListener) => {
    listeners.current.add(listener);
    return () => {
      listeners.current.delete(listener);
    };
  }, []);
  const navigation = useMemo(
    () => ({ goToProblem, subscribe }),
    [goToProblem, subscribe],
  );

  return (
    <EditingLanguageContext.Provider value={value}>
      <ProblemNavigationContext.Provider value={navigation}>
        {children}
      </ProblemNavigationContext.Provider>
    </EditingLanguageContext.Provider>
  );
}

export function useEditingLanguage(): EditingLanguage {
  return useContext(EditingLanguageContext);
}

/**
 * Leads the researcher to a problem, wherever its sentence is read (a refused
 * save, the list of problems): when the refusal is about the wording in a
 * declared language other than the one being edited (`problemInLanguage`,
 * `problemLanguageValues`), every localized field switches to that language
 * first, and `arrive` runs once that language is drawn; otherwise `arrive`
 * runs at once. Returns whether the language changed.
 */
export function useGoToProblem(): GoToProblem {
  return useContext(ProblemNavigationContext).goToProblem;
}

/**
 * Calls `listener` with the refusal that the editor switches language for,
 * before it switches: for a control that has to take the researcher on to
 * the problem once its own content in that language is drawn, which `arrive`
 * cannot wait for.
 */
export function useProblemArrival(listener: ProblemArrivalListener): void {
  const { subscribe } = useContext(ProblemNavigationContext);
  const latest = useRef(listener);
  useEffect(() => {
    latest.current = listener;
  });
  useEffect(() => subscribe((refusal) => latest.current(refusal)), [subscribe]);
}

/** The protocol's declared languages; undefined until its settings are read. */
export function useProtocolLocalization(): ProtocolLocalization | undefined {
  return useContext(EditingLanguageContext).localization;
}

/**
 * Resolves protocol copy for a preview: the editing language's translation, or
 * the one a participant in that language would be shown instead when their
 * browser lists no other protocol language.
 */
export function useLocalizedText(): (value: unknown) => ResolvedTranslation {
  const { localization, locale } = useContext(EditingLanguageContext);
  return useCallback(
    (value: unknown) => resolveTranslation(value, localization, locale),
    [localization, locale],
  );
}
