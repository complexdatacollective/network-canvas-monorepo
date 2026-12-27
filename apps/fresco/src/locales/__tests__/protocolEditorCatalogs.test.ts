import { describe, expect, it } from 'vitest';

import { frescoCatalogSource } from '~/src/locales/catalogs';
import { protocolEditorCatalogSource } from '~/src/locales/protocolEditorCatalogs';

const hasMessagesOf = (messages: object, area: string) =>
  Object.keys(messages).some((id) => id.startsWith(`${area}.`));

describe('the messages of the protocol editor', () => {
  it('are not in the catalog of every other page', async () => {
    const messages = await frescoCatalogSource.load('es');
    expect(hasMessagesOf(messages, 'fresco')).toBe(true);
    expect(hasMessagesOf(messages, 'protocolBuilder')).toBe(false);
  });

  it('are in the catalog of the protocol editor, with those around it', async () => {
    const messages = await protocolEditorCatalogSource.load('es');
    for (const area of ['protocolBuilder', 'fresco', 'frescoUi']) {
      expect(hasMessagesOf(messages, area), area).toBe(true);
    }
  });
});
