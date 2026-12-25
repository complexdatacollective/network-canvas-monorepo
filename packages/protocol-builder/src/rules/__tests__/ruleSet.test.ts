import { describe, expect, it } from 'vitest';

import type { RuleSite } from '@codaco/protocol-validation';

import { testTypeId, testVariableId } from '../../testing/testId.ts';
import type { RuleDraft } from '../rule.ts';
import {
  describeRule,
  duplicateRuleIds,
  type FunctionRuleReading,
  RULE_PROBLEM_CODES,
  type RuleProblemCode,
} from '../ruleDescription.ts';
import {
  asRuleSetValue,
  ruleSetIssues,
  ruleSetAllowsEncryptedAttributes,
  ruleSetProblem,
  ruleSetTargets,
  ruleSetValidationMessage,
} from '../ruleSet.ts';
import { testCodebook } from './fixtures.ts';

const PERSON = testTypeId('person');
const GHOST = testTypeId('ghost');
const AGE = testVariableId('age');
const BORN = testVariableId('born');
const EGO_NAME = testVariableId('egoName');
const FAVOURITE_COLOUR = testVariableId('favouriteColour');
const MOOD = testVariableId('mood');
const NOTE = testVariableId('note');
const SECRET = testVariableId('secret');

const codebook = testCodebook;

/**
 * A skip-logic query, which may hold every target the schema allows — so
 * these are tests about the rules themselves. Which targets a set of the
 * other kind allows has its own tests, and its own problem code.
 */
const targets = ruleSetTargets('skipLogic');

/** A network filter, which the schema does not let hold an ego rule. */
const filterTargets = ruleSetTargets('stageFilter');

const presenceRule = (id: string) => ({
  id,
  type: 'node',
  options: { type: PERSON, operator: 'EXISTS' },
});

const danglingAttributeRule = (id: string) => ({
  id,
  type: 'node',
  options: {
    type: PERSON,
    attribute: FAVOURITE_COLOUR,
    operator: 'EXACTLY',
    value: 'blue',
  },
});

describe('asRuleSetValue', () => {
  it('answers undefined — never null — for a value that is not a rule set', () => {
    expect(asRuleSetValue(undefined)).toBeUndefined();
    expect(asRuleSetValue(null)).toBeUndefined();
    expect(asRuleSetValue('rules')).toBeUndefined();
    expect(asRuleSetValue([])).toBeUndefined();
  });

  it('keeps only the two keys the schema knows about', () => {
    expect(
      asRuleSetValue({ rules: [], join: 'AND', leftover: 'discard me' }),
    ).toEqual({ rules: [], join: 'AND' });
  });
});

describe('ruleSetProblem', () => {
  it('says nothing about a capability that holds no value', () => {
    expect(ruleSetProblem(undefined)).toBeUndefined();
  });

  it('asks for at least one rule', () => {
    expect(ruleSetProblem({ rules: [] })).toBe(
      'Please create at least one rule.',
    );
  });

  it('asks how two rules combine', () => {
    expect(
      ruleSetProblem({ rules: [presenceRule('a'), presenceRule('b')] }),
    ).toBe('Please choose how these rules should be combined.');
  });

  it('accepts two rules that say how they combine', () => {
    expect(
      ruleSetProblem({
        join: 'AND',
        rules: [presenceRule('a'), presenceRule('b')],
      }),
    ).toBeUndefined();
  });

  it('does not ask a single rule how it combines', () => {
    expect(ruleSetProblem({ rules: [presenceRule('a')] })).toBeUndefined();
  });

  it('leaves a single rule carrying a join the protocol allows alone', () => {
    // `FilterSchema` holds `join` optional, so one left behind by a deletion
    // is accepted where it sits — and the next edit to the rules clears it.
    expect(
      ruleSetProblem({ join: 'AND', rules: [presenceRule('a')] }),
    ).toBeUndefined();
  });

  /**
   * `FilterSchema` declares `join: z.enum(['OR', 'AND']).optional()`, which
   * refuses every other value whatever the rule count — the cardinality rule
   * beside it only adds the requirement that a set of SEVERAL rules hold one.
   * Asking about the join only once a set has two rules therefore let a stored
   * set holding one rule and `"XOR"` read as finished, and the join control is
   * not on screen for a single rule to say otherwise.
   */
  it('refuses a join the protocol cannot use, beside a single rule', () => {
    for (const join of ['XOR', '', 3, null]) {
      expect(ruleSetProblem({ join, rules: [presenceRule('a')] })).toBe(
        'These rules record a way of combining them that this protocol cannot use. Edit or delete a rule to clear it.',
      );
      // And the field says the same, which is what blocks the stage save.
      expect(
        ruleSetValidationMessage(
          { join, rules: [presenceRule('a')] },
          codebook,
          targets,
        ),
      ).toBe(
        'These rules record a way of combining them that this protocol cannot use. Edit or delete a rule to clear it.',
      );
    }
  });

  it('asks a set of several rules to choose again when its join is not one of the two', () => {
    // The control IS on screen here, showing no selection, so the set is asked
    // the same question a set that never answered it is asked.
    expect(
      ruleSetProblem({
        join: 'XOR',
        rules: [presenceRule('a'), presenceRule('b')],
      }),
    ).toBe('Please choose how these rules should be combined.');
  });
});

