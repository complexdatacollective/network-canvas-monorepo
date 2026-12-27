import {
  CURRENT_SCHEMA_VERSION,
  type CurrentProtocol,
  type ProtocolValidationIssue,
  validateProtocol,
} from '@codaco/protocol-validation';

type ProtocolValidationSuccess = {
  success: true;
  protocol: CurrentProtocol;
  /** What must be corrected before the protocol can be published. */
  issues: ProtocolValidationIssue[];
};

export type ProtocolValidationError =
  | { success: false; error: 'invalid-object' }
  | { success: false; error: 'unsupported-version'; version: unknown }
  | {
      success: false;
      error: 'missing-dependencies';
      missingDependencies: string[];
    }
  | { success: false; error: 'validation-failed'; validationResult: unknown };

type ProtocolValidationResult =
  | ProtocolValidationSuccess
  | ProtocolValidationError;

/**
 * Validate a protocol imported at the current schema version, as it is. A
 * protocol that is valid only as a draft is accepted: the server finds out what
 * it lacks, and imports it as an unpublished draft.
 *
 * Fresco never upgrades a protocol to the current schema: a protocol at schema
 * 8 or older is validated by `validateImportedLegacyProtocol` instead, and
 * any other version is refused.
 */
export async function validateImportedProtocol(
  protocolJson: unknown,
): Promise<ProtocolValidationResult> {
  if (!protocolJson || typeof protocolJson !== 'object') {
    return { success: false, error: 'invalid-object' };
  }

  const version =
    'schemaVersion' in protocolJson ? protocolJson.schemaVersion : undefined;
  if (version !== CURRENT_SCHEMA_VERSION) {
    return { success: false, error: 'unsupported-version', version };
  }

  const complete = await validateProtocol(protocolJson);
  const validationResult = complete.success
    ? complete
    : await validateProtocol(protocolJson, { draft: true });

  if (!validationResult.success) {
    return {
      success: false,
      error: 'validation-failed',
      validationResult: complete,
    };
  }

  // Validation keeps the version it was given, so this narrows the result to the
  // current schema's protocol.
  if (validationResult.data.schemaVersion !== CURRENT_SCHEMA_VERSION) {
    return {
      success: false,
      error: 'unsupported-version',
      version: validationResult.data.schemaVersion,
    };
  }

  return {
    success: true,
    protocol: validationResult.data,
    issues: complete.success ? [] : complete.error.issues,
  };
}
