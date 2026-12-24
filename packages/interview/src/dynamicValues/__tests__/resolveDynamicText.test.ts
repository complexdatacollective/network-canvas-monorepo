import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import {
  ALLOWED_MARKDOWN_SECTION_TAGS,
  getMarkdownLabelText,
  RenderMarkdown,
} from '@codaco/fresco-ui/RenderMarkdown';
import {
  dynamicValueNameFor,
  type LocalizedString,
  type Variable,
} from '@codaco/protocol-validation';

import { testId, testTypeId, testVariableId } from '../../__tests__/testIds';
import { contentFormatFor } from '../../localization/contentFormat';
import { DynamicMarkdown } from '../DynamicText';
import {
  type DynamicValueFormatters,
  type DynamicValueSources,
  markdownSource,
  resolveDynamicText,
  showsDynamicValues,
} from '../resolveDynamicText';

// The resolution of text itself is tested where it lives, in
// `@codaco/network-query` (`entityText.test.ts`); these tests cover what the
// interview adds: its development warnings, and markdown that is safe to
// render.

const NAME = testVariableId('name');
const AGE = testVariableId('age');
const PERSON = testTypeId('person');
/** The text a page shows for `html`, read from the parsed document. */
const drawnText = (html: string): string =>
  new DOMParser().parseFromString(html, 'text/html').body.textContent;

const VARIABLES: Record<string, Variable> = {
  [NAME]: { name: 'name', type: 'text' },
  [AGE]: { name: 'age', type: 'number' },
};

const attribute = (variableId: string) =>
  dynamicValueNameFor({ kind: 'attribute', role: 'ego', variableId });

const N = {
  name: attribute(NAME),
  age: attribute(AGE),
};

const sources = (ego: Record<string, unknown>): DynamicValueSources => ({
  intrinsics: {
    protocolName: undefined,
    interviewLanguage: undefined,
    interviewId: undefined,
  },
  attributes: { ego },
  variablesFor: (role) => (role === 'ego' ? VARIABLES : undefined),
});

const formatters = (locale = 'en'): DynamicValueFormatters => ({
  format: contentFormatFor(locale),
  resolveLabel: (label: LocalizedString) => Object.values(label)[0] ?? '',
  booleanWords: { yes: 'Yes', no: 'No' },
  translationOf: (text) => {
    const [found] = Object.entries(text);
    return { message: found?.[1] ?? '', locale: found?.[0] ?? locale };
  },
  encryptedValue: () => '🔒',
});

const resolve = (
  message: string,
  ego: Record<string, unknown>,
  locale = 'en',
) => resolveDynamicText(message, locale, sources(ego), formatters(locale));

