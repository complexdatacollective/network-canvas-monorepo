/** How the researcher has arranged the Codebook page. */
export type CodebookView = Readonly<{
  search: string;
  unusedOnly: boolean;
  /** The keys of the sections that are closed. */
  collapsed: ReadonlySet<string>;
}>;

const INITIAL_VIEW: CodebookView = {
  search: '',
  unusedOnly: false,
  collapsed: new Set(),
};

// Kept outside the page, as its scroll position is (`scrollPositions`), so
// that going to a stage and coming back finds the page as it was left.
let view = INITIAL_VIEW;

export const getCodebookView = () => view;

export const setCodebookView = (next: CodebookView) => {
  view = next;
};

/** Forgets the arrangement: another protocol has another codebook. */
export const clearCodebookView = () => {
  view = INITIAL_VIEW;
};
