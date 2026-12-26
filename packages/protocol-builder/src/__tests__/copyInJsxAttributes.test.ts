import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { sourceFiles, sourcePath } from './packageSource.ts';

/**
 * Copy handed to a component through a JSX ATTRIBUTE, which is the one class of
 * untranslated string nothing else in the repo can see.
 *
 * `formatjs/no-literal-string-in-jsx` reads CHILDREN — the words between the
 * tags — and this package does not have it turned on anyway. A label, a
 * placeholder or an accessible name is written as an attribute, so a section
 * could be converted end to end by every other measure and still render
 * `label="Attribute name"` in Spanish. Switching Storybook's Language control
 * to Español is what found 23 of them across six files; this is what stops
 * them coming back.
 *
 * Written as a source scan for the same reason `hostCopyOverrides` is: the
 * defect is the SHAPE of the value, and a new component copying an old one is
 * exactly how it would return.
 */

/**
 * The props whose value a researcher READS.
 *
 * A closed list, because the alternative — flagging every attribute holding a
 * space — has to know that `className`, `storageKey` and `viewBox` are not
 * copy, and that list is longer, less stable and wrong in a way nobody
 * notices. This one is wrong in a way somebody does: a new copy-bearing prop
 * is invisible here until it is added, so the sweep in
 * `localeSweep.test.tsx` renders the real surfaces under `es` as the
 * backstop, and finds anything this list has not learned about yet.
 *
 * `aria-label`, `aria-description`, `aria-valuetext` and `ariaLabel` are
 * deliberately absent: text only a screen reader reads is English by rule, so
 * a literal there is correct, and `screenReaderText.test.ts` is what keeps a
 * translated message out of them.
 */
const COPY_PROP =
  /^(?!ariaLabel$)(?:aria-placeholder|aria-roledescription|label|placeholder|hint|title|description|term|alt|caption|summary|.*Label|.*Message|.*Text|.*Description|.*Placeholder|.*Title|.*Hint|.*Noun|.*Sentence|.*Prompt|.*Copy|.*Caption|.*Summary|.*Heading|.*Legend|emptyState.*|addButton.*)$/;

/**
 * Every prop name in this package's own source whose value the list above has
 * to be able to see.
 *
 * The suffixed families are here because the single names are not enough:
 * a row list takes `addTitle` and `editTitle` for the two dialog
 * headings, `PromptsSection` takes `itemNoun` and `optionNoun` for the word
 * spliced into "Edit {noun}", and `fieldHint`, `regExpHint`, `ruleRowSentence`,
 * `openPrompt` and `sizingCopy` are sentences under other names. `.*Name` is
 * deliberately NOT a family: `className`, `tagName`, `rowFieldName` and
 * `registeredName` are tokens, and a rule that reported them would be turned
 * off rather than fixed.
 */
const KNOWN_COPY_PROPS = [
  'addTitle',
  'editTitle',
  'pageContentTitle',
  'typedTitle',
  'itemNoun',
  'optionNoun',
  'rowNoun',
  'fieldHint',
  'regExpHint',
  'ruleRowSentence',
  'openPrompt',
  'sizingCopy',
] as const;

/**
 * `prop="…"`, `prop={`…`}` and `prop={'…'}`, which is the same defect written
 * three ways: the template form is what an author reaches for the moment the
 * sentence needs a name in it, and it is the form that also loses the
 * sentence's WORD ORDER to whatever English happens to do; the braced literal
 * is what survives an editor that wraps a value in braces on its way to
 * becoming an expression.
 *
 * `prop='…'` is deliberately absent. This is a line scan with no idea whether
 * it is inside JSX, and `const label = 'Attribute name';` is that pattern
 * exactly — so the form would report ordinary assignments. It costs nothing
 * here: oxfmt writes JSX attribute strings with double quotes, so a
 * single-quoted attribute does not survive `pnpm format`.
 */
const ATTRIBUTE =
  /(?<![\w$])([A-Za-z_][\w:-]*)\s*=\s*(?:"([^"]*)"|\{`([^`]*)`\}|\{\s*'([^']*)'\s*\}|\{\s*"([^"]*)"\s*\})/g;

/**
 * Whether the value is words rather than a token.
 *
 * Interpolations are stripped first, so `` `${name} attributes` `` is judged on
 * "attributes". Two consecutive letters is the threshold: it passes over
 * `aria-label={`${x}`}` and every symbol-only value, and catches every real
 * sentence, including one-word labels like `label="Label"`.
 */
const isCopy = (value: string): boolean =>
  /[A-Za-z]{2}/.test(value.replaceAll(/\$\{[^}]*\}/gu, ''));

type Finding = Readonly<{ file: string; line: number; text: string }>;

/**
 * The copy one line hands over, by every name and every literal form.
 *
 * Shared by the scan and by the fixture below, so the fixture holds the real
 * reading in place rather than a paraphrase of it that could drift away from
 * what the package is actually judged by.
 */