describe('ruleSetIssues', () => {
  it('finds nothing wrong with rules the codebook accounts for', () => {
    expect(
      ruleSetIssues({ rules: [presenceRule('a')] }, codebook, targets),
    ).toEqual([]);
  });

  it('names the position of a rule whose attribute was deleted', () => {
    const issues = ruleSetIssues(
      {
        join: 'AND',
        rules: [presenceRule('a'), danglingAttributeRule('b')],
      },
      codebook,
      targets,
    );

    expect(issues).toEqual([
      {
        position: 2,
        summary: 'codebook',
        message:
          'This rule refers to an attribute that is no longer in the codebook. Edit or delete the rule.',
      },
    ]);
  });

  it('reports an unfinished rule, which nothing outside the editor refuses', () => {
    // A rule the researcher never finished cannot have come from this
    // editor's dialog, which refuses every gap. It came from an import, from
    // a hand-edited protocol, or from another session — and the protocol
    // schema accepts it, because `value` is optional there. Left unreported,
    // an operand-taking operator with no operand saves silently and runs as an
    // unintended presence test.
    expect(
      ruleSetIssues(
        { rules: [{ id: 'a', type: 'node', options: { type: PERSON } }] },
        codebook,
        targets,
      ),
    ).toEqual([
      {
        position: 1,
        summary: 'unfinished',
        message:
          'This rule is not complete. Edit it to fill in every part, or delete it.',
      },
    ]);
  });
});

/**
 * One rule per thing that can be wrong with one, so the treatment of each is
 * asserted rather than assumed.
 *
 * The record is total over `RULE_PROBLEM_CODES`, and the test below proves
 * every code has a rule here: a problem code added without a case fails to
 * compile, and one added without being reported fails here.
 */
