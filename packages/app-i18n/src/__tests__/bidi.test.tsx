// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { ecosystemLocales, pseudoAppLocales } from '../locales.ts';
import {
  createAppIntl,
  FIRST_STRONG_ISOLATE as FSI,
  isolateDirection,
  isolatedText,
  isolateValue,
  joinNameSteps,
  LEFT_TO_RIGHT_ISOLATE as LRI,
  POP_DIRECTIONAL_ISOLATE as PDI,
  RIGHT_TO_LEFT_ISOLATE as RLI,
  withoutBidiFormatting,
  withoutIsolates,
} from '../messages.ts';
import { createPseudoIntl } from '../pseudo.ts';
import {
  AppDirectionOverride,
  AppI18nProvider,
  AppIntlOverlay,
  AppMessage,
  useAppIntl,
} from '../react.tsx';

const JOINED = {
  id: 'demo.joined',
  defaultMessage: 'You joined {teamName} as {role}',
  description: 'Test message with two text values.',
};

const JOINED_AR = 'انضممت إلى {teamName} بصفة {role}';

const isolated = (value: string) => `${FSI}${value}${PDI}`;

describe('bidi isolation of interpolated values', () => {
  it('isolates every text value in an Arabic message', () => {
    const intl = createAppIntl({
      locale: 'ar',
      messages: { [JOINED.id]: JOINED_AR },
    });
    expect(
      intl.formatMessage(JOINED, { teamName: 'team-b!', role: 'Group (B).' }),
    ).toBe(`انضممت إلى ${isolated('team-b!')} بصفة ${isolated('Group (B).')}`);
  });

  it('isolates values in a message Arabic falls back to English for', () => {
    // A sparse catalog leaves this message to its English default, but the
    // sentence is still shown inside a right-to-left interface.
    const intl = createAppIntl({ locale: 'ar', messages: {} });
    expect(
      intl.formatMessage(JOINED, { teamName: 'Wave 2', role: 'admin' }),
    ).toBe(`You joined ${isolated('Wave 2')} as ${isolated('admin')}`);
  });

  it('leaves English output byte for byte unchanged', () => {
    const intl = createAppIntl({ locale: 'en' });
    expect(
      intl.formatMessage(JOINED, { teamName: 'team-b!', role: 'Group (B).' }),
    ).toBe('You joined team-b! as Group (B).');
  });

  it('isolates a right-to-left value in an English sentence', () => {
    const intl = createAppIntl({ locale: 'en' });
    expect(
      intl.formatMessage(JOINED, { teamName: 'فريق ٢', role: 'admin' }),
    ).toBe(`You joined ${isolated('فريق ٢')} as admin`);
  });

  it('chooses a select arm by the value itself, and isolates where it is shown', () => {
    const intl = createAppIntl({ locale: 'ar' });
    const message = {
      id: 'demo.role',
      defaultMessage:
        '{role, select, admin {مشرف} other {عضو}}: {role} — {name}',
      description: 'Test message using one value as a select and as text.',
    };
    expect(intl.formatMessage(message, { role: 'admin', name: 'Ann!' })).toBe(
      `مشرف: ${isolated('admin')} — ${isolated('Ann!')}`,
    );
  });

  it('isolates text inside plural arms but never numbers', () => {
    const intl = createAppIntl({ locale: 'ar' });
    const message = {
      id: 'demo.moved',
      defaultMessage:
        '{total, plural, one {نقل {name}} other {نقل {name} إلى {position} من {total, number}}}',
      description: 'Test message with text and numbers inside plural arms.',
    };
    const formatted = intl.formatMessage(message, {
      name: 'Wave 2',
      position: 3,
      total: 5,
    });
    expect(formatted).toBe(
      `نقل ${isolated('Wave 2')} إلى 3 من ${new Intl.NumberFormat('ar').format(5)}`,
    );
  });

  it('carries the isolates into rich-text chunks', () => {
    const intl = createAppIntl({ locale: 'ar' });
    const message = {
      id: 'demo.rich',
      defaultMessage: 'مرحبا <b>{name}</b>',
      description: 'Test message with a value inside a tag.',
    };
    const chunksSeen: unknown[][] = [];
    intl.formatMessage(message, {
      name: 'team-b!',
      b: (chunks: string[]) => {
        chunksSeen.push(chunks);
        return `[${chunks.join('')}]`;
      },
    });
    expect(chunksSeen.flat().join('')).toBe(isolated('team-b!'));
  });

  it('falls back to the English default when the translation fails to format', () => {
    // The translation parses but needs a `b` tag the caller does not supply,
    // so react-intl reports it and formats the English default instead. That
    // fallback must survive the rewrite.
    const message = {
      id: 'demo.hello',
      defaultMessage: 'Hello {name}',
      description: 'Test message whose translation needs a tag.',
    };
    const onError = vi.fn();
    const intl = createAppIntl({
      locale: 'ar',
      messages: { [message.id]: 'مرحبا <b>{name}</b>' },
      onError,
    });
    expect(intl.formatMessage(message, { name: 'Ann!' })).toBe(
      `Hello ${isolated('Ann!')}`,
    );
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('falls back to the English default for an empty translation', () => {
    const intl = createAppIntl({
      locale: 'ar',
      messages: { [JOINED.id]: '' },
    });
    expect(intl.formatMessage(JOINED, { teamName: 'x', role: 'y' })).toBe(
      `You joined ${isolated('x')} as ${isolated('y')}`,
    );
  });

  it('keeps the catalog of one formatter out of the next message', () => {
    // A translation used for one message must not answer for another id.
    const intl = createAppIntl({
      locale: 'ar',
      messages: { [JOINED.id]: JOINED_AR },
    });
    intl.formatMessage(JOINED, { teamName: 'a', role: 'b' });
    const other = {
      id: 'demo.other',
      defaultMessage: 'Other {name}',
      description: 'Test message with no translation.',
    };
    expect(intl.formatMessage(other, { name: 'x' })).toBe(
      `Other ${isolated('x')}`,
    );
  });

  it('isolates words joined outside a message as a message isolates its values', () => {
    const english = createAppIntl({ locale: 'en' });
    const arabic = createAppIntl({ locale: 'ar' });
    const label = 'شخصيا، كل يوم.';

    expect(
      english.formatList([isolateValue(english, label), 'Ann!'], {
        type: 'conjunction',
      }),
    ).toBe(`${isolated(label)} and Ann!`);
    expect(isolateValue(arabic, 'Ann!')).toBe(isolated('Ann!'));
    expect(isolateValue(arabic, '')).toBe('');
  });

  it('isolates values under the right-to-left pseudo-locale', () => {
    const intl = createPseudoIntl({ locale: 'ar-XB' });
    const formatted = intl.formatMessage(JOINED, {
      teamName: 'team-b!',
      role: 'admin',
    });
    expect(formatted).toContain(isolated('team-b!'));
    expect(formatted).toContain(isolated('admin'));
  });

  it('isolates by the direction the provider shows the language in', () => {
    function Joined() {
      const intl = useAppIntl();
      return (
        <p>
          {intl.formatMessage(JOINED, { teamName: 'team-b!', role: 'admin' })}
        </p>
      );
    }
    const tree = (children: ReactNode) => (
      <AppI18nProvider
        locale="en"
        locales={[...ecosystemLocales, ...pseudoAppLocales]}
        manageDocument={false}
      >
        {children}
      </AppI18nProvider>
    );

    const { container, rerender } = render(tree(<Joined />));
    expect(screen.getByText(/You joined/).textContent).toBe(
      'You joined team-b! as admin',
    );

    rerender(
      <AppDirectionOverride direction="rtl">
        {tree(
          <AppMessage
            message={JOINED}
            values={{ teamName: 'team-b!', role: 'admin' }}
          />,
        )}
      </AppDirectionOverride>,
    );
    expect(container.textContent).toBe(
      `You joined ${isolated('team-b!')} as ${isolated('admin')}`,
    );
  });
});

describe('isolation by the direction the formatter shows its text in', () => {
  it('isolates joined words by the direction it is given, not by the locale', () => {
    const englishRtl = createAppIntl({ locale: 'en', direction: 'rtl' });
    expect(englishRtl.direction).toBe('rtl');
    expect(isolateValue(englishRtl, 'Ann!')).toBe(isolated('Ann!'));
    expect(joinNameSteps(englishRtl, ['Stage 2', 'Prompt 1!'])).toBe(
      `${isolated('Stage 2')} › ${isolated('Prompt 1!')}`,
    );

    const arabicLtr = createAppIntl({ locale: 'ar', direction: 'ltr' });
    expect(arabicLtr.direction).toBe('ltr');
    expect(isolateValue(arabicLtr, 'Ann!')).toBe('Ann!');
  });

  it("takes the locale's own direction by default", () => {
    expect(createAppIntl({ locale: 'en' }).direction).toBe('ltr');
    expect(createAppIntl({ locale: 'ar' }).direction).toBe('rtl');
  });

  it('keeps the direction under the pseudo-locales', () => {
    const intl = createPseudoIntl({ locale: 'en-XA', direction: 'rtl' });
    expect(intl.direction).toBe('rtl');
    expect(isolateValue(intl, 'Ann!')).toBe(isolated('Ann!'));
  });

  it('isolates joined words by the direction the provider shows the language in', () => {
    function Steps() {
      return <p>{joinNameSteps(useAppIntl(), ['Stage 2', 'Prompt 1!'])}</p>;
    }
    const expected = `${isolated('Stage 2')} › ${isolated('Prompt 1!')}`;
    const { container, rerender } = render(
      <AppDirectionOverride direction="rtl">
        <AppI18nProvider
          locale="en"
          locales={ecosystemLocales}
          manageDocument={false}
        >
          <Steps />
        </AppI18nProvider>
      </AppDirectionOverride>,
    );
    expect(container.textContent).toBe(expected);

    rerender(
      <AppDirectionOverride direction="rtl">
        <AppI18nProvider
          locale="en"
          locales={ecosystemLocales}
          manageDocument={false}
        >
          <AppIntlOverlay override={() => undefined}>
            <Steps />
          </AppIntlOverlay>
        </AppI18nProvider>
      </AppDirectionOverride>,
    );
    expect(container.textContent).toBe(expected);
  });
});

describe('isolation of list items', () => {
  it('isolates a right-to-left item on its own in an English list', () => {
    const english = createAppIntl({ locale: 'en' });
    expect(english.formatList(['أصدقاء!', 'Ann'])).toBe(
      `${isolated('أصدقاء!')} and Ann`,
    );
    expect(english.formatList(['Ann', 'زملاء', 'Bob'])).toBe(
      `Ann, ${isolated('زملاء')}, and Bob`,
    );
  });

  it('leaves an English list of left-to-right items byte for byte unchanged', () => {
    const english = createAppIntl({ locale: 'en' });
    expect(english.formatList(['team-b!', 'Wave 2', 'Ann'])).toBe(
      'team-b!, Wave 2, and Ann',
    );
    expect(english.formatList(['Ann', 'Bob'], { type: 'disjunction' })).toBe(
      'Ann or Bob',
    );
  });

  it('isolates every item of an Arabic list', () => {
    const arabic = createAppIntl({ locale: 'ar' });
    const formatted = arabic.formatList(['team-b!', 'Wave 2']);
    expect(formatted).toContain(isolated('team-b!'));
    expect(formatted).toContain(isolated('Wave 2'));
    expect(
      arabic
        .formatListToParts(['team-b!', 'Wave 2'])
        .filter((part) => part.type === 'element')
        .map((part) => part.value),
    ).toEqual([isolated('team-b!'), isolated('Wave 2')]);
  });

  it('isolates the items of a list by the direction it is given', () => {
    const englishRtl = createAppIntl({ locale: 'en', direction: 'rtl' });
    expect(englishRtl.formatList(['team-b!', 'Ann'])).toBe(
      `${isolated('team-b!')} and ${isolated('Ann')}`,
    );
  });

  it('chooses the words of the list by the plain items', () => {
    // Spanish writes "e" before a word that begins with an "i" sound, and
    // "u" before one that begins with an "o" sound: an isolate in front of
    // the item would hide it, and give "y" and "o".
    const spanishRtl = createAppIntl({ locale: 'es', direction: 'rtl' });
    expect(spanishRtl.formatList(['Ana', 'Isabel'])).toBe(
      `${isolated('Ana')} e ${isolated('Isabel')}`,
    );
    expect(
      spanishRtl.formatList(['siete', 'ocho'], { type: 'disjunction' }),
    ).toBe(`${isolated('siete')} u ${isolated('ocho')}`);
  });

  it('keeps a rich item as it is among isolated string items', () => {
    const arabic = createAppIntl({ locale: 'ar' });
    const node = <b key="b">Bob</b>;
    const formatted = arabic.formatList(['Ann!', node]);
    expect(Array.isArray(formatted)).toBe(true);
    const items = formatted as readonly unknown[];
    expect(items[0]).toBe(`${isolated('Ann!')} و`);
    expect(items[1]).toBe(node);
  });

  it('does not isolate an item, or a message value, a second time', () => {
    const english = createAppIntl({ locale: 'en' });
    const arabic = createAppIntl({ locale: 'ar' });
    expect(isolateValue(english, isolateValue(english, 'أصدقاء'))).toBe(
      isolated('أصدقاء'),
    );
    expect(isolateValue(arabic, isolateValue(arabic, 'Ann!'))).toBe(
      isolated('Ann!'),
    );

    // A list of isolated names, put into an English sentence, has no
    // right-to-left text of its own left to isolate.
    const list = english.formatList(['أصدقاء!', 'Ann']);
    expect(
      english.formatMessage(JOINED, { teamName: list, role: 'admin' }),
    ).toBe(`You joined ${isolated('أصدقاء!')} and Ann as admin`);
  });
});

describe('isolation of text with no direction of its own', () => {
  // How Arabic words a function rule: '{function} {comparison}', two values
  // and a space between them, with nothing of its own that has a direction.
  const FUNCTION_COMPARISON = {
    id: 'demo.functionComparison',
    defaultMessage: '{function} {comparison}',
    description: 'Test message made only of two values.',
  };
  const arabic = createAppIntl({ locale: 'ar' });
  const english = createAppIntl({ locale: 'en' });

  it('isolates a message made only of values right to left in an Arabic list', () => {
    const rule = arabic.formatMessage(FUNCTION_COMPARISON, {
      function: 'رقم العقدة',
      comparison: 'أكبر من',
    });
    expect(rule).toBe(`${isolated('رقم العقدة')} ${isolated('أكبر من')}`);

    // A first-strong isolate finds no strong character outside the isolates
    // inside it, and so would show the two parts left to right: the
    // comparison first, for someone who reads from the right.
    expect(arabic.formatList([rule, 'العمر أكبر من ٣٠'])).toBe(
      `${RLI}${rule}${PDI} و${isolated('العمر أكبر من ٣٠')}`,
    );
    expect(
      arabic
        .formatListToParts([rule])
        .filter((part) => part.type === 'element')
        .map((part) => part.value),
    ).toEqual([`${RLI}${rule}${PDI}`]);
  });

  it('isolates a value made only of values, or only of digits, in the direction of the sentence', () => {
    const intl = createAppIntl({
      locale: 'ar',
      messages: { [JOINED.id]: JOINED_AR },
    });
    const rule = arabic.formatMessage(FUNCTION_COMPARISON, {
      function: 'Node number',
      comparison: 'is greater than',
    });
    expect(intl.formatMessage(JOINED, { teamName: rule, role: '3' })).toBe(
      `انضممت إلى ${RLI}${rule}${PDI} بصفة ${RLI}3${PDI}`,
    );
    expect(isolateValue(arabic, '3')).toBe(`${RLI}3${PDI}`);

    // In an English sentence only right-to-left text is isolated, and
    // Arabic digits are right-to-left text without a direction of their
    // own.
    expect(
      english.formatMessage(JOINED, { teamName: '٣٠', role: 'admin' }),
    ).toBe(`You joined ${LRI}٣٠${PDI} as admin`);
  });

  it('keeps a first-strong isolate for text that has a direction of its own', () => {
    expect(isolateValue(arabic, '3 Ann')).toBe(isolated('3 Ann'));
    expect(isolateValue(arabic, `${isolated('x')} م`)).toBe(
      isolated(`${isolated('x')} م`),
    );
    expect(isolateValue(english, '٣٠ يوم')).toBe(isolated('٣٠ يوم'));
    // A neutral modifier letter, such as the stress mark, is not strong.
    expect(isolateValue(arabic, 'ˈ')).toBe(`${RLI}ˈ${PDI}`);
  });

  it('does not isolate text a second time whatever its isolate', () => {
    const once = isolateValue(arabic, '3');
    expect(isolateValue(arabic, once)).toBe(once);
    expect(arabic.formatList([once])).toBe(once);
    expect(isolateValue(english, `${LRI}٣٠${PDI}`)).toBe(`${LRI}٣٠${PDI}`);
  });

  it('removes every isolate from text used as data', () => {
    expect(withoutIsolates(`${RLI}${isolated('a')} ${LRI}3${PDI}${PDI}`)).toBe(
      'a 3',
    );
  });
});

describe('isolateDirection', () => {
  // A value shown as an element in place of isolated text has to be laid out
  // as the text is: an element's direction for each isolate it could open.
  const ELEMENT_DIRECTION = { [FSI]: 'auto', [RLI]: 'rtl', [LRI]: 'ltr' };
  const values = [
    'Ann',
    'سعيد',
    '3+',
    '1-2',
    '1.',
    '٣٠',
    '3 Ann',
    '',
    isolated('سعيد'),
    `${RLI}3${PDI}`,
  ];

  for (const direction of ['ltr', 'rtl'] as const) {
    it(`gives an element the direction of the isolate that text opens with, in a ${direction} sentence`, () => {
      expect(
        values.map((value) => {
          const text = isolatedText(value, direction);
          const opening = text === value ? undefined : text.charAt(0);
          return opening === undefined
            ? direction
            : ELEMENT_DIRECTION[opening as keyof typeof ELEMENT_DIRECTION];
        }),
      ).toEqual(values.map((value) => isolateDirection(value, direction)));
    });
  }

  it('lays a value with no direction of its own out in the direction of a right-to-left sentence', () => {
    expect(isolateDirection('3+', 'rtl')).toBe('rtl');
    expect(isolateDirection('1.', 'rtl')).toBe('rtl');
    expect(isolateDirection('Ann', 'rtl')).toBe('auto');
    expect(isolateDirection('سعيد', 'rtl')).toBe('auto');
    expect(isolateDirection('3+', 'ltr')).toBe('ltr');
    expect(isolateDirection('٣٠', 'ltr')).toBe('ltr');
    expect(isolateDirection('سعيد', 'ltr')).toBe('auto');
  });
});

describe('withoutBidiFormatting', () => {
  it('removes every bidi formatting character and nothing else', () => {
    const marks = [
      '\u061C',
      '\u200E',
      '\u200F',
      '\u202A',
      '\u202B',
      '\u202C',
      '\u202D',
      '\u202E',
      '\u2066',
      '\u2067',
      '\u2068',
      '\u2069',
    ];
    expect(
      withoutBidiFormatting(`${marks.join('')}مرحبا P-007 ${isolated('Ada')}`),
    ).toBe('مرحبا P-007 Ada');
    // Neighbours of the set that are text, not formatting: the zero-width
    // joiners Arabic shaping needs, and the word joiner.
    expect(withoutBidiFormatting('\u200C\u200D\u2060')).toBe(
      '\u200C\u200D\u2060',
    );
  });
});
