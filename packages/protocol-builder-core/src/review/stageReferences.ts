import type { CurrentProtocol } from '@codaco/protocol-validation';

// The number may follow a word without a space only in a script that writes
// none, as Chinese does, so "A2 · x" is not a stage.
const STAGE_REFERENCE = /(?<![\p{Script=Latin}\p{N}]|\d\.)(\d+)(\s·\s)/gu;

/**
 * The text with the present number of each stage, or without the numbers where
 * the app shows none or the stage is gone. The words around a number stay, as
 * they are in any language: "Stage 3 · Friends" becomes "Stage Friends".
 */
export const currentStageReferences = (
  text: string,
  reviewedStageIds: readonly string[] | undefined,
  protocol: CurrentProtocol,
  numbersStages: boolean,
): string => {
  if (!reviewedStageIds) return text;
  return text.replace(
    STAGE_REFERENCE,
    (match, number: string, separator: string) => {
      const stageId = reviewedStageIds[Number(number) - 1];
      if (stageId === undefined) return match;
      const index = protocol.stages.findIndex((stage) => stage.id === stageId);
      if (!numbersStages || index === -1) return '';
      return `${index + 1}${separator}`;
    },
  );
};
