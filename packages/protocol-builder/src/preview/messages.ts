import type { CurrentProtocol } from '@codaco/protocol-validation';

type PreviewReady = { type: 'preview:ready' };

/**
 * The payload is not known yet. The page that opened the preview repeats this
 * until it is.
 */
type PreviewPreparing = { type: 'preview:preparing' };

/**
 * What the preview window is given to run. An app may send more than this, such
 * as what it needs to read the resources: `PreviewSession` hands the message as
 * it arrived to `onReady`.
 */
export type PreviewPayload = {
  type: 'preview:payload';
  protocol: CurrentProtocol;
  startStage: number;
  useSyntheticData: boolean;
  // Read only when `useSyntheticData` is false: the stages before `startStage`
  // are answered with example data, and the rest of the interview is not.
  earlierStageData: boolean;
  // When false, PreviewSession removes skip logic from every stage before
  // handing the protocol to Shell. When true, routing remains active except for
  // Shell's one-stage initial override on the stage that the preview starts at.
  respectSkipLogic: boolean;
};

type PreviewMessage = PreviewReady | PreviewPreparing | PreviewPayload;

export function isPreviewMessage(value: unknown): value is PreviewMessage {
  return (
    typeof value === 'object' &&
    value !== null &&
    'type' in value &&
    (value.type === 'preview:ready' ||
      value.type === 'preview:preparing' ||
      value.type === 'preview:payload')
  );
}
