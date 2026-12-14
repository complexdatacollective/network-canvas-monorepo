import { createAppIntl } from '@codaco/app-i18n/messages';
import type { SessionSnapshot } from '@codaco/interview';
import {
  collectRosterExternalData,
  type ResolveRosterAsset,
} from '@codaco/interview/contract';
import {
  generateNetwork,
  SyntheticDataConstraintError,
} from '@codaco/protocol-utilities';
import { formatConstraintConflictReason } from '@codaco/protocol-utilities/messages';
import type { CurrentProtocol, Stage } from '@codaco/protocol-validation';
import { type StageMetadata, StageMetadataSchema } from '@codaco/shared-consts';

export function withoutSkipLogic(protocol: CurrentProtocol): CurrentProtocol {
  return {
    ...protocol,
    stages: protocol.stages.map(
      ({ skipLogic: _skipLogic, ...stage }) =>
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- removing the optional skipLogic leaves a stage of the same type
        stage as Stage,
    ),
  };
}

function rosterResolver(
  protocol: CurrentProtocol,
  assetUrls: Readonly<Record<string, string>>,
): ResolveRosterAsset {
  return (assetId) => {
    const entry = protocol.assetManifest?.[assetId];
    const url = assetUrls[assetId];
    if (entry?.type !== 'network' || !entry.source || url === undefined)
      return Promise.resolve(null);
    return Promise.resolve({
      url,
      sourceFileName: entry.source,
      cleanup: () => undefined,
    });
  };
}

function conflictsMessage(error: SyntheticDataConstraintError): string {
  const intl = createAppIntl({ locale: 'en' });
  const rules = error.conflicts.map((conflict) => {
    const subject =
      conflict.entity === 'ego'
        ? 'Ego'
        : (conflict.entityTypeName ?? 'This type');
    return `${subject}: ${conflict.variableNames.join(', ')} (${formatConstraintConflictReason(conflict, intl)})`;
  });
  return `example data could not be made, because these validation rules cannot all be met: ${rules.join('; ')}. Change the protocol, or turn off example data, then open the preview again.`;
}

export async function exampleNetwork(
  protocol: CurrentProtocol,
  assetUrls: Readonly<Record<string, string>>,
  startStep: number,
): Promise<Pick<SessionSnapshot, 'network' | 'stageMetadata'>> {
  const externalData = await collectRosterExternalData({
    stages: protocol.stages,
    codebook: protocol.codebook,
    resolveAsset: rosterResolver(protocol, assetUrls),
  }).catch(() => ({}));
  let generated: ReturnType<typeof generateNetwork>;
  try {
    generated = generateNetwork({
      codebook: protocol.codebook,
      stages: protocol.stages,
      externalData,
      inProgressStageIndex: startStep,
    });
  } catch (error) {
    if (error instanceof SyntheticDataConstraintError)
      throw new Error(conflictsMessage(error), { cause: error });
    throw error;
  }
  const stageMetadata: StageMetadata = {};
  for (const [stageId, entry] of Object.entries(
    generated.stageMetadata ?? {},
  )) {
    const parsed = StageMetadataSchema.safeParse({ [stageId]: entry });
    if (parsed.success) Object.assign(stageMetadata, parsed.data);
  }
  return { network: generated.network, stageMetadata };
}
