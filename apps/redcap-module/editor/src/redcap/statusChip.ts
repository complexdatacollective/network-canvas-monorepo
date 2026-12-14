import type { Status } from './actions.ts';

type Tone = 'success' | 'info' | 'warning' | 'destructive' | 'neutral';

export function statusChip(s: Status | null): { label: string; tone: Tone } {
  if (!s) return { label: 'REDCap', tone: 'neutral' };
  if (s.projectStatus === 0) return { label: 'Development', tone: 'success' };
  if (s.projectStatus === 1 && s.draftMode === 1)
    return { label: 'Draft Mode', tone: 'warning' };
  if (s.projectStatus === 1 && s.draftMode === 2)
    return { label: 'Waiting for review', tone: 'warning' };
  if (s.projectStatus === 1) return { label: 'Production', tone: 'info' };
  return { label: 'Analysis/Cleanup', tone: 'neutral' };
}
