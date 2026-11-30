import { z } from 'zod';

import { holdsLineBreak } from '@codaco/shared-consts';

import { isBlankMessage } from '../../localization/blankText.ts';
import {
  CONTENT_DOCUMENT_PROBLEMS,
  findContentDocumentTextProblem,
} from '../../localization/contentDocumentProblems.ts';
import {
  findDynamicMessageSyntaxProblem,
  findFormattedMessageProblem,
} from '../../localization/dynamicValueMessages.ts';
import {
  canonicalizeLocale,
  isCanonicalLocale,
  isUndeterminedLocale,
  type LocaleTag,
} from '../../localization/localeTag.ts';
import {
  findDeclaredArgumentProblem,
  findMessageArgumentProblem,
  findMissingPlacement,
  type MessageArguments,
  type MissingPlacement,
} from '../../localization/messageArguments.ts';
import { findMessageSyntaxProblem } from '../../localization/messageSyntax.ts';
import type { DynamicValueSite } from './dynamic-values.ts';
import { findFallbackLanguageProblem } from './fallback-language.ts';
import { SUPPLIED_LANGUAGES } from './supplied-text.ts';

const LOCALIZED_STRING = 'localizedString' as const;

/**
 * How a localized field is rendered. Markdown fields format the message first
 * and render the result as markdown; plain fields render the formatted text.
 */
export type LocalizedStringFormat = 'plain' | 'markdown';

/**
 * How much text a localized field holds: one line, or several. A one-line
 * field is one paragraph, so markdown in it formats words (bold, italics)
 * and never blocks (headings, lists, rules).
 */
export type LocalizedTextLines = 'single' | 'multiple';

/**
 * What a localized field may hold, declared once with the field: plain or
 * markdown, and one line or several. Every surface that edits the field
 * offers exactly this, whichever it is (see protocol-builder's
 * `textFieldPropsFor`).
 *
 * A one-line field refuses a translation holding a line break; the
 * migration from schema 8 joins the lines of such text, and every editor
 * turns a typed or pasted break into a space (see shared-consts'
 * `line-breaks.ts`, the one definition of a line break they all use).
 */
export type LocalizedTextShape = Readonly<{
  format: LocalizedStringFormat;
  lines: LocalizedTextLines;
  /**
   * The text may hold files of the protocol as blocks among its paragraphs:
   * images, audio and video (see `AssetBlock`). Only for markdown of several
   * lines, which is the only text with a place for a block.
   */
  assetBlocks?: true;
  /**
   * The text is a form's: it may contain the form's fields as blocks among
   * its paragraphs (see `fieldBlock.ts`). Only for markdown of several lines.
   */
  fieldBlocks?: true;
}>;

type LocalizedStringDescriptor = Readonly<{
  format: LocalizedStringFormat;
  lines: LocalizedTextLines;
  /** The text may contain files as blocks (see `LocalizedTextShape`). */
  assetBlocks?: true;
  /** The text may contain a form's fields (see `LocalizedTextShape`). */
  fieldBlocks?: true;
  /**
   * The arguments a localized message's translations may use (see
   * `localizedMessage`); absent for text made only of literal text.
   */
  arguments?: MessageArguments;
  /**
   * Where the text sits, for text that may show the stage's dynamic values
   * (see `DynamicValueSite`); absent for text that may not.
   */
  dynamicValues?: DynamicValueSite;
  /**
   * Text that may have no translation at all, even in a protocol leaving its
   * editor, because something else decides whether it needs one (the finish
   * stage's screens; see `findFinishStageTextProblems`). Any other text must
   * have one, unless it is wording Network Canvas supplies, which a protocol
   * being written may leave empty (see `findEmptyTextPaths`).
   */
  mayBeEmpty?: true;
}>;

/**
 * Participant-facing copy keyed by the protocol locale it is written in. Each
 * value is an ICU MessageFormat message made only of literal text.
 */
export type LocalizedString = Readonly<Record<LocaleTag, string>>;

/**
 * The translations a protocol holds in `value`: the object itself when it is
 * a plain object whose every value is text, otherwise none.
 */