describe('resolveDynamicText', () => {
  it('leaves text that shows no value to the ordinary formatter', () => {
    expect(resolve('Hello!', {})).toBeUndefined();
    expect(resolve("'{'quoted'}'", {})).toBeUndefined();
    // A message that does not parse is formatted as any other.
    expect(resolve(`{${N.name}, select, other {}`, {})).toBeUndefined();
  });

  it('keeps a value in its place in the sentence that it is read in as one string', () => {
    const asking = (locale: string) => (name: string) =>
      resolve(`Who knows {${N.name}}?`, { [NAME]: name }, locale);
    // In Arabic every value is isolated, so a Latin name that ends in
    // punctuation keeps it at its own end.
    expect(asking('ar')('team-b!')?.text).toBe(
      'Who knows \u2068team-b!\u2069?',
    );
    // In English only a value with right-to-left text in it is isolated.
    expect(asking('en')('team-b!')?.text).toBe('Who knows team-b!?');
    expect(asking('en')('سارة')?.text).toBe('Who knows \u2068سارة\u2069?');
    // On screen each value is already set apart, so the parts are as they were.
    expect(asking('ar')('team-b!')?.parts).toEqual([
      'Who knows ',
      { name: N.name, text: 'team-b!' },
      '?',
    ]);
  });

  it('isolates the values in wording that the sentence shows, but not the wording', () => {
    const greeting = dynamicValueNameFor({ kind: 'label', role: 'node' });
    const theirName = dynamicValueNameFor({
      kind: 'attribute',
      role: 'node',
      variableId: NAME,
    });
    // A node on screen whose type's Label is a greeting.
    const withGreeting = (name: string): DynamicValueSources => ({
      ...sources({}),
      attributes: { ego: {}, node: { [NAME]: name } },
      types: { node: PERSON },
      codebook: {
        node: {
          [PERSON]: {
            variables: VARIABLES,
            label: { en: `Dear **{${theirName}}**` },
          },
        },
      },
    });
    const greet = (locale: string, name: string) =>
      resolveDynamicText(
        `{${greeting}}, welcome.`,
        locale,
        withGreeting(name),
        formatters(locale),
      )?.text;
    // The wording reads as its words, without markup; only the value in it
    // is isolated, as any other value is.
    expect(greet('ar', 'team-b!')).toBe('Dear \u2068team-b!\u2069, welcome.');
    expect(greet('en', 'team-b!')).toBe('Dear team-b!, welcome.');
    expect(greet('en', 'سارة')).toBe('Dear \u2068سارة\u2069, welcome.');
  });

  it('warns once in development about a name that stands for nothing, naming it but no value', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      // A message no other test reads, so that its first reading is here.
      const message = `{ghost_value, select, missing {Nobody} other {Somebody}} {${N.name}, select, missing {} other {{${N.name}}}}`;
      expect(resolve(message, { [NAME]: 'Ada Lovelace' })?.text).toBe(
        'Nobody Ada Lovelace',
      );
      expect(resolve(message, { [NAME]: 'Ada Lovelace' })?.text).toBe(
        'Nobody Ada Lovelace',
      );
      expect(warn).toHaveBeenCalledTimes(1);
      const [warning] = warn.mock.calls[0] ?? [];
      expect(warning).toContain('"ghost_value"');
      expect(warning).not.toContain('Ada');
      expect(warning).not.toContain(N.name);
      // A message whose every name stands for something gives no warning.
      warn.mockClear();
      resolve(`{${N.age}, select, missing {?} other {{${N.age}}}} `, {
        [AGE]: 3,
      });
      expect(warn).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });

  it('gives no warning for built-in wording that is only scanned for values', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      // Built-in wording shows contextual values, such as `count`, which the
      // place that shows it supplies; scanning a stage for values reads it,
      // and must neither warn nor need Vite's environment, which hosts such
      // as Fresco do not have.
      expect(
        showsDynamicValues({
          minNodesNotice: '{count, plural, one {# more} other {# more}}',
        }),
      ).toBe(true);
      expect(warn).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });

  it('warns of a contextual value that the place showing the wording does not supply', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      expect(resolve('Add {forgottenValue} more', {})?.text).toBe('Add  more');
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0]?.[0]).toContain('"forgottenValue"');
    } finally {
      warn.mockRestore();
    }
  });

  it('gives no warning outside development', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.stubEnv('DEV', false);
    try {
      expect(
        resolve('{ghost_in_production, select, missing {Nobody} other {}}', {})
          ?.text,
      ).toBe('Nobody');
      expect(warn).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
      warn.mockRestore();
    }
  });
});

describe('showsDynamicValues', () => {
  it('finds a value named anywhere in a stage’s text', () => {
    expect(
      showsDynamicValues({
        prompts: [{ text: { en: 'Hello', fr: `Bonjour {${N.name}}` } }],
      }),
    ).toBe(true);
    const today = dynamicValueNameFor({
      kind: 'function',
      id: testId('function today'),
    });
    expect(showsDynamicValues({ title: { en: `Since {${today}}` } })).toBe(
      true,
    );
  });

  it('finds none in text without values', () => {
    expect(
      showsDynamicValues({
        prompts: [{ text: { en: "Hello '{'there'}'" } }],
        count: 3,
      }),
    ).toBe(false);
  });

  it('finds the contextual values of built-in wording', () => {
    expect(
      showsDynamicValues({
        wording: { you: { en: '{isYou, select, true {You} other {{name}}}' } },
      }),
    ).toBe(true);
  });
});

/**
 * Authored text and a value that, joined, could read as a link: an autolink
 * written in angle brackets, or a bare address, which standard markdown leaves
 * as words.
 */
const AUTOLINK_SPLITS: readonly (readonly [string, string, string])[] = [
  ['See <https:', '//evil.example', '>'],
  ['See <', 'https://evil.example', '>'],
  ['See <https://a.example/', 'evil', '>'],
  ['Write to <ada', '@evil.example', '>'],
  ['See https:', '//evil.example', ''],
  ['See https://', 'evil.example', ''],
  ['See www.', 'evil.example', ''],
  ['Write to ada@', 'evil.example', ''],
  ['See ', 'www', '.evil.example'],
  ['See ', 'https', '://evil.example'],
  ['Write to ', 'ada', '@evil.example'],
  ['See https://a.example/', 'evil', ' now'],
];

