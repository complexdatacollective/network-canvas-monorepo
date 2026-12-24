import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createAppIntl, formatMessageError } from '@codaco/app-i18n/messages';
import { SyntheticDataConstraintError } from '@codaco/protocol-utilities';
import { createProtocolObjectId } from '@codaco/protocol-validation';
import { POST } from '~/app/api/generate-test-interviews/route';
import { Prisma } from '~/lib/db/generated/client';
import {
  syntheticGenerationEventSchema,
  syntheticGenerationFailureSchema,
} from '~/schemas/synthetic-interviews';
import { frescoCatalogSource } from '~/src/locales/catalogs';

vi.mock('server-only', () => ({}));
const {
  requireApiAuth,
  findProtocol,
  createInterview,
  findInterviews,
  updateInterview,
  generateNetwork,
  addEvent,
  captureException,
} = vi.hoisted(() => ({
  requireApiAuth: vi.fn(),
  findProtocol: vi.fn(),
  createInterview: vi.fn(),
  findInterviews: vi.fn(),
  updateInterview:
    vi.fn<(args: { data: Record<string, unknown> }) => unknown>(),
  generateNetwork: vi.fn(),
  addEvent: vi.fn(),
  captureException: vi.fn(),
}));
vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  after: vi.fn((task: () => unknown) => {
    void task();
  }),
}));
vi.mock('~/lib/posthog-server', () => ({
  captureException,
  flushPostHog: vi.fn(),
}));
vi.mock('~/lib/auth/guards', () => ({ requireApiAuth }));
vi.mock('~/lib/activityFeed', () => ({ addEvent }));
vi.mock('~/lib/protocol/liveVersion', () => ({
  resolveLiveVersion: (id: string) =>
    Promise.resolve({ id: `${id}-live`, lineageId: id, versionNumber: 2 }),
}));
vi.mock('~/lib/db', () => ({
  prisma: {
    protocol: { findUnique: findProtocol },
    interview: {
      create: createInterview,
      findMany: findInterviews,
      update: updateInterview,
    },
  },
}));
vi.mock('@codaco/protocol-utilities', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@codaco/protocol-utilities')>()),
  generateNetwork,
}));

const request = (
  body = JSON.stringify({
    protocolId: 'protocol-1',
    count: 2,
    simulateDropOut: false,
  }),
) =>
  new Request('http://localhost/api/generate-test-interviews', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  });
// Loaded up front, so the Spanish formatter below is synchronous.
await frescoCatalogSource.load('es');

const intl = (locale: string) =>
  createAppIntl({ locale, messages: frescoCatalogSource.peek(locale) });

beforeEach(() => {
  vi.resetAllMocks();
  requireApiAuth.mockResolvedValue({ user: { username: 'Researcher' } });
  findProtocol.mockResolvedValue({
    name: 'Fixture',
    stages: [],
    codebook: {},
    localization: { defaultLocale: 'en', locales: ['en'] },
  });
  createInterview.mockResolvedValue({ id: 'created-interview-1' });
  generateNetwork.mockReturnValue({
    network: {},
    currentStep: 0,
    droppedOut: false,
  });
});

describe('synthetic interview language', () => {
  it('answers the forms in the protocol’s default language, which a participant who asks for none of its languages reads', async () => {
    findProtocol.mockResolvedValue({
      name: 'Fixture',
      stages: [],
      codebook: {},
      // The default language is not the first that the protocol lists.
      localization: { defaultLocale: 'es', locales: ['en', 'es'] },
    });

    await (await POST(request())).text();

    expect(generateNetwork).toHaveBeenCalledTimes(2);
    for (const [params] of generateNetwork.mock.calls) {
      // The protocol's languages go too, so that a form without a document
      // in that language falls back to the default as the interview does.
      expect(params).toMatchObject({
        formLanguage: 'es',
        localization: { defaultLocale: 'es', locales: ['en', 'es'] },
      });
    }
  });
});

