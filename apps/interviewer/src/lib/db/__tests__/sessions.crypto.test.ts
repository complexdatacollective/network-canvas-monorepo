// fake-indexeddb must be imported before Dexie opens a database.
import 'fake-indexeddb/auto';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type MockInstance,
  vi,
} from 'vitest';

import {
  createProtocolObjectId,
  type CurrentProtocol,
} from '@codaco/protocol-validation';
import { adultsOnly } from '@codaco/protocol-validation/testing';
import type { NcNetwork } from '@codaco/shared-consts';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
} from '@codaco/shared-consts';

import { encryptJson } from '../../vault/crypto';
import { db } from '../db';
import type { StoredSessionRow } from '../recordCrypto';
import { setSessionDek } from '../sessionKey';
import {
  createSession,
  getSession,
  getSessionsForExport,
  listSessions,
  markSessionFinished,
  markSessionUnfinished,
  markSessionsExported,
  querySessions,
  reencryptSession,
  updateSession,
} from '../sessions';

async function makeDek(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt',
  ]);
}

const initialNetwork: NcNetwork = {
  ego: { [entityPrimaryKeyProperty]: 'ego', [entityAttributesProperty]: {} },
  nodes: [
    {
      [entityPrimaryKeyProperty]: 'n1',
      type: 'person',
      [entityAttributesProperty]: { name: 'Ada' },
    },
  ],
  edges: [],
};

// Deterministic stand-ins for salts, IVs and ciphertexts. The repo never
// decrypts these values, so only their shape matters.
const bytes = (length: number, offset: number) =>
  Array.from({ length }, (_, index) => (index * 37 + offset) % 256);

// Nothing about the key is stored: the interview derives it from the
// participant's passphrase and the session's id, so the repo must keep each
// value, its `{ iv }` and the session's id as they are. A schema 8 interview
// that later gains a passphrase holds both value shapes, so this one does too.
const encryptedNetwork: NcNetwork = {
  ego: { [entityPrimaryKeyProperty]: 'ego', [entityAttributesProperty]: {} },
  nodes: [
    {
      [entityPrimaryKeyProperty]: 'n1',
      type: 'person',
      [entityAttributesProperty]: { name: bytes(48, 4) },
      _secureAttributes: { name: { iv: bytes(12, 5) } },
    },
    {
      [entityPrimaryKeyProperty]: 'n2',
      type: 'person',
      [entityAttributesProperty]: { name: bytes(48, 6) },
      _secureAttributes: { name: { iv: bytes(12, 7), salt: bytes(16, 8) } },
    },
  ],
  edges: [],
};

const schema8EncryptedNetwork: NcNetwork = {
  ego: { [entityPrimaryKeyProperty]: 'ego', [entityAttributesProperty]: {} },
  nodes: [
    {
      [entityPrimaryKeyProperty]: 'n1',
      type: 'person',
      [entityAttributesProperty]: { name: bytes(48, 9) },
      _secureAttributes: { name: { iv: bytes(12, 10), salt: bytes(16, 11) } },
    },
  ],
  edges: [],
};

type InformationStage = Extract<
  NonNullable<CurrentProtocol['stages'][number]>,
  { type: 'Information' }
>;

type FinishStage = Extract<
  NonNullable<CurrentProtocol['stages'][number]>,
  { type: 'FinishSession' }
>;

const FINISH_STAGE_ID = createProtocolObjectId();

const finishStage: FinishStage = {
  id: FINISH_STAGE_ID,
  type: 'FinishSession',
  mode: 'confirmation',
  label: 'Finish',
  content: { en: '# Finish\n\nThank you.' },
  finishedContent: {
    en: '# Interview Finished\n\nThank you for participating!',
  },
  finishLabel: { en: 'Finish' },
  finishConfirmation: { en: 'Finish this interview?' },
  finishFailed: { en: 'The interview could not be finished.' },
  outcome: 'completed',
};

const finish = { stageId: FINISH_STAGE_ID, outcome: 'completed' } as const;

function informationStage(name: string): InformationStage {
  return {
    id: createProtocolObjectId(),
    type: 'Information',
    label: name,
    content: { en: `# ${name}` },
  };
}

const authoredStages: CurrentProtocol['stages'] = [
  informationStage('stage-0'),
  informationStage('stage-1'),
  informationStage('stage-2'),
  informationStage('stage-3'),
  finishStage,
];

