import type { Finding } from '@codaco/protocol-builder-core/review/contract';
import { recordFix } from '@codaco/protocol-builder-core/review/protocolFix';
import type { StoredReviewRecord } from '@codaco/protocol-builder-core/review/record';
import { testId } from '@codaco/protocol-builder-core/testing/testId';
import { fixtureProtocol } from '@codaco/protocol-builder/testing/protocolFixture';
import type { CurrentProtocol } from '@codaco/protocol-validation';

/** Three languages. Spanish and Arabic have no translation of one stage. */
export const translatedProtocol: CurrentProtocol = {
  name: 'Support networks',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en', 'es', 'ar'] },
  assetManifest: {},
  codebook: { node: {}, edge: {}, ego: {} },
  stages: [
    {
      id: testId('welcome'),
      type: 'Information',
      label: 'Welcome',
      content: { en: 'Thank you for taking part in this study.' },
    },
    {
      id: testId('about'),
      type: 'Information',
      label: 'About the study',
      content: { en: 'This study is about the people who support you.' },
    },
    {
      id: testId('thanks'),
      type: 'Information',
      label: 'Thanks',
      content: {
        en: 'You can close this window.',
        es: 'Puede cerrar esta ventana.',
        ar: 'يمكنك إغلاق هذه النافذة.',
      },
    },
  ],
};

export const reviewedProtocol: CurrentProtocol = {
  ...fixtureProtocol(),
  experiments: {
    protocolReview: {
      studyContext: {
        synopsis: 'A cross-sectional study of support networks in later life.',
        population: 'Adults over 65 who live alone',
        administration: 'face_to_face',
        researchQuestions: ['Who do older adults ask for support?'],
      },
    },
  },
};

const [firstStage] = reviewedProtocol.stages;
if (firstStage === undefined) throw new Error('The protocol has no stage');

const finding: Finding = {
  id: 'title',
  severity: 'worth_fixing',
  category: 'wording',
  title: 'The first stage has a name that says little',
  explanation: 'A researcher who reads the protocol may not know its purpose.',
  stageId: firstStage.id,
  codebookEntity: null,
  codebookTypeId: null,
  fix: {
    summary: 'Give the stage a name that says what it is for.',
    changes: ['Rename the stage'],
    operations: [
      {
        op: 'set',
        path: `/stages/${firstStage.id}/label`,
        value: JSON.stringify('Welcome to the study'),
      },
    ],
  },
};

/** A finished review of `reviewedProtocol`, as the browser stores it. */
export const storedReview = (protocolId: string): StoredReviewRecord => ({
  protocolId,
  shareReviews: null,
  review: {
    reviewId: '0b8f4c1e-9d0a-4a3e-8f8f-1f2e3d4c5b6a',
    createdAt: Date.parse('2026-12-01T09:00:00.000Z'),
    locale: 'en',
    defaultLocale: 'en',
    provider: 'own',
    findings: [
      {
        finding,
        ...recordFix(reviewedProtocol, finding.fix.operations),
        decision: 'undecided',
        inverse: null,
      },
    ],
  },
});
