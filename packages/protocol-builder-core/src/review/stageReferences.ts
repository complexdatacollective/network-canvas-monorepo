import type { CurrentProtocol } from '@codaco/protocol-validation';

// A capital letter tells the word for "stage" from another word before the
// number, as in "Stages 1 · Welcome and 2 · Family", in any language.
const STAGE_REFERENCE =
  /((?<!\p{L})\p{Lu}\p{L}*\s+)?(?<![\p{L}\p{N}])(\d+)(\s·\s)/gu;

export const currentStageReferences = (
  text: string,
  reviewedStageIds: readonly string[] | undefined,
  protocol: CurrentProtocol,
  numbersStages: boolean,
): string => {
  if (!reviewedStageIds) return text;
  return text.replace(
    STAGE_REFERENCE,
    (match, word: string | undefined, number: string, separator: string) => {
      const stageId = reviewedStageIds[Number(number) - 1];
      if (stageId === undefined) return match;
      const index = protocol.stages.findIndex((stage) => stage.id === stageId);
      if (!numbersStages || index === -1) return '';
      return `${word ?? ''}${index + 1}${separator}`;
    },
  );
};