const stagesWithFinishRoute: CurrentProtocol['stages'] = [
  informationStage('stage-0'),
  {
    ...informationStage('stage-1'),
    skipLogic: {
      action: 'SKIP',
      filter: { join: 'AND', rules: [] },
      destination: { type: 'finish' },
    },
  },
  informationStage('stage-2'),
  informationStage('stage-3'),
  finishStage,
];

const stagesWithNoActiveAuthoredStage: CurrentProtocol['stages'] = [
  {
    ...informationStage('stage-0'),
    skipLogic: {
      action: 'SKIP',
      filter: { join: 'AND', rules: [] },
      destination: { type: 'finish' },
    },
  },
  informationStage('stage-1'),
  informationStage('stage-2'),
  informationStage('stage-3'),
  finishStage,
];

describe('sessions repo — encryption at boundary', () => {
  beforeEach(async () => {
    await db.sessions.clear();
    setSessionDek(await makeDek());
  });
  afterEach(async () => {
    await db.sessions.clear();
    setSessionDek(null);
  });

  it('stores the network only encrypted when unlocked', async () => {
    const created = await createSession({
      protocolHash: 'h1',
      protocolName: 'Study',
      caseId: 'case-1',
      initialNetwork,
    });

    const raw = await db.sessions.get(created.id);
    expect(raw?.network).toBeUndefined();
    expect(raw?._enc?.network).toBeDefined();
    expect(raw?.caseId).toBe('case-1'); // index field plaintext
    expect(raw?.currentStep).toBe(0);
  });

  it('round-trips network on read', async () => {
    const created = await createSession({
      protocolHash: 'h1',
      protocolName: 'Study',
      caseId: 'case-1',
      initialNetwork,
    });
    const back = await getSession(created.id);
    expect(back?.network).toEqual(initialNetwork);

    const byIds = await getSessionsForExport([created.id]);
    expect(byIds[0]?.network).toEqual(initialNetwork);
  });

  it('re-encrypts on updateSession', async () => {
    const created = await createSession({
      protocolHash: 'h1',
      protocolName: 'Study',
      caseId: 'case-1',
      initialNetwork,
    });
    const nextNetwork: NcNetwork = { ...initialNetwork, nodes: [] };
    await updateSession(created.id, { network: nextNetwork, progress: 55 });

    const raw = await db.sessions.get(created.id);
    expect(raw?.network).toBeUndefined();
    expect(raw?.progress).toBe(55); // index field plaintext, no decrypt

    const back = await getSession(created.id);
    expect(back?.network.nodes).toHaveLength(0);
    expect(back?.progress).toBe(55);
  });

  it('keeps a write that lands while the row is being re-encrypted', async () => {
    // Written before the device was secured, so the sweep has it to wrap.
    const dek = await makeDek();
    setSessionDek(null);
    const created = await createSession({
      protocolHash: 'h1',
      protocolName: 'Study',
      caseId: 'case-1',
      initialNetwork,
    });
    setSessionDek(dek);

    // Interviewer 8, in its frame, saves an answer after the sweep has read
    // the row and before it writes the re-wrapped copy back.
    const answered: NcNetwork = { ...initialNetwork, nodes: [] };
    const realGet = (id: string) => db.sessions.get(id);
    // Only the key form of `get` is used; its overloads defeat inference.
    const getSpy = (
      vi.spyOn(db.sessions, 'get') as unknown as MockInstance<
        (id: string) => Promise<StoredSessionRow | undefined>
      >
    ).mockImplementationOnce(async (id) => {
      const read = await realGet(id);
      if (read) {
        await db.sessions.put({
          ...read,
          network: answered,
          lastUpdatedAt: '2099-01-01T00:00:00.000Z',
        });
      }
      return read;
    });

    await reencryptSession(created.id);
    getSpy.mockRestore();

    const raw = await db.sessions.get(created.id);
    expect(raw?._enc?.network).toBeDefined();
    expect(raw?.lastUpdatedAt).toBe('2099-01-01T00:00:00.000Z');
    expect((await getSession(created.id))?.network).toEqual(answered);
  });

  it('lists and queries without touching the key (returns lite rows)', async () => {
    await createSession({
      protocolHash: 'h1',
      protocolName: 'Study',
      caseId: 'case-1',
      initialNetwork,
    });

    // Lock the vault: query paths must not need the DEK.
    setSessionDek(null);

    const list = await listSessions();
    expect(list).toHaveLength(1);
    expect(list[0]?.caseId).toBe('case-1');
    expect(list[0]?.progressPercent).toBe(0);
    // Lite rows carry no network at all.
    expect('network' in (list[0] ?? {})).toBe(false);

    const result = await querySessions({
      sort: { column: 'updatedAt', direction: 'desc' },
      page: 0,
      pageSize: 20,
    });
    expect(result.totalCount).toBe(1);
    expect(result.statusCounts.all).toBe(1);
    expect(result.rows[0]?.caseId).toBe('case-1');
  });
});

