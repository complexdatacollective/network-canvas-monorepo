import {
  createMessageError,
  defineMessages,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';
import {
  getInvalidSkipDestinationReferences,
  getSkipDestinationDependentStages,
  isLastFinishStage,
} from '@codaco/protocol-builder-core/stages/stageGuards';
import {
  findTimelineStructureProblems,
  type SkipLogicDestination,
  type Stage,
} from '@codaco/protocol-validation';

const finishStageMessages = defineMessages({
  finishStageCannotBeDeleted: {
    id: 'protocolBuilder.stageGuards.finishStage.finishStageCannotBeDeleted',
    defaultMessage:
      "You cannot delete this 'finish interview' stage because at least one stage of this kind is required to allow the interview to end.",
    description:
      'Tooltip and accessible description of the unavailable delete button of the only stage that ends the interview (the finish screen), saying why it cannot be deleted.',
  },
  cannotMoveStage: {
    id: 'protocolBuilder.stageGuards.finishStage.cannotMoveStage',
    defaultMessage: 'Cannot move stage',
    description:
      'Title of the notice shown when a move would put a stage after a stage that ends the interview.',
  },
  finishStagesStayLast: {
    id: 'protocolBuilder.stageGuards.finishStage.finishStagesStayLast',
    defaultMessage:
      'Stages that end the interview have to stay together at the end of the protocol. No participant could reach a stage placed after them.',
    description:
      'Explanation shown when a researcher tries to move a stage that ends the interview above another kind of stage, or to move another kind of stage below one. Stages that end the interview can still change places with each other.',
  },
});

const skipDestinationMessages = defineMessages({
  unknownStage: {
    id: 'protocolBuilder.stageGuards.skipDestination.unknownStage',
    defaultMessage: 'Unknown stage ({value1})',
    description:
      "Reference to a stage inside a skip-logic warning when that stage cannot be found in the timeline. value1 is the stage's internal identifier.",
  },
  stage: {
    id: 'protocolBuilder.stageGuards.skipDestination.stage',
    defaultMessage: 'Stage {value1, number} — {value2}',
    description:
      "Reference to a stage inside a skip-logic warning, for example Stage 3 followed by a dash and its title. value1 is the stage's number in the timeline; value2 is its title.",
  },
  cannotDeleteStage: {
    id: 'protocolBuilder.stageGuards.skipDestination.cannotDeleteStage',
    defaultMessage: 'Cannot delete stage',
    description:
      "Title of the warning dialog shown when the researcher tries to delete a stage that other stages' skip logic jumps to.",
  },
  isTheSkipDestinationFor: {
    id: 'protocolBuilder.stageGuards.skipDestination.isTheSkipDestinationFor',
    defaultMessage:
      '{destinationReference} is the skip destination for {dependentReferences}. Choose a different destination on those stages before deleting it.',
    description:
      'Body of the Cannot delete stage dialog. destinationReference is the stage to be deleted; dependentReferences is the list of stages whose skip logic jumps to it, which must be pointed elsewhere first.',
  },
  cannotMoveStage: {
    id: 'protocolBuilder.stageGuards.skipDestination.cannotMoveStage',
    defaultMessage: 'Cannot move stage',
    description:
      'Title of the warning dialog shown when dragging a stage to a new position on the timeline would put it before a stage that skips to it.',
  },
  mustRemainLaterThan: {
    id: 'protocolBuilder.stageGuards.skipDestination.mustRemainLaterThan',
    defaultMessage:
      '{destinationReference} must remain later than {sourceReference}, which routes to it when skipped. Choose a different destination before changing this order.',
    description:
      'Body of the Cannot move stage dialog. destinationReference is the stage that skip logic jumps to; sourceReference is the stage whose skip logic jumps to it, so the destination must stay later.',
  },
  untitledStage: {
    id: 'protocolBuilder.stageGuards.skipDestination.untitledStage',
    defaultMessage: 'Untitled stage',
    description:
      'Name used for a stage with no title when it is mentioned in a skip-logic warning.',
  },
});

type StageKind = Pick<Stage, 'id' | 'type'>;

// `label` is the stage's name as it is shown.
type TimelineStage = StageKind & {
  label: string;
  skipLogic?: {
    destination?: SkipLogicDestination;
  };
};

type TimelineWarning = {
  title: string;
  description: string;
};

const formatStageReference = <T extends TimelineStage>(
  stages: T[],
  stage: Pick<T, 'id' | 'label'>,
) => {
  const stageIndex = stages.findIndex((candidate) => candidate.id === stage.id);

  if (stageIndex === -1) {
    return {
      messageError: createMessageError(skipDestinationMessages.unknownStage, {
        value1: stage.id,
      }),
    };
  }

  return {
    messageError: createMessageError(skipDestinationMessages.stage, {
      value1: stageIndex + 1,
      value2: stage.label || {
        messageError: createMessageError(skipDestinationMessages.untitledStage),
      },
    }),
  };
};

export const getSkipDestinationDeleteWarning = (
  stages: TimelineStage[],
  stageId: string,
): TimelineWarning | null => {
  const destinationStage = stages.find((stage) => stage.id === stageId);
  const dependentStages = getSkipDestinationDependentStages(stages, stageId);

  if (!destinationStage || dependentStages.length === 0) {
    return null;
  }

  const destinationReference = formatStageReference(stages, destinationStage);
  const dependentReferences = {
    list: dependentStages.map((stage) => formatStageReference(stages, stage)),
  };

  return {
    title: createMessageError(skipDestinationMessages.cannotDeleteStage),
    description: createMessageError(
      skipDestinationMessages.isTheSkipDestinationFor,
      {
        destinationReference: destinationReference,
        dependentReferences: dependentReferences,
      },
    ),
  };
};

type ReorderGuard<T extends TimelineStage> =
  | { allowed: true }
  | {
      allowed: false;
      restoredStages: T[];
      warning: TimelineWarning;
    };

export const getSkipDestinationReorderGuard = <T extends TimelineStage>(
  committedStages: T[],
  proposedStages: T[],
): ReorderGuard<T> => {
  const [violation] = getInvalidSkipDestinationReferences(proposedStages);

  if (!violation) {
    return { allowed: true };
  }

  const sourceReference = formatStageReference(
    committedStages,
    violation.sourceStage,
  );
  const destinationReference = violation.destinationStage
    ? formatStageReference(committedStages, violation.destinationStage)
    : {
        messageError: createMessageError(skipDestinationMessages.unknownStage, {
          value1: violation.destinationStageId,
        }),
      };

  return {
    allowed: false,
    restoredStages: committedStages,
    warning: {
      title: createMessageError(skipDestinationMessages.cannotMoveStage),
      description: createMessageError(
        skipDestinationMessages.mustRemainLaterThan,
        {
          destinationReference: destinationReference,
          sourceReference: sourceReference,
        },
      ),
    },
  };
};

/**
 * Why the stage that ends the interview cannot be deleted, when it cannot. The
 * timeline disables that stage's delete control and shows this as its tooltip,
 * so the researcher learns why before trying rather than after.
 */
export const getFinishStageDeleteBlockedReason = (
  stages: readonly StageKind[],
  stageId: string,
): MessageDescriptor | null =>
  isLastFinishStage(stages, stageId)
    ? finishStageMessages.finishStageCannotBeDeleted
    : null;

/**
 * Why a proposed order is refused, when it would leave a stage after the first
 * stage that ends the interview, or have the interview end anywhere else.
 * Stages that end the interview may change places among themselves. An order
 * is only refused for problems it adds.
 */
export const getFinishStageReorderWarning = (
  committedStages: readonly StageKind[],
  proposedStages: readonly StageKind[],
): TimelineWarning | null =>
  findTimelineStructureProblems(proposedStages).length >
  findTimelineStructureProblems(committedStages).length
    ? {
        title: createMessageError(finishStageMessages.cannotMoveStage),
        description: createMessageError(
          finishStageMessages.finishStagesStayLast,
        ),
      }
    : null;
