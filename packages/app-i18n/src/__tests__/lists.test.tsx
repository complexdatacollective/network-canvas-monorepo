// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  createAppIntl,
  createMessageError,
  defineMessage,
  FIRST_STRONG_ISOLATE as FSI,
  formatListItems,
  formatListParts,
  formatMessageError,
  POP_DIRECTIONAL_ISOLATE as PDI,
  RIGHT_TO_LEFT_ISOLATE as RLI,
} from '../messages.ts';
import { formatListNodes } from '../react.tsx';

const spanish = createAppIntl({ locale: 'es' });
const quoted = (name: string) => `«${name}»`;

/**
 * Spanish chooses the word that joins a list by the first sound of the item
 * after it: "e" for "y" before an /i/ sound ("i", "hi"), and "u" for "o"
 * before an /o/ sound ("o", "ho"). The sound is that of the words that the
 * reader sees, not of a quotation mark, an isolate or an identifier.
 */
describe('a list whose items are drawn as something other than their words', () => {
  it('chooses the words that join it by the words of each item', () => {
    expect(formatListItems(spanish, ['Ana', 'Isabel'], quoted)).toBe(
      '«Ana» e «Isabel»',
    );
    expect(formatListItems(spanish, ['Ana', 'Hilda'], quoted)).toBe(
      '«Ana» e «Hilda»',
    );
    expect(formatListItems(spanish, ['Ana', 'Juan'], quoted)).toBe(
      '«Ana» y «Juan»',
    );
    expect(
      formatListItems(spanish, ['siete', 'ocho'], quoted, {
        type: 'disjunction',
      }),
    ).toBe('«siete» u «ocho»');
    expect(
      formatListItems(spanish, ['Ana', 'Hortensia'], quoted, {
        type: 'disjunction',
      }),
    ).toBe('«Ana» u «Hortensia»');
  });

  it('isolates each item as it is drawn, as a list isolates an item', () => {
    expect(
      formatListItems(
        createAppIntl({ locale: 'en' }),
        ['أصدقاء!', 'Ann'],
        quoted,
      ),
    ).toBe(`${FSI}«أصدقاء!»${PDI} and «Ann»`);
    expect(
      formatListItems(
        createAppIntl({ locale: 'ar' }),
        ['2024', 'Ann'],
        (item) => item,
      ),
    ).toContain(`${RLI}2024${PDI}`);
  });

  it('gives each item and its place to the drawing', () => {
    expect(
      formatListParts(spanish, ['Ana', 'Isabel', 'Olga'], (item, index) => ({
        item,
        index,
      })),
    ).toEqual([
      { item: 'Ana', index: 0 },
      ', ',
      { item: 'Isabel', index: 1 },
      ' y ',
      { item: 'Olga', index: 2 },
    ]);
  });

  it('draws each item as a node, in the direction that the list isolates it in', () => {
    const { container } = render(
      <p>
        {formatListNodes(
          createAppIntl({ locale: 'es', direction: 'rtl' }),
          ['Ana', 'Isabel', '1-2'],
          (item, index, dir) => (
            <bdi dir={dir} data-index={index}>
              {item}
            </bdi>
          ),
        )}
      </p>,
    );

    expect(container.textContent).toBe('Ana, Isabel y 1-2');
    expect(
      Array.from(container.querySelectorAll('bdi'), (item) => [
        item.dataset.index,
        item.getAttribute('dir'),
      ]),
    ).toEqual([
      ['0', 'auto'],
      ['1', 'auto'],
      ['2', 'rtl'],
    ]);
    const { container: two } = render(
      <p>
        {formatListNodes(spanish, ['Ana', 'Isabel'], (item) => (
          <strong>{item}</strong>
        ))}
      </p>,
    );
    expect(two.textContent).toBe('Ana e Isabel');
  });
});

describe('a list of messages', () => {
  // An item that is a message with an isolated value in it starts with the
  // isolate, which is not a sound.
  it('chooses its words by the first word of each item, not by an isolate', () => {
    expect(spanish.formatList(['Ana', `${FSI}Isabel${PDI} a Juan`])).toBe(
      `Ana e ${FSI}Isabel${PDI} a Juan`,
    );
    expect(
      spanish.formatList(['Ana', `${FSI}Olga${PDI}`], { type: 'disjunction' }),
    ).toBe(`Ana u ${FSI}Olga${PDI}`);
  });

  it('chooses the words of an encoded list by the words of each item', () => {
    const name = defineMessage({
      id: 'test.lists.quoted',
      defaultMessage: '"{name}"',
      description: 'Test name in quotation marks.',
    });
    const sentence = defineMessage({
      id: 'test.lists.sentence',
      defaultMessage: 'Stages {names}.',
      description: 'Test sentence with a list of quoted names.',
    });
    const encoded = (names: readonly string[]) =>
      createMessageError(sentence, {
        names: {
          list: names.map((stageName) => ({
            messageError: createMessageError(name, { name: stageName }),
            words: stageName,
          })),
        },
      });
    const reader = createAppIntl({
      locale: 'es',
      messages: { [name.id]: '«{name}»', [sentence.id]: 'Etapas {names}.' },
    });

    expect(formatMessageError(encoded(['Ana', 'Isabel']), reader)).toBe(
      'Etapas «Ana» e «Isabel».',
    );
    expect(formatMessageError(encoded(['Ana', 'Hilda']), reader)).toBe(
      'Etapas «Ana» e «Hilda».',
    );
    expect(formatMessageError(encoded(['Ana', 'Juan']), reader)).toBe(
      'Etapas «Ana» y «Juan».',
    );
  });
});

/**
 * `Intl.ListFormat` gives an empty item no part of its own, so matching the
 * parts back to the items by their order would put each later item in the
 * place of the one before it.
 */
describe('a list with an empty item', () => {
  const english = createAppIntl({ locale: 'en' });

  it('keeps every item in its own place', () => {
    expect(english.formatList(['Ann', '', 'Bob'])).toBe('Ann, , and Bob');
    expect(english.formatList(['', 'Bob'])).toBe(' and Bob');
    expect(
      english
        .formatListToParts(['Ann', '', 'Bob'])
        .filter(({ type }) => type === 'element')
        .map(({ value }) => value),
    ).toEqual(['Ann', '', 'Bob']);
    expect(formatListItems(english, ['Ann', '', 'Bob'], quoted)).toBe(
      '«Ann», «», and «Bob»',
    );
    expect(
      formatListParts(english, ['Ann', '', 'Bob'], (item, index) => ({
        item,
        index,
      })).filter((part) => typeof part !== 'string'),
    ).toEqual([
      { item: 'Ann', index: 0 },
      { item: '', index: 1 },
      { item: 'Bob', index: 2 },
    ]);
    const { container } = render(
      <p>
        {formatListNodes(english, ['Ann', '', 'Bob'], (item) => (
          <b>{item}</b>
        ))}
      </p>,
    );
    expect(
      Array.from(container.querySelectorAll('b'), (b) => b.textContent),
    ).toEqual(['Ann', '', 'Bob']);
  });

  it('keeps an item whose words are only bidi formatting characters', () => {
    expect(english.formatList([`${FSI}${PDI}`, 'Bob'])).toBe(
      `${FSI}${PDI} and Bob`,
    );
  });

  it('chooses the words beside it by the items that have words', () => {
    expect(spanish.formatList(['Ana', '', 'Isabel'])).toBe('Ana,  e Isabel');
    expect(formatListItems(spanish, ['Ana', '', 'Isabel'], quoted)).toBe(
      '«Ana», «» e «Isabel»',
    );
  });
});
