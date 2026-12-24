import type { InterviewExportInput } from '../input';

export function collectProtocolKeys(
  sessions: InterviewExportInput[],
): string[] {
  return [...new Set(sessions.map((s) => s.protocolKey))];
}