const RULE_BY_PROBLEM: Readonly<Record<RuleProblemCode, RuleDraft>> =
  Object.freeze({
    unknownTarget: { id: 'a', type: 'sideways' },
    missingEntityType: {
      id: 'a',
      type: 'node',
      options: { type: GHOST, operator: 'EXISTS' },
    },
    missingAttribute: {
      id: 'a',
      type: 'node',
      options: {
        type: PERSON,
        attribute: FAVOURITE_COLOUR,
        operator: 'EXACTLY',
        value: 'blue',
      },
    },
    // A finished rule on an attribute the participant's passphrase protects:
    // the codebook still has it, and a filter over interview answers cannot
    // read it.
    encryptedAttribute: {
      id: 'a',
      type: 'node',
      options: {
        type: PERSON,
        attribute: SECRET,
        operator: 'EXACTLY',
        value: 'blue',
      },
    },
    invalidOperator: {
      id: 'a',
      type: 'node',
      options: {
        type: PERSON,
        attribute: NOTE,
        operator: 'GREATER_THAN',
        value: 1,
      },
    },
    invalidOperand: {
      id: 'a',
      type: 'node',
      options: {
        type: PERSON,
        attribute: MOOD,
        operator: 'EXACTLY',
        value: 5,
      },
    },
    missingOption: {
      id: 'a',
      type: 'node',
      options: {
        type: PERSON,
        attribute: MOOD,
        operator: 'INCLUDES',
        value: ['retired'],
      },
    },
    unusableOption: {
      id: 'a',
      type: 'node',
      options: {
        type: PERSON,
        attribute: MOOD,
        operator: 'INCLUDES',
        value: [true],
      },
    },
    incomplete: {
      id: 'a',
      type: 'node',
      options: { type: PERSON, attribute: AGE, operator: 'EXACTLY' },
    },
    // Nothing about this rule is wrong; where it is sitting is. A stage's
    // node/edge filter cannot ask about the ego, and the protocol schema
    // refuses one there.
    targetNotOffered: {
      id: 'a',
      type: 'ego',
      options: { attribute: EGO_NAME, operator: 'EXACTLY', value: 'Ada' },
    },
    // A comparison pattern the interview cannot compile. The schema accepts
    // it — an uncompilable pattern is still a string — and the interview
    // swallows the compile error, so this is the only place it is caught.
    invalidPattern: {
      id: 'a',
      type: 'node',
      options: {
        type: PERSON,
        attribute: NOTE,
        operator: 'CONTAINS',
        value: '(unclosed',
      },
    },
    // A date recorded the way the attribute used to be answered.
    unusableDate: {
      id: 'a',
      type: 'node',
      options: {
        type: PERSON,
        attribute: BORN,
        operator: 'EXACTLY',
        value: '2020-05-14',
      },
    },
    // A count of selected options past the end of the attribute's own option
    // list: `mood` offers two, so no answer can ever have three selected.
    unusableNumber: {
      id: 'a',
      type: 'node',
      options: {
        type: PERSON,
        attribute: MOOD,
        operator: 'OPTIONS_EQUALS',
        value: 3,
      },
    },
    // A comparison of a function's result whose parameters were deleted from
    // the text's owner: read with `FILTER_FUNCTIONS`, where no function exists.
    missingFunction: {
      id: 'a',
      type: 'function',
      options: { function: 'deleted', operator: 'EXISTS' },
    },
    // Nothing about this rule is wrong either: its function reads nothing of the
    // node or the edge that a filter keeps or drops.
    functionNotAllowed: {
      id: 'a',
      type: 'function',
      options: { function: 'notAllowed', operator: 'EXISTS' },
    },
    // Every part the editor asks for is answered; the one part it never asks
    // for, and the protocol schema requires, is not there.
    missingId: {
      type: 'node',
      options: { type: PERSON, operator: 'EXISTS' },
    },
    // Nothing is wrong with this rule on its own — it is the rule BESIDE it,
    // filed under the same id, that the protocol schema refuses the set for.
    // `rulesFor` below is what puts the second one there.
    duplicateId: {
      id: 'a',
      type: 'node',
      options: { type: PERSON, operator: 'EXISTS' },
    },
  });

/**
 * The uses of functions that the rules are read with: one that a filter cannot
 * compare. A rule on any other compares a function whose parameters were
 * deleted.
 */
const FILTER_FUNCTIONS: FunctionRuleReading = {
  label: (id) => (id === 'notAllowed' ? 'Number of nodes' : undefined),
  resultType: (id) => (id === 'notAllowed' ? 'number' : undefined),
  refusedBy: (id) => (id === 'notAllowed' ? 'entity' : undefined),
};

/**
 * The set each of those rules is read inside.
 *
 * One rule for every problem but one: `duplicateId` is the only thing that can
 * be wrong with a rule that cannot be seen from the rule, so it takes a second
 * rule filed under the same id to demonstrate it — a distinct object, as two
 * rows of a stored protocol are.
 */
const rulesFor = (code: RuleProblemCode): RuleDraft[] => {
  const rule = RULE_BY_PROBLEM[code];
  return code === 'duplicateId' ? [rule, { ...rule }] : [rule];
};

