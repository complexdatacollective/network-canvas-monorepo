import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { CurrentProtocol } from '@codaco/protocol-validation';

import Contents from '../Contents';
import InterfaceText from '../InterfaceText';
import SummaryContext from '../SummaryContext';

const protocolWith = (interfaceText: unknown) =>
  ({
    schemaVersion: 9,
    name: 'Wording protocol',
    localization: { defaultLocale: 'en', locales: ['en'] },
    codebook: { node: {}, edge: {}, ego: {} },
    assetManifest: {},
    stages: [],
    interfaceText,
  }) as unknown as CurrentProtocol;

const renderWith = (protocol: CurrentProtocol, children: React.ReactNode) =>
  render(
    <SummaryContext.Provider
      value={{ protocol, protocolName: protocol.name, index: [] } as never}
    >
      {children}
    </SummaryContext.Provider>,
  );

const withText = protocolWith({
  // Stored out of the wording's own order, which the summary restores.
  validation: {
    maxLength: {
      en: '{max, plural, one {Enter at most # character.} other {Enter at most # characters.}}',
    },
  },
  navigation: { continue: { en: 'Carry on' } },
});

/** The table row whose label is `label`, so its value can be checked. */
const rowFor = (label: string) => {
  const row = screen.getByText(label).closest('tr');
  if (!(row instanceof HTMLElement)) throw new Error(`No row for ${label}`);
  return row;
};

describe('Protocol Summary interview wording', () => {
  it('lists each group and entry by the names the translation table gives them', () => {
    renderWith(withText, <InterfaceText />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Interview wording' }),
    ).toBeVisible();
    expect(
      screen.getByRole('heading', {
        level: 2,
        name: 'Interview navigation',
      }),
    ).toBeVisible();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Validation messages' }),
    ).toBeVisible();
    expect(screen.getByText('Continue button')).toBeVisible();
    expect(screen.getByText('Too long message')).toBeVisible();
    // The wording's order: the navigation group before the validation group.
    const headings = screen
      .getAllByRole('heading', { level: 2 })
      .map((heading) => heading.textContent);
    expect(headings).toEqual(['Interview navigation', 'Validation messages']);
  });

  // Safari before 17.4 has no Map.groupBy, and Architect supports Safari 16.4.
  it('groups the wording without Map.groupBy', () => {
    const groupBy = Object.getOwnPropertyDescriptor(Map, 'groupBy');
    Reflect.deleteProperty(Map, 'groupBy');
    try {
      renderWith(withText, <InterfaceText />);
      expect(
        screen
          .getAllByRole('heading', { level: 2 })
          .map((heading) => heading.textContent),
      ).toEqual(['Interview navigation', 'Validation messages']);
    } finally {
      if (groupBy) Object.defineProperty(Map, 'groupBy', groupBy);
    }
  });

  it('prints a plain entry as it is written', () => {
    renderWith(withText, <InterfaceText />);

    expect(rowFor('Continue button')).toHaveTextContent('Carry on');
  });

  it('prints the screen error message formatted, as the interview shows it', () => {
    renderWith(
      protocolWith({
        messages: {
          stageError: {
            en: 'Something went wrong. **Please** [contact us](https://example.com/help).',
          },
        },
      }),
      <InterfaceText />,
    );

    const row = rowFor('Screen error message');
    expect(row).not.toHaveTextContent('**');
    expect(within(row).getByText('Please').tagName).toBe('STRONG');
    expect(within(row).getByText('contact us')).toBeVisible();
  });

  it('prints a message with arguments as a line for each version, not the syntax it is stored in', () => {
    renderWith(withText, <InterfaceText />);

    const row = rowFor('Too long message');
    expect(row).not.toHaveTextContent('{max, plural');
    const versions = [...row.querySelectorAll('[data-version-summary]')];
    expect(versions.map((version) => version.textContent)).toEqual([
      'When it is 1Enter at most Maximum character.',
      'When it is 0, 2, 3, …Enter at most Maximum characters.',
    ]);
    for (const version of versions) {
      expect(version.querySelector('[data-token]')).toHaveAttribute(
        'data-token',
        'max',
      );
    }
  });

  it('prints nothing for a protocol that contains no interview wording', () => {
    const { container } = renderWith(
      protocolWith(undefined),
      <InterfaceText />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it('is linked from the contents only when it is printed', () => {
    const { unmount } = renderWith(withText, <Contents />);
    expect(
      screen.getByRole('link', { name: 'Interview wording' }),
    ).toHaveAttribute('href', '#interface-text');
    unmount();

    renderWith(protocolWith(undefined), <Contents />);
    expect(
      screen.queryByRole('link', { name: 'Interview wording' }),
    ).toBeNull();
  });
});