export const heldTranslations = (value: unknown): LocalizedString => {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return {};
  const entries = Object.entries(value);
  return entries.every(
    (entry): entry is [string, string] => typeof entry[1] === 'string',
  )
    ? Object.fromEntries(entries)
    : {};
};

/**
 * Describes why a value is not a canonical BCP 47 tag, suggesting the
 * canonical spelling when one exists. Underscores are read as hyphens for the
 * suggestion only, so `EN_us` is still rejected.
 */
const findLocaleTagProblem = (value: string): string | undefined => {
  if (isUndeterminedLocale(value)) {
    return `"${value}" does not name a language. A protocol must be written in a specific language, such as "en".`;
  }
  if (isCanonicalLocale(value)) return undefined;
  const canonical =
    canonicalizeLocale(value) ?? canonicalizeLocale(value.replaceAll('_', '-'));
  return canonical === undefined
    ? `"${value}" is not a valid language tag.`
    : `"${value}" is not a canonical language tag. Use "${canonical}".`;
};

export const LocaleTagSchema = z.string().superRefine((value, ctx) => {
  const problem = findLocaleTagProblem(value);
  if (problem) ctx.addIssue({ code: 'custom', message: problem });
});

export const ProtocolLocalizationSchema = z
  .strictObject({
    defaultLocale: LocaleTagSchema,
    // The languages have no order: every list of them is shown alphabetically
    // by name, and neither fallback nor the protocol hash depends on it.
    locales: z
      .array(LocaleTagSchema)
      .min(1, { message: 'A protocol must declare at least one language.' }),
    // Named only where the default language is one Network Canvas has no
    // wording in (see `needsFallbackLanguage`). A protocol being written may
    // lack the one it needs, so its absence is a release check and not a rule
    // here (`findMissingFallbackLanguage`).
    fallbackLocale: LocaleTagSchema.optional(),
  })
  .superRefine((localization, ctx) => {
    const seen = new Set<LocaleTag>();
    localization.locales.forEach((locale, index) => {
      const key = canonicalizeLocale(locale) ?? locale;
      if (seen.has(key)) {
        ctx.addIssue({
          code: 'custom',
          message: `Language "${locale}" is declared more than once.`,
          path: ['locales', index],
        });
      }
      seen.add(key);
    });

    if (!localization.locales.includes(localization.defaultLocale)) {
      ctx.addIssue({
        code: 'custom',
        message: `The default language "${localization.defaultLocale}" must be one of the protocol's languages.`,
        path: ['defaultLocale'],
      });
    }

    const fallbackProblem = findFallbackLanguageProblem(localization);
    if (fallbackProblem !== undefined) {
      ctx.addIssue({
        code: 'custom',
        message:
          fallbackProblem === 'not-needed'
            ? `Network Canvas has its own wording in the default language "${localization.defaultLocale}", so the protocol cannot name a fallback language.`
            : `The fallback language "${localization.fallbackLocale}" must be a language Network Canvas has its own wording in (${SUPPLIED_LANGUAGES.join(', ')}).`,
        path: ['fallbackLocale'],
      });
    }
  });

/**
 * The rule for one translation of a localized string that must say something:
 * not empty, and not made only of spaces or other characters that show
 * nothing. Pass it to `localizedString` as `content`.
 *
 * Every translation supplied is held to it, so a blank translation is invalid
 * rather than a gap the interview falls back over; a language the string has
 * no translation for is a gap, and is not an error.
 *
 * The text is judged as written, not as rendered. Markdown that draws nothing
 * from visible characters (`**`, `&nbsp;`, `<br>`) is not recognised as blank:
 * no rule in this package decides what markdown renders, and the renderer
 * lives in the UI package.
 */
export const nonBlankText = () =>
  z
    .string()
    .min(1)
    .refine((message) => message === '' || !isBlankMessage(message), {
      message: 'This wording cannot be blank.',
    });

/**
 * The rule for one translation of a localized string that may show nothing:
 * empty, or text that says something (`nonBlankText`). An empty translation
 * is written, and shows nothing in its language; a language with no
 * translation is not yet written, and falls back. Text made only of spaces
 * or other characters that show nothing is still refused, so that "shows
 * nothing" is written one way.
 */
export const emptyOrNonBlankText = () =>
  z.string().refine((message) => message === '' || !isBlankMessage(message), {
    message: 'This wording cannot be blank.',
  });

