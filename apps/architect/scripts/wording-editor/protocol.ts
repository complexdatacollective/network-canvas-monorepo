/** What the wording editor's page and the dev server say to each other. */

export const WORDING_ENDPOINT = '/__architect/wording';

export type WordingMessage = Readonly<{
  id: string;
  /** The file that defines the message, from the repository root. */
  file: string;
  /** The same file on disk, for opening it in an editor. */
  path: string;
  line: number;
  column: number;
  defaultMessage: string;
  description: string;
  /** The British wording, for a message that has its own. */
  british?: string;
}>;

export type WordingSaveRequest = Readonly<{
  id: string;
  language: 'en' | 'en-GB';
  /** The wording that was edited, so that a newer one is not overwritten. */
  previous: string;
  wording: string;
}>;

export type WordingSaveResponse =
  | Readonly<{ ok: true; file: string }>
  | Readonly<{ ok: false; error: string }>;
