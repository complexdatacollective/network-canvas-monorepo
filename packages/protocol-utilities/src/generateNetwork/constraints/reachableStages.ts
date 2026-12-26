import {
  createInterviewReads,
  isStageSkipped,
  resolveSkipLogicDestinationIndex,
} from '@codaco/network-query';
import {
  namesDynamicAttribute,
  type Stage,
  type StructuralCodebook,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNetwork,
} from '@codaco/shared-consts';

const EMPTY_NETWORK: NcNetwork = {
  ego: {
    [entityPrimaryKeyProperty]: 'synthetic-reachability-ego',
    [entityAttributesProperty]: {},
  },
  nodes: [],
  edges: [],
};

/**
 * Whether `stage` is skipped in every interview, or in none; undefined where
 * it depends on the interview. Only rules about the participant's stored
 * answers can be decided before anything is generated. A dynamic attribute is
 * worked out as the interview is held, from answers, the network or today's
 * date, so a rule about one is never decided here, whoever owns it, and
 * neither is a rule about a function.
 */
function skipDecisionWithAbsentEgoAttributes(
  codebook: StructuralCodebook,
  stage: Stage,
  possibleEgoAttributes: ReadonlySet<string>,
): boolean | undefined {
  const { skipLogic } = stage;
  if (skipLogic === undefined) return false;

  for (const rule of skipLogic.filter.rules) {
    if (rule.type !== 'ego') return undefined;
    if (namesDynamicAttribute(codebook, rule)) {
      return undefined;
    }
    const attribute =
      'attribute' in rule.options ? rule.options.attribute : undefined;
    if (attribute !== undefined && possibleEgoAttributes.has(attribute)) {
      return undefined;
    }
  }

  return isStageSkipped(skipLogic, {
    interview: createInterviewReads({
      network: EMPTY_NETWORK,
      codebook,
      today: undefined,
      interviewValues: {},
    }),
    functions: stage.functions,
  });
}

/**
 * The stages feasibility may need to analyse before generation starts.
 *
 * Only stages proven unreachable are removed. An ego-only skip condition whose
 * referenced attributes no earlier reachable EgoForm can write is decidable
 * against the empty ego; every other condition remains possible and therefore
 * stays in the conservative pre-pass.
 */
export function reachableStagesForFeasibility(
  codebook: StructuralCodebook,
  stages: Stage[],
  respectSkipLogicAndFiltering: boolean,
): Stage[] {
  if (!respectSkipLogicAndFiltering) return stages;

  const reachable: Stage[] = [];
  const possibleEgoAttributes = new Set<string>();
  const egoVariables = Object.keys(codebook.ego?.variables ?? {});

  for (let index = 0; index < stages.length; index++) {
    const stage = stages[index]!;
    const skipped = skipDecisionWithAbsentEgoAttributes(
      codebook,
      stage,
      possibleEgoAttributes,
    );

    if (skipped === true) {
      const destination = stage.skipLogic?.destination;
      if (destination !== undefined) {
        const destinationIndex = resolveSkipLogicDestinationIndex(
          destination,
          stages,
          index,
        );
        if (destinationIndex !== undefined) {
          index = destinationIndex - 1;
        }
      }
      continue;
    }

    reachable.push(stage);
    if (stage.type === 'EgoForm') {
      for (const variable of egoVariables) {
        possibleEgoAttributes.add(variable);
      }
    }
  }

  return reachable;
}