describe('synthetic generation failure transport', () => {
  it('returns an encoded authentication refusal without querying or generating', async () => {
    requireApiAuth.mockRejectedValue(new Error('Unauthorized'));
    const response = await POST(request());
    expect(response.status).toBe(401);
    const failure = syntheticGenerationFailureSchema.parse(
      await response.json(),
    );
    expect(formatMessageError(failure.error, intl('es'))).toBe(
      'Inicia sesión para generar entrevistas sintéticas.',
    );
    expect(findProtocol).not.toHaveBeenCalled();
    expect(generateNetwork).not.toHaveBeenCalled();
  });

  it.each(['{broken JSON', JSON.stringify({ count: -1 })])(
    'returns actionable encoded invalid-request guidance for %s',
    async (body) => {
      const response = await POST(request(body));
      expect(response.status).toBe(400);
      const failure = syntheticGenerationFailureSchema.parse(
        await response.json(),
      );
      expect(formatMessageError(failure.error, intl('en'))).toBe(
        'The interview generation request is invalid. Reload the page and try again.',
      );
      expect(findProtocol).not.toHaveBeenCalled();
      expect(generateNetwork).not.toHaveBeenCalled();
    },
  );

  it('preserves the missing-protocol refusal instead of a generic generation failure', async () => {
    findProtocol.mockResolvedValue(null);
    const response = await POST(request());
    expect(response.status).toBe(404);
    const failure = syntheticGenerationFailureSchema.parse(
      await response.json(),
    );
    expect(formatMessageError(failure.error, intl('es'))).toBe(
      'Este protocolo ya no está disponible. Selecciona otro protocolo.',
    );
    expect(findProtocol).toHaveBeenCalledWith({
      where: { id: 'protocol-1-live' },
    });
    expect(generateNetwork).not.toHaveBeenCalled();
  });

  // Generating against an empty stand-in for a protocol that does not parse
  // would fill the deployment with interviews that hold nothing.
  it('refuses to generate from a protocol it cannot read, rather than from an empty stand-in', async () => {
    findProtocol.mockResolvedValue({
      name: 'Fixture',
      stages: [{ id: 'stage-1', type: 'NotAnInterface' }],
      codebook: {},
      localization: { defaultLocale: 'en', locales: ['en'] },
    });
    const response = await POST(request());
    expect(response.status).toBe(500);
    const failure = syntheticGenerationFailureSchema.parse(
      await response.json(),
    );
    expect(formatMessageError(failure.error, intl('en'))).toBe(
      'This protocol could not be read, so no interviews were generated.',
    );
    expect(generateNetwork).not.toHaveBeenCalled();
    expect(createInterview).not.toHaveBeenCalled();
    expect(captureException).toHaveBeenCalledWith(expect.anything(), {
      context: 'synthetic.protocol.unreadable',
    });
  });

  it('streams named constraints with owning-package reasons and retains the original diagnostic after partial creation', async () => {
    const error = new SyntheticDataConstraintError([
      {
        entity: 'node',
        entityTypeName: 'Personas',
        variableIds: ['age', 'height'],
        variableNames: ['Edad', 'Altura'],
        rules: ['minValue', 'maxValue'],
        reason: 'original diagnostic',
        reasonCode: 'invertedBounds',
      },
    ]);
    generateNetwork
      .mockReturnValueOnce({ network: {}, currentStep: 0, droppedOut: false })
      .mockImplementationOnce(() => {
        throw error;
      });
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('text/event-stream');
    const stream = await response.text();
    const events = stream
      .trim()
      .split('\n\n')
      .map((event) =>
        syntheticGenerationEventSchema.parse(
          JSON.parse(event.slice('data: '.length)),
        ),
      );
    expect(events).toHaveLength(2);
    expect(events[0]).toEqual({ type: 'progress', current: 1, total: 2 });
    const failure = events[1];
    expect(failure?.type).toBe('error');
    if (failure?.type !== 'error')
      throw new Error('Expected the failed generation event');
    expect(failure.details).toHaveLength(1);
    const detail = failure.details?.[0];
    if (!detail) throw new Error('Expected a structured constraint detail');
    expect(formatMessageError(detail.subject, intl('en'))).toBe(
      'Attributes on node type Personas: Edad and Altura',
    );
    expect(formatMessageError(detail.subject, intl('es'))).toBe(
      'Atributos del tipo de nodo Personas: Edad y Altura',
    );
    expect(formatMessageError(detail.reason, intl('es'))).toBe(
      'El mínimo supera el máximo, por lo que no se permite ninguna respuesta. Ajusta estos límites.',
    );
    expect(failure.diagnostic).toBe(error.message);
    expect(stream).toContain(`"message":${JSON.stringify(error.message)}`);
    expect(createInterview).toHaveBeenCalledOnce();
    expect(addEvent).not.toHaveBeenCalled();
  });
});

