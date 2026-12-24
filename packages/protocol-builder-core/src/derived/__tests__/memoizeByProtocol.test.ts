import { describe, expect, it, vi } from 'vitest';

import type { CurrentProtocol } from '@codaco/protocol-validation';

import { developmentProtocol } from '../../__tests__/developmentProtocol.ts';
import { displayAssetManifestOf } from '../assets.ts';
import { dynamicAttributeUsesOf } from '../dynamicAttributes.ts';
import {
  assetIndexOf,
  edgeIndexOf,
  entityTypeUsageHitsByIdOf,
  nodeIndexOf,
  variableIndexOf,
} from '../indexes.ts';
import {
  defaultLanguageTextProblemOf,
  fallbackLanguageMissingOf,
  labelCollisionsOf,
  unreachableLayoutReadsOf,
  unusedAssetsOf,
  variableRoleConflictsOf,
} from '../issues.ts';
import { layoutEntriesOf } from '../layouts.ts';
import { memoizeByProtocol } from '../memoizeByProtocol.ts';
import {
  localizationCoverageOf,
  protocolAsShown,
  translationGroupsOf,
} from '../translationRows.ts';

const DERIVED: Readonly<
  Record<string, (protocol: CurrentProtocol) => unknown>
> = {
  assetIndexOf,
  defaultLanguageTextProblemOf,
  displayAssetManifestOf,
  dynamicAttributeUsesOf,
  edgeIndexOf,
  entityTypeUsageHitsByIdOf,
  fallbackLanguageMissingOf,
  labelCollisionsOf,
  layoutEntriesOf,
  localizationCoverageOf,
  nodeIndexOf,
  protocolAsShown,
  translationGroupsOf,
  unreachableLayoutReadsOf,
  unusedAssetsOf,
  variableIndexOf,
  variableRoleConflictsOf,
};

describe('memoizeByProtocol', () => {
  it('works out an answer once for each protocol, and keeps an answer of undefined', () => {
    const derive = vi.fn(() => undefined);
    const memoized = memoizeByProtocol(derive);
    const first = developmentProtocol();
    memoized(first);
    memoized(first);
    expect(derive).toHaveBeenCalledTimes(1);
    memoized({ ...first });
    expect(derive).toHaveBeenCalledTimes(2);
  });

  it.each(Object.entries(DERIVED))(
    'gives the same object for one protocol, and follows a change: %s',
    (_name, derive) => {
      const protocol = developmentProtocol();
      const result = derive(protocol);
      expect(derive(protocol)).toBe(result);
      if (typeof result === 'object' && result !== null) {
        expect(derive({ ...protocol })).not.toBe(result);
      }
    },
  );
});