/**
 * A participant-facing string with one translation per protocol locale.
 *
 * `content` is the owning field's rule for a single translation (for example
 * `z.string().min(1)`), applied to every translation supplied. Keys must be
 * canonical locale tags; whether each is declared by the protocol is decided
 * by the protocol-level refinement, which can see `localization`. A string
 * need not cover every declared locale: missing translations are warnings
 * (`analyzeProtocolLocalization`), not errors.
 *
 * The metadata tag is what lets `collectLocalizedStrings` find every localized
 * field without a hand-maintained list of paths.
 */
const localizedTranslations = (
  content: z.ZodString,
  lines: LocalizedTextLines,
  findProblem: (message: string) => string | undefined,
) =>
  z
    .record(
      z.string(),
      content.superRefine((message, ctx) => {
        // A field declared one line holds no line break in any language.
        if (lines === 'single' && holdsLineBreak(message)) {
          ctx.addIssue({
            code: 'custom',
            message: 'This wording cannot contain a line break.',
          });
        }
        const problem = findProblem(message);
        if (problem) ctx.addIssue({ code: 'custom', message: problem });
      }),
    )
    // Whether the text may have no translation at all depends on where it
    // sits, which only the protocol can see (`findEmptyTextPaths`).
    .superRefine((value, ctx) => {
      for (const locale of Object.keys(value)) {
        const problem = findLocaleTagProblem(locale);
        if (problem) {
          ctx.addIssue({ code: 'custom', message: problem, path: [locale] });
        }
      }
    });

// A block needs paragraphs to sit among, so a declaration that offers blocks
// on any other text is a mistake in the schema, caught as its module loads.
const blocksAllowed = (
  { format, lines }: LocalizedTextShape,
  blocks: true | undefined,
): boolean => {
  if (blocks !== true) return false;
  if (format !== 'markdown' || lines !== 'multiple') {
    throw new Error(
      'Only markdown text of several lines can contain blocks (files or fields).',
    );
  }
  return true;
};

export const localizedString = (
  content: z.ZodString,
  { format, lines, assetBlocks, fieldBlocks }: LocalizedTextShape,
  {
    mayBeEmpty = false,
    dynamicValues,
    arguments: declaration,
  }: {
    /**
     * Allow a string with no translation at all. Only for text something
     * else stops a protocol from leaving its editor without: the finish
     * stage's heading and text, which a new protocol in a language Network
     * Canvas supplies none for starts without (`findFinishStageTextProblems`).
     */
    mayBeEmpty?: boolean;
    /**
     * Let the text show the stage's dynamic values, and say where it sits,
     * which decides which ones (see `DynamicValueSite`). Only stage-owned
     * participant text may: never a stage label, which shows outside the
     * stage, or codebook text reused across stages. Wording Network Canvas
     * supplies may, where a researcher may want to show a value in its place
     * (the participant's own label on a Family Pedigree), but its supplied
     * wording never does. Each translation is checked here only for what
     * needs no stage; which values it shows, and how, is checked against the
     * stage and the codebook by the protocol (`findDynamicValueProblems`).
     */
    dynamicValues?: DynamicValueSite;
    /**
     * Arguments that text showing dynamic values may use besides them, each
     * as its kind says (see `MessageArguments`): the number that a dynamic
     * attribute's number wording is worded for. Only for one line of text
     * that shows dynamic values; any other choice between versions in it is
     * still refused.
     */
    arguments?: MessageArguments;
  } = {},
) => {
  if (
    declaration !== undefined &&
    (dynamicValues === undefined || lines !== 'single')
  ) {
    throw new Error(
      'Only one line of text that shows dynamic values can declare arguments.',
    );
  }
  return localizedTranslations(content, lines, (message) =>
    dynamicValues === undefined
      ? (findMessageSyntaxProblem(message) ??
        findContentDocumentTextProblem(message, { format, lines, fieldBlocks }))
      : (findDynamicMessageSyntaxProblem(message) ??
        (format === 'markdown'
          ? findFormattedMessageProblem(message)
          : undefined) ??
        (declaration === undefined
          ? findContentDocumentTextProblem(message, {
              format,
              lines,
              fieldBlocks,
            })
          : findDeclaredArgumentProblem(
              message,
              declaration,
              CONTENT_DOCUMENT_PROBLEMS.inlineChoice,
            ))),
  ).meta({
    [LOCALIZED_STRING]: {
      format,
      lines,
      ...(declaration === undefined ? {} : { arguments: declaration }),
      ...(blocksAllowed({ format, lines }, assetBlocks)
        ? { assetBlocks: true }
        : {}),
      ...(blocksAllowed({ format, lines }, fieldBlocks)
        ? { fieldBlocks: true }
        : {}),
      ...(dynamicValues === undefined ? {} : { dynamicValues }),
      ...(mayBeEmpty ? { mayBeEmpty: true } : {}),
    },
  });
};