/**
 * Every problem a rule can have reaches the researcher, in both places.
 *
 * The rule LIST renders `describeRule`'s problems as they come, so a problem
 * that reaches `ruleSetIssues` with its own message is a problem the row
 * marks; the field's verdict is what refuses the stage save. The list this
 * replaced named the reportable codes by hand and left `incomplete` and
 * `unknownTarget` out of both.
 */
describe('every problem a rule can have', () => {
  it('has a rule to demonstrate it', () => {
    expect(Object.keys(RULE_BY_PROBLEM).toSorted()).toEqual(
      [...RULE_PROBLEM_CODES].toSorted(),
    );
  });

  // Read as a network filter, which is the narrower of the two rule sets:
  // every rule below is about a node except the one that is about the ego,
  // and it is the SET that makes that one a problem.
  it.each(RULE_PROBLEM_CODES)('is reported and refused: %s', (code) => {
    const rules = rulesFor(code);
    const rule = rules[0]!;
    const problem = describeRule({
      rule,
      codebook,
      targets: filterTargets,
      duplicateIds: duplicateRuleIds(rules),
      functions: FILTER_FUNCTIONS,
    }).problems.find((candidate) => candidate.code === code);
    // The fixture's own proof: a rule that stopped producing this problem
    // would otherwise pass the two assertions below by having no problem at
    // all.
    expect(problem).toBeDefined();

    // A join every set carries, so a set of two rules is not refused for the
    // combination it never chose instead of for the rule this is about.
    expect(
      ruleSetIssues({ join: 'AND', rules }, codebook, filterTargets, {
        functions: FILTER_FUNCTIONS,
      }),
    ).toContainEqual(
      expect.objectContaining({ position: 1, message: problem?.message }),
    );
    expect(
      ruleSetValidationMessage(
        { join: 'AND', rules },
        codebook,
        filterTargets,
        {
          functions: FILTER_FUNCTIONS,
        },
      ),
    ).toEqual(expect.any(String));
  });
});

/**
 * The protocol schema refuses a rule comparing an encrypted attribute wherever
 * the rule reads interview answers, which are checked without the
 * participant's passphrase — and accepts one in a panel over an imported file,
 * whose rows the researcher wrote and nothing encrypts. Whether one was
 * answered survives encryption, so a rule asking only that is accepted
 * everywhere.
 */
describe('a rule on an encrypted attribute', () => {
  const encryptedRule = {
    id: 'a',
    type: 'node',
    options: {
      type: PERSON,
      attribute: SECRET,
      operator: 'EXACTLY',
      value: 'Ada',
    },
  };

  const readAs = (site: RuleSite) =>
    ruleSetIssues({ rules: [encryptedRule] }, codebook, ruleSetTargets(site), {
      allowEncryptedAttributes: ruleSetAllowsEncryptedAttributes(site),
    });

  // A panel over an imported file is no exception: no column of the file can
  // be mapped to an encrypted attribute, so its rows never carry one.
  it.each<RuleSite>([
    'skipLogic',
    'stageFilter',
    'presetFilter',
    'panelNetwork',
    'panelDataFile',
  ])('is reported in every rule set: %s', (site) => {
    expect(readAs(site)).toEqual([
      {
        position: 1,
        summary: 'unusable',
        message:
          'This rule compares the answers to an encrypted attribute. Rules are checked without the participant’s passphrase, so they can only check whether an encrypted attribute is answered. Edit or delete the rule.',
      },
    ]);
  });

  it.each<RuleSite>([
    'skipLogic',
    'stageFilter',
    'presetFilter',
    'panelNetwork',
    'panelDataFile',
  ])(
    'is accepted everywhere when it only asks whether it is answered: %s',
    (site) => {
      expect(
        ruleSetIssues(
          {
            rules: [
              {
                id: 'a',
                type: 'node',
                options: {
                  type: PERSON,
                  attribute: SECRET,
                  operator: 'EXISTS',
                },
              },
            ],
          },
          codebook,
          ruleSetTargets(site),
          {
            allowEncryptedAttributes: ruleSetAllowsEncryptedAttributes(site),
          },
        ),
      ).toEqual([]);
    },
  );

  it('is reported by a caller that does not say where the rule sits', () => {
    expect(
      describeRule({ rule: encryptedRule, codebook }).problems.map(
        (problem) => problem.code,
      ),
    ).toEqual(['encryptedAttribute']);
    expect(
      ruleSetValidationMessage({ rules: [encryptedRule] }, codebook, targets),
    ).toBe(
      'Rule 1 cannot be used as it stands. Open it to fix it, or delete it.',
    );
  });
});

