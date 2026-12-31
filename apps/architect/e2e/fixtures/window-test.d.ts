// Global augmentation so specs can read/write test-only properties on `window`
// without an `as` cast (mirrors packages/interview/e2e/fixtures/window-test.d.ts).
// This file has no imports/exports, so it is an ambient global script: a
// top-level `interface Window` merges directly into the DOM lib's global
// Window, no `declare global` wrapper needed. oxlint's
// consistent-type-definitions rule is disabled for *.d.ts (.oxlintrc.json), so
// `interface` (required for declaration merging) needs no inline override.
interface Window {
  // Set by the print-action spec's window.print stub
  // (specs/codebook-and-summary.spec.ts): records document.title at each
  // print() call so the test can assert the pdf-styled title was live while
  // printing, before usePrintProtocolAction restores it.
  __printTitles?: string[];
  // Set by the legacy-library spec's `indexedDB.open` recorder
  // (specs/legacy-library.spec.ts): the name of every database the page asked
  // to open, so the spec can prove Architect 8's library was never opened —
  // even an open that Dexie undoes by deleting the database it created.
  __indexedDbOpens?: string[];
  // Set by the same spec: the object stores of every transaction that the page
  // began, joined with commas, so the spec can wait until the look for
  // Architect 8's library has ended.
  __indexedDbTransactions?: string[];
  // Set by the same spec: lets the list of the browser's databases, which the
  // spec has held back, be read.
  __releaseDatabaseList?: () => void;
  // Set by the start-screen spec: every place that the ground of a card has
  // taken, in each frame since the spec began to look.
  __groundPlaces?: Set<string>;
  // Set by the color-theme spec: every value that the `data-theme` attribute of
  // the page has had since the document was created.
  __colorThemes?: (string | null)[];
}