describe('sessions repo — participant passphrase encryption', () => {
  beforeEach(async () => {
    await db.sessions.clear();
    setSessionDek(null);
  });
  afterEach(async () => {
    await db.sessions.clear();
    setSessionDek(null);
  });

  it.each([
    {
      label: 'IV-only values',
      network: encryptedNetwork,
    },
    {
      label: 'schema 8 values',
      network: schema8EncryptedNetwork,
    },
  ])(
    'keeps $label through syncs, resumes, re-encryption and export reads',
    async ({ network }) => {
      // No vault yet, so rows are written in plaintext.
      const created = await createSession({
        protocolHash: 'h1',
        protocolName: 'Study',
        caseId: 'case-1',
        initialNetwork,
      });
      // What the interview route's sync handler writes.
      await updateSession(created.id, { network, currentStep: 1 });
      expect((await getSession(created.id))?.network).toStrictEqual(network);

      // Securing the device re-encrypts every stored session under its key.
      setSessionDek(await makeDek());
      await reencryptSession(created.id);
      expect((await db.sessions.get(created.id))?._enc).toBeDefined();
      expect((await getSession(created.id))?.network).toStrictEqual(network);

      await updateSession(created.id, { network, currentStep: 2 });
      expect((await getSession(created.id))?.network).toStrictEqual(network);
      const [exported] = await getSessionsForExport([created.id]);
      expect(exported?.network).toStrictEqual(network);
    },
  );
});

// Formats a Date as its LOCAL calendar day, matching the 'YYYY-MM-DD' strings
// the DateFilter emits from the user's timezone (never toISOString(), which
// would report the UTC day).
function localDayString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

describe('sessions repo — date range filtering (#753)', () => {
  beforeEach(async () => {
    await db.sessions.clear();
    setSessionDek(await makeDek());
  });
  afterEach(async () => {
    await db.sessions.clear();
    setSessionDek(null);
  });

  it('includes a same-local-day session regardless of timezone offset', async () => {
    // An instant near local midnight is where the UTC-vs-local frame mismatch
    // bites: west of UTC its ISO string can land on the next UTC day, east of
    // UTC on the previous one. The row must still match its own local day.
    const localInstant = new Date(2026, 2, 15, 23, 30, 0, 0);
    const created = await createSession({
      protocolHash: 'h1',
      protocolName: 'Study',
      caseId: 'case-1',
      initialNetwork,
    });
    await db.sessions.update(created.id, {
      startedAt: localInstant.toISOString(),
    });

    const day = localDayString(localInstant);
    const result = await querySessions({
      startedRange: { from: day, to: day },
      sort: { column: 'startedAt', direction: 'desc' },
      page: 0,
      pageSize: 20,
    });
    expect(result.totalCount).toBe(1);
    expect(result.rows[0]?.id).toBe(created.id);
  });

  it('excludes a session on an adjacent local day', async () => {
    const created = await createSession({
      protocolHash: 'h1',
      protocolName: 'Study',
      caseId: 'case-1',
      initialNetwork,
    });
    const dayBefore = new Date(2026, 2, 14, 12, 0, 0, 0);
    await db.sessions.update(created.id, {
      startedAt: dayBefore.toISOString(),
    });

    const target = localDayString(new Date(2026, 2, 15, 12, 0, 0, 0));
    const result = await querySessions({
      startedRange: { from: target, to: target },
      sort: { column: 'startedAt', direction: 'desc' },
      page: 0,
      pageSize: 20,
    });
    expect(result.totalCount).toBe(0);
  });

  it('excludes every row, without throwing, when a range bound is malformed', async () => {
    await createSession({
      protocolHash: 'h1',
      protocolName: 'Study',
      caseId: 'case-1',
      initialNetwork,
    });
    const unfiltered = await querySessions({
      sort: { column: 'startedAt', direction: 'desc' },
      page: 0,
      pageSize: 20,
    });
    expect(unfiltered.totalCount).toBe(1);
    const result = await querySessions({
      startedRange: { from: 'not-a-date', to: 'also-bad' },
      sort: { column: 'startedAt', direction: 'desc' },
      page: 0,
      pageSize: 20,
    });
    expect(result.totalCount).toBe(0);
  });

  it('excludes every row when a calendar bound overflows, rather than rolling it over', async () => {
    const created = await createSession({
      protocolHash: 'h1',
      protocolName: 'Study',
      caseId: 'case-1',
      initialNetwork,
    });
    // The bounds are impossible dates that would roll over to 3 March and
    // 1 May, a window holding the session, so only rejecting the overflow
    // keeps it out.
    await db.sessions.update(created.id, {
      startedAt: new Date(2026, 3, 10, 12, 0, 0, 0).toISOString(),
    });
    const inRange = await querySessions({
      startedRange: { from: '2026-04-01', to: '2026-04-30' },
      sort: { column: 'startedAt', direction: 'desc' },
      page: 0,
      pageSize: 20,
    });
    expect(inRange.totalCount).toBe(1);
    const result = await querySessions({
      startedRange: { from: '2026-02-31', to: '2026-04-31' },
      sort: { column: 'startedAt', direction: 'desc' },
      page: 0,
      pageSize: 20,
    });
    expect(result.totalCount).toBe(0);
  });
});