describe('ruleSetValidationMessage', () => {
  it('says that a rule comparing a deleted function cannot be used, not that the codebook changed', () => {
    // The parameters of a function belong to the text's owner, not to the
    // codebook.
    expect(
      ruleSetValidationMessage(
        { rules: [RULE_BY_PROBLEM.missingFunction] },
        codebook,
        targets,
        { functions: FILTER_FUNCTIONS },
      ),
    ).toBe(
      'Rule 1 cannot be used as it stands. Open it to fix it, or delete it.',
    );
  });

  it('reports the shape problem before looking at the codebook', () => {
    expect(ruleSetValidationMessage({ rules: [] }, codebook, targets)).toBe(
      'Please create at least one rule.',
    );
  });

  it('names the one rule that has to be fixed', () => {
    expect(
      ruleSetValidationMessage(
        { join: 'OR', rules: [presenceRule('a'), danglingAttributeRule('b')] },
        codebook,
        targets,
      ),
    ).toBe(
      "Rule 2 no longer works with this protocol's codebook. Open it to fix it, or delete it.",
    );
  });

  it('counts them when there is more than one', () => {
    expect(
      ruleSetValidationMessage(
        {
          join: 'OR',
          rules: [danglingAttributeRule('a'), danglingAttributeRule('b')],
        },
        codebook,
        targets,
      ),
    ).toBe(
      "2 of these rules no longer work with this protocol's codebook. Open each marked rule to fix it, or delete it.",
    );
  });

  it('counts the rules that are broken, not the things wrong with each', () => {
    // One rule, two problems: losing the entity type takes the attribute's
    // definition with it, so `describeRule` reports both against the same row.
    const orphanedRule = {
      id: 'a',
      type: 'node',
      options: {
        type: GHOST,
        attribute: AGE,
        operator: 'EXACTLY',
        value: 30,
      },
    };
    expect(ruleSetIssues({ rules: [orphanedRule] }, codebook, targets)).toEqual(
      [
        expect.objectContaining({ position: 1 }),
        expect.objectContaining({ position: 1 }),
      ],
    );

    expect(
      ruleSetValidationMessage({ rules: [orphanedRule] }, codebook, targets),
    ).toBe(
      "Rule 1 no longer works with this protocol's codebook. Open it to fix it, or delete it.",
    );
  });

  it('refuses a rule whose operand no longer suits its attribute type', () => {
    // `EXACTLY` is legal for both `number` and `categorical`, so nothing about
    // the OPERATOR is wrong here — only the operand, which a categorical
    // attribute answers as a list.
    expect(
      ruleSetValidationMessage(
        {
          rules: [
            {
              id: 'a',
              type: 'node',
              options: {
                type: PERSON,
                attribute: MOOD,
                operator: 'EXACTLY',
                value: 5,
              },
            },
          ],
        },
        codebook,
        targets,
      ),
    ).toBe(
      "Rule 1 no longer works with this protocol's codebook. Open it to fix it, or delete it.",
    );
  });

  it('refuses a rule naming an option the attribute no longer offers', () => {
    // Nothing about the SHAPE of this rule is wrong: `mood` is still a
    // categorical, `INCLUDES` is still legal for one, and the operand is still
    // an option value — it is just not one of `mood`'s options any more.
    expect(
      ruleSetValidationMessage(
        {
          rules: [
            {
              id: 'a',
              type: 'node',
              options: {
                type: PERSON,
                attribute: MOOD,
                operator: 'INCLUDES',
                value: ['retired'],
              },
            },
          ],
        },
        codebook,
        targets,
      ),
    ).toBe(
      "Rule 1 no longer works with this protocol's codebook. Open it to fix it, or delete it.",
    );
  });

  it('refuses a rule whose operator was never given its operand', () => {
    // `EXACTLY` compares against a value, and this rule has none. The protocol
    // schema accepts it — `value` is optional there — and the interview reads
    // it as a presence test the researcher never wrote.
    expect(
      ruleSetValidationMessage(
        {
          rules: [
            {
              id: 'a',
              type: 'node',
              options: {
                type: PERSON,
                attribute: AGE,
                operator: 'EXACTLY',
              },
            },
          ],
        },
        codebook,
        targets,
      ),
    ).toBe(
      'Rule 1 is not finished. Open it to fill in every part, or delete it.',
    );
  });

  it('says which sentence a set of unfinished rules gets', () => {
    const unfinished = (id: string) => ({
      id,
      type: 'node',
      options: { type: PERSON, attribute: AGE, operator: 'EXACTLY' },
    });
    expect(
      ruleSetValidationMessage(
        { join: 'AND', rules: [unfinished('a'), unfinished('b')] },
        codebook,
        targets,
      ),
    ).toBe(
      '2 of these rules are not finished. Open each marked rule to fill in every part, or delete it.',
    );
  });

  it('lets codebook drift take the sentence over from an unfinished rule', () => {
    // A rule the researcher left half-written is one they know about; a rule a
    // collaborator broke under them is not, so that is what the field says.
    expect(
      ruleSetValidationMessage(
        {
          join: 'AND',
          rules: [
            {
              id: 'a',
              type: 'node',
              options: {
                type: PERSON,
                attribute: AGE,
                operator: 'EXACTLY',
              },
            },
            danglingAttributeRule('b'),
          ],
        },
        codebook,
        targets,
      ),
    ).toBe(
      "2 of these rules no longer work with this protocol's codebook. Open each marked rule to fix it, or delete it.",
    );
  });

  it('passes a healthy rule set', () => {
    expect(
      ruleSetValidationMessage(
        { rules: [presenceRule('a')] },
        codebook,
        targets,
      ),
    ).toBeUndefined();
  });
});

