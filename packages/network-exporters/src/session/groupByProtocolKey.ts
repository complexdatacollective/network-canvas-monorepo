import { groupBy } from 'es-toolkit';

import type { FormattedSession } from '../input';

export default function groupByProtocolKey<S extends FormattedSession>(
  sessions: S[],
): Record<string, S[]> {
  return groupBy(sessions, (s) => s.protocolKey);
}
