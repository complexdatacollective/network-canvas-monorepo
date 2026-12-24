import type {
  ProtocolValidationIssue,
  RefusedContentProblem,
} from '@codaco/protocol-validation';

/** Why a protocol was refused, as the “Protocol Validation Failed” dialog explains it. */
export type ProtocolValidationFailure =
  /** Validation found problems in `protocol`, whose names describe them. */
  | Readonly<{
      reason: 'issues';
      protocol: unknown;
      issues: readonly ProtocolValidationIssue[];
    }>
  /** The upgrade from an older schema refused what the protocol contains. */
  | Readonly<{
      reason: 'refused-content';
      problems: readonly RefusedContentProblem[];
    }>
  /** The protocol has a schema version that its source should never have. */
  | Readonly<{ reason: 'schema-version'; found: number; expected: number }>
  /** The check itself failed, so whether the protocol is valid is not known. */
  | Readonly<{ reason: 'check-failed' }>;
