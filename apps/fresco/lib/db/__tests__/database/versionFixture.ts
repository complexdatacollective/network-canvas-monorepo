import { z } from 'zod/mini';

import { withInterfaceText } from '@codaco/interview/supplied-wording';
import { createEmptyProtocol } from '@codaco/protocol-builder-core/empty-protocol';
import { CurrentProtocolSchema } from '@codaco/protocol-validation';
import { prisma } from '~/lib/db';
import { Prisma } from '~/lib/db/generated/client';

export const day = (dayOfMonth: number) =>
  new Date(Date.UTC(2026, 0, dayOfMonth));

export const createVersion = (
  id: string,
  columns: Partial<Prisma.ProtocolUncheckedCreateInput> = {},
) =>
  prisma.protocol.create({
    data: {
      id,
      hash: `hash-${id}`,
      name: `${id}.netcanvas`,
      schemaVersion: 9,
      importedAt: day(1),
      lastModified: day(1),
      stages: [],
      codebook: {},
      ...columns,
    },
  });

/** An interview of a new participant. */
export const createInterview = (
  protocolId: string,
  columns: Partial<Prisma.InterviewUncheckedCreateWithoutParticipantInput> = {},
) =>
  prisma.participant.create({
    data: {
      identifier: crypto.randomUUID(),
      interviews: { create: { protocolId, network: {}, ...columns } },
    },
  });

/** A valid protocol with only the stage that ends an interview. */
export const createDesign = (name = 'Fixture') =>
  CurrentProtocolSchema.parse(withInterfaceText(createEmptyProtocol({ name })));

/** The columns of a version that has this design. */
export const designColumns = ({
  stages,
  codebook,
  localization,
  interfaceText,
}: ReturnType<typeof createDesign>) => ({
  stages: z.array(z.json()).parse(stages),
  codebook,
  localization,
  interfaceText: interfaceText ?? Prisma.DbNull,
});
