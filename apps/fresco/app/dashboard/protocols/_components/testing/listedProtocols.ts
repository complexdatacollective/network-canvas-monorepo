import type { Person, VersionSummary } from '~/lib/protocol-editing/viewModels';
import type { ListedProtocol } from '~/queries/protocolSummary';

export const viewer: Person = { userId: 'ben', username: 'Ben Osei' };
export const ana: Person = { userId: 'ana', username: 'Ana Ruiz Ortega' };

const interviews = (total: number, inProgress = 0) => ({
  total,
  inProgress,
  completed: total - inProgress,
  notExported: 0,
});

const live = (
  versionNumber: number,
  columns: Partial<VersionSummary> = {},
): VersionSummary => ({
  rowId: `row-${versionNumber}`,
  versionNumber,
  schemaVersion: 9,
  publishedAt: '2026-04-01T09:00:00.000Z',
  publishedBy: ana.username,
  note: null,
  isLive: true,
  stageCount: 21,
  interviews: interviews(0),
  ...columns,
});

const draft = {
  basedOnVersion: null,
  sequence: 3,
  changedSincePublish: 3,
  lastEditedAt: '2026-04-01T09:00:00.000Z',
  lastEditedBy: ana.username,
  editor: null,
};

/** Published three times, and Ana edits the draft. */
export const transnational: ListedProtocol = {
  lineageId: 'transnational',
  name: 'Transnational Networks',
  description: 'Personal networks of people who have migrated',
  live: live(3),
  versionCount: 3,
  draft: { ...draft, basedOnVersion: 3, editor: ana },
  interviews: interviews(41, 6),
  lastInterviewAt: '2026-04-01T09:00:00.000Z',
  lastEditedAt: '2026-04-01T09:00:00.000Z',
};

/** Published once, and without a draft. */
export const care: ListedProtocol = {
  ...transnational,
  lineageId: 'care',
  name: 'Care & Support Networks',
  description: 'Who gives and receives everyday care',
  live: live(1),
  versionCount: 1,
  draft: null,
  interviews: interviews(18),
};

/** Never published. */
export const isolation: ListedProtocol = {
  ...transnational,
  lineageId: 'isolation',
  name: 'Social Connection & Isolation',
  description: null,
  live: null,
  versionCount: 0,
  draft,
  interviews: interviews(0),
  lastInterviewAt: null,
};

/** Stored in the older format, without a draft. */
export const healthStudy: ListedProtocol = {
  ...care,
  lineageId: 'health',
  name: 'Health Study 2024',
  description: 'Baseline wave, Chicago and Evanston',
  live: live(1, { schemaVersion: 8 }),
  interviews: interviews(126),
};
