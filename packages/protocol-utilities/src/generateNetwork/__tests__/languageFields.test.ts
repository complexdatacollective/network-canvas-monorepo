import { describe, expect, it } from 'vitest';

import {
  type ContentNodes,
  type LocalizedString,
  printContentDocument,
  type Stage,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  type NcNetwork,
} from '@codaco/shared-consts';

import { testId } from '../../__tests__/testId.ts';
import { generateNetwork } from '../../generateNetwork.ts';
import { SyntheticDataConstraintError } from '../constraints/error.ts';

// A form asks only the fields that its document places in the language of
// the interview. A field that only another language's document places is not
// part of the form in this interview, so no participant answers it, and the
// rules on its variable never apply: neither the check that the protocol's
// rules can be met nor the draw may count it.
//
// Each case below declares a rule that no value can meet in the interview's
// population, on a variable that only the Spanish document asks. Generated
// in Spanish, the protocol is refused; generated in English, nobody is asked
// the field, so the protocol is generated and nobody has an answer to it.

type Codebook = Parameters<typeof generateNetwork>[0]['codebook'];

const SEEDS = Array.from({ length: 10 }, (_, index) => index + 1);

const PERSON = 'person';

const NAME = testId('name');
const NICKNAME = testId('nickname');
const AGE = testId('age');
const EGO_NAME = testId('ego-name');
const EGO_AGE = testId('ego-age');

const field = (variable: string) =>
  ({ kind: 'field', fieldId: `field-${variable}` }) as const;

const formField = (variable: string) => ({
  id: `field-${variable}`,
  variable,
  prompt: { en: 'Question', es: 'Pregunta' },
});

const en = (text: string): LocalizedString => ({ en: text, es: text });

/** A form whose English and Spanish documents each place their own fields. */
const form = (english: ContentNodes, spanish: ContentNodes) => {
  const placed = [...english, ...spanish].flatMap((block) =>
    block.kind === 'field' ? [block.fieldId.replace(/^field-/, '')] : [],
  );
  return {
    content: {
      en: printContentDocument(english),
      es: printContentDocument(spanish),
    },
    fields: [...new Set(placed)].map(formField),
  };
};

// Two people, each of whom would need a different age between 1 and 1, and
// an ego variable that may not be unique: no interview can meet either rule.
const codebook = {
  ego: {
    variables: {
      [EGO_NAME]: { name: 'ego_name', type: 'text' },
      [EGO_AGE]: {
        name: 'ego_age',
        type: 'number',
        validation: { required: true, unique: true },
      },
    },
  },
  node: {
    [PERSON]: {
      color: 'node-color-seq-1',
      variables: {
        [NAME]: { name: 'name', type: 'text' },
        [NICKNAME]: { name: 'nickname', type: 'text' },
        [AGE]: {
          name: 'age',
          type: 'number',
          validation: {
            required: true,
            unique: true,
            minValue: 1,
            maxValue: 1,
          },
        },
      },
    },
  },
} as unknown as Codebook;

const nameGenerator = (english: ContentNodes, spanish: ContentNodes): Stage =>
  ({
    id: testId('name-generator'),
    label: en('Name generator'),
    type: 'NameGenerator',
    subject: { entity: 'node', types: [PERSON] },
    form: { title: en('Add a person'), ...form(english, spanish) },
    prompts: [{ id: testId('name-generator-prompt'), text: en('Who?') }],
    behaviours: { minNodes: 2, maxNodes: 2 },
  }) as unknown as Stage;

const alterForm = (english: ContentNodes, spanish: ContentNodes): Stage =>
  ({
    id: testId('alter-form'),
    label: en('About each person'),
    type: 'AlterForm',
    subject: { entity: 'node', types: [PERSON] },
    form: form(english, spanish),
  }) as unknown as Stage;

const egoForm = (english: ContentNodes, spanish: ContentNodes): Stage =>
  ({
    id: testId('ego-form'),
    label: en('About you'),
    type: 'EgoForm',
    form: form(english, spanish),
  }) as unknown as Stage;

const run = (stages: Stage[], seed: number, formLanguage: string): NcNetwork =>
  generateNetwork({
    codebook,
    stages,
    seed,
    formLanguage,
    localization: { defaultLocale: 'en', locales: ['en', 'es'] },
  }).network;

/**
 * Generates `stages` in English, where nobody is asked `variable`, and in
 * Spanish, where the rule on it cannot be met.
 */
const expectAskedOnlyInSpanish = (
  stages: Stage[],
  answers: (network: NcNetwork) => readonly Record<string, unknown>[],
  variable: string,
) => {
  expect(() => run(stages, 1, 'es')).toThrow(SyntheticDataConstraintError);
  for (const seed of SEEDS) {
    const network = run(stages, seed, 'en');
    for (const attributes of answers(network)) {
      expect(attributes).not.toHaveProperty(variable);
    }
  }
};

const nodeAnswers = (network: NcNetwork) =>
  network.nodes.map((node) => node[entityAttributesProperty]);

describe('generateNetwork reads only the fields that the language of the interview asks', () => {
  it('on a name generator form', () => {
    expectAskedOnlyInSpanish(
      [nameGenerator([field(NAME)], [field(NAME), field(AGE)])],
      nodeAnswers,
      AGE,
    );
  });

  it('on an alter form', () => {
    expectAskedOnlyInSpanish(
      [
        nameGenerator([field(NAME)], [field(NAME)]),
        alterForm([field(NICKNAME)], [field(AGE)]),
      ],
      nodeAnswers,
      AGE,
    );
  });

  it('on an ego form', () => {
    expectAskedOnlyInSpanish(
      [egoForm([field(EGO_NAME)], [field(EGO_AGE)])],
      (network) => [network.ego[entityAttributesProperty]],
      EGO_AGE,
    );
  });
});