describe('sessions repo — status reflects completion, not export (#764)', () => {
  beforeEach(async () => {
    await db.sessions.clear();
    setSessionDek(await makeDek());
  });
  afterEach(async () => {
    await db.sessions.clear();
    setSessionDek(null);
  });

  it('keeps an exported-but-unfinished session in-progress', async () => {
    const created = await createSession({
      protocolHash: 'h1',
      protocolName: 'Study',
      caseId: 'case-1',
      initialNetwork,
    });
    // Export without finishing: the old model misread this as complete/exported,
    // hiding Resume and miscounting the chips.
    await markSessionsExported([created.id]);

    const list = await listSessions();
    expect(list[0]?.statusKind).toBe('in-progress');
    expect(list[0]?.exportedAt).not.toBeNull();

    const result = await querySessions({
      sort: { column: 'updatedAt', direction: 'desc' },
      page: 0,
      pageSize: 20,
    });
    expect(result.statusCounts.inProgress).toBe(1);
    expect(result.statusCounts.complete).toBe(0);
  });

  it('marks a finished session complete whether or not it is exported', async () => {
    const created = await createSession({
      protocolHash: 'h1',
      protocolName: 'Study',
      caseId: 'case-1',
      initialNetwork,
    });
    await markSessionFinished(created.id, finish);
    expect((await listSessions())[0]?.statusKind).toBe('complete');

    await markSessionsExported([created.id]);
    const list = await listSessions();
    expect(list[0]?.statusKind).toBe('complete');

    const result = await querySessions({
      sort: { column: 'updatedAt', direction: 'desc' },
      page: 0,
      pageSize: 20,
    });
    expect(result.statusCounts.complete).toBe(1);
    expect(result.statusCounts.inProgress).toBe(0);
  });

  it('marks a completed session unfinished without clearing its export history', async () => {
    const created = await createSession({
      protocolHash: 'h1',
      protocolName: 'Study',
      caseId: 'case-1',
      initialNetwork,
    });
    await updateSession(created.id, { currentStep: 4, progress: 100 });
    await markSessionFinished(created.id, finish);
    await markSessionsExported([created.id]);

    await markSessionUnfinished(created.id, {
      stages: authoredStages,
      codebook: {},
      localization: { defaultLocale: 'en', locales: ['en'] },
    });

    const session = await getSession(created.id);
    expect(session?.finishedAt).toBeNull();
    expect(session?.exportedAt).not.toBeNull();
    expect(session?.currentStep).toBe(3);
    expect(session?.progress).toBe(80);
    expect(session?.resumeStageOverrideIndex).toBeUndefined();

    const list = await listSessions();
    expect(list[0]?.statusKind).toBe('in-progress');
    expect(list[0]?.progressPercent).toBe(80);
  });

  it('resumes before stages bypassed by a targeted route to finish', async () => {
    const created = await createSession({
      protocolHash: 'h1',
      protocolName: 'Study',
      caseId: 'case-1',
      initialNetwork,
    });
    await updateSession(created.id, { currentStep: 4, progress: 100 });
    await markSessionFinished(created.id, finish);

    await markSessionUnfinished(created.id, {
      stages: stagesWithFinishRoute,
      codebook: {},
      localization: { defaultLocale: 'en', locales: ['en'] },
    });

    const session = await getSession(created.id);
    expect(session?.finishedAt).toBeNull();
    expect(session?.currentStep).toBe(0);
    expect(session?.progress).toBe(20);
    expect(session?.resumeStageOverrideIndex).toBeUndefined();
  });

  it('resumes by the route of today’s date, not of the date of the finish', async () => {
    const born = createProtocolObjectId();
    const [first] = authoredStages;
    if (first === undefined) throw new Error('No authored stage');
    // The last authored stage is for participants who are 18 or older.
    const stages: CurrentProtocol['stages'] = [
      first,
      {
        id: createProtocolObjectId(),
        type: 'Information',
        label: 'Adults only',
        content: { en: 'Adults only' },
        ...adultsOnly(born),
      },
      ...authoredStages.slice(-1),
    ];
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      // The participant turns 18 on the day after the finish.
      vi.setSystemTime(new Date('2026-12-24T12:00:00'));
      const created = await createSession({
        protocolHash: 'h1',
        protocolName: 'Study',
        caseId: 'case-1',
        initialNetwork: {
          ...initialNetwork,
          ego: {
            ...initialNetwork.ego,
            [entityAttributesProperty]: { [born]: '2008-12-25' },
          },
        },
      });
      const protocol = {
        stages,
        localization: { defaultLocale: 'en', locales: ['en'] },
        codebook: {
          ego: { variables: { [born]: { name: 'born', type: 'datetime' } } },
        },
      } satisfies Pick<CurrentProtocol, 'stages' | 'codebook' | 'localization'>;
      await markSessionFinished(created.id, finish);
      await markSessionUnfinished(created.id, protocol);
      expect((await getSession(created.id))?.currentStep).toBe(0);

      await markSessionFinished(created.id, finish);
      vi.setSystemTime(new Date('2026-12-26T12:00:00'));
      await markSessionUnfinished(created.id, protocol);
      expect((await getSession(created.id))?.currentStep).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('resumes by the route of the language chosen in this tab', async () => {
    const [first] = authoredStages;
    if (first === undefined) throw new Error('No authored stage');
    const protocol: Parameters<typeof markSessionUnfinished>[1] = {
      stages: [
        first,
        {
          ...informationStage('Spanish only'),
          skipLogic: {
            action: 'SHOW',
            filter: {
              rules: [
                {
                  id: createProtocolObjectId(),
                  type: 'contextual',
                  options: {
                    attribute: 'interviewLanguage',
                    operator: 'EXACTLY',
                    value: 'es',
                  },
                },
              ],
            },
          },
        },
        finishStage,
      ],
      codebook: {},
      localization: { defaultLocale: 'en', locales: ['en', 'es'] },
    };
    const created = await createSession({
      protocolHash: 'h1',
      protocolName: 'Study',
      caseId: 'case-1',
      initialNetwork,
    });
    const key = `network-canvas:interview-locale-preference:${created.id}`;
    try {
      await markSessionFinished(created.id, finish);
      await markSessionUnfinished(created.id, protocol);
      expect((await getSession(created.id))?.currentStep).toBe(0);

      sessionStorage.setItem(key, 'es');
      await markSessionFinished(created.id, finish);
      await markSessionUnfinished(created.id, protocol);
      expect((await getSession(created.id))?.currentStep).toBe(1);
    } finally {
      sessionStorage.removeItem(key);
    }
  });

  it('resumes at the route-controlling stage when no authored stage is active', async () => {
    const created = await createSession({
      protocolHash: 'h1',
      protocolName: 'Study',
      caseId: 'case-1',
      initialNetwork,
    });
    await updateSession(created.id, { currentStep: 4, progress: 100 });
    await markSessionFinished(created.id, finish);

    await markSessionUnfinished(created.id, {
      stages: stagesWithNoActiveAuthoredStage,
      codebook: {},
      localization: { defaultLocale: 'en', locales: ['en'] },
    });

    const session = await getSession(created.id);
    expect(session?.finishedAt).toBeNull();
    expect(session?.currentStep).toBe(0);
    expect(session?.progress).toBe(20);
    expect(session?.resumeStageOverrideIndex).toBe(0);
  });

  it('does not reset an interview that is already unfinished', async () => {
    const created = await createSession({
      protocolHash: 'h1',
      protocolName: 'Study',
      caseId: 'case-1',
      initialNetwork,
    });
    await updateSession(created.id, { currentStep: 2, progress: 60 });

    await markSessionUnfinished(created.id, {
      stages: authoredStages,
      codebook: {},
      localization: { defaultLocale: 'en', locales: ['en'] },
    });

    const session = await getSession(created.id);
    expect(session?.currentStep).toBe(2);
    expect(session?.progress).toBe(60);
  });
});

describe('sessions repo — finish stage and outcome', () => {
  beforeEach(async () => {
    await db.sessions.clear();
    setSessionDek(await makeDek());
  });
  afterEach(async () => {
    await db.sessions.clear();
    setSessionDek(null);
  });

  async function createStudySession() {
    return createSession({
      protocolHash: 'h1',
      protocolName: 'Study',
      caseId: 'case-1',
      initialNetwork,
    });
  }

  it('records the finish stage and its outcome with the finish time', async () => {
    const created = await createStudySession();

    await markSessionFinished(created.id, {
      stageId: 'finish-ineligible',
      outcome: 'ineligible',
    });

    const session = await getSession(created.id);
    expect(session?.finishedAt).not.toBeNull();
    expect(session?.finishStageId).toBe('finish-ineligible');
    expect(session?.finishOutcome).toBe('ineligible');
    expect(session?.network).toEqual(initialNetwork);
  });

  it('stores the finish stage and outcome encrypted, never in plaintext', async () => {
    const created = await createStudySession();

    await markSessionFinished(created.id, {
      stageId: 'finish-terminated',
      outcome: 'terminated',
    });

    const raw = await db.sessions.get(created.id);
    expect(raw?.finishedAt).not.toBeNull();
    expect(raw?._enc?.finish).toBeDefined();
    expect(raw?.finishStageId).toBeUndefined();
    expect(raw?.finishOutcome).toBeUndefined();
    expect(JSON.stringify(raw)).not.toContain('terminated');
  });

  it('keeps the finish stage and outcome through a later write', async () => {
    const created = await createStudySession();
    await markSessionFinished(created.id, finish);

    await updateSession(created.id, { network: initialNetwork });

    const session = await getSession(created.id);
    expect(session?.finishStageId).toBe(FINISH_STAGE_ID);
    expect(session?.finishOutcome).toBe('completed');
  });

  it('clears the finish time, stage and outcome together when marked unfinished', async () => {
    const created = await createStudySession();
    await markSessionFinished(created.id, finish);

    await markSessionUnfinished(created.id, {
      stages: authoredStages,
      codebook: {},
      localization: { defaultLocale: 'en', locales: ['en'] },
    });

    const raw = await db.sessions.get(created.id);
    expect(raw?._enc?.finish).toBeUndefined();
    const session = await getSession(created.id);
    expect(session?.finishedAt).toBeNull();
    expect(session?.finishStageId ?? null).toBeNull();
    expect(session?.finishOutcome ?? null).toBeNull();

    // Finishing again records the new finish, not a remnant of the old one.
    await markSessionFinished(created.id, {
      stageId: 'finish-ineligible',
      outcome: 'ineligible',
    });
    const refinished = await getSession(created.id);
    expect(refinished?.finishStageId).toBe('finish-ineligible');
    expect(refinished?.finishOutcome).toBe('ineligible');
  });

  it('reads a session finished before outcomes were recorded as unknown', async () => {
    const created = await createStudySession();
    // A finish written by an earlier version: the time alone.
    await db.sessions.update(created.id, {
      finishedAt: '2026-01-02T00:00:00.000Z',
    });

    const session = await getSession(created.id);
    expect(session?.finishedAt).toBe('2026-01-02T00:00:00.000Z');
    expect(session?.finishStageId ?? null).toBeNull();
    expect(session?.finishOutcome ?? null).toBeNull();
  });

  it('records and clears the finish in plaintext when no key is in use', async () => {
    setSessionDek(null);
    const created = await createStudySession();

    await markSessionFinished(created.id, finish);
    const raw = await db.sessions.get(created.id);
    expect(raw?._enc).toBeUndefined();
    expect(raw?.finishStageId).toBe(FINISH_STAGE_ID);
    expect(raw?.finishOutcome).toBe('completed');
    expect((await getSession(created.id))?.finishOutcome).toBe('completed');

    await markSessionUnfinished(created.id, {
      stages: authoredStages,
      codebook: {},
      localization: { defaultLocale: 'en', locales: ['en'] },
    });
    const reopened = await db.sessions.get(created.id);
    expect(reopened?.finishedAt).toBeNull();
    expect(reopened).not.toHaveProperty('finishStageId');
    expect(reopened).not.toHaveProperty('finishOutcome');
  });
});

describe('sessions repo — concurrent updateSession (#756)', () => {
  beforeEach(async () => {
    await db.sessions.clear();
    setSessionDek(await makeDek());
  });
  afterEach(async () => {
    await db.sessions.clear();
    setSessionDek(null);
  });

  it('serialises overlapping updates so no write is clobbered', async () => {
    const created = await createSession({
      protocolHash: 'h1',
      protocolName: 'Study',
      caseId: 'case-1',
      initialNetwork,
    });

    // Two updates fired without awaiting the first. Under the old read-modify-
    // write both read the same pre-update row and the last put would overwrite
    // the other's field; serialised, both must survive.
    await Promise.all([
      updateSession(created.id, { currentStep: 1 }),
      updateSession(created.id, { progress: 77 }),
    ]);

    const back = await getSession(created.id);
    expect(back?.currentStep).toBe(1);
    expect(back?.progress).toBe(77);
  });
});

// A row whose network no longer parses must never be replaced by one the
// client built without it: reads reject, and so do writes, because every
// read-modify-write decrypts the existing row before encrypting the new one.
describe('sessions repo — an unreadable stored network fails closed', () => {
  const unparseableNetwork = {
    ego: { [entityPrimaryKeyProperty]: 'ego', [entityAttributesProperty]: {} },
    nodes: [
      {
        [entityPrimaryKeyProperty]: 'n1',
        type: 'person',
        [entityAttributesProperty]: { invalid: { nested: 'value' } },
      },
    ],
    edges: [],
  };
  const freshNetwork: NcNetwork = {
    ego: { [entityPrimaryKeyProperty]: 'ego', [entityAttributesProperty]: {} },
    nodes: [],
    edges: [],
  };

  function unreadableRow(id: string): StoredSessionRow {
    return {
      id,
      protocolHash: 'h1',
      protocolName: 'Study',
      caseId: 'case-1',
      startedAt: '2026-01-01T00:00:00.000Z',
      lastUpdatedAt: '2026-01-01T00:00:00.000Z',
      finishedAt: null,
      exportedAt: null,
      currentStep: 2,
    };
  }

  async function expectRowUntouched(id: string, stored: StoredSessionRow) {
    await expect(getSession(id)).rejects.toThrow();
    await expect(
      updateSession(id, { network: freshNetwork }),
    ).rejects.toThrow();
    expect(await db.sessions.get(id)).toEqual(stored);
  }

  beforeEach(async () => {
    await db.sessions.clear();
  });
  afterEach(async () => {
    await db.sessions.clear();
    setSessionDek(null);
  });

  it('refuses to read or overwrite an encrypted row', async () => {
    const dek = await makeDek();
    setSessionDek(dek);
    const id = 'unreadable-encrypted';
    const stored: StoredSessionRow = {
      ...unreadableRow(id),
      _enc: {
        network: await encryptJson(unparseableNetwork, dek, `sessions:${id}`),
      },
    };
    await db.sessions.put(stored);

    await expectRowUntouched(id, stored);
  });

  it('refuses to read or overwrite a plaintext row', async () => {
    setSessionDek(null);
    const id = 'unreadable-plaintext';
    const stored: StoredSessionRow = {
      ...unreadableRow(id),
      network: unparseableNetwork,
    };
    await db.sessions.put(stored);

    await expectRowUntouched(id, stored);
  });
});
