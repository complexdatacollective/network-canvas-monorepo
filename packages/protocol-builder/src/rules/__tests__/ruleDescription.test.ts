import { describe, expect, it } from 'vitest';

import {
  createAppIntl,
  FIRST_STRONG_ISOLATE,
  POP_DIRECTIONAL_ISOLATE,
} from '@codaco/app-i18n/messages';
import {
  testTypeId,
  testVariableId,
  testId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  type Codebook,
  dynamicValueNameFor,
  type Functions,
  type FunctionUse,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import type { FunctionRuleSource } from '../../fields/dynamicText/editorEnvironment.ts';
import { namingFor } from '../../fields/dynamicText/valueNaming.ts';
import { functionRuleReadingOf } from '../ruleCodebookSource.ts';
import { describeRule, type FunctionRuleReading } from '../ruleDescription.ts';
import { testCodebook } from './fixtures.ts';

const PERSON = testTypeId('person');
const FRIEND = testTypeId('friend');
const GHOST = testTypeId('ghost');
const RIVAL = testTypeId('rival');
const AGE = testVariableId('age');
const CLOSENESS = testVariableId('closeness');
const CONSENT = testVariableId('consent');
const EGO_NAME = testVariableId('egoName');
const FAVOURITE_COLOUR = testVariableId('favouriteColour');
const HOME = testVariableId('home');
const MET = testVariableId('met');
const MOOD = testVariableId('mood');
const NOTE = testVariableId('note');
const SECRET = testVariableId('secret');

const codebook = testCodebook;

describe('describeRule', () => {
  it('resolves a presence rule against the codebook', () => {
    const description = describeRule({
      rule: {
        id: 'rule-1',
        type: 'node',
        options: { type: PERSON, operator: 'EXISTS' },
      },
      codebook,
    });

    expect(description.entity).toEqual({
      kind: 'node',
      typeId: PERSON,
      label: 'Person',
      missing: false,
    });
    expect(description.attribute).toBeUndefined();
    expect(description.operand).toBeUndefined();
    expect(description.operator.text).toBe('exists');
    expect(description.columns).toBe(false);
    expect(description.text).toBe('Person exists');
    expect(description.problems).toEqual([]);
  });

  it('describes a rule naming a layout by the layout’s name', () => {
    // `home` is a layout of the codebook, not an attribute of the person
    // type, and a rule naming it asks whether a person has a position there.
    const description = describeRule({
      rule: {
        id: 'rule-layout',
        type: 'node',
        options: { type: PERSON, attribute: HOME, operator: 'EXISTS' },
      },
      codebook,
    });

    expect(description.attribute).toMatchObject({
      label: 'Home',
      type: 'layout',
      missing: false,
    });
    // Its answer is the node's position, so the sentence says the node has
    // been placed in the layout, and there is no comparison to read after it.
    expect(description.text).toBe('Person placed in the Home layout');
    expect(description.operator.text).toBe('');
    expect(description.columns).toBe(false);
    expect(description.problems).toEqual([]);
  });

  it('describes a rule asking that a node has not been placed in a layout', () => {
    const description = describeRule({
      rule: {
        id: 'rule-layout-absent',
        type: 'node',
        options: { type: PERSON, attribute: HOME, operator: 'NOT_EXISTS' },
      },
      codebook,
    });

    expect(description.text).toBe('Person not placed in the Home layout');
    expect(description.problems).toEqual([]);
  });

  it('substitutes the authored option labels for stored option values', () => {
    const description = describeRule({
      rule: {
        id: 'rule-2',
        type: 'node',
        options: {
          type: PERSON,
          attribute: MOOD,
          operator: 'INCLUDES',
          value: ['happy', 'sad'],
        },
      },
      codebook,
    });

    expect(description.attribute).toEqual({
      id: MOOD,
      label: 'Mood',
      type: 'categorical',
      missing: false,
    });
    expect(description.operand?.items).toEqual([
      { value: 'Happy', authoredLabel: true },
      { value: 'Sad', authoredLabel: true },
    ]);
    expect(description.columns).toBe(true);
    expect(description.text).toBe('Person where Mood includes Happy and Sad');
    expect(description.problems).toEqual([]);
  });

  it('does not read a pattern operand as authored prose', () => {
    const description = describeRule({
      rule: {
        id: 'rule-3',
        type: 'node',
        options: {
          type: PERSON,
          attribute: NOTE,
          operator: 'CONTAINS',
          value: '.*abc.*',
        },
      },
      codebook,
    });

    expect(description.operand).toEqual({
      items: [{ value: '.*abc.*', authoredLabel: false }],
      listType: 'conjunction',
    });
  });

  it('does not read a pattern against a multi-select attribute as prose', () => {
    const description = describeRule({
      rule: {
        id: 'rule-21',
        type: 'node',
        options: {
          type: PERSON,
          attribute: MOOD,
          operator: 'CONTAINS',
          value: '.*happy.*',
        },
      },
      codebook,
    });

    // The option labels of a categorical attribute ARE authored prose, but
    // this operand is not one of them: it is a regular expression, and
    // Markdown eats the very characters that make it one.
    expect(description.operand).toEqual({
      items: [{ value: '.*happy.*', authoredLabel: false }],
      listType: 'conjunction',
    });
  });

  it('reads an option-count operand as a number, not an option label', () => {
    const description = describeRule({
      rule: {
        id: 'rule-4',
        type: 'node',
        options: {
          type: PERSON,
          attribute: MOOD,
          operator: 'OPTIONS_GREATER_THAN',
          value: 1,
        },
      },
      codebook,
    });

    expect(description.operand).toEqual({
      items: [{ value: 1, authoredLabel: false }],
      listType: 'conjunction',
    });
    expect(description.text).toBe(
      'Person where Mood has selected options greater than 1',
    );
  });

  it('addresses an ego rule in the ego voice', () => {
    const description = describeRule({
      rule: {
        id: 'rule-5',
        type: 'ego',
        options: {
          attribute: EGO_NAME,
          operator: 'EXACTLY',
          value: 'Alex',
        },
      },
      codebook,
    });

    expect(description.entity).toEqual({
      kind: 'ego',
      label: 'Ego',
      missing: false,
    });
    expect(description.operator.text).toBe('that is exactly equal to');
    expect(description.text).toBe(
      'Ego has EgoName that is exactly equal to Alex',
    );
  });

  it('resolves an edge rule against the edge codebook', () => {
    const description = describeRule({
      rule: {
        id: 'rule-6',
        type: 'edge',
        options: {
          type: FRIEND,
          attribute: CLOSENESS,
          operator: 'GREATER_THAN',
          value: 3,
        },
      },
      codebook,
    });

    expect(description.entity).toMatchObject({
      kind: 'edge',
      label: 'Friend',
      missing: false,
    });
    expect(description.attribute?.type).toBe('scalar');
    expect(description.text).toBe('Friend where Closeness is greater than 3');
  });

  /**
   * `EXISTS`/`NOT_EXISTS` against an attribute asks whether it has an answer,
   * in skip logic and filters as in conditions. The editor offers both for
   * every attribute, so the sentence names the comparison after the same
   * subject as every other attribute rule: "Person where Age has an answer".
   * Ending at the attribute ("Person where Age") read as a rule that had not
   * been finished.
   */
  describe('a rule about whether an attribute was answered', () => {
    it('names the comparison after the attribute', () => {
      const description = describeRule({
        rule: {
          id: 'rule-13',
          type: 'node',
          options: { type: PERSON, attribute: AGE, operator: 'EXISTS' },
        },
        codebook,
      });

      expect(description.text).toBe('Person where Age has an answer');
      expect(description.columns).toBe(true);
      expect(description.problems).toEqual([]);
    });

    it('names its negative after the attribute', () => {
      const description = describeRule({
        rule: {
          id: 'rule-14',
          type: 'node',
          options: { type: PERSON, attribute: AGE, operator: 'NOT_EXISTS' },
        },
        codebook,
      });

      expect(description.text).toBe('Person where Age has no answer');
    });

    it('addresses the same rule about the ego in the ego voice', () => {
      const description = describeRule({
        rule: {
          id: 'rule-15',
          type: 'ego',
          options: { attribute: EGO_NAME, operator: 'EXISTS' },
        },
        codebook,
      });

      expect(description.text).toBe('Ego has EgoName that has an answer');
    });

    it('leaves a legacy operand out of the sentence', () => {
      const description = describeRule({
        rule: {
          id: 'rule-16',
          type: 'node',
          options: {
            type: PERSON,
            attribute: AGE,
            operator: 'EXISTS',
            // Nothing is compared, so an operand a legacy protocol left behind
            // is not part of what the rule says.
            value: 30,
          },
        },
        codebook,
      });

      expect(description.operand).toBeUndefined();
      expect(description.text).toBe('Person where Age has an answer');
    });

    it('does not report the operator the schema still accepts as invalid', () => {
      const description = describeRule({
        rule: {
          id: 'rule-17',
          type: 'node',
          options: { type: PERSON, attribute: NOTE, operator: 'EXISTS' },
        },
        codebook,
      });

      // The editor's own list of offered operators is narrower than the
      // schema's. Marking a rule the schema accepts would send the researcher
      // to fix something that is not broken.
      expect(description.problems).toEqual([]);
    });
  });

  describe('an operator the attribute type does not allow', () => {
    it('reports a rule the schema would reject', () => {
      const description = describeRule({
        rule: {
          id: 'rule-18',
          type: 'node',
          options: {
            type: PERSON,
            attribute: NOTE,
            operator: 'GREATER_THAN',
            value: 3,
          },
        },
        codebook,
      });

      expect(description.problems).toContainEqual({
        code: 'invalidOperator',
        message:
          'This rule uses an operator that is not valid for its attribute type. Edit or delete the rule.',
      });
    });

    it('says nothing about an operator the attribute type allows', () => {
      const description = describeRule({
        rule: {
          id: 'rule-19',
          type: 'node',
          options: {
            type: PERSON,
            attribute: AGE,
            operator: 'GREATER_THAN',
            value: 3,
          },
        },
        codebook,
      });

      expect(description.problems).toEqual([]);
    });

    it('says nothing about an attribute the codebook no longer describes', () => {
      const description = describeRule({
        rule: {
          id: 'rule-20',
          type: 'node',
          options: {
            type: PERSON,
            attribute: FAVOURITE_COLOUR,
            operator: 'GREATER_THAN',
            value: 3,
          },
        },
        codebook,
      });

      // Nothing is known about what a deleted attribute's operator ought to
      // be, and the deletion is already reported. A second message about the
      // same rule would be one more thing to read and nothing more to do.
      expect(description.problems.map((problem) => problem.code)).toEqual([
        'missingAttribute',
      ]);
    });
  });

  describe('an operator a rule about presence cannot use', () => {
    it('reports one the schema would reject', () => {
      const description = describeRule({
        rule: {
          id: 'rule-21',
          type: 'node',
          // A rule with no attribute asks only whether the type is there, and
          // the schema's type-level set is EXISTS/NOT_EXISTS. A hand-edited or
          // imported protocol can hold this, and the row is where the
          // researcher has to be able to see it.
          options: { type: PERSON, operator: 'EXACTLY', value: 3 },
        },
        codebook,
      });

      expect(description.problems).toContainEqual({
        code: 'invalidOperator',
        message:
          'This rule asks whether an entity type is present, but uses an operator that cannot ask that. Edit or delete the rule.',
      });
    });

    it('says nothing about a presence operator', () => {
      const description = describeRule({
        rule: {
          id: 'rule-22',
          type: 'node',
          options: { type: PERSON, operator: 'NOT_EXISTS' },
        },
        codebook,
      });

      expect(description.problems).toEqual([]);
    });

    it('leaves an attribute rule to the attribute-type check', () => {
      const description = describeRule({
        rule: {
          id: 'rule-23',
          type: 'node',
          // The same operator, against an attribute that allows it. A presence
          // check that reached this rule would refuse a rule that is correct.
          options: {
            type: PERSON,
            attribute: AGE,
            operator: 'EXACTLY',
            value: 3,
          },
        },
        codebook,
      });

      expect(description.problems).toEqual([]);
    });

    it('says nothing more about a rule whose target it cannot read', () => {
      const description = describeRule({
        rule: {
          id: 'rule-24',
          type: 'chimera',
          options: { type: PERSON, operator: 'EXACTLY', value: 3 },
        },
        codebook,
      });

      // Which operators are legal depends on what the rule is about, and this
      // rule does not say. The unreadable target is already reported.
      expect(description.problems.map((problem) => problem.code)).not.toContain(
        'invalidOperator',
      );
    });
  });

  describe('references the codebook can no longer account for', () => {
    it('reports a deleted attribute rather than throwing', () => {
      const description = describeRule({
        rule: {
          id: 'rule-7',
          type: 'node',
          options: {
            type: PERSON,
            attribute: FAVOURITE_COLOUR,
            operator: 'EXACTLY',
            value: 'blue',
          },
        },
        codebook,
      });

      expect(description.attribute).toEqual({
        id: FAVOURITE_COLOUR,
        label: FAVOURITE_COLOUR,
        type: undefined,
        missing: true,
      });
      expect(description.problems).toContainEqual({
        code: 'missingAttribute',
        message:
          'This rule refers to an attribute that is no longer in the codebook. Edit or delete the rule.',
      });
      // The rest of the sentence still reads, so the researcher can see which
      // rule they have to fix.
      expect(description.text).toBe(
        `Person where ${FAVOURITE_COLOUR} is exactly equal to blue`,
      );
    });

    it('reports a deleted node type rather than throwing', () => {
      const description = describeRule({
        rule: {
          id: 'rule-8',
          type: 'node',
          options: { type: GHOST, operator: 'EXISTS' },
        },
        codebook,
      });

      expect(description.entity).toMatchObject({
        kind: 'node',
        label: GHOST,
        missing: true,
      });
      expect(description.problems.map((problem) => problem.code)).toContain(
        'missingEntityType',
      );
    });

    it('reports a deleted edge type rather than throwing', () => {
      const description = describeRule({
        rule: {
          id: 'rule-9',
          type: 'edge',
          options: { type: RIVAL, operator: 'NOT_EXISTS' },
        },
        codebook,
      });

      expect(description.entity).toMatchObject({ kind: 'edge', missing: true });
      expect(description.problems.map((problem) => problem.code)).toContain(
        'missingEntityType',
      );
    });

    it('reports an ego rule in a protocol with no ego attributes', () => {
      const description = describeRule({
        rule: {
          id: 'rule-10',
          type: 'ego',
          options: { attribute: EGO_NAME, operator: 'EXISTS' },
        },
        codebook: { node: {}, edge: {} },
      });

      expect(description.entity).toMatchObject({ kind: 'ego', missing: true });
      expect(description.problems.map((problem) => problem.code)).toContain(
        'missingEntityType',
      );
    });
  });

  /**
   * An encrypted answer is stored as ciphertext only the participant's
   * passphrase opens, and rules are checked without it — so the protocol
   * schema refuses a rule comparing one wherever the rule reads interview
   * answers. Only a panel over an imported file may compare one; any rule set
   * may ask whether it was answered.
   */
  describe('an attribute the participant’s passphrase protects', () => {
    const encryptedRule = {
      id: 'rule-11',
      type: 'node',
      options: {
        type: PERSON,
        attribute: SECRET,
        operator: 'EXACTLY',
        value: 'Ada',
      },
    };

    it('reports the rule unless the rule set allows it', () => {
      const description = describeRule({ rule: encryptedRule, codebook });

      // Still the attribute the codebook has, not one it lost.
      expect(description.attribute).toMatchObject({
        id: SECRET,
        label: 'Secret',
        missing: false,
      });
      expect(description.problems).toEqual([
        {
          code: 'encryptedAttribute',
          message:
            'This rule compares the answers to an encrypted attribute. Rules are checked without the participant’s passphrase, so they can only check whether an encrypted attribute is answered. Edit or delete the rule.',
        },
      ]);
    });

    it.each(['EXISTS', 'NOT_EXISTS'])(
      'reports nothing for a rule that only asks whether it is answered: %s',
      (operator) => {
        expect(
          describeRule({
            rule: {
              id: 'rule-12',
              type: 'node',
              options: { type: PERSON, attribute: SECRET, operator },
            },
            codebook,
          }).problems,
        ).toEqual([]);
      },
    );
  });

  /**
   * An operator can survive a retype while the operand it was entered for
   * cannot: both `number` and `categorical` accept `EXACTLY`, but a number
   * answers with a number and a categorical answers with a list of the options
   * that were selected. The protocol schema accepts either shape at `value`,
   * so nothing downstream of the builder catches this.
   */
  describe('an operand the attribute type can no longer be compared against', () => {
    const OPERAND_MESSAGE =
      'This rule compares its attribute against a value of the wrong kind for the attribute’s type. Edit or delete the rule.';

    it('reports a scalar operand left behind by a retype to categorical', () => {
      const description = describeRule({
        rule: {
          id: 'rule-22',
          type: 'node',
          options: {
            type: PERSON,
            attribute: MOOD,
            operator: 'EXACTLY',
            value: 5,
          },
        },
        codebook,
      });

      expect(description.problems).toContainEqual({
        code: 'invalidOperand',
        message: OPERAND_MESSAGE,
      });
    });

    it('reports a list operand left behind by a retype to number', () => {
      const description = describeRule({
        rule: {
          id: 'rule-23',
          type: 'node',
          options: {
            type: PERSON,
            attribute: AGE,
            operator: 'EXACTLY',
            value: ['happy'],
          },
        },
        codebook,
      });

      expect(description.problems.map((problem) => problem.code)).toContain(
        'invalidOperand',
      );
    });

    it('says nothing about an operand the attribute type still reads', () => {
      const description = describeRule({
        rule: {
          id: 'rule-24',
          type: 'node',
          options: {
            type: PERSON,
            attribute: MOOD,
            operator: 'EXACTLY',
            value: ['happy'],
          },
        },
        codebook,
      });

      expect(description.problems).toEqual([]);
    });

    it('says nothing about an option count, which is a number whatever the attribute is', () => {
      const description = describeRule({
        rule: {
          id: 'rule-25',
          type: 'node',
          options: {
            type: PERSON,
            attribute: MOOD,
            operator: 'OPTIONS_EQUALS',
            value: 2,
          },
        },
        codebook,
      });

      expect(description.problems).toEqual([]);
    });

    it('says nothing about a single option compared with includes', () => {
      const description = describeRule({
        rule: {
          id: 'rule-26',
          type: 'node',
          options: {
            type: PERSON,
            attribute: MOOD,
            operator: 'INCLUDES',
            // The runtime compares one option against the stored selection, so
            // a rule authored before the editor emitted a list still matches.
            value: 'happy',
          },
        },
        codebook,
      });

      expect(description.problems).toEqual([]);
    });

    it('says nothing about an attribute the codebook no longer describes', () => {
      const description = describeRule({
        rule: {
          id: 'rule-27',
          type: 'node',
          options: {
            type: PERSON,
            attribute: FAVOURITE_COLOUR,
            operator: 'EXACTLY',
            value: ['happy'],
          },
        },
        codebook,
      });

      // Nothing is known about what a deleted attribute's operand ought to
      // look like, and the deletion is already reported.
      expect(description.problems.map((problem) => problem.code)).toEqual([
        'missingAttribute',
      ]);
    });
  });

  /**
   * The same drift one step finer than a retype. The attribute is still there
   * and still answered by choosing from a list; the operand is still an option
   * value. It is only no longer one of the options this attribute offers,
   * because a collaborator renamed or deleted it — and a rule that reads
   * perfectly and can never match is exactly the kind nothing else reports.
   */
  describe('an operand naming an option the attribute no longer offers', () => {
    const MISSING_OPTION_MESSAGE =
      'This rule compares its attribute against an option that is no longer one of that attribute’s choices. Edit or delete the rule.';

    it('reports an option the codebook has lost', () => {
      const description = describeRule({
        rule: {
          id: 'rule-28',
          type: 'node',
          options: {
            type: PERSON,
            attribute: MOOD,
            operator: 'EXACTLY',
            value: ['retired'],
          },
        },
        codebook,
      });

      expect(description.problems).toContainEqual({
        code: 'missingOption',
        message: MISSING_OPTION_MESSAGE,
      });
    });

    it('reports one stale option inside a list of good ones', () => {
      const description = describeRule({
        rule: {
          id: 'rule-29',
          type: 'node',
          options: {
            type: PERSON,
            attribute: MOOD,
            operator: 'INCLUDES',
            value: ['happy', 'retired'],
          },
        },
        codebook,
      });

      expect(description.problems.map((problem) => problem.code)).toEqual([
        'missingOption',
      ]);
    });

    it('says nothing about a rule whose options are all still authored', () => {
      const description = describeRule({
        rule: {
          id: 'rule-30',
          type: 'node',
          options: {
            type: PERSON,
            attribute: MOOD,
            operator: 'INCLUDES',
            value: ['happy', 'sad'],
          },
        },
        codebook,
      });

      expect(description.problems).toEqual([]);
    });

    it('still reads the rule back as a sentence', () => {
      // Reporting is not refusing to describe: the researcher has to be able
      // to see the rule they are being asked to fix, and an option the
      // codebook has lost has no label but its own value.
      const description = describeRule({
        rule: {
          id: 'rule-31',
          type: 'node',
          options: {
            type: PERSON,
            attribute: MOOD,
            operator: 'EXACTLY',
            value: ['retired'],
          },
        },
        codebook,
      });

      expect(description.text).toBe(
        'Person where Mood is exactly equal to retired',
      );
    });
  });

  describe('a definition the codebook holds without a name', () => {
    /**
     * `name` is a required string in the schema but an empty one is legal, and
     * the editor's own type list already falls back to the id for it. A
     * sentence that does not leaves the preview reading "exists" and the row's
     * edit and delete controls named after nothing.
     */
    const sparseCodebook: Readonly<Codebook> = Object.freeze({
      node: {
        [PERSON]: nodeTypeFixture({
          name: '',
          color: 'node-color-seq-2',
          shape: { default: 'square' },
        }),
      },
      edge: { [FRIEND]: { name: '' } },
    });

    it('names a node type by its id', () => {
      const description = describeRule({
        rule: {
          id: 'rule-28',
          type: 'node',
          options: { type: PERSON, operator: 'EXISTS' },
        },
        codebook: sparseCodebook,
      });

      expect(description.entity?.label).toBe(PERSON);
      expect(description.text).toBe(`${PERSON} exists`);
    });

    it('names an edge type by its id', () => {
      const description = describeRule({
        rule: {
          id: 'rule-29',
          type: 'edge',
          options: { type: FRIEND, operator: 'NOT_EXISTS' },
        },
        codebook: sparseCodebook,
      });

      expect(description.entity?.label).toBe(FRIEND);
      expect(description.text).toBe(`${FRIEND} does not exist`);
    });
  });

  describe('input it cannot trust', () => {
    it.each([
      ['null', null],
      ['a string', 'node'],
      ['an array', []],
      ['an object with no target', { options: {} }],
    ])('describes %s without throwing', (_label, rule) => {
      const description = describeRule({ rule, codebook });
      expect(description.problems.map((problem) => problem.code)).toContain(
        'unknownTarget',
      );
    });

    it('reports an unfinished rule as incomplete', () => {
      const description = describeRule({
        rule: { id: 'rule-11', type: 'node', options: { type: PERSON } },
        codebook,
      });
      expect(description.problems.map((problem) => problem.code)).toContain(
        'incomplete',
      );
    });

    it('survives a codebook entry whose attribute type it does not know', () => {
      const description = describeRule({
        rule: {
          id: 'rule-12',
          type: 'node',
          options: {
            type: PERSON,
            attribute: AGE,
            operator: 'EXACTLY',
            value: { nested: true },
          },
        },
        codebook,
      });
      // An operand no control could have entered is still an operand this rule
      // holds, and is written out as it stands. Dropping it read the rule back
      // as "Person where Age is exactly" — a sentence about a comparison the
      // rule does not make, and the one rule the researcher most needs to see.
      expect(description.operand?.items).toEqual([
        { value: '{"nested":true}', authoredLabel: false },
      ]);
      expect(description.text).toBe(
        'Person where Age is exactly equal to {"nested":true}',
      );
    });

    it('never reads a boolean operand as the option that shares its name', () => {
      // The v8 migration turns a boolean OPTION into its string form and
      // leaves the operands that name it alone, so a migrated protocol holds
      // `[true]` beside the option `"true"`. The interview compares by
      // identity and can never match them — printing the option's own label
      // over the boolean claimed the opposite.
      const description = describeRule({
        rule: {
          id: 'rule-13',
          type: 'node',
          options: {
            type: PERSON,
            attribute: CONSENT,
            operator: 'INCLUDES',
            value: [true],
          },
        },
        codebook: {
          node: {
            [PERSON]: nodeTypeFixture({
              name: 'Person',
              color: 'node-color-seq-2',
              shape: { default: 'square' },
              variables: {
                [CONSENT]: {
                  name: 'Consent',
                  type: 'categorical',
                  options: [
                    {
                      id: testId('option/Consent/true'),
                      label: { en: 'Consented' },
                      value: 'true',
                    },
                    {
                      id: testId('option/Consent/false'),
                      label: { en: 'Declined' },
                      value: 'false',
                    },
                  ],
                },
              },
            }),
          },
        },
      });

      expect(description.operand?.items).toEqual([
        { value: 'true', authoredLabel: false },
      ]);
      expect(description.problems.map((problem) => problem.code)).toContain(
        'unusableOption',
      );
      expect(description.problems.map((problem) => problem.message)).toContain(
        'This rule compares its attribute against a Boolean value, which cannot be one of that attribute’s choices. Edit or delete the rule.',
      );
    });
  });
});

/**
 * What a problem message may and may not claim.
 *
 * A rule the codebook has moved under is reported wherever it is found, and
 * the message is read by a researcher deciding which rule to open. It may
 * therefore state facts — this is the value, this is what the attribute
 * records — and it may not state a consequence that depends on the operator
 * above it: `not` and `does not contain` are TRUE whenever the comparison
 * fails, so an operand no answer can equal makes such a rule match every
 * participant rather than none of them. Saying "the rule can never match"
 * beside one is the opposite of what happens.
 */
describe('a problem beside an operator that negates its comparison', () => {
  const yearCodebook: Readonly<Codebook> = {
    node: {
      [PERSON]: nodeTypeFixture({
        name: 'Person',
        color: 'node-color-seq-1',
        shape: { default: 'circle' },
        variables: {
          [MET]: {
            name: 'Met on',
            type: 'datetime',
            component: 'DatePicker',
            parameters: { type: 'year' },
          },
        },
      }),
    },
  } as unknown as Codebook;

  const ruleWith = (operator: string) => ({
    id: 'rule-1',
    type: 'node' as const,
    options: {
      type: PERSON,
      attribute: MET,
      operator,
      value: '2020-05-14',
    },
  });

  it('reports the date without saying the rule can never match', () => {
    const { problems } = describeRule({
      rule: ruleWith('NOT'),
      codebook: yearCodebook,
    });

    expect(problems.map((problem) => problem.code)).toEqual(['unusableDate']);
    expect(problems.map((problem) => problem.message)).toEqual([
      'This rule compares its attribute against “2020-05-14”, but the attribute is now answered with a year. Edit or delete the rule.',
    ]);
  });

  it('says the same thing beside the operator that does match nothing', () => {
    // The fact is what sends the researcher to the rule, and it is the same
    // fact either way — which is why the message does not try to say what the
    // rule will do.
    const { problems } = describeRule({
      rule: ruleWith('EXACTLY'),
      codebook: yearCodebook,
    });

    expect(problems.map((problem) => problem.message)).toEqual([
      'This rule compares its attribute against “2020-05-14”, but the attribute is now answered with a year. Edit or delete the rule.',
    ]);
  });

  /**
   * All three date problems at once, against a picker that can produce each:
   * a date at the wrong precision, one the calendar does not have, and one
   * outside the bounds the attribute records between.
   */
  it('makes no never-match claim in any date message', () => {
    const boundedCodebook: Readonly<Codebook> = {
      node: {
        [PERSON]: nodeTypeFixture({
          name: 'Person',
          color: 'node-color-seq-1',
          shape: { default: 'circle' },
          variables: {
            [MET]: {
              name: 'Met on',
              type: 'datetime',
              component: 'DatePicker',
              parameters: {
                type: 'full',
                min: '1800-01-01',
                max: '1810-12-31',
              },
            },
          },
        }),
      },
    } as unknown as Codebook;

    const codes: string[] = [];
    const messages: string[] = [];
    for (const value of ['2020', '1805-02-31', '2020-05-14']) {
      const { problems } = describeRule({
        rule: {
          id: 'rule-1',
          type: 'node',
          options: {
            type: PERSON,
            attribute: MET,
            operator: 'NOT',
            value,
          },
        },
        codebook: boundedCodebook,
      });
      codes.push(...problems.map((problem) => problem.code));
      messages.push(...problems.map((problem) => problem.message));
    }

    // Each value reaches a different branch of the date message, so a claim
    // left in any one of them is caught.
    expect(codes).toEqual(['unusableDate', 'unusableDate', 'unusableDate']);
    expect(new Set(messages).size).toBe(3);
    for (const message of messages) {
      expect(message).not.toContain('can never match');
    }
  });
});

describe('a rule that compares the result of a function', () => {
  const NUMBER = testId('function/number');
  const EDGES = testId('function/edges');
  const functions: FunctionRuleReading = {
    label: (id) =>
      id === NUMBER
        ? 'Number of nodes (Person)'
        : id === EDGES
          ? 'Number of edges (Friend)'
          : undefined,
    kind: (id) =>
      id === NUMBER
        ? 'numberOfNodes'
        : id === EDGES
          ? 'numberOfEdges'
          : undefined,
  };
  const rule = (options: Record<string, unknown>) => ({
    id: testId('rule/function'),
    type: 'function',
    options,
  });

  it('reads as the function, the comparison and the value', () => {
    const description = describeRule({
      rule: rule({ function: NUMBER, operator: 'GREATER_THAN', value: 2 }),
      codebook,
      functions,
    });
    expect(description.text).toBe('Number of nodes (Person) is greater than 2');
    expect(description.problems).toEqual([]);
  });

  it('says that a function has an answer, or has none', () => {
    expect(
      describeRule({
        rule: rule({ function: NUMBER, operator: 'EXISTS' }),
        codebook,
        functions,
      }).text,
    ).toBe('Number of nodes (Person) has an answer');
    expect(
      describeRule({
        rule: rule({ function: NUMBER, operator: 'NOT_EXISTS' }),
        codebook,
        functions,
      }).text,
    ).toBe('Number of nodes (Person) has no answer');
  });

  it('refuses a comparison that the type of the result does not allow', () => {
    expect(
      describeRule({
        rule: rule({ function: NUMBER, operator: 'CONTAINS', value: 'a' }),
        codebook,
        functions,
      }).problems.map((problem) => problem.code),
    ).toEqual(['invalidOperator']);
  });

  it.each([
    ['MOST', 'highest'],
    ['FEWEST', 'lowest'],
  ])(
    'compares the node with the others of its type, with no value: %s',
    (operator, words) => {
      const description = describeRule({
        // A value stored beside it is never read, so it is not shown.
        rule: rule({ function: EDGES, operator, value: 3 }),
        codebook,
        functions,
      });
      expect(description.text).toBe(
        `Number of edges (Friend) is the ${words} among nodes of its type`,
      );
      expect(description.operand).toBeUndefined();
      expect(description.problems).toEqual([]);
    },
  );

  it('refuses to compare the nodes of a type by a function that cannot', () => {
    expect(
      describeRule({
        rule: rule({ function: NUMBER, operator: 'MOST' }),
        codebook,
        functions,
      }).problems.map((problem) => problem.code),
    ).toEqual(['invalidOperator']);
  });

  it('is unfinished without the number that its comparison needs', () => {
    expect(
      describeRule({
        rule: rule({ function: EDGES, operator: 'EXACTLY' }),
        codebook,
        functions,
      }).problems.map((problem) => problem.code),
    ).toEqual(['incomplete']);
  });

  it('only checks for an answer from a function that reads an encrypted attribute', () => {
    const KEPT_SECRET = testTypeId('person/encrypted');
    const CODE_NAME = testVariableId('code name');
    const INITIALS = testId('function/initials');
    const ALIAS = testId('dynamic/alias');
    const ALIAS_INITIALS = testId('function/alias-initials');
    const reading = functionRuleReadingOf({
      functions: {
        [INITIALS]: {
          function: 'initials',
          from: {
            value: dynamicValueNameFor({
              kind: 'attribute',
              role: 'node',
              variableId: CODE_NAME,
            }),
          },
        },
        [ALIAS_INITIALS]: {
          function: 'initials',
          from: {
            value: dynamicValueNameFor({
              kind: 'dynamicAttribute',
              role: 'node',
              id: ALIAS,
            }),
          },
        },
        [NUMBER]: { function: 'numberOfNodes', nodeType: KEPT_SECRET },
      },
      // Not read: the rules below are described by `label`.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a stub that the readings asked of here never call
      naming: {
        functionParts: () => undefined,
      } as unknown as FunctionRuleSource['naming'],
      codebook: {
        node: {
          [KEPT_SECRET]: nodeTypeFixture({
            name: 'person',
            variables: {
              [CODE_NAME]: { name: 'secret', type: 'text', encrypted: true },
            },
            dynamicAttributes: {
              [ALIAS]: {
                name: 'alias',
                type: 'text',
                value: {
                  value: dynamicValueNameFor({
                    kind: 'attribute',
                    role: 'node',
                    variableId: CODE_NAME,
                  }),
                },
              },
            },
          }),
        },
      },
      entities: [{ role: 'node', entity: 'node', type: KEPT_SECRET }],
    });
    expect(reading.readsEncrypted?.(INITIALS)).toBe(true);
    // Through a dynamic attribute that has its answer.
    expect(reading.readsEncrypted?.(ALIAS_INITIALS)).toBe(true);
    expect(reading.readsEncrypted?.(NUMBER)).toBe(false);

    const encrypted: FunctionRuleReading = {
      ...reading,
      label: () => 'Initials',
    };
    const codesOf = (options: Record<string, unknown>) =>
      describeRule({
        rule: rule({ function: INITIALS, ...options }),
        codebook,
        functions: encrypted,
      }).problems.map((problem) => problem.code);
    expect(codesOf({ operator: 'EXACTLY', value: 'AL' })).toEqual([
      'encryptedAttribute',
    ]);
    expect(codesOf({ operator: 'EXISTS' })).toEqual([]);
    expect(codesOf({ operator: 'NOT_EXISTS' })).toEqual([]);
  });

  it('reports a function whose parameters were deleted', () => {
    expect(
      describeRule({
        rule: rule({ function: testId('function/gone'), operator: 'EXISTS' }),
        codebook,
        functions,
      }).problems.map((problem) => problem.code),
    ).toEqual(['missingFunction']);
  });

  describe('and the function names something that has left the codebook', () => {
    const USED = testId('function/used');
    const NESTED = testId('function/nested');
    const DYNAMIC = testId('dynamic/gone');
    const nested = {
      value: dynamicValueNameFor({ kind: 'function', id: NESTED }),
    };
    const ANY_EDGES = testId('function/any edges');
    const anyEdges = {
      value: dynamicValueNameFor({ kind: 'function', id: ANY_EDGES }),
    };
    const deletedAttribute = {
      value: dynamicValueNameFor({
        kind: 'attribute',
        role: 'node',
        variableId: testVariableId('gone'),
      }),
    };
    const problemsOf = (used: Functions, from: Codebook = codebook) =>
      describeRule({
        rule: rule({ function: USED, operator: 'EXISTS' }),
        codebook: from,
        functions: functionRuleReadingOf({
          functions: used,
          naming: namingFor(createAppIntl({ locale: 'en' }), {
            context: {
              roles: new Set(['node']),
              variablesFor: () => undefined,
              functions: used,
            },
            codebook: from,
          }),
          codebook: from,
        }),
      }).problems;
    const edgeType = /refers to an edge type that is no longer in the codebook/;
    const nodeType = /refers to a node type that is no longer in the codebook/;
    const attribute =
      /refers to an attribute that is no longer in the codebook/;

    it.each<[string, Functions, string, RegExp]>([
      [
        'an edge type',
        {
          [USED]: { function: 'numberOfEdges', about: 'node', edgeType: GHOST },
        },
        'missingEntityType',
        edgeType,
      ],
      [
        'a node type',
        { [USED]: { function: 'numberOfNodes', nodeType: GHOST } },
        'missingEntityType',
        nodeType,
      ],
      [
        'an edge type that a parameter counts',
        {
          // Beside a count of the edges of every type, which names no type.
          [USED]: { function: 'add', values: [anyEdges, nested] },
          [ANY_EDGES]: { function: 'numberOfEdges', about: 'node' },
          [NESTED]: {
            function: 'numberOfEdges',
            about: 'node',
            edgeType: GHOST,
          },
        },
        'missingEntityType',
        edgeType,
      ],
      [
        'an attribute',
        { [USED]: { function: 'initials', from: deletedAttribute } },
        'missingAttribute',
        attribute,
      ],
      ...(
        [
          { kind: 'dynamicAttribute', role: 'node', id: DYNAMIC },
          { kind: 'interviewDynamicAttribute', id: DYNAMIC },
        ] as const
      ).map((path): [string, Functions, string, RegExp] => [
        `a dynamic attribute (${path.kind})`,
        {
          [USED]: {
            function: 'add',
            values: [{ number: 1 }, { value: dynamicValueNameFor(path) }],
          },
        },
        'missingAttribute',
        attribute,
      ]),
    ])('reports %s', (_name, used, code, message) => {
      expect(problemsOf(used)).toEqual([
        { code, message: expect.stringMatching(message) },
      ]);
    });

    it('reports nothing for what the codebook has, or for any edge type', () => {
      const [knownEdge = ''] = Object.keys(codebook.edge ?? {});
      expect(knownEdge).not.toBe('');
      for (const use of [
        { function: 'numberOfEdges', about: 'node', edgeType: knownEdge },
        { function: 'numberOfEdges', about: 'node' },
        { function: 'numberOfNodes', nodeType: PERSON },
        {
          function: 'add',
          values: [
            { number: 1 },
            {
              value: dynamicValueNameFor({
                kind: 'attribute',
                role: 'node',
                variableId: AGE,
              }),
            },
          ],
        },
      ] satisfies FunctionUse[]) {
        expect(problemsOf({ [USED]: use })).toEqual([]);
      }
    });
  });

  it('still says that it compares a function where the function cannot be named', () => {
    // Read without the owner's functions, as a summary of the text may be.
    expect(
      describeRule({
        rule: rule({ function: NUMBER, operator: 'GREATER_THAN', value: 3 }),
        codebook,
      }).text,
    ).toBe('a function is greater than 3');
    expect(
      describeRule({
        rule: rule({ function: testId('function/gone'), operator: 'EXISTS' }),
        codebook,
        functions,
      }).text,
    ).toBe('a function has an answer');
  });

  it('is refused where the rules cannot compare a function', () => {
    const [problem] = describeRule({
      rule: rule({ function: NUMBER, operator: 'EXISTS' }),
      codebook,
    }).problems;
    expect(problem).toMatchObject({
      code: 'targetNotOffered',
      message: expect.stringContaining(
        'but the rules in this rule set cannot compare the result of a function',
      ),
    });
  });
});

/**
 * A rule's operands are joined in the reader's own list grammar, with the word
 * that says what the interview's predicate asks of them: "and" where the
 * answer must include every option (a categorical answer, a list) or none of
 * them, and "or" where an ordinal answer, a single option, must be one of
 * them. The list words come from each language (CLDR), so the sentence never
 * carries an English comma into Chinese or Arabic.
 */
describe('the operands of a rule, read as a list', () => {
  const RATING = testVariableId('rating');
  const NAMES = testVariableId('names');
  const ONE_NAME = testVariableId('oneName');
  const option = (variable: string, value: string, label: string) => ({
    id: testId(`option/${variable}/${value}`),
    label: { en: label },
    value,
  });
  const listCodebook: Codebook = {
    node: {
      [PERSON]: nodeTypeFixture({
        name: 'Person',
        color: 'node-color-seq-2',
        shape: { default: 'square' },
        variables: {
          [MOOD]: {
            name: 'Mood',
            type: 'categorical',
            options: [
              option('Mood', 'happy', 'Happy'),
              option('Mood', 'sad', 'Sad'),
              option('Mood', 'calm', 'Calm'),
              option('Mood', 'joyful', 'سعيد'),
            ],
          },
          [RATING]: {
            name: 'Rating',
            type: 'ordinal',
            options: [
              option('Rating', 'low', 'Low'),
              option('Rating', 'high', 'High'),
            ],
          },
          // Names whose first sound changes the Spanish list word: "e"
          // before an i sound, "u" before an o sound.
          [NAMES]: {
            name: 'Names',
            type: 'categorical',
            options: [
              option('Names', 'ana', 'Ana'),
              option('Names', 'isabel', '**Isabel**'),
            ],
          },
          [ONE_NAME]: {
            name: 'One name',
            type: 'ordinal',
            options: [
              option('OneName', 'ana', 'Ana'),
              option('OneName', 'olga', 'Olga'),
            ],
          },
        },
      }),
    },
  };
  const read = (
    attribute: string,
    operator: string,
    value: readonly string[],
    locale = 'en',
  ) =>
    describeRule({
      rule: {
        id: 'rule-list',
        type: 'node',
        options: { type: PERSON, attribute, operator, value },
      },
      codebook: listCodebook,
      intl: createAppIntl({ locale }),
    });
  const isolated = (value: string) =>
    `${FIRST_STRONG_ISOLATE}${value}${POP_DIRECTIONAL_ISOLATE}`;

  it('reads the options that a list answer must all include with "and"', () => {
    const description = read(MOOD, 'INCLUDES', ['happy', 'sad', 'calm']);
    expect(description.operand?.listType).toBe('conjunction');
    expect(description.text).toBe(
      'Person where Mood includes Happy, Sad, and Calm',
    );
    expect(description.problems).toEqual([]);
  });

  it('reads the options that a single answer must be one of with "or"', () => {
    const description = read(RATING, 'INCLUDES', ['low', 'high']);
    expect(description.operand?.listType).toBe('disjunction');
    expect(description.text).toBe('Person where Rating includes Low or High');
    expect(description.problems).toEqual([]);
  });

  it('reads the options that an answer must include none of with "and"', () => {
    expect(read(MOOD, 'EXCLUDES', ['happy', 'sad']).text).toBe(
      'Person where Mood excludes Happy and Sad',
    );
    const ordinal = read(RATING, 'EXCLUDES', ['low', 'high']);
    expect(ordinal.operand?.listType).toBe('conjunction');
    expect(ordinal.text).toBe('Person where Rating excludes Low and High');
  });

  it('reads the options that a list answer must equal with "and"', () => {
    expect(read(MOOD, 'EXACTLY', ['happy', 'sad']).text).toBe(
      'Person where Mood is exactly equal to Happy and Sad',
    );
  });

  it('uses the list words of Chinese', () => {
    expect(
      read(MOOD, 'INCLUDES', ['happy', 'sad', 'calm'], 'zh-Hans').text,
    ).toMatch(/ Happy、Sad和Calm$/u);
    expect(read(RATING, 'INCLUDES', ['low', 'high'], 'zh-Hans').text).toMatch(
      / Low或High$/u,
    );
  });

  it('uses the list words of Arabic, with each operand isolated', () => {
    expect(read(RATING, 'INCLUDES', ['low', 'high'], 'ar').text).toMatch(
      new RegExp(` ${isolated('Low')} أو ${isolated('High')}$`, 'u'),
    );
    expect(read(MOOD, 'INCLUDES', ['happy', 'sad'], 'ar').text).toMatch(
      new RegExp(` ${isolated('Happy')} و${isolated('Sad')}$`, 'u'),
    );
  });

  it('isolates a right-to-left label among left-to-right words', () => {
    expect(read(MOOD, 'INCLUDES', ['happy', 'joyful']).text).toBe(
      `Person where Mood includes Happy and ${isolated('سعيد')}`,
    );
  });

  it('chooses the Spanish list word by the sound of the label that it shows', () => {
    // The label is `**Isabel**`: the word that it shows begins with an i
    // sound, which its Markdown would hide.
    expect(read(NAMES, 'INCLUDES', ['ana', 'isabel'], 'es').text).toMatch(
      / Ana e Isabel$/u,
    );
    expect(read(ONE_NAME, 'INCLUDES', ['ana', 'olga'], 'es').text).toMatch(
      / Ana u Olga$/u,
    );
  });

  it('shows an option label as the words that it shows, without its Markdown', () => {
    expect(read(NAMES, 'INCLUDES', ['isabel']).text).toBe(
      'Person where Names includes Isabel',
    );
  });
});
