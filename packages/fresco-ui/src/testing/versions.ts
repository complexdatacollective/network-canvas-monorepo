import type { RichTextVersionsOptions } from '../form/fields/richText/versionsNode';

/** Conditional text whose settings the test or story does not open. */
export const OPENS_NOTHING = {
  onActivate: () => undefined,
  settings: [],
} satisfies RichTextVersionsOptions;
