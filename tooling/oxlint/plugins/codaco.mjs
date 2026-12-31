/**
 * Rules against habits of generated code, such as suppressions with no reason,
 * sleeps in tests, comments that repeat the code, and effects that copy state.
 * `baseline.mjs` lets through the violations that already existed.
 */

import { withBaseline } from './codaco/baseline.mjs';
import noHooklessUseFunction from './codaco/no-hookless-use-function.mjs';
import noLowValueComments from './codaco/no-low-value-comments.mjs';
import noManualMemo from './codaco/no-manual-memo.mjs';
import noOwnModuleMocks from './codaco/no-own-module-mocks.mjs';
import noPollingLoopInTests from './codaco/no-polling-loop-in-tests.mjs';
import noRealTimeWaitInTests from './codaco/no-real-time-wait-in-tests.mjs';
import noUnboundedRetry from './codaco/no-unbounded-retry.mjs';
import noUnreasonedStateSync from './codaco/no-unreasoned-state-sync.mjs';
import requireErrorCause from './codaco/require-error-cause.mjs';
import requireSuppressionReason from './codaco/require-suppression-reason.mjs';

export default {
  meta: { name: 'codaco' },
  rules: withBaseline('codaco', {
    'no-hookless-use-function': noHooklessUseFunction,
    'no-low-value-comments': noLowValueComments,
    'no-manual-memo': noManualMemo,
    'no-own-module-mocks': noOwnModuleMocks,
    'no-polling-loop-in-tests': noPollingLoopInTests,
    'no-real-time-wait-in-tests': noRealTimeWaitInTests,
    'no-unbounded-retry': noUnboundedRetry,
    'no-unreasoned-state-sync': noUnreasonedStateSync,
    'require-error-cause': requireErrorCause,
    'require-suppression-reason': requireSuppressionReason,
  }),
};
