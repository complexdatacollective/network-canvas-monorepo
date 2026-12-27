import {
  createAppIntl,
  defineMessages,
  type IntlShape,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';
import { NetcanvasTooLargeError } from '@codaco/protocol-builder-core/protocolFile/sizeGuard';
import {
  getProtocolFileErrorKind,
  isProtocolFileFault,
  type ProtocolFileErrorKind,
} from '@codaco/protocol-validation';
import { describeProtocolFileErrorMessage } from '@codaco/protocol-validation/messages';
import { ensureError } from '@codaco/shared-consts';

const defaultIntl = createAppIntl({ locale: 'en' });

export type LocalizedText = {
  message: MessageDescriptor;
  values?: Record<string, string | number>;
};

const messages = defineMessages({
  protocol: {
    id: 'protocolBuilder.importFailure.protocol',
    defaultMessage: '{appName} could not open this protocol.',
    description:
      'Error shown when a protocol file cannot be opened for a reason not covered by a more specific message. appName is the name of the application, for example Architect.',
  },
  template: {
    id: 'protocolBuilder.importFailure.template',
    defaultMessage: '{appName} could not open this template.',
    description:
      'Error shown when a built-in template protocol cannot be opened for a reason not covered by a more specific message. appName is the name of the application, for example Architect.',
  },
});

const sizeMessages = defineMessages({
  compressed: {
    id: 'protocolBuilder.importSize.compressed',
    defaultMessage:
      'This protocol file is too large to open ({size, number} MB). The maximum supported size is {maximum, number} MB.',
    description:
      'Import refusal before a protocol archive is buffered. Sizes are rounded mebibytes, shown consistently with the existing MB convention.',
  },
  expanded: {
    id: 'protocolBuilder.importSize.expanded',
    defaultMessage:
      'This protocol file expands to more data than can be opened safely ({size, number} MB). It may be corrupt. The maximum supported size is {maximum, number} MB.',
    description:
      'Import refusal before media inflation when the archive declares an excessive expanded size.',
  },
});

/**
 * What is said when nothing more specific is known. It does not claim that the
 * file is damaged, because an unrecognised internal failure ends here too.
 */
export const openFailureText = (
  subject: 'protocol' | 'template',
  appName: string,
): LocalizedText => ({ message: messages[subject], values: { appName } });

export type ImportFailureKind = ProtocolFileErrorKind | 'tooLarge';

/**
 * Why an import failed, when the cause is the researcher's file. `null` means
 * that the application may be at fault, so the failure should be reported.
 *
 * A failed migration step is `null` too, which is why this asks
 * `isProtocolFileFault` and not whether the error can be described:
 * `MigrationChain` raises everything that a step throws as
 * `MigrationStepError`, so a fault inside a migration would otherwise look
 * like a protocol that cannot be upgraded.
 */
export const getImportFailureKind = (
  error: unknown,
): ImportFailureKind | null => {
  if (error instanceof NetcanvasTooLargeError) return 'tooLarge';
  return isProtocolFileFault(error) ? getProtocolFileErrorKind(error) : null;
};

export type ImportFailureDescription = {
  /** The sentence that the dialog leads with. */
  message: string;
  /** The error's own words, in English, for the technical details. */
  detail: string;
  localizedMessage: LocalizedText;
};

// Deep enough for the real failure (a taxonomy error wrapping a library's own
// rejection).
const MAX_CAUSE_DEPTH = 4;

/** The error's own message, and the messages of the errors that caused it. */
const formatTechnicalDetail = (error: unknown): string => {
  const lines: string[] = [];
  let current: unknown = error;
  const seen = new Set<unknown>();

  for (let depth = 0; depth < MAX_CAUSE_DEPTH; depth += 1) {
    if (current === undefined || current === null || seen.has(current)) break;
    seen.add(current);

    const asError = ensureError(current);
    lines.push(depth === 0 ? asError.message : `Caused by: ${asError.message}`);

    current = current instanceof Error ? current.cause : undefined;
  }

  return lines.join('\n');
};

const textFor = (error: unknown): LocalizedText | null => {
  if (error instanceof NetcanvasTooLargeError) {
    return {
      message: sizeMessages[error.code],
      values: { size: error.size, maximum: error.maximum },
    };
  }
  const described = describeProtocolFileErrorMessage(error);
  return described === null
    ? null
    : { message: described.descriptor, values: described.values };
};

/**
 * Describe an import or open failure. The size guard and
 * `@codaco/protocol-validation` describe their own errors; every other error
 * gets `fallback`, so the words of a zip library or a JSON parser never reach
 * `message`.
 */
export const describeImportFailure = (
  error: unknown,
  fallback: LocalizedText,
  intl: IntlShape = defaultIntl,
): ImportFailureDescription => {
  const localizedMessage = textFor(error) ?? fallback;
  return {
    message: intl.formatMessage(
      localizedMessage.message,
      localizedMessage.values,
    ),
    detail: formatTechnicalDetail(error),
    localizedMessage,
  };
};