const hrefs = (html: string): string[] =>
  Array.from(
    new DOMParser()
      .parseFromString(html, 'text/html')
      .querySelectorAll('[href]'),
    (link) => link.getAttribute('href') ?? '',
  );

/**
 * Markdown as text of several lines draws it, links included, so that a
 * test of where links lead can fail.
 */
const drawnWithLinks = (markdown: string): string =>
  renderToStaticMarkup(
    createElement(
      RenderMarkdown,
      { allowedElements: ALLOWED_MARKDOWN_SECTION_TAGS },
      markdown,
    ),
  );

/** The links the researcher's words make on their own. */
const authoredHrefs = (before: string, after: string): string[] =>
  [before, after].flatMap((text) => hrefs(drawnWithLinks(text)));

describe('markdownSource', () => {
  const HOSTILE =
    '**bold** [link](https://example.com) <img src=x> www.example.com ada@example.com\n\n# Heading\n    code';

  it('keeps the researcher’s markdown and shows a value as typed', () => {
    const source = markdownSource({
      text: '',
      parts: ['**Decline** for ', { name: 'name', text: HOSTILE }, '.'],
    });
    const html = renderToStaticMarkup(
      createElement(RenderMarkdown, null, source),
    );
    expect(html).toContain('<strong>Decline</strong>');
    expect(html.match(/<strong>/g)).toHaveLength(1);
    for (const element of ['<a', '<img', '<h1', '<pre', '<code']) {
      expect(html).not.toContain(element);
    }
    expect(getMarkdownLabelText(source)).toBe(
      `Decline for ${HOSTILE.replace(/\s+/g, ' ')}.`,
    );
  });

  it.each([
    ['[details](', '//evil.example'],
    ['[details](https:', '//evil.example'],
    ['[details](', 'https://evil.example'],
    ['[details](https://', 'evil.example'],
    ['[details](mailto:', 'evil@x.example'],
  ])('never puts a value in a link destination: %j %j', (before, value) => {
    const source = markdownSource({
      text: '',
      parts: [before, { name: 'name', text: value }, ')'],
    });
    const html = drawnWithLinks(source);
    expect(html).not.toContain('evil');
    expect(html).not.toMatch(/href="[^"]*(?:evil|%3C)/);
  });

  it('keeps a value in a link’s text, and the researcher’s destination', () => {
    const source = markdownSource({
      text: '',
      parts: ['[About ', { name: 'name', text: 'Ada' }, '](https://a.example)'],
    });
    // Text of several lines, which is drawn with its links.
    const html = renderToStaticMarkup(
      createElement(
        RenderMarkdown,
        { allowedElements: ALLOWED_MARKDOWN_SECTION_TAGS },
        source,
      ),
    );
    expect(html).toContain('href="https://a.example"');
    expect(html).toContain('>About Ada<');
  });

  it('never lets a value join the words around it into an entity or tag', () => {
    const splits: readonly (readonly [string, string, string])[] = [
      ['', 'copy', ';'],
      ['&', 'copy', ';'],
      ['&#', '169', ';'],
      ['<', 'em', '>word</em>'],
    ];
    for (const [before, value, after] of splits) {
      const source = markdownSource({
        text: '',
        parts: [before, { name: 'name', text: value }, after],
      });
      const html = renderToStaticMarkup(
        createElement(RenderMarkdown, null, source),
      );
      const label = JSON.stringify([before, value, after]);
      expect(html, label).not.toContain('©');
      expect(html, label).not.toContain('<em>');
      expect(getMarkdownLabelText(source), label).toBe(
        `${before}${value}${after}`,
      );
    }
  });

  it('never lets a value match a reference link’s label', () => {
    const definition =
      '\n\n[friend]: https://friend.example\n[my friend]: https://friend.example';
    const splits: readonly (readonly [string, string])[] = [
      ['[details][', ']'],
      ['[', ']'],
      ['[', '][]'],
      ['[details][ ', ' ]'],
      ['[details][my ', ']'],
      ['[details][', '\n]'],
    ];
    for (const [before, after] of splits) {
      const value = 'friend';
      const source = markdownSource({
        text: '',
        parts: [before, { name: 'name', text: value }, `${after}${definition}`],
      });
      const html = drawnWithLinks(source);
      const label = JSON.stringify([before, after]);
      expect(html, label).not.toContain('friend.example');
      expect(html, label).toContain('friend');
    }
  });

  it('never lets a value create, complete or change an autolink', () => {
    for (const [before, value, after] of AUTOLINK_SPLITS) {
      const source = markdownSource({
        text: '',
        parts: [before, { name: 'name', text: value }, after],
      });
      const html = drawnWithLinks(source);
      expect(hrefs(html), JSON.stringify([before, value, after])).toEqual(
        authoredHrefs(before, after),
      );
      expect(getMarkdownLabelText(source)).toBe(`${before}${value}${after}`);
    }
  });

  // What markdown shows as typed (code, an address in angle brackets) is
  // never changed by a value beside it, and a value in it shows as itself.
  it.each([
    [
      'an address in angle brackets just before a value',
      'See <https://a.example/?a=1&b=2>',
      'Ada',
      '',
      // The address as a link, its `&` as typed, then the value.
      'See https://a.example/?a=1&b=2Ada',
      ['https://a.example/?a=1&b=2'],
    ],
    ['an `&` in code', 'Type `AT&T`', 'Ada', '', 'Type AT&TAda', []],
    ['a `<` in code around a value', '`<', 'Ada', '>`', '<Ada>', []],
    ['a `[` in code around a value', 'Type `[', 'Ada', ']`', 'Type [Ada]', []],
  ])('leaves %s as typed', (_case, before, value, after, shown, links) => {
    const source = markdownSource({
      text: '',
      parts: [before, { name: 'name', text: value }, after],
    });
    const html = drawnWithLinks(source);
    expect(drawnText(html)).toBe(shown);
    expect(hrefs(html)).toEqual(links);
  });

  it('keeps the researcher’s emphasis around a value after an escaped `<`', () => {
    const source = markdownSource({
      text: '',
      parts: ['Ask **<', { name: 'name', text: 'Ada' }, '**'],
    });
    const html = renderToStaticMarkup(
      createElement(RenderMarkdown, null, source),
    );
    expect(source).toBe('Ask **\\<Ada**');
    expect(html).toContain('<strong>&lt;Ada</strong>');
  });

  it('never lets a value finish a block marker the researcher wrote', () => {
    for (const [marker, element] of [
      ['#', '<h1'],
      ['1.', '<ol'],
      ['-', '<ul'],
    ] as const) {
      const source = markdownSource({
        text: '',
        parts: [marker, { name: 'name', text: ' heading' }],
      });
      const html = renderToStaticMarkup(
        createElement(RenderMarkdown, null, source),
      );
      expect(html).not.toContain(element);
      expect(getMarkdownLabelText(source)).toBe(`${marker} heading`);
    }
  });

  it('shows a value that opens a line as typed, never as a block', () => {
    for (const value of [
      '~~~example~~~',
      '```',
      '+ item',
      '1) one',
      '#',
      '===',
      '***',
      '    indented',
    ]) {
      const source = markdownSource({
        text: '',
        parts: ['Before\n', { name: 'name', text: value }, '\nAfter'],
      });
      const page = new DOMParser().parseFromString(
        drawnWithLinks(source),
        'text/html',
      ).body;
      expect(
        Array.from(page.children, (child) => child.tagName),
        value,
      ).toEqual(['P']);
      expect(page.textContent, value).toBe(`Before\n${value.trim()}\nAfter`);
    }
  });

  it('leaves text without values as it is', () => {
    expect(markdownSource({ text: '**Decline**' })).toBe('**Decline**');
  });
});

