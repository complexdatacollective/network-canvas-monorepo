import type {
  GetInterviewsQuery,
  ProtocolVersionOption,
} from '~/queries/interviews';

const longProtocolName =
  'Personal networks of internationally mobile health professionals and their families, second wave (follow-up interviews)';

export const exampleProtocols: ProtocolVersionOption[] = [
  {
    lineageId: 'transnational',
    name: 'Transnational Networks',
    liveVersion: 3,
    versions: [
      { versionNumber: 3, schemaVersion: 9, interviews: 12 },
      { versionNumber: 2, schemaVersion: 9, interviews: 20 },
      { versionNumber: 1, schemaVersion: 8, interviews: 9 },
    ],
  },
  {
    lineageId: 'long',
    name: longProtocolName,
    liveVersion: 1,
    versions: [
      { versionNumber: 2, schemaVersion: 9, interviews: 0 },
      { versionNumber: 1, schemaVersion: 9, interviews: 1 },
    ],
  },
  {
    lineageId: 'care',
    name: 'Care & Support Networks',
    liveVersion: 1,
    versions: [{ versionNumber: 1, schemaVersion: 9, interviews: 18 }],
  },
];

const time = new Date(Date.UTC(2026, 3, 1, 9));

const interview = (
  id: string,
  [versionNumber, schemaVersion]: [number, number],
  columns: Partial<GetInterviewsQuery[number]> = {},
): GetInterviewsQuery[number] => ({
  id,
  startTime: time,
  finishTime: null,
  exportTime: null,
  lastUpdated: time,
  currentStep: 5,
  protocolId: `transnational-${versionNumber}`,
  isSynthetic: false,
  participant: { identifier: id },
  protocol: {
    name: 'Transnational Networks',
    lineageId: 'transnational',
    versionNumber,
    schemaVersion,
    stageCount: 20,
  },
  network: {
    nodes: [
      { type: 'person', count: 7, name: 'Person', color: 'node-color-seq-1' },
    ],
    edges: [],
  },
  ...columns,
});

export const exampleInterviews: GetInterviewsQuery = [
  interview('TN-041', [3, 9]),
  interview('TN-029', [2, 9], { finishTime: time }),
  interview('TN-004', [1, 8], { finishTime: time, exportTime: time }),
  interview('SYNTHETIC-1', [3, 9], { finishTime: time, isSynthetic: true }),
];
