import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import {
  defaultNodeLabelText,
  type InterfaceText,
  type LocalizationDeclaration,
} from '@codaco/protocol-validation';

import { InterviewI18nProvider } from '../../i18n/InterviewI18nProvider';
import { runtimeMessages } from '../../i18n/runtimeMessages';
import { TestProtocolLocalization } from '../../interfaces/__tests__/TestProtocolLocalization';
import { useTextFormatting } from '../ProtocolLocalizationProvider';

const ENGLISH = runtimeMessages.defaultNodeLabel.defaultMessage;
const REWORDED =
  '{hasName, select, true {{name}} other {{hasLabel, select, true {{label}} other {Person {number}}}}}';

/** The default Label's message for text in `textLocale`, read as the interview reads it. */
const defaultLabelIn = (
  textLocale: string,
  {
    localization,
    interfaceText,
  }: {
    localization?: LocalizationDeclaration;
    interfaceText?: InterfaceText;
  } = {},
) => {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <InterviewI18nProvider>
      <TestProtocolLocalization
        {...(localization !== undefined && { localization })}
        {...(interfaceText !== undefined && { interfaceText })}
      >
        {children}
      </TestProtocolLocalization>
    </InterviewI18nProvider>
  );
  const { result } = renderHook(() => useTextFormatting(), { wrapper });
  return result.current.formatters.defaultNodeLabel(textLocale);
};

describe('the default Label in the interview', () => {
  it('is Network Canvas’s wording, in the names of its fixed definitions', () => {
    expect(defaultLabelIn('en')).toEqual({
      message: defaultNodeLabelText(ENGLISH),
      locale: 'en',
    });
    expect(defaultNodeLabelText(ENGLISH)).not.toContain('hasName');
  });

  it('is the protocol’s rewording, where it rewords it', () => {
    expect(
      defaultLabelIn('en', {
        interfaceText: { messages: { defaultNodeLabel: { en: REWORDED } } },
      }),
    ).toEqual({ message: defaultNodeLabelText(REWORDED), locale: 'en' });
  });

  it('is read for each language of text separately, from one set of formatters', () => {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <InterviewI18nProvider>
        <TestProtocolLocalization
          localization={{ defaultLocale: 'en', locales: ['en', 'fr'] }}
          interfaceText={{ messages: { defaultNodeLabel: { fr: REWORDED } } }}
        >
          {children}
        </TestProtocolLocalization>
      </InterviewI18nProvider>
    );
    const { result } = renderHook(() => useTextFormatting(), { wrapper });
    const { formatters } = result.current;
    expect(formatters.defaultNodeLabel('fr')).toEqual({
      message: defaultNodeLabelText(REWORDED),
      locale: 'fr',
    });
    expect(formatters.defaultNodeLabel('en')).toEqual({
      message: defaultNodeLabelText(ENGLISH),
      locale: 'en',
    });
    // Each language is still its own on a second reading.
    expect(formatters.defaultNodeLabel('fr')?.locale).toBe('fr');
  });

  it('is Network Canvas’s wording in the fallback language, where it supplies none in the protocol’s', () => {
    expect(
      defaultLabelIn('hu', {
        localization: {
          defaultLocale: 'hu',
          locales: ['hu'],
          fallbackLocale: 'en',
        },
      }),
    ).toEqual({ message: defaultNodeLabelText(ENGLISH), locale: 'en' });
  });

  it('is the English message outside an interview', () => {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <InterviewI18nProvider>{children}</InterviewI18nProvider>
    );
    const { result } = renderHook(() => useTextFormatting(), { wrapper });
    expect(result.current.formatters.defaultNodeLabel('fr')).toEqual({
      message: defaultNodeLabelText(ENGLISH),
      locale: 'en',
    });
  });
});
