import { renderHook } from '@testing-library/react';
import Papa from 'papaparse';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ParticipantExportRow } from '~/actions/participants';
import type { ProtocolWithInterviews } from '~/app/dashboard/_components/ProtocolsTable/ProtocolsTableClient';

import { useExportParticipants } from '../ExportParticipants';

const download = vi.hoisted(() => vi.fn());
const addToast = vi.hoisted(() => vi.fn());

vi.mock('~/hooks/useDownload', () => ({ useDownload: () => download }));
vi.mock('@codaco/fresco-ui/Toast', () => ({
  useToast: () => ({ add: addToast }),
}));

const protocol: ProtocolWithInterviews = {
  id: 'protocol-1',
  hash: 'hash',
  name: 'My Protocol.netcanvas',
  schemaVersion: 9,
  description: null,
  importedAt: new Date(0),
  lastModified: new Date(0),
  stages: [],
  codebook: {},
  localization: { defaultLocale: 'en', locales: ['en'] },
  interfaceText: null,
  experiments: null,
  originalFileKey: null,
  originalFileUrl: null,
  lineageId: null,
  versionNumber: null,
  publishedAt: null,
  publishedById: null,
  versionNote: null,
  liveSince: null,
  ownName: null,
  assetManifest: null,
  interviews: [],
};

const participant: ParticipantExportRow = {
  id: 'participant-id-1',
  identifier: 'p 1/&',
  label: 'Participant One',
};

const createObjectURL = vi.fn((_blob: Blob) => 'blob:url');

const exportRows = async (participants: ParticipantExportRow[]) => {
  const { result } = renderHook(() => useExportParticipants([protocol]));
  result.current(participants);

  const blob = createObjectURL.mock.calls[0]?.[0];
  if (!blob) throw new Error('Expected a CSV file to be downloaded');
  return Papa.parse<Record<string, string>>(await blob.text(), {
    header: true,
  }).data;
};

describe('useExportParticipants', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // jsdom does not implement object URLs
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = vi.fn();
  });

  it('builds interview URLs the onboard route understands', async () => {
    const rows = await exportRows([participant]);

    // The onboard route reads `participantIdentifier`, not the participant's
    // database id, and the identifier must be URL encoded.
    expect(rows[0]?.['interview_url_My Protocol']).toBe(
      'http://localhost:3000/onboard/protocol-1/?participantIdentifier=p%201%2F%26',
    );
  });

  it('stops a spreadsheet from running an identifier or label as a formula', async () => {
    const rows = await exportRows([
      { id: 'participant-id-1', identifier: '+15550100', label: '=1+1' },
    ]);

    expect(rows[0]).toMatchObject({ identifier: "'+15550100", label: "'=1+1" });
    expect(rows[0]?.['interview_url_My Protocol']).toContain(
      '?participantIdentifier=%2B15550100',
    );
  });
});
