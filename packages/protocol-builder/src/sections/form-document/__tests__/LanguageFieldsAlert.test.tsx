import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ecosystemLocales, loadCatalog } from '@codaco/app-i18n/locales';
import { AppI18nProvider } from '@codaco/app-i18n/react';
import { fieldBlockMarkdown } from '@codaco/protocol-validation';

import { protocolBuilderCatalogLoaders } from '../../../locales/catalogs.ts';
import { LanguageFieldsAlert } from '../LanguageFieldsAlert.tsx';

const spanishMessages = await loadCatalog('es', protocolBuilderCatalogLoaders);

const BILINGUAL = {
  defaultLocale: 'en-US',
  locales: ['en-US', 'es'],
} as const;

/**
 * The note about a Spanish form that leaves out every field of the English
 * one, whose attributes are called `names`, read in Spanish.
 */
const noteFor = (names: readonly string[]) => {
  const fields = names.map((_, index) => ({
    id: `field-${index}`,
    variable: `variable-${index}`,
  }));
  const { container } = render(
    <AppI18nProvider
      locale="es"
      locales={ecosystemLocales}
      messages={spanishMessages}
    >
      <LanguageFieldsAlert
        fields={fields}
        content={{
          'en-US': fields.map(({ id }) => fieldBlockMarkdown(id)).join('\n\n'),
          'es': 'Un formulario sin preguntas.',
        }}
        locale="es"
        localization={BILINGUAL}
        variables={Object.fromEntries(
          names.map((name, index) => [
            `variable-${index}`,
            { name, type: 'text' as const },
          ]),
        )}
      />
    </AppI18nProvider>,
  );
  return container.querySelector('[data-language-fields] p')?.textContent;
};

describe('the note about the fields that a language leaves out', () => {
  // The list's words are chosen by the names that the pills show, not by the
  // attributes' identifiers: Spanish "e" before an /i/ sound.
  it('joins the attributes by the names that it shows', () => {
    expect(noteFor(['Ana', 'Isabel'])).toContain('Ana e Isabel');
    expect(noteFor(['Ana', 'Hilario'])).toContain('Ana e Hilario');
    expect(noteFor(['Ana', 'Juan'])).toContain('Ana y Juan');
  });
});