describe('DynamicMarkdown', () => {
  it('never lets the researcher’s words place a value, even written as a character reference', () => {
    for (const forged of [
      '&#xE000;0&#xE000;',
      '&#Xe000;0&#x0E000;',
      '&#57344;0&#057344;',
    ]) {
      const html = renderToStaticMarkup(
        createElement(DynamicMarkdown, {
          parts: [`Before ${forged} and `, { name: 'name', text: 'Ada' }],
        }),
      );
      expect(html.match(/data-dynamic-value/g), forged).toHaveLength(1);
      expect(html.match(/<bdi\b[^>]*>Ada<\/bdi>/g), forged).toHaveLength(1);
      expect(html, forged).not.toContain('\u{E000}');
    }
  });

  it('never lets a value create, complete or change an autolink', () => {
    for (const [before, value, after] of AUTOLINK_SPLITS) {
      const html = renderToStaticMarkup(
        createElement(DynamicMarkdown, {
          parts: [before, { name: 'name', text: value }, after],
        }),
      );
      const label = JSON.stringify([before, value, after]);
      expect(hrefs(html), label).toEqual(authoredHrefs(before, after));
      // The value is shown, and never inside a link.
      expect(html, label).toContain('data-dynamic-value');
      expect(html, label).not.toMatch(
        /<a\b(?:(?!<\/a>)[\s\S])*data-dynamic-value/,
      );
    }
  });
});
