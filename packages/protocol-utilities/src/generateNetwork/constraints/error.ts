export type ConstraintReasonCode =
  | 'requiredEmptySelection'
  | 'requiredEmptyText'
  | 'invertedBounds'
  | 'maxLengthBelowEmail'
  | 'minSelectedExceedsOptions'
  | 'conflictingReferencePair'
  | 'strictComparatorCycle'
  | 'sameAsGroupConflict'
  | 'disjointBounds'
  | 'oddDifferentFromCycle'
  | 'pinnedEqualDifferentFrom'
  | 'pinnedDifferentFromParity'
  | 'sharedBounds'
  | 'disjointOptions'
  | 'noSolution'
  | 'fixedValueRejected'
  | 'textGenerationLimit'
  | 'negativeTextMaximum'
  | 'negativeSelectionMaximum'
  | 'emptyDateRange'
  | 'uniqueEgo'
  | 'insufficientUniqueValues'
  | 'duplicateFixedValues'
  | 'numberDateComparison'
  | 'fixedCompletion'
  | 'incompatibleDateControls';

export type ConstraintConflict = {
  entity: 'ego' | 'node' | 'edge';
  /** The codebook key, which a programmatic consumer needs to locate the type. */
  entityType?: string;
  /** The type's human-readable name, absent only when the codebook omits one. */
  entityTypeName?: string;
  variableIds: string[];
  variableNames: string[];
  rules: string[];
  /** English diagnostic retained for logs and optional technical details. */
  reason: string;
  /** Stable localized-presentation reason. Absent only for legacy caller-created conflicts. */
  reasonCode?: ConstraintReasonCode;
};

const NO_VALUE_CAN_SATISFY =
  'this protocol declares validation rules that no value can satisfy';

/**
 * The single refusal a consumer catches. `generateNetwork` refuses only before
 * it draws, where the declared rules alone prove that no value can satisfy
 * them, or where the values that the protocol fixes cannot stand. The
 * `SyntheticInterview` builder refuses the values that its caller fixes before
 * it draws, and after a draw it refuses a contradiction in the declared rules
 * of answers that the draw left blank (`refuseContradictoryRules`). Neither
 * refuses because of the values that the draw chose: an answer for which the
 * draw finds no value that meets every rule is left blank. `summary` is the
 * lead sentence, which says which of those cases the conflicts describe.
 */
export class SyntheticDataConstraintError extends Error {
  readonly conflicts: ConstraintConflict[];

  constructor(
    conflicts: ConstraintConflict[],
    summary: string = NO_VALUE_CAN_SATISFY,
  ) {
    const lines = conflicts.map((conflict) => {
      const subject =
        conflict.entity === 'ego'
          ? 'ego'
          : `${conflict.entity} "${conflict.entityTypeName ?? conflict.entityType}"`;
      return `  - ${subject}, ${conflict.variableNames.map((name) => `"${name}"`).join(' and ')} (${conflict.rules.join(', ')}): ${conflict.reason}`;
    });

    super(
      `Synthetic data cannot be generated: ${summary}.\n${lines.join('\n')}`,
    );
    this.name = 'SyntheticDataConstraintError';
    this.conflicts = conflicts;
  }
}
