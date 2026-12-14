import { describe, expect, it } from 'vitest';

import { createEmptyProtocol } from '@codaco/protocol-builder-core/empty-protocol';

import { checkProtocol } from '../useProtocolValidation.ts';

describe('checkProtocol', () => {
  it('passes a protocol that can be handed over', async () => {
    expect(await checkProtocol(createEmptyProtocol({ name: 'Study' }))).toEqual(
      {
        status: 'valid',
        issues: [],
      },
    );
  });

  it('reports what stops a protocol being handed over, though the schema allows it', async () => {
    const protocol = createEmptyProtocol({
      name: 'Study',
      localization: { defaultLocale: 'sw', locales: ['sw'] },
    });

    const validation = await checkProtocol(protocol);

    expect(validation.status).toBe('invalid');
    expect(validation.issues).toContainEqual(
      expect.objectContaining({
        kind: 'release',
        path: ['localization', 'fallbackLocale'],
        message: expect.stringContaining('must name a fallback language'),
      }),
    );
  });
});
