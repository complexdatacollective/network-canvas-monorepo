/**
 * How far a section just put in has got: what its cases depend on is still to
 * be chosen, or it has been chosen and the settings have not yet been left.
 */
export type NewSectionPhase = 'choosing' | 'settings';

/** Which controls of a new section were last given the keyboard. */
export type NewSectionControls = 'choice' | 'settings';

type NewSection = Readonly<{
  phase: NewSectionPhase;
  keyboardIn: NewSectionControls | null;
}>;

type Entry = Readonly<{
  /** The objects that the section is known by: every `meta` it has had. */
  metas: readonly unknown[];
  section: NewSection;
}>;

/** An element of the document, as far as is needed to find a section in it. */
type DocumentElement = Readonly<{
  attrs?: Readonly<Record<string, unknown>> | undefined;
  content?: readonly DocumentElement[] | undefined;
}>;

/**
 * The conditional sections of one editor that have just been put in and have
 * not been left yet. It is kept outside their views, because the editor draws
 * a section that is moved again, with a new view, which must go on as the one
 * before it did.
 *
 * A section is known by its `meta`: the same object for as long as nothing
 * changes what its cases depend on, wherever it is moved to, also by Undo.
 * A change is noted (`replace`), and the section is then known by both, as
 * Undo can bring the first one back. The view of a section does not decide
 * which section it is, as the editor can draw another section with it.
 */
export type NewConditionalSections = Readonly<{
  /** Notes that the section with `meta` is being put in. */
  begin: (meta: unknown) => void;
  /** How far the section with `meta` has got; undefined unless it is new. */
  of: (meta: unknown) => NewSection | undefined;
  /** Notes how far the section with `meta` has got, if it is new. */
  record: (meta: unknown, changes: Partial<NewSection>) => void;
  /** Notes that the section with `meta` is being given `next` in its place. */
  replace: (meta: unknown, next: unknown) => void;
  /** Notes that the section with `meta` is not new any more. */
  end: (meta: unknown) => void;
  /**
   * Notes that sections that are not in `document` are not new any more, so
   * that one that was deleted is an ordinary section if Undo brings it back.
   */
  keepOnlyIn: (document: DocumentElement) => void;
  /** Hears of every change, and gives back what stops it. */
  subscribe: (listener: () => void) => () => void;
}>;

const contains = (element: DocumentElement, meta: unknown): boolean =>
  element.attrs?.meta === meta ||
  (element.content?.some((child) => contains(child, meta)) ?? false);

export const createNewConditionalSections = (): NewConditionalSections => {
  let entries: readonly Entry[] = [];
  const listeners = new Set<() => void>();
  const change = (next: readonly Entry[]) => {
    entries = next;
    for (const listener of listeners) listener();
  };
  const entryOf = (meta: unknown) =>
    entries.find(({ metas }) => metas.includes(meta));
  const update = (meta: unknown, updated: (entry: Entry) => Entry) => {
    const entry = entryOf(meta);
    if (entry === undefined) return;
    change(entries.map((each) => (each === entry ? updated(each) : each)));
  };
  return {
    begin: (meta) => {
      change([
        ...entries,
        { metas: [meta], section: { phase: 'choosing', keyboardIn: null } },
      ]);
    },
    of: (meta) => entryOf(meta)?.section,
    record: (meta, changes) => {
      update(meta, (entry) => ({
        ...entry,
        section: { ...entry.section, ...changes },
      }));
    },
    replace: (meta, next) => {
      update(meta, (entry) => ({ ...entry, metas: [...entry.metas, next] }));
    },
    end: (meta) => {
      const entry = entryOf(meta);
      if (entry !== undefined) {
        change(entries.filter((each) => each !== entry));
      }
    },
    keepOnlyIn: (document) => {
      const kept = entries.filter(({ metas }) =>
        metas.some((meta) => contains(document, meta)),
      );
      if (kept.length < entries.length) change(kept);
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
};
