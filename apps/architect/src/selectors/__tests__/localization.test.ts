import { describe, expect, it } from 'vitest';

import {
  createProtocolObjectId,
  type CurrentProtocol,
} from '@codaco/protocol-validation';
import { testProtocol } from '~/__tests__/helpers';
import { setActiveProtocol } from '~/ducks/modules/activeProtocol';
import { rootReducer } from '~/ducks/modules/root';

import { getHasMissingTranslations } from '../issues';
import { getStageList } from '../protocol';

const stateIn = (localization: CurrentProtocol['localization']) =>
  rootReducer(
    undefined,
    setActiveProtocol(
      testProtocol({
        localization,
        stages: [
          {
            id: createProtocolObjectId(),
            type: 'Information',
            label: 'Welcome',
            content: { en: '# Hello' },
          },
        ],
      }),
    ),
  );

describe('getHasMissingTranslations()', () => {
  it('is true only where a declared language has no translation', () => {
    expect(
      getHasMissingTranslations(
        stateIn({ defaultLocale: 'en', locales: ['en'] }),
      ),
    ).toBe(false);
    expect(
      getHasMissingTranslations(
        stateIn({ defaultLocale: 'en', locales: ['en', 'fr'] }),
      ),
    ).toBe(true);
  });
});

describe('getStageList()', () => {
  it('labels each stage with its name, whatever the protocol’s default language is', () => {
    expect(
      getStageList(stateIn({ defaultLocale: 'fr', locales: ['en', 'fr'] })).map(
        ({ label }) => label,
      ),
    ).toEqual(['Welcome']);
  });
});
