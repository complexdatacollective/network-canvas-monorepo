import { Effect, Layer } from 'effect';

import { SUPPLIED_WORDING } from '@codaco/interview/supplied-wording';
import { DatabaseError } from '@codaco/network-exporters/errors';
import { type ProtocolExportInput } from '@codaco/network-exporters/input';
import { ProtocolRepository } from '@codaco/network-exporters/services/ProtocolRepository';
import { getLayoutUsage } from '@codaco/protocol-validation';
import { prisma } from '~/lib/db';
import { parseStoredProtocol } from '~/lib/db/storedProtocol';

export const PrismaProtocolRepository = Layer.succeed(ProtocolRepository, {
  getProtocols: (hashes) =>
    Effect.gen(function* () {
      const rows = yield* Effect.tryPromise({
        try: () =>
          prisma.protocol.findMany({
            where: { hash: { in: [...hashes] } },
          }),
        catch: (error) => new DatabaseError({ cause: error }),
      });

      const result: Record<string, ProtocolExportInput> = {};
      for (const row of rows) {
        // An export is labelled and typed by its codebook, and its stages say
        // which node types have each layout. GraphML labels each node with
        // its type's Label, in the protocol's default language, as the
        // protocol words it. The batch route sends schema 8 interviews to the
        // schema 8 exporter, so every row read here is a current-schema
        // protocol. A protocol that does not parse, its languages and wording
        // included, fails the export rather than writing out every variable
        // unlabelled, and it fails as a typed error: the batch route reports
        // and closes the stream only for those.
        const stored = parseStoredProtocol(row);
        if (!stored.success) {
          return yield* new DatabaseError({
            cause: new Error(
              'A protocol selected for export holds data that could not be read',
              { cause: stored.error },
            ),
          });
        }

        const { codebook, localization, interfaceText } = stored.data;
        result[row.hash] = {
          hash: row.hash,
          name: row.name,
          codebook,
          layoutNodeTypes: Object.fromEntries(
            Object.entries(getLayoutUsage(stored.data)).map(
              ([layoutId, usage]) => [layoutId, usage.nodeTypes],
            ),
          ),
          suppliedWording: SUPPLIED_WORDING,
          localization,
          ...(interfaceText !== undefined && { interfaceText }),
        };
      }
      return result;
    }),
});