const copyInLine = (line: string): { name: string; value: string }[] =>
  [...line.matchAll(ATTRIBUTE)].flatMap((match) => {
    const [, name = '', ...literals] = match;
    const value = literals.find((literal) => literal !== undefined);
    if (value === undefined) return [];
    if (!COPY_PROP.test(name)) return [];
    if (!isCopy(value)) return [];
    return [{ name, value }];
  });

/**
 * `label` props that are not a visible label: a row's drag handle takes its
 * accessible name through `label`, as a progress bar and a canvas do, and a hidden field
 * label (`labelHidden`) is read only by a screen reader. Both are English by rule, so a literal there
 * is correct. Matched on the file and the start of the value, so a line moving
 * does not matter and a visible label in the same file is still caught.
 */
const ENGLISH_BY_RULE: readonly Readonly<{ file: string; value: string }>[] = [
  { file: 'form/rowDialog.tsx', value: 'Reorder ' },
  { file: 'form/arrayFields/MultiSelect.tsx', value: 'Reorder item ' },
  { file: 'form/arrayFields/Option.tsx', value: 'Reorder option ' },
  {
    file: 'editors/anonymisation/sections/EncryptedAttributesSection.tsx',
    value: 'Encrypted attributes for ',
  },
  {
    file: 'languages/ProtocolLanguages.tsx',
    value: '${language} translation progress',
  },
  {
    file: 'languages/table/TranslationTable.tsx',
    value: '${name} translation progress',
  },
  { file: 'review/ReviewPopoverContent.tsx', value: 'Review progress' },
  { file: 'stagesMap/StagesMap.tsx', value: 'Map of the stages' },
];

const findingsIn = (path: string): Finding[] =>
  readFileSync(path, 'utf8')
    .split('\n')
    .flatMap((line, index) =>
      copyInLine(line)
        .filter(
          ({ name, value }) =>
            !(
              name === 'label' &&
              ENGLISH_BY_RULE.some(
                (excused) =>
                  excused.file === sourcePath(path) &&
                  value.startsWith(excused.value),
              )
            ),
        )
        .map(({ name, value }) => ({
          file: sourcePath(path),
          line: index + 1,
          text: `${name}=${JSON.stringify(value)}`,
        })),
    );

describe('copy written into a JSX attribute', () => {
  it('is looking at enough of the package to be worth trusting', () => {
    expect(sourceFiles().length).toBeGreaterThan(20);
  });

  it('appears nowhere in this package’s converted source', () => {
    const findings = sourceFiles()
      .flatMap(findingsIn)
      .map((finding) => `${finding.file}:${finding.line} ${finding.text}`);

    expect(findings).toEqual([]);
  });

  /**
   * The scan can see every shape, and does not fire on the tokens that share
   * their syntax.
   *
   * Held in place because every line of it is a judgement that could silently
   * become wrong: a stricter `isCopy` would stop seeing `label="Label"`, and a
   * looser `COPY_PROP` would start reporting `className`. The braced-literal
   * and accessible-description rows are the ones a second pass added, and they
   * are here so widening the reading stays as falsifiable as the reading was.
   */
  it('tells copy apart from the tokens written the same way', () => {
    const lines = [
      '        label="Attribute name"',
      '        placeholder="Enter a label..."',
      '            label={`${subjectLabel} type name`}',
      '            aria-roledescription={`Sortable option ${index + 1}`}',
      '        emptyStateMessage="No options have been added yet."',
      "        hint={'This name is exported'}",
      '        aria-roledescription={"Sortable option"}',
      '        summary="Two attributes need a value"',
      '        className="flex w-full flex-col gap-3"',
      '        data-attribute-type="boolean"',
      '        name="variable-name"',
      '        color="destructive"',
      '        label={intl.formatMessage(messages.nameLabel)}',
      '        aria-label={`Remove option ${index + 1}`}',
      '        aria-valuetext="Two of five"',
      '        ariaLabel={`Select shape ${name}`}',
      '        aria-label={`${count}`}',
      "        const label = 'Attribute name';",
    ];

    expect(lines.flatMap(copyInLine).map(({ name }) => name)).toEqual([
      'label',
      'placeholder',
      'label',
      'aria-roledescription',
      'emptyStateMessage',
      'hint',
      'aria-roledescription',
      'summary',
    ]);
  });

  /**
   * The list has learned about every copy-bearing prop this package passes.
   *
   * The two dialog titles are why this case exists: `addTitle` and
   * `editTitle` matched nothing when they first reached production source,
   * because `title` is anchored and there was no `.*Title` family. A
   * new name added to the source without being added here fails this, which is
   * the deliberate step the closed list is for.
   */
  it('sees every copy-bearing prop name this package uses', () => {
    const unseen = KNOWN_COPY_PROPS.filter(
      (name) => copyInLine(`        ${name}="Create prompt"`).length === 0,
    );

    expect(unseen).toEqual([]);
  });

  /** The names that look like copy and are tokens stay out. */
  it('still ignores the token-shaped names that share those suffixes', () => {
    const tokens = [
      'className',
      'tagName',
      'rowFieldName',
      'registeredName',
      'storageKey',
      'layoutId',
    ];

    const seen = tokens.filter(
      (name) => copyInLine(`        ${name}="two words"`).length > 0,
    );

    expect(seen).toEqual([]);
  });
});
