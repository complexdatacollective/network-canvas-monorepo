// Public API for @codaco/interview.
// This is the only re-export file in the package. All internal modules
// import from each other directly.

export { useTrack } from './analytics/useTrack';
export { isValidAssetType } from './contract/assets';
export { default as useOnline } from './hooks/useOnline';
// Public types
export type {
  AssetRequestHandler,
  CompletedAction,
  FinishHandler,
  InterviewAnalyticsMetadata,
  InterviewerFlags,
  InterviewPayload,
  ProtocolPayload,
  ResolvedAsset,
  SessionFinish,
  SessionPayload,
  SessionSnapshot,
  StepChangeHandler,
  StepChangeMeta,
  SyncHandler,
  SyncOptions,
} from './contract/types';
// Runtime
export { default as Shell } from './Shell';
export { InterviewI18nProvider } from './i18n/InterviewI18nProvider';
export {
  default as ProtocolField,
  ProtocolFieldControl,
  type ProtocolFieldDefinition,
  protocolFieldLayout,
} from './forms/ProtocolField';
export { InterfaceTextOverlay } from './localization/InterfaceTextOverlay';
export { interviewLanguageAtOpening } from './localization/openingLanguage';
export {
  ProtocolLocalizationProvider,
  useContentLocale,
  useContentLocaleIn,
} from './localization/ProtocolLocalizationProvider';

export { createDebouncedSyncHandler } from './contract/debouncedSync';
export { createInitialNetwork } from './contract/network';
// Public utilities (consumed by sibling monorepo packages, e.g. network-exporters)
export { getLastAvailableAuthoredStageIndex } from './selectors/skip-logic';
export { getInterviewProgress } from './selectors/utils';
export { interviewDate } from './utils/interviewDate';
