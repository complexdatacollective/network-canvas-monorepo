import { describe, expect, it } from 'vitest';

import { readableDataFiles } from '../../../__tests__/dataFiles.ts';
import { withFinishStage } from '../../../__tests__/finishStage.ts';
import { parseIssues } from '../../../__tests__/schemaIssues.ts';
import {
  interfaceTextAsShown,
  interfaceTextFor,
  interfaceTextShownBy,
  withInterfaceText,
} from '../../../__tests__/suppliedWording.ts';
import { testId, withTestIds } from '../../../__tests__/testIds.ts';
import { migrateProtocol } from '../../../migration/migrate-protocol.ts';
import { createBaseProtocol } from '../../../utils/test-utils.ts';
import validateProtocol, {
  BUILT_IN_WORDING_MISSING,
} from '../../../validation/validate-protocol.ts';
import { findBuiltInWordingProblems } from '../built-in-wording.ts';
import { createDefaultFinishSessionStage } from '../finish-session-defaults.ts';
import { ProtocolSchemaV9 } from '../schema.ts';
import { completeProtocol } from './complete-localized-protocol.ts';
import { asSchema8Protocol } from './schema-8-protocol.ts';

type WordingProtocol = Parameters<typeof findBuiltInWordingProblems>[0];

type Document = Record<string, unknown> & {
  interfaceText?: Record<string, Record<string, unknown>>;
};

type Localized = {
  localization: { defaultLocale: string; locales: string[] };
};

/** The protocol holding every interface text it shows, as the interview shows it. */
const holdingAllText = (protocol: Document): Document => ({
  ...protocol,
  interfaceText: interfaceTextAsShown(
    protocol as Document & Localized,
  ) as Document['interfaceText'],
});

/** The base protocol, ending at a finish stage and holding all its interface text. */
const baseProtocol = (): Document =>
  holdingAllText(withFinishStage(createBaseProtocol()));

/** The base protocol with its name attribute required and at least two letters long. */
const withNameRules = (): Document => {
  const protocol = createBaseProtocol();
  const { person } = protocol.codebook.node;
  return holdingAllText(
    withFinishStage({
      ...protocol,
      codebook: {
        ...protocol.codebook,
        node: {
          ...protocol.codebook.node,
          person: {
            ...person,
            variables: {
              ...person.variables,
              name: {
                ...person.variables.name,
                validation: { required: true, minLength: 2 },
              },
            },
          },
        },
      },
    }),
  );
};

const interfaceTextIssues = async (
  protocol: unknown,
  options?: { draft?: boolean },
) => {
  const result = await validateProtocol(protocol, options);
  return (result.error?.issues ?? []).filter(
    ({ path }) => path[0] === 'interfaceText',
  );
};

