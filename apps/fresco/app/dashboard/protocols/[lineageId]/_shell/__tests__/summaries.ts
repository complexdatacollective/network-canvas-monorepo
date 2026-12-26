import type {
  LeaseView,
  Person,
  ProtocolSummary,
  VersionSummary,
} from '~/lib/protocol-editing/viewModels';

export const ana: Person = { userId: 'ana', username: 'Ana Ruiz Ortega' };

/** Ana is editing, and this tab follows. */
export const following: Extract<LeaseView, { status: 'following' }> = {
  status: 'following',
  editor: ana,
  tab: 'other-user',
  openStageId: null,
  savedAt: null,
  canStartNow: false,
  requested: false,
};

const version = (
  versionNumber: number,
  columns: Partial<VersionSummary> = {},
): VersionSummary => ({
  rowId: `row-${versionNumber}`,
  versionNumber,
  schemaVersion: 9,
  publishedAt: `2026-0${versionNumber}-10T09:00:00.000Z`,
  publishedBy: ana.username,
  note: null,
  isLive: false,
  stageCount: 21,
  interviews: { total: 9, completed: 7, inProgress: 2, notExported: 3 },
  ...columns,
});

const live = version(3, { isLive: true });

/** Three versions, of which the first has an older schema, and a draft. */
export const studySummary: ProtocolSummary = {
  lineageId: 'study',
  name: 'Transnational Networks',
  description: null,
  live,
  versionCount: 3,
  versions: [live, version(2), version(1, { schemaVersion: 8 })],
  draft: {
    basedOnVersion: 3,
    sequence: 12,
    changedSincePublish: 6,
    lastEditedAt: '2026-04-01T09:00:00.000Z',
    lastEditedBy: ana.username,
    editor: null,
  },
  interviews: { total: 27, completed: 21, inProgress: 6, notExported: 9 },
  lastInterviewAt: '2026-04-01T09:00:00.000Z',
};
