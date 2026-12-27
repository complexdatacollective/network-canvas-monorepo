import { v4 as uuid } from 'uuid';

import { getInterviewProgress } from '@codaco/interview';
import { COMPATIBLE_PROTOCOL_SCHEMA_VERSION } from '@codaco/interview/protocol-schema-version';
import { generateNetwork } from '@codaco/protocol-utilities';
import { resolveProtocolLocale } from '@codaco/protocol-validation';
import { StageMetadataSchema } from '@codaco/shared-consts';
import { browserLanguages } from '~/i18n/preference';
import {
  createSession,
  deleteSessions,
  getProtocolByHash,
  updateSession,
} from '~/lib/db/api';
import { isCurrentProtocol } from '~/lib/db/types';

import { loadRosterNodesForStages } from './loadRosterData';

type GenerateOptions = {
  protocolHash: string;
  count: number;
  simulateDropOut: boolean;
  respectSkipLogicAndFiltering: boolean;
  onProgress?: (current: number, total: number) => void;
};

type GeneratedRow = {
  sessionId: string;
  droppedOut: boolean;
};

export async function generateSyntheticSessions(
  opts: GenerateOptions,
): Promise<number> {
  const {
    protocolHash,
    count,
    simulateDropOut,
    respectSkipLogicAndFiltering,
    onProgress,
  } = opts;

  const protocol = await getProtocolByHash(protocolHash);
  if (!protocol) {
    throw new Error(`Protocol not found for hash "${protocolHash}".`);
  }
  // Synthetic interviews are generated for schema 9 protocols only: the
  // generator reads schema 9 stages, and a schema 8 interview is Interviewer
  // 8's to write.
  if (!isCurrentProtocol(protocol)) {
    throw new Error(
      `Protocol "${protocolHash}" is not at schema ${COMPATIBLE_PROTOCOL_SCHEMA_VERSION}.`,
    );
  }

  const externalData = await loadRosterNodesForStages(protocol);

  // A completed synthetic session ends at the finish stage its route reached.
  const finished = (currentStep: number) => {
    const finishStage = protocol.protocol.stages[currentStep];
    const reached =
      finishStage?.type === 'FinishSession' ? finishStage : undefined;
    return {
      finishedAt: new Date().toISOString(),
      finishStageId: reached?.id ?? null,
      finishOutcome: reached?.outcome ?? null,
    };
  };

  const genOptions = {
    codebook: protocol.codebook,
    stages: protocol.protocol.stages,
    simulateDropOut,
    respectSkipLogicAndFiltering,
    externalData,
    // Forms are answered in the language that an interview started on this
    // device shows: the one that the interview chooses from the device's
    // languages, as a new interview states none.
    formLanguage: resolveProtocolLocale(
      null,
      browserLanguages(),
      protocol.protocol.localization,
    ),
    localization: protocol.protocol.localization,
    protocolName: protocol.name,
  };
  const generated: GeneratedRow[] = [];

  try {
    let completedCount = 0;

    for (let i = 0; i < count; i++) {
      const id = uuid();
      const { network, stageMetadata, currentStep, droppedOut } =
        generateNetwork({ ...genOptions, interviewId: id });

      const session = await createSession({
        id,
        protocolHash,
        protocolName: protocol.name,
        caseId: `synthetic-${uuid()}`,
        initialNetwork: network,
        isSynthetic: true,
      });

      // Record the row before filling it in: `createSession` has already
      // committed it, so a rejected `updateSession` (a failed encryption or
      // IndexedDB write) has to roll this row back too, not just its
      // predecessors.
      generated.push({ sessionId: session.id, droppedOut });

      await updateSession(session.id, {
        currentStep,
        progress: getInterviewProgress(protocol.protocol.stages, currentStep)
          .progress,
        stageMetadata:
          stageMetadata === null || stageMetadata === undefined
            ? undefined
            : StageMetadataSchema.parse(stageMetadata),
        ...(droppedOut ? { finishedAt: null } : finished(currentStep)),
      });

      if (!droppedOut) completedCount++;
      onProgress?.(i + 1, count);
    }

    // Mirror fresco-next: guarantee at least 10% completed sessions when
    // simulating drop-out, so exports always have some completed data.
    if (simulateDropOut) {
      const minCompleted = Math.max(1, Math.ceil(count * 0.1));
      if (completedCount < minCompleted) {
        const deficit = minCompleted - completedCount;
        const toFix = generated.filter((g) => g.droppedOut).slice(0, deficit);

        for (const row of toFix) {
          const { network, stageMetadata, currentStep } = generateNetwork({
            ...genOptions,
            interviewId: row.sessionId,
            simulateDropOut: false,
          });
          await updateSession(row.sessionId, {
            network,
            currentStep,
            progress: getInterviewProgress(
              protocol.protocol.stages,
              currentStep,
            ).progress,
            stageMetadata:
              stageMetadata === null || stageMetadata === undefined
                ? undefined
                : StageMetadataSchema.parse(stageMetadata),
            ...finished(currentStep),
          });
        }
      }
    }
  } catch (error) {
    // `generateNetwork` refuses a protocol whose validation rules can't all be
    // satisfied before it draws anything, so a refusal comes from the first
    // call, before any session is written; an answer for which it then finds
    // no value is left blank. A failed write (`createSession` or
    // `updateSession`) can still land part-way through a batch that has
    // already written sessions. Undo them: nothing is kept unless the whole
    // batch succeeded, so a retry can't stack a partial duplicate batch on top
    // of the first attempt.
    try {
      await deleteSessions(generated.map((row) => row.sessionId));
    } catch {
      // A failing rollback means the database itself is broken; the generation
      // failure is still the actionable error, and the caller re-reads the
      // stored count either way, so the number on screen stays honest.
    }
    throw error;
  }

  return count;
}
