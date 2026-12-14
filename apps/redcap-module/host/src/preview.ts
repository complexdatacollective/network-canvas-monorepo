import type { ProtocolPayload } from './prepareProtocol';

export const PREVIEW_READY = 'nc-preview:ready';

export type PreviewOptions = {
  startStep?: number;
  exampleData: boolean;
  respectSkipLogic: boolean;
};

export type PreviewPayload = {
  type: 'nc-preview:payload';
  payload: ProtocolPayload;
  options: PreviewOptions;
};

const hasType = (value: unknown, type: string): boolean =>
  typeof value === 'object' &&
  value !== null &&
  'type' in value &&
  value.type === type;

export const isPreviewReady = (value: unknown): boolean =>
  hasType(value, PREVIEW_READY);

export const isPreviewPayload = (value: unknown): value is PreviewPayload =>
  hasType(value, 'nc-preview:payload') &&
  typeof value === 'object' &&
  value !== null &&
  'payload' in value &&
  typeof value.payload === 'object' &&
  value.payload !== null;
