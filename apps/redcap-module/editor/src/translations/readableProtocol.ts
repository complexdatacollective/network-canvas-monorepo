import { protocolLocalizationOf } from '@codaco/protocol-builder/localization/localizedText';
import type { CurrentProtocol } from '@codaco/protocol-validation';

export function isReadableProtocol(
  value: Readonly<Record<string, unknown>>,
): value is CurrentProtocol {
  return (
    protocolLocalizationOf(value) !== undefined &&
    Array.isArray(value.stages) &&
    typeof value.codebook === 'object' &&
    value.codebook !== null
  );
}
