import { Effect, Layer } from 'effect';

import { SUPPLIED_WORDING } from '@codaco/interview/supplied-wording';
import { DatabaseError } from '@codaco/network-exporters/errors';
import { type ProtocolExportInput } from '@codaco/network-exporters/input';
import { ProtocolRepository } from '@codaco/network-exporters/services/ProtocolRepository';
import {
  CodebookSchema,
  CurrentProtocolSchema,
} from '@codaco/protocol-validation';
import { prisma } from '~/lib/db';

const unreadable = (cause: unknown) =>
  new DatabaseError({
    cause: new Error(
      'A protocol selected for export holds data that could not be read',
      { cause },
    ),
  });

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
        // An export is labelled and typed by its codebook. One that does not
        // parse fails the export rather than writing out every variable
        // unlabelled, and it fails as a typed error: the batch route reports
        // and closes the stream only for those.
        const codebook = CodebookSchema.safeParse(row.codebook);
        if (!codebook.success) return yield* unreadable(codebook.error);

        // GraphML labels each node with its type's Label, in the protocol's
        // default language, as the protocol words it. The batch route sends
        // schema 8 interviews to the schema 8 exporter, so every row read here
        // is a current-schema protocol, and one whose languages or wording do
        // not parse fails the export.
        const localization = CurrentProtocolSchema.shape.localization.safeParse(
          row.localization,
        );
        if (!localization.success) return yield* unreadable(localization.error);
        const interfaceText =
          CurrentProtocolSchema.shape.interfaceText.safeParse(
            // A protocol without wording of its own stores none.
            row.interfaceText ?? undefined,
          );
        if (!interfaceText.success) {
          return yield* unreadable(interfaceText.error);
        }
        result[row.hash] = {
          hash: row.hash,
          name: row.name,
          codebook: codebook.data,
          suppliedWording: SUPPLIED_WORDING,
          localization: localization.data,
          ...(interfaceText.data !== undefined && {
            interfaceText: interfaceText.data,
          }),
        };
      }
      return result;
    }),
});