describe('the finish recorded for generated interviews', () => {
  const INELIGIBLE_STAGE_ID = createProtocolObjectId();
  const COMPLETED_STAGE_ID = createProtocolObjectId();
  const finishStage = {
    id: INELIGIBLE_STAGE_ID,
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
    outcome: 'ineligible',
  };
  // Stored as a valid schema 9 design, which the route parses before it
  // generates anything.
  const protocolWithFinish = {
    id: 'protocol-1-live',
    name: 'Fixture',
    codebook: {},
    localization: { defaultLocale: 'en', locales: ['en'] },
    stages: [
      {
        id: createProtocolObjectId(),
        type: 'Information',
        label: 'Info',
        content: { en: '# Info' },
      },
      finishStage,
      // A later ending, which the generated routes below never reach.
      { ...finishStage, id: COMPLETED_STAGE_ID, outcome: 'completed' },
    ],
  };

  it('records the finish stage the interview reached, and its outcome, on a completed interview, and none on one that dropped out', async () => {
    findProtocol.mockResolvedValue(protocolWithFinish);
    generateNetwork
      .mockReturnValueOnce({ network: {}, currentStep: 1, droppedOut: false })
      .mockReturnValueOnce({ network: {}, currentStep: 0, droppedOut: true });

    await (await POST(request())).text();

    const [completed, droppedOut] = createInterview.mock.calls.map(
      ([args]) => (args as { data: Record<string, unknown> }).data,
    );
    expect(completed).toMatchObject({
      protocol: { connect: { id: 'protocol-1-live' } },
      finishStageId: INELIGIBLE_STAGE_ID,
      finishOutcome: 'ineligible',
    });
    expect(completed?.finishTime).toBeInstanceOf(Date);
    expect(droppedOut?.finishTime).toBeNull();
    expect(droppedOut).not.toHaveProperty('finishStageId');
    expect(droppedOut).not.toHaveProperty('finishOutcome');
  });

  it('records them when an interview that dropped out is completed to meet the minimum', async () => {
    findProtocol.mockResolvedValue(protocolWithFinish);
    generateNetwork
      .mockReturnValueOnce({ network: {}, currentStep: 0, droppedOut: true })
      .mockReturnValueOnce({ network: {}, currentStep: 0, droppedOut: true })
      .mockReturnValue({ network: {}, currentStep: 1, droppedOut: false });
    findInterviews.mockResolvedValue([
      { id: 'created-interview-1', startTime: new Date() },
    ]);

    await (
      await POST(
        request(
          JSON.stringify({
            protocolId: 'protocol-1',
            count: 2,
            simulateDropOut: true,
          }),
        ),
      )
    ).text();

    expect(updateInterview).toHaveBeenCalledOnce();
    expect(updateInterview.mock.calls[0]?.[0]).toMatchObject({
      where: { id: 'created-interview-1' },
      data: {
        finishStageId: INELIGIBLE_STAGE_ID,
        finishOutcome: 'ineligible',
      },
    });
  });
});

describe('the stage metadata of an interview completed to meet the minimum', () => {
  const dropOutRequest = () =>
    request(
      JSON.stringify({
        protocolId: 'protocol-1',
        count: 2,
        simulateDropOut: true,
      }),
    );

  beforeEach(() => {
    findInterviews.mockResolvedValue([
      { id: 'created-interview-1', startTime: new Date() },
    ]);
  });

  it('clears the metadata of the network it replaces when the new one has none', async () => {
    const droppedOut = {
      network: {},
      stageMetadata: { 'census-stage': [['node-a', 'node-b', true]] },
      currentStep: 0,
      droppedOut: true,
    };
    generateNetwork
      .mockReturnValueOnce(droppedOut)
      .mockReturnValueOnce(droppedOut)
      .mockReturnValue({
        network: {},
        stageMetadata: null,
        currentStep: 0,
        droppedOut: false,
      });

    await (await POST(dropOutRequest())).text();

    expect(updateInterview).toHaveBeenCalledOnce();
    // By identity: DbNull has no fields of its own, so a structural match
    // would also accept a missing value.
    expect(updateInterview.mock.calls[0]?.[0].data.stageMetadata).toBe(
      Prisma.DbNull,
    );
  });

  it('stores the new network’s metadata when it has some', async () => {
    const stageMetadata = { 'census-stage': [['node-c', 'node-d', true]] };
    generateNetwork
      .mockReturnValueOnce({ network: {}, currentStep: 0, droppedOut: true })
      .mockReturnValueOnce({ network: {}, currentStep: 0, droppedOut: true })
      .mockReturnValue({
        network: {},
        stageMetadata,
        currentStep: 0,
        droppedOut: false,
      });

    await (await POST(dropOutRequest())).text();

    expect(updateInterview.mock.calls[0]?.[0]).toMatchObject({
      data: { stageMetadata },
    });
  });
});
