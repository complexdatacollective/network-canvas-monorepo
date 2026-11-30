import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { ecosystemLocales } from '@codaco/app-i18n/locales';
import { AppI18nProvider } from '@codaco/app-i18n/react';
import type {
  DynamicValueRole,
  DynamicValueSiteContext,
} from '@codaco/protocol-validation';

import { ProtocolLocalizationProvider } from '../../../localization/ProtocolLocalization.tsx';
import { testId } from '../../../testing/testId.ts';
import type { DynamicMessageSite } from '../messageSite.ts';
import { useEditorEnvironment } from '../useEditorEnvironment.ts';

const NICKNAME = testId('dynamic/nickname');

const wrapper = ({ children }: { children: ReactNode }) => (
  <AppI18nProvider locale="en" locales={ecosystemLocales}>
    <ProtocolLocalizationProvider
      localization={{ defaultLocale: 'en', locales: ['en'] }}
    >
      {children}
    </ProtocolLocalizationProvider>
  </AppI18nProvider>
);

/** Text about a node whose type has one dynamic attribute, named `name`. */
const siteWith = (name: string): DynamicMessageSite => {
  const context: DynamicValueSiteContext = {
    roles: new Set<DynamicValueRole>(['node']),
    variablesFor: () => ({}),
    dynamicAttributesFor: (role) =>
      role === 'node' ? { [NICKNAME]: { name } } : undefined,
  };
  return { context };
};

const NO_EDITORS = { version: () => null, number: () => null };

describe('useEditorEnvironment', () => {
  it('redraws the pills when a dynamic attribute of the codebook is renamed', () => {
    const { result, rerender } = renderHook(
      ({ site }: { site: DynamicMessageSite }) =>
        useEditorEnvironment({
          site,
          locale: 'en',
          readOnly: false,
          editors: NO_EDITORS,
        }),
      { wrapper, initialProps: { site: siteWith('Nickname') } },
    );
    const before = result.current.pillLabelsKey;

    rerender({ site: siteWith('Nickname') });
    expect(result.current.pillLabelsKey).toBe(before);

    rerender({ site: siteWith('Pet name') });
    expect(result.current.pillLabelsKey).not.toBe(before);
  });
});
