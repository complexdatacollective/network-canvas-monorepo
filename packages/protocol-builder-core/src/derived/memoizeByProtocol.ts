import type { CurrentProtocol } from '@codaco/protocol-validation';

/**
 * `derive`, run once for each protocol: a protocol is never changed in place,
 * so the same object always gives the same answer, and a caller can compare
 * two answers by identity. A result is kept only while its protocol is.
 */
export const memoizeByProtocol = <T>(
  derive: (protocol: CurrentProtocol) => T,
): ((protocol: CurrentProtocol) => T) => {
  const results = new WeakMap<CurrentProtocol, { value: T }>();
  return (protocol) => {
    const held = results.get(protocol);
    if (held !== undefined) return held.value;
    const value = derive(protocol);
    results.set(protocol, { value });
    return value;
  };
};
