// The number may follow a word without a space only in a script that writes
// none, as Chinese does, so "A2 · x" is not a stage.
const STAGE_REFERENCE = /(?<![\p{Script=Latin}\p{N}]|\d\.)(\d+)\s·\s/gu;

/**
 * The text of a finding without the number that a model may still write before
 * the name of a stage, because the researcher sees no numbers on stages. The
 * words around a number stay, as they are in any language: "Stage 3 · Friends"
 * becomes "Stage Friends".
 */
export const withoutStageNumbers = (
  text: string,
  reviewedStageIds: readonly string[] | undefined,
): string =>
  reviewedStageIds
    ? text.replace(STAGE_REFERENCE, (match, number: string) =>
        reviewedStageIds[Number(number) - 1] === undefined ? match : '',
      )
    : text;
