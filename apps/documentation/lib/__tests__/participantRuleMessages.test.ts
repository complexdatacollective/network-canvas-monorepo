// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * The Piped Text page quotes, in its table of problems, the messages that
 * Architect shows when a string uses a rule about whether the node is the
 * participant where it cannot. A researcher finds the row by the message on
 * the screen, so each quoted message must be one that the code still
 * produces: the Architect catalog's English message, or a message written in
 * schema 9's validation source. A message that the code changed or removed
 * leaves a row that describes a rule that no longer applies.
 */

const repoRoot = fileURLToPath(new URL('../../../../', import.meta.url));

const pipedTextPage = join(
  repoRoot,
  'apps/documentation/docs/design-protocols/key-concepts/piped-text.en.mdx',
);
const architectCatalog = join(
  repoRoot,
  'packages/protocol-builder/src/locales/en.json',
);
const schemaSourceDir = join(
  repoRoot,
  'packages/protocol-validation/src/schemas/9',
);

type CatalogEntry = { defaultMessage?: unknown };

const isCatalogEntry = (value: unknown): value is CatalogEntry =>
  typeof value === 'object' && value !== null;

const catalogMessages = (): string[] => {
  const catalog: unknown = JSON.parse(readFileSync(architectCatalog, 'utf8'));
  if (typeof catalog !== 'object' || catalog === null) return [];
  return Object.values(catalog).flatMap((entry: unknown) =>
    isCatalogEntry(entry) && typeof entry.defaultMessage === 'string'
      ? [entry.defaultMessage]
      : [],
  );
};

const schemaSource = (): string =>
  readdirSync(schemaSourceDir)
    .filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts'))
    .map((name) => readFileSync(join(schemaSourceDir, name), 'utf8'))
    .join('\n');

// The first bold passage of each row of a table, which is the message.
const quotedParticipantMessages = (): string[] =>
  readFileSync(pipedTextPage, 'utf8')
    .split('\n')
    .flatMap((line) => {
      const match = /^\| \*\*(.+?)\*\*/u.exec(line);
      const message = match?.[1];
      return message !== undefined &&
        /whether (?:a|the) node is the participant/u.test(message)
        ? [message]
        : [];
    });

describe('the participant rule messages quoted on the Piped Text page', () => {
  it('quotes at least one message about the participant rule', () => {
    expect(quotedParticipantMessages()).not.toHaveLength(0);
  });

  it('quotes only messages that the code still produces', () => {
    const messages = catalogMessages();
    const source = schemaSource();
    const stale = quotedParticipantMessages().filter(
      (quoted) =>
        !messages.some((message) => message.startsWith(quoted)) &&
        !source.includes(quoted),
    );
    expect(stale).toEqual([]);
  });
});
