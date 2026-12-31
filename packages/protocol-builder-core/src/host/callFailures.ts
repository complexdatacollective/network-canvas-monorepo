import { Predicate } from 'effect';

/** The event that every host sends for a failed call. */
export const CALL_FAILED_EVENT = 'protocol_editor_call_failed';

type CallFailure = Readonly<{
  /** The name of the procedure, from the contract. */
  procedure: string;
  error_type: string;
  duration_ms: number;
}>;

export type ReportCallFailure = (
  procedure: string,
  error: unknown,
  durationMs: number,
) => void;

const ERROR_TYPE = /^[A-Za-z][\w.]{0,99}$/;

/**
 * The kind of an error, for analytics. It is the tag or the name that the code
 * gives the error, never its message, which can quote the protocol.
 */
export function errorTypeOf(error: unknown): string {
  const type = Predicate.hasProperty(error, '_tag')
    ? error._tag
    : error instanceof Error && error.name;
  return typeof type === 'string' && ERROR_TYPE.test(type) ? type : 'Error';
}

/** How long one procedure that fails in one way is not reported again. */
const REPORT_INTERVAL_MS = 60_000;

/**
 * Whether a kind of failure may be reported now. A server that makes a reporter
 * for each request shares one limit between them.
 */
export function createReportLimit() {
  const reportedAt = new Map<string, number>();
  return (kind: string): boolean => {
    const now = Date.now();
    const last = reportedAt.get(kind);
    if (last !== undefined && now - last < REPORT_INTERVAL_MS) return false;
    reportedAt.set(kind, now);
    return true;
  };
}

type CallFailureOptions = Readonly<{
  capture: (event: typeof CALL_FAILED_EVENT, failure: CallFailure) => void;
  /** Whether an error is part of normal use, such as a lost connection. */
  isExpected?: (error: unknown) => boolean;
  mayReport?: ReturnType<typeof createReportLimit>;
}>;

/**
 * Reports the calls of an editor that failed without an answer of the host. An
 * error that passes through more than one part of a host is reported once, by
 * the first of them.
 */
export function createCallFailureReporter({
  capture,
  isExpected = () => false,
  mayReport = createReportLimit(),
}: CallFailureOptions): ReportCallFailure {
  const seen = new WeakSet<object>();
  return (procedure, error, durationMs) => {
    if (typeof error === 'object' && error !== null) {
      if (seen.has(error)) return;
      seen.add(error);
    }
    if (isExpected(error)) return;
    const errorType = errorTypeOf(error);
    if (!mayReport(`${procedure} ${errorType}`)) return;
    capture(CALL_FAILED_EVENT, {
      procedure,
      error_type: errorType,
      duration_ms: Math.round(durationMs),
    });
  };
}
