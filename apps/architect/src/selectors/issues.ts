import { createSelector } from '@reduxjs/toolkit';

import {
  defaultLanguageTextProblemOf,
  fallbackLanguageMissingOf,
  labelCollisionsOf,
  lacksLanguageChooser,
  unreachableLayoutReadsOf,
  unusedAssetsOf,
  type UnusedSummary,
  unusedVariablesOf,
  usesRetiredMapboxToken,
  usesTestingMapboxToken,
  variableRoleConflictsOf,
} from '@codaco/protocol-builder-core/derived/issues';
import {
  type LocalizationCoverage,
  localizationCoverageOf,
  type TranslationGroup,
  translationGroupsOf,
} from '@codaco/protocol-builder-core/derived/translationRows';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import type { RootState } from '~/ducks/modules/root';

import { getIsUsed } from './codebook/isUsed';
import { getProtocol } from './protocol';

/** `derive` of the open protocol, or `none` while none is open. */
const ofProtocol =
  <T>(derive: (protocol: CurrentProtocol) => T, none: T) =>
  (state: RootState): T => {
    const protocol = getProtocol(state);
    return protocol ? derive(protocol) : none;
  };

const EMPTY_SUMMARY: UnusedSummary = { count: 0, names: [] };

const EMPTY_COVERAGE: LocalizationCoverage = {
  total: 0,
  locales: [],
  warnings: [],
};

const NO_GROUPS: readonly TranslationGroup[] = [];

export const getUnusedAssets = ofProtocol(unusedAssetsOf, EMPTY_SUMMARY);

export const getHasUnusedAssets = (state: RootState) =>
  getUnusedAssets(state).count > 0;

/** `unusedVariablesOf`, counting what the stage open in the editor uses. */
export const getUnusedVariables = createSelector(
  [getProtocol, getIsUsed],
  (protocol, isUsed): UnusedSummary =>
    protocol?.codebook ? unusedVariablesOf(protocol, isUsed) : EMPTY_SUMMARY,
);

export const getHasUnusedVariables = (state: RootState) =>
  getUnusedVariables(state).count > 0;

export const getUsesTestingMapboxToken = ofProtocol(
  usesTestingMapboxToken,
  false,
);

export const getUsesRetiredMapboxToken = ofProtocol(
  usesRetiredMapboxToken,
  false,
);

const NO_CONFLICTS: ReturnType<typeof variableRoleConflictsOf> = [];

export const getVariableRoleConflicts = ofProtocol(
  variableRoleConflictsOf,
  NO_CONFLICTS,
);

export const getHasVariableRoleConflicts = (state: RootState) =>
  getVariableRoleConflicts(state).length > 0;

const NO_LAYOUT_READS: ReturnType<typeof unreachableLayoutReadsOf> = [];

export const getUnreachableLayoutReads = ofProtocol(
  unreachableLayoutReadsOf,
  NO_LAYOUT_READS,
);

export const getDefaultLanguageTextProblem = ofProtocol(
  defaultLanguageTextProblemOf,
  null,
);

export const getFallbackLanguageMissing = ofProtocol(
  fallbackLanguageMissingOf,
  null,
);

const NO_COLLISIONS: ReturnType<typeof labelCollisionsOf> = [];

export const getLabelCollisions = ofProtocol(labelCollisionsOf, NO_COLLISIONS);

export const getLacksLanguageChooser = ofProtocol(lacksLanguageChooser, false);

export const getLocalizationCoverage = ofProtocol(
  localizationCoverageOf,
  EMPTY_COVERAGE,
);

export const getHasMissingTranslations = (state: RootState) =>
  getLocalizationCoverage(state).warnings.length > 0;

export const getTranslationGroups = ofProtocol(translationGroupsOf, NO_GROUPS);