const describeMissingPlacement = (
  { argument, when }: MissingPlacement,
  declaration: MessageArguments,
): string => {
  const shown =
    declaration[argument]?.kind === 'plural'
      ? `the number "${argument}" (as "#")`
      : `the attribute "{${argument}}"`;
  const scenario = Object.entries(when)
    .map(([name, key]) => `${name}: ${key}`)
    .join(', ');
  return scenario === ''
    ? `This wording must include ${shown}.`
    : `This wording must include ${shown} in the "${scenario}" scenario.`;
};

/**
 * A localized string whose translations may also use the arguments the
 * setting declares, for text Network Canvas words differently by who or how
 * many it is about: `{name}` shows a value, `select` picks a version by case
 * and `plural` by number (see `findMessageArgumentProblem`). Each language
 * chooses its own versions, so a language that needs no distinction writes
 * one phrase. A translation must show each argument where the declaration
 * requires it (see `findMissingPlacement`). Always plain and one line: the
 * interview shows values as text, which markdown could otherwise read as
 * formatting.
 */
export const localizedMessage = (
  content: z.ZodString,
  { arguments: declaration }: { arguments: MessageArguments },
) => {
  const plurals = Object.values(declaration).filter(
    (argument) => argument.kind === 'plural',
  );
  // `#` names the innermost plural, which a variant cannot tell apart.
  if (plurals.length > 1) {
    throw new Error('A localized message can declare at most one plural.');
  }
  return localizedTranslations(content, 'single', (message) =>
    findMessageArgumentProblem(message, declaration),
  )
    .superRefine((value, ctx) => {
      for (const [locale, message] of Object.entries(value)) {
        if (findMessageArgumentProblem(message, declaration) !== undefined) {
          continue;
        }
        const missing = findMissingPlacement(message, declaration, locale);
        if (missing !== undefined) {
          ctx.addIssue({
            code: 'custom',
            message: describeMissingPlacement(missing, declaration),
            path: [locale],
          });
        }
      }
    })
    .meta({
      [LOCALIZED_STRING]: {
        format: 'plain',
        lines: 'single',
        arguments: declaration,
      },
    });
};

const isLocalizedStringDescriptor = (
  value: unknown,
): value is LocalizedStringDescriptor =>
  typeof value === 'object' &&
  value !== null &&
  'format' in value &&
  (value.format === 'plain' || value.format === 'markdown') &&
  'lines' in value &&
  (value.lines === 'single' || value.lines === 'multiple') &&
  (!('arguments' in value) ||
    (typeof value.arguments === 'object' && value.arguments !== null)) &&
  (!('dynamicValues' in value) ||
    value.dynamicValues === 'stageText' ||
    value.dynamicValues === 'prompt' ||
    value.dynamicValues === 'formField' ||
    value.dynamicValues === 'codebookDefinition' ||
    value.dynamicValues === 'nodeLabel' ||
    value.dynamicValues === 'dynamicAttribute') &&
  (!('mayBeEmpty' in value) || value.mayBeEmpty === true) &&
  (!('assetBlocks' in value) || value.assetBlocks === true) &&
  (!('fieldBlocks' in value) || value.fieldBlocks === true);

export const getLocalizedStringDescriptor = (
  schema: z.ZodType,
): LocalizedStringDescriptor | undefined => {
  const descriptor = schema.meta()?.[LOCALIZED_STRING];
  return isLocalizedStringDescriptor(descriptor) ? descriptor : undefined;
};