describe('the interface text a protocol may hold', () => {
  it('accepts a protocol holding all the interface text it uses', async () => {
    expect((await validateProtocol(baseProtocol())).error?.issues).toBe(
      undefined,
    );
    expect((await validateProtocol(withNameRules())).success).toBe(true);
  });

  it('accepts a protocol with no interface text, in a default language Network Canvas supplies', async () => {
    const { interfaceText: _held, ...protocol } = baseProtocol();
    expect(
      interfaceTextShownBy(protocol as never).map(({ group }) => group),
    ).toContain('navigation');
    expect(interfaceTextFor(protocol as never)).toEqual({});

    for (const draft of [false, true]) {
      expect((await validateProtocol(protocol, { draft })).error?.issues).toBe(
        undefined,
      );
    }
    expect(ProtocolSchemaV9.safeParse(protocol).success).toBe(true);
    expect(
      findBuiltInWordingProblems(protocol as unknown as WordingProtocol),
    ).toEqual([]);
  });

  it('accepts a protocol missing a group, an entry or a button it shows', async () => {
    const protocol = withNameRules();
    delete protocol.interfaceText?.navigation;
    delete protocol.interfaceText?.validation?.required;
    delete protocol.interfaceText?.buttons?.done;

    for (const draft of [false, true]) {
      expect((await validateProtocol(protocol, { draft })).error?.issues).toBe(
        undefined,
      );
    }

    const quickAdd: Document = withTestIds(completeProtocol());
    expect(quickAdd.interfaceText?.quickAdd).toBeDefined();
    delete quickAdd.interfaceText?.quickAdd;
    expect((await validateProtocol(quickAdd)).error?.issues).toBe(undefined);
  });

  it('still refuses an unknown group or entry, and blank text', async () => {
    const group = baseProtocol();
    Object.assign(group.interfaceText ?? {}, { invented: { a: { en: 'A' } } });
    const entry = baseProtocol();
    Object.assign(entry.interfaceText?.navigation ?? {}, {
      invented: { en: 'A' },
    });
    const blank = baseProtocol();
    Object.assign(blank.interfaceText?.navigation ?? {}, { back: { en: ' ' } });

    expect(parseIssues(ProtocolSchemaV9.safeParse(group))).toEqual([
      { path: 'interfaceText', code: 'unrecognized_keys', keys: ['invented'] },
    ]);
    expect(parseIssues(ProtocolSchemaV9.safeParse(entry))).toEqual([
      {
        path: 'interfaceText.navigation',
        code: 'unrecognized_keys',
        keys: ['invented'],
      },
    ]);
    expect(parseIssues(ProtocolSchemaV9.safeParse(blank))).toEqual([
      {
        path: 'interfaceText.navigation.back.en',
        code: 'custom',
        message: 'This wording cannot be blank.',
      },
    ]);
  });

  it('reports what the interview shows and the protocol lacks, in a default language Network Canvas has no wording in', async () => {
    const swahili = { defaultLocale: 'sw', locales: ['sw'] };
    const protocol = {
      ...createBaseProtocol(),
      codebook: { node: {}, edge: {}, ego: {} },
      localization: swahili,
      stages: [
        createDefaultFinishSessionStage({
          id: testId('end'),
          localization: swahili,
        }),
      ],
    };
    const used = interfaceTextShownBy(protocol);

    expect(used.length).toBeGreaterThan(0);
    const issues = (await validateProtocol(protocol)).error?.issues.filter(
      ({ code }) => code === BUILT_IN_WORDING_MISSING,
    );
    expect(issues?.map(({ path }) => path)).toEqual(
      expect.arrayContaining(
        used.map(({ group, key }) => ['interfaceText', group, key, 'sw']),
      ),
    );
    expect((await validateProtocol(protocol, { draft: true })).success).toBe(
      true,
    );
  });

  it('accepts an entry held as undefined, as if absent', async () => {
    const { protocol } = withUndefinedText();

    for (const draft of [false, true]) {
      expect(await interfaceTextIssues(protocol, { draft })).toEqual([]);
    }
  });

  /**
   * The base protocol with Done held as undefined, and the search group held
   * as undefined: keys an object in memory may hold that a saved file drops.
   */
  const withUndefinedText = () => {
    const protocol = baseProtocol();
    const held = protocol.interfaceText ?? {};
    return {
      protocol: {
        ...protocol,
        localization: { defaultLocale: 'en', locales: ['en'] },
        interfaceText: {
          ...held,
          buttons: { ...held.buttons, done: undefined },
          search: undefined,
        },
      },
      held,
    };
  };

  it('reads an entry or a group held as undefined as holding none, and shows Network Canvas’s wording for it', () => {
    const { protocol, held } = withUndefinedText();
    const kept = interfaceTextFor(protocol);

    expect(held.buttons?.done).toBeDefined();
    expect(kept.buttons?.done).toBeUndefined();
    expect(kept.search).toBeUndefined();
    expect(withInterfaceText(protocol).interfaceText).toBeUndefined();
    expect(interfaceTextAsShown(protocol).buttons?.done).toEqual(
      held.buttons?.done,
    );
  });

  it('still accepts a group, or an entry, the protocol does not use', async () => {
    const protocol = baseProtocol();
    const unused = interfaceTextAsShown({
      ...protocol,
      localization: { defaultLocale: 'en', locales: ['en'] },
      codebook: {
        node: { person: { variables: { name: { encrypted: true } } } },
      },
    });
    expect(protocol.interfaceText?.passphrase).toBeUndefined();
    const held = {
      ...protocol,
      interfaceText: {
        ...protocol.interfaceText,
        passphrase: unused.passphrase,
        validation: { maxValue: { en: 'Must be at most {max}.' } },
      },
    };

    expect((await validateProtocol(held)).error?.issues).toBe(undefined);
  });

  it('accepts an entry with no text yet in a language Network Canvas has no wording in, while a draft', async () => {
    const japanese = { defaultLocale: 'ja', locales: ['ja'] };
    const document = {
      ...createBaseProtocol(),
      codebook: { node: {}, edge: {}, ego: {} },
      localization: japanese,
      stages: [
        createDefaultFinishSessionStage({
          id: testId('end'),
          localization: japanese,
        }),
      ],
    };
    const protocol = {
      ...document,
      interfaceText: interfaceTextAsShown(document),
    };
    expect(protocol.interfaceText.navigation?.exitInterview).toEqual({});

    expect((await validateProtocol(protocol, { draft: true })).success).toBe(
      true,
    );
  });

  it('migrates a schema 8 protocol to one that holds no interface text, as it only shows Network Canvas’s', async () => {
    const migrated = migrateProtocol(
      asSchema8Protocol(completeProtocol()),
      9,
      readableDataFiles(asSchema8Protocol(completeProtocol())),
    );

    expect(migrated.interfaceText).toBeUndefined();
    expect(interfaceTextFor(migrated)).toEqual({});
    expect(interfaceTextShownBy(migrated).length).toBeGreaterThan(0);
    expect((await validateProtocol(migrated)).error?.issues).toBe(undefined);
  });
});
