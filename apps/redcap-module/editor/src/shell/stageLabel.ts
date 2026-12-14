import type { StageSummary } from '@codaco/protocol-builder/state/hooks';

export const stageLabel = (stage: StageSummary, index: number): string =>
  stage.label.trim() === '' ? `Stage ${index + 1}` : stage.label;
