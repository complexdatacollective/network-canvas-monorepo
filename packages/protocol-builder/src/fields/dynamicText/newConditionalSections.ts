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
 * The view records the new one when it changes.
 */
export type NewConditionalSections = Readonly<{
  /** Notes that the section with `meta` is being put in. */
  begin: (meta: unknown) => void;
  /** How far the section with `meta` has got; undefined unless it is new. */
  of: (meta: unknown) => NewSection | undefined;
  /** Notes how far the section with `meta` has got. */
  record: (meta: unknown, section: NewSection) => void;
  /** Notes that the section with `meta` is not new any more. */
  end: (meta: unknown) => void;
  /**
   * Notes that sections that are not in `document` are not new any more, so
   * that one that was deleted is an ordinary section if Undo brings it back.
   */
  keepOnlyIn: (document: DocumentElement) => void;
}>;

const contains = (element: DocumentElement, meta: unknown): boolean =>
  element.attrs?.meta === meta ||
  (element.content?.some((child) => contains(child, meta)) ?? false);

export const createNewConditionalSections = (): NewConditionalSections => {
  const sections = new Map<unknown, NewSection>();
  return {
    begin: (meta) => {
      sections.set(meta, { phase: 'choosing', keyboardIn: null });
    },
    of: (meta) => sections.get(meta),
    record: (meta, section) => {
      sections.set(meta, section);
    },
    end: (meta) => {
      sections.delete(meta);
    },
    keepOnlyIn: (document) => {
      for (const meta of sections.keys()) {
        if (!contains(document, meta)) sections.delete(meta);
      }
    },
  };
};
