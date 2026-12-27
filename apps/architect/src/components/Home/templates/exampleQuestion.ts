import {
  type DeclaredTranslation,
  localeDirection,
  resolveDeclaredTranslation,
} from '@codaco/protocol-builder/localization/localizedText';
import type {
  CurrentProtocol,
  LocalizedString,
} from '@codaco/protocol-validation';

/**
 * Where a template's example question is in its protocol. The question is read
 * from there, so that the start screen shows what participants read.
 */
export type ExampleQuestionSource = {
  stageId: string;
  /** The prompt, or nothing for the introduction of a form. */
  promptId?: string;
  /** Which sentence to show, counted from 0, when there are several. */
  sentence?: number;
};

const localizedSource = (
  { stages }: CurrentProtocol,
  { stageId, promptId }: ExampleQuestionSource,
): LocalizedString | undefined => {
  const stage = stages.find(({ id }) => id === stageId);
  if (stage === undefined) return undefined;
  if (promptId === undefined) {
    return stage.type === 'EgoForm' ? stage.form.content : undefined;
  }
  return 'prompts' in stage
    ? stage.prompts.find(({ id }) => id === promptId)?.text
    : undefined;
};

/** Markdown as plain text, without its headings and embedded fields. */
const plainText = (markdown: string): string =>
  markdown
    .split('\n')
    .filter((line) => !/^\s*(#|!\[)/.test(line))
    .join(' ')
    .replaceAll(/[*_]{1,3}(?=\S)|(?<=\S)[*_]{1,3}/g, '')
    .replaceAll(/\s+/g, ' ')
    .trim();

/**
 * The question in the language that the interface is in, if the protocol has
 * it in that language, and otherwise in the protocol's default language.
 */
export const exampleQuestion = (
  protocol: CurrentProtocol,
  source: ExampleQuestionSource,
  locale: string,
): (DeclaredTranslation & { dir: 'ltr' | 'rtl' }) | undefined => {
  const resolved = resolveDeclaredTranslation(
    localizedSource(protocol, source),
    protocol.localization,
    locale,
  );
  if (resolved === undefined) return undefined;
  const sentences = Array.from(
    new Intl.Segmenter(resolved.lang, { granularity: 'sentence' }).segment(
      plainText(resolved.text),
    ),
    ({ segment }) => segment.trim(),
  );
  const text = sentences[source.sentence ?? 0];
  return text === undefined
    ? undefined
    : { ...resolved, text, dir: localeDirection(resolved.lang) };
};