/**
 * A side panel that lists a data file filters the file's rows, which carry
 * only the attributes that a column is mapped to. A rule about any other
 * attribute of the file's node type never matches, so the set refuses it, as
 * the protocol schema does.
 */
describe('a rule set that reads the rows of a data file', () => {
  const ruleOn = (id: string, attribute: string, type = PERSON) => ({
    id,
    type: 'node',
    options: { type, attribute, operator: 'EXISTS' },
  });
  const dataFileRows = { nodeType: PERSON, attributes: new Set([NOTE]) };
  const filter = ruleSetTargets('panelDataFile');

  it('refuses a rule about an attribute that no column is mapped to', () => {
    const value = {
      join: 'AND',
      rules: [ruleOn('a', NOTE), ruleOn('b', AGE)],
    };

    expect(ruleSetIssues(value, codebook, filter, { dataFileRows })).toEqual([
      {
        position: 2,
        summary: 'unusable',
        message:
          'No column of the data file is mapped to the attribute in this rule, so the people in this panel have no value for that attribute. Map a column to this attribute, or choose another attribute.',
      },
    ]);
    expect(
      ruleSetValidationMessage(value, codebook, filter, { dataFileRows }),
    ).toBe(
      'Rule 2 cannot be used as it stands. Open it to fix it, or delete it.',
    );
  });

  it('accepts the same rule where the set reads no data file', () => {
    expect(
      ruleSetIssues({ rules: [ruleOn('b', AGE)] }, codebook, filter),
    ).toEqual([]);
  });

  it('leaves a deleted attribute to its own problem, and does not judge a rule without an attribute', () => {
    const missing = testVariableId('missing');
    expect(
      ruleSetIssues(
        {
          join: 'AND',
          rules: [
            ruleOn('a', missing),
            {
              id: 'b',
              type: 'node',
              options: { type: PERSON, operator: 'EXISTS' },
            },
          ],
        },
        codebook,
        filter,
        { dataFileRows },
      ).map(({ position, summary }) => ({ position, summary })),
    ).toEqual([{ position: 1, summary: 'codebook' }]);
  });
});
