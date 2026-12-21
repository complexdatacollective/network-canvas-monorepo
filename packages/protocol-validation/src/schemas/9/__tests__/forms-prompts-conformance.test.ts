import { describe, expect, it } from 'vitest';

import { withFinishStage } from '../../../__tests__/finishStage.ts';
import { parseIssues } from '../../../__tests__/schemaIssues.ts';
import { formOf, withDefaultNodeLabel } from '../../../testing/fixtures.ts';
import { localized } from '../../../utils/test-utils.ts';
import type { NodeDefinition } from '../codebook/definitions.ts';
import { ProtocolSchemaV9 } from '../schema.ts';

/**
 * Schema-conformance refinements for forms and prompts:
 * - FormSchema.fields must be non-empty (node-creating + alter/alter-edge forms)
 * - EgoForm/AlterForm/AlterEdgeForm forms must not carry a (never-rendered) title
 * - TieStrengthCensus prompt negativeLabel must be non-empty
 * - CategoricalBin prompt otherVariablePrompt required when otherVariable set
 * - CategoricalBin prompt otherOptionLabel/otherVariablePrompt require otherVariable
 * - OrdinalBin prompt color restricted to the ord-color-seq palette
 * - NameGenerator(QuickAdd) behaviours: maxNodes>=minNodes, maxNodes>=1, minNodes>=0
 *
 * The codebook here keeps variable record keys unique per entity type so the
 * cross-entity record-key refinement never masks the assertion under test.
 */
const createProtocol = (stages: unknown[]) => ({
  name: 'Test Protocol',
  schemaVersion: 9 as const,
  localization: { defaultLocale: 'en', locales: ['en'] },
  codebook: {
    ego: {
      variables: {
        egoName: {
          name: 'EgoName',
          type: 'text',
          component: 'Text',
        },
      },
    },
    node: {
      person: withDefaultNodeLabel({
        name: 'Person',
        color: 'node-color-seq-1',
        shape: { default: 'circle' } as NodeDefinition['shape'],
        variables: {
          personName: {
            name: 'Name',
            type: 'text',
            component: 'Text',
          },
          personOther: {
            name: 'Other',
            type: 'text',
          },
          personCategory: {
            name: 'Category',
            type: 'categorical',
            options: [
              { label: localized('Friend'), value: 'friend' },
              { label: localized('Family'), value: 'family' },
            ],
          },
          personRating: {
            name: 'Rating',
            type: 'ordinal',
            options: [
              { label: localized('Low'), value: 1 },
              { label: localized('High'), value: 2 },
            ],
          },
        },
      }),
    },
    edge: {
      knows: {
        name: 'Knows',
        color: 'edge-color-seq-1',
        variables: {
          closeness: {
            name: 'Closeness',
            type: 'ordinal',
            component: 'RadioGroup',
            options: [
              { label: localized('Not Close'), value: 1 },
              { label: localized('Very Close'), value: 2 },
            ],
          },
        },
      },
    },
  },
  stages,
});

describe('Forms & prompts schema conformance', () => {
  describe('empty form.fields rejected', () => {
    it('rejects a NameGenerator with empty form.fields', () => {
      const protocol = createProtocol([
        {
          id: 'ng1',
          type: 'NameGenerator',
          label: localized('Generate Names'),
          subject: { entity: 'node', types: ['person'] },
          form: {
            title: localized('Add person'),
            content: localized('Tell us about them.'),
            fields: [],
          },
          prompts: [{ id: 'p1', text: localized('Who do you know?') }],
        },
      ]);

      expect(
        parseIssues(ProtocolSchemaV9.safeParse(withFinishStage(protocol))),
      ).toEqual([
        {
          path: 'stages.0.form.content.en',
          code: 'custom',
          message: 'Add at least one field to this form.',
        },
        { path: 'stages.0.form.fields', code: 'too_small' },
      ]);
    });

    it('rejects an AlterForm with empty form.fields', () => {
      const protocol = createProtocol([
        {
          id: 'af1',
          type: 'AlterForm',
          label: localized('Alter Form'),
          subject: { entity: 'node', types: ['person'] },
          form: { content: localized('Tell us about them.'), fields: [] },
        },
      ]);

      expect(
        parseIssues(ProtocolSchemaV9.safeParse(withFinishStage(protocol))),
      ).toEqual([
        {
          path: 'stages.0.form.content.en',
          code: 'custom',
          message: 'Add at least one field to this form.',
        },
        { path: 'stages.0.form.fields', code: 'too_small' },
      ]);
    });

    it('rejects an AlterEdgeForm with empty form.fields', () => {
      const protocol = createProtocol([
        {
          id: 'aef1',
          type: 'AlterEdgeForm',
          label: localized('Alter Edge Form'),
          subject: { entity: 'edge', type: 'knows' },
          form: { content: localized('Tell us about them.'), fields: [] },
        },
      ]);

      expect(
        parseIssues(ProtocolSchemaV9.safeParse(withFinishStage(protocol))),
      ).toEqual([
        {
          path: 'stages.0.form.content.en',
          code: 'custom',
          message: 'Add at least one field to this form.',
        },
        { path: 'stages.0.form.fields', code: 'too_small' },
      ]);
    });

    it('rejects an EgoForm with empty form.fields', () => {
      const protocol = createProtocol([
        {
          id: 'ef1',
          type: 'EgoForm',
          label: localized('Ego Form'),
          form: { content: localized('# Intro\n\ntext'), fields: [] },
        },
      ]);

      expect(
        parseIssues(ProtocolSchemaV9.safeParse(withFinishStage(protocol))),
      ).toEqual([
        {
          path: 'stages.0.form.content.en',
          code: 'custom',
          message: 'Add at least one field to this form.',
        },
        { path: 'stages.0.form.fields', code: 'too_small' },
      ]);
    });

    it('accepts a NameGenerator with at least one field', () => {
      const protocol = createProtocol([
        {
          id: 'ng1',
          type: 'NameGenerator',
          label: localized('Generate Names'),
          subject: { entity: 'node', types: ['person'] },
          form: {
            title: localized('Add person'),
            ...formOf([
              {
                id: 'field-1',
                variable: 'personName',
                prompt: localized('Enter name'),
              },
            ]),
          },
          prompts: [{ id: 'p1', text: localized('Who do you know?') }],
        },
      ]);

      expect(
        ProtocolSchemaV9.safeParse(withFinishStage(protocol)).success,
      ).toBe(true);
    });
  });

  describe('title-less forms for Ego/Alter/AlterEdge', () => {
    // An ego form's heading is the heading at the top of its document.
    it('rejects an EgoForm whose form carries a title', () => {
      const protocol = createProtocol([
        {
          id: 'ef1',
          type: 'EgoForm',
          label: localized('Ego Form'),
          form: {
            title: localized('Tell us about yourself'),
            ...formOf([
              {
                id: 'field-1',
                variable: 'egoName',
                prompt: localized('Your name?'),
              },
            ]),
          },
        },
      ]);

      expect(
        parseIssues(ProtocolSchemaV9.safeParse(withFinishStage(protocol))),
      ).toEqual([
        { path: 'stages.0.form', code: 'unrecognized_keys', keys: ['title'] },
      ]);
    });

    it('rejects an AlterForm whose form carries a title', () => {
      const protocol = createProtocol([
        {
          id: 'af1',
          type: 'AlterForm',
          label: localized('Alter Form'),
          subject: { entity: 'node', types: ['person'] },
          form: {
            title: localized('About this person'),
            ...formOf([
              {
                id: 'field-1',
                variable: 'personName',
                prompt: localized('Their name?'),
              },
            ]),
          },
        },
      ]);

      expect(
        parseIssues(ProtocolSchemaV9.safeParse(withFinishStage(protocol))),
      ).toEqual([
        { path: 'stages.0.form', code: 'unrecognized_keys', keys: ['title'] },
      ]);
    });

    it('rejects an AlterEdgeForm whose form carries a title', () => {
      const protocol = createProtocol([
        {
          id: 'aef1',
          type: 'AlterEdgeForm',
          label: localized('Alter Edge Form'),
          subject: { entity: 'edge', type: 'knows' },
          form: {
            title: localized('About this relationship'),
            ...formOf([
              {
                id: 'field-1',
                variable: 'closeness',
                prompt: localized('How close?'),
              },
            ]),
          },
        },
      ]);

      expect(
        parseIssues(ProtocolSchemaV9.safeParse(withFinishStage(protocol))),
      ).toEqual([
        { path: 'stages.0.form', code: 'unrecognized_keys', keys: ['title'] },
      ]);
    });

    it('accepts a title-less EgoForm whose document opens with a heading', () => {
      const protocol = createProtocol([
        {
          id: 'ef1',
          type: 'EgoForm',
          label: localized('Ego Form'),
          form: formOf(
            [
              {
                id: 'field-1',
                variable: 'egoName',
                prompt: localized('Your name?'),
              },
            ],
            { before: '# Intro\n\ntext' },
          ),
        },
      ]);

      expect(
        ProtocolSchemaV9.safeParse(withFinishStage(protocol)).success,
      ).toBe(true);
    });

    it('accepts an EgoForm whose document is only its fields', () => {
      const protocol = createProtocol([
        {
          id: 'ef1',
          type: 'EgoForm',
          label: localized('Ego Form'),
          form: formOf([
            {
              id: 'field-1',
              variable: 'egoName',
              prompt: localized('Your name?'),
            },
          ]),
        },
      ]);

      expect(
        ProtocolSchemaV9.safeParse(withFinishStage(protocol)).success,
      ).toBe(true);
    });

    it('rejects an EgoForm without a document', () => {
      const protocol = createProtocol([
        {
          id: 'ef1',
          type: 'EgoForm',
          label: localized('Ego Form'),
          form: {
            fields: [
              {
                id: 'field-1',
                variable: 'egoName',
                prompt: localized('Your name?'),
              },
            ],
          },
        },
      ]);

      expect(
        parseIssues(ProtocolSchemaV9.safeParse(withFinishStage(protocol))),
      ).toEqual([{ path: 'stages.0.form.content', code: 'invalid_type' }]);
    });

    it('rejects an EgoForm that keeps an introduction panel', () => {
      const protocol = createProtocol([
        {
          id: 'ef1',
          type: 'EgoForm',
          label: localized('Ego Form'),
          form: formOf([
            {
              id: 'field-1',
              variable: 'egoName',
              prompt: localized('Your name?'),
            },
          ]),
          introductionPanel: {
            title: localized('Intro'),
            text: localized('text'),
          },
        },
      ]);

      expect(
        parseIssues(ProtocolSchemaV9.safeParse(withFinishStage(protocol))),
      ).toEqual([
        {
          path: 'stages.0',
          code: 'unrecognized_keys',
          keys: ['introductionPanel'],
        },
      ]);
    });

    it('still accepts a NameGenerator form that carries a title', () => {
      const protocol = createProtocol([
        {
          id: 'ng1',
          type: 'NameGenerator',
          label: localized('Generate Names'),
          subject: { entity: 'node', types: ['person'] },
          form: {
            title: localized('Add a person'),
            ...formOf([
              {
                id: 'field-1',
                variable: 'personName',
                prompt: localized('Enter name'),
              },
            ]),
          },
          prompts: [{ id: 'p1', text: localized('Who do you know?') }],
        },
      ]);

      expect(
        ProtocolSchemaV9.safeParse(withFinishStage(protocol)).success,
      ).toBe(true);
    });
  });

  describe('TieStrengthCensus negativeLabel', () => {
    const tieStrengthStage = (negativeLabel: string) => ({
      id: 'tsc1',
      type: 'TieStrengthCensus',
      label: localized('Tie Strength'),
      prompts: [
        {
          id: 'p1',
          text: localized('How close?'),
          createEdge: 'knows',
          nodeTypes: ['person'],
          edgeVariable: 'closeness',
          negativeLabel: localized(negativeLabel),
        },
      ],
    });

    it('rejects an empty-string negativeLabel', () => {
      const protocol = createProtocol([tieStrengthStage('')]);
      expect(
        parseIssues(ProtocolSchemaV9.safeParse(withFinishStage(protocol))),
      ).toEqual([
        { path: 'stages.0.prompts.0.negativeLabel.en', code: 'too_small' },
      ]);
    });

    it('accepts a non-empty negativeLabel', () => {
      const protocol = createProtocol([tieStrengthStage('Not close')]);
      expect(
        ProtocolSchemaV9.safeParse(withFinishStage(protocol)).success,
      ).toBe(true);
    });
  });

  describe('CategoricalBin otherVariablePrompt', () => {
    const categoricalBinStage = (prompt: Record<string, unknown>) => ({
      id: 'cb1',
      type: 'CategoricalBin',
      label: localized('Categorical Bin'),
      subject: { entity: 'node', types: ['person'] },
      prompts: [
        {
          id: 'p1',
          text: localized('Pick a category'),
          variable: 'personCategory',
          ...prompt,
        },
      ],
    });

    it('rejects otherVariable set without otherVariablePrompt', () => {
      const protocol = createProtocol([
        categoricalBinStage({
          otherVariable: 'personOther',
          otherOptionLabel: localized('Other'),
        }),
      ]);
      expect(
        parseIssues(ProtocolSchemaV9.safeParse(withFinishStage(protocol))),
      ).toEqual([
        {
          path: 'stages.0.prompts.0.otherVariablePrompt',
          code: 'custom',
          message:
            'The bin for other answers needs a question to ask the participant.',
        },
      ]);
    });

    it('accepts otherVariable set with otherVariablePrompt present', () => {
      const protocol = createProtocol([
        categoricalBinStage({
          otherVariable: 'personOther',
          otherOptionLabel: localized('Other'),
          otherVariablePrompt: localized('Please specify'),
        }),
      ]);
      expect(
        ProtocolSchemaV9.safeParse(withFinishStage(protocol)).success,
      ).toBe(true);
    });

    // A blank translation is chosen over a fallback, so a French interview
    // would show an unlabelled bin and a question with no words.
    it.each([
      ['otherOptionLabel', ['prompts', 0, 'otherOptionLabel', 'fr']],
      ['otherVariablePrompt', ['prompts', 0, 'otherVariablePrompt', 'fr']],
    ] as const)('rejects a blank translation of %s', (field, path) => {
      const protocol = createProtocol([
        categoricalBinStage({
          otherVariable: 'personOther',
          otherOptionLabel: localized('Other'),
          otherVariablePrompt: localized('Please specify'),
          [field]: { en: 'Other', fr: '   ' },
        }),
      ]);
      const result = ProtocolSchemaV9.safeParse(withFinishStage(protocol));
      expect(result.success).toBe(false);
      expect(
        result.error?.issues.some(
          (issue) =>
            issue.message === 'This wording cannot be blank.' &&
            issue.path.join('.').endsWith(path.join('.')),
        ),
      ).toBe(true);
    });

    it('accepts a prompt with no otherVariable at all', () => {
      const protocol = createProtocol([categoricalBinStage({})]);
      expect(
        ProtocolSchemaV9.safeParse(withFinishStage(protocol)).success,
      ).toBe(true);
    });

    it('rejects otherOptionLabel set without otherVariable', () => {
      const protocol = createProtocol([
        categoricalBinStage({ otherOptionLabel: localized('Other') }),
      ]);
      expect(
        parseIssues(ProtocolSchemaV9.safeParse(withFinishStage(protocol))),
      ).toEqual([
        {
          path: 'stages.0.prompts.0.otherOptionLabel',
          code: 'custom',
          message:
            'A prompt without a bin for other answers cannot have a label for that bin.',
        },
      ]);
    });

    it('rejects otherVariablePrompt set without otherVariable', () => {
      const protocol = createProtocol([
        categoricalBinStage({
          otherVariablePrompt: localized('Please specify'),
        }),
      ]);
      expect(
        parseIssues(ProtocolSchemaV9.safeParse(withFinishStage(protocol))),
      ).toEqual([
        {
          path: 'stages.0.prompts.0.otherVariablePrompt',
          code: 'custom',
          message:
            'A prompt without a bin for other answers cannot have a question for that bin.',
        },
      ]);
    });

    it('rejects otherVariable set without otherOptionLabel', () => {
      const protocol = createProtocol([
        categoricalBinStage({
          otherVariable: 'personOther',
          otherVariablePrompt: localized('Please specify'),
        }),
      ]);
      const result = ProtocolSchemaV9.safeParse(withFinishStage(protocol));
      expect(result.success).toBe(false);
      if (!result.success) {
        const issue = result.error.issues.find((i) =>
          i.message.includes('The bin for other answers needs a label.'),
        );
        expect(issue).toBeDefined();
      }
    });

    it('rejects an empty-string otherVariable with a targeted message', () => {
      const protocol = createProtocol([
        categoricalBinStage({ otherVariable: '' }),
      ]);
      const result = ProtocolSchemaV9.safeParse(withFinishStage(protocol));
      expect(result.success).toBe(false);
      if (!result.success) {
        const issue = result.error.issues.find((i) =>
          i.message.includes('must store its answers in an attribute'),
        );
        expect(issue).toBeDefined();
      }
    });

    it('rejects an empty-string otherOptionLabel without otherVariable', () => {
      const protocol = createProtocol([
        categoricalBinStage({ otherOptionLabel: localized('') }),
      ]);
      const result = ProtocolSchemaV9.safeParse(withFinishStage(protocol));
      expect(result.success).toBe(false);
      if (!result.success) {
        const issue = result.error.issues.find((i) =>
          i.message.includes('cannot have a label for that bin'),
        );
        expect(issue).toBeDefined();
      }
    });

    it('parses the other-option fields into the narrowed variant', () => {
      const protocol = createProtocol([
        categoricalBinStage({
          otherVariable: 'personOther',
          otherOptionLabel: localized('Other'),
          otherVariablePrompt: localized('Please specify'),
        }),
      ]);
      const result = ProtocolSchemaV9.safeParse(withFinishStage(protocol));
      expect(result.success).toBe(true);
      if (result.success) {
        const stage = result.data.stages[0];
        if (stage?.type !== 'CategoricalBin') {
          throw new Error('expected a CategoricalBin stage');
        }
        const prompt = stage.prompts[0];
        // The pipe narrows the static type: proving otherVariable is set
        // proves the label and follow-up prompt exist, with no cast.
        if (prompt && prompt.otherVariable !== undefined) {
          const label: Record<string, string> = prompt.otherOptionLabel;
          const followUp: Record<string, string> = prompt.otherVariablePrompt;
          expect(label).toEqual(localized('Other'));
          expect(followUp).toEqual(localized('Please specify'));
        } else {
          throw new Error('expected the other-option variant');
        }
      }
    });
  });

  describe('OrdinalBin prompt color', () => {
    const ordinalBinStage = (prompt: Record<string, unknown>) => ({
      id: 'ob1',
      type: 'OrdinalBin',
      label: localized('Ordinal Bin'),
      subject: { entity: 'node', types: ['person'] },
      prompts: [
        {
          id: 'p1',
          text: localized('Rate this'),
          variable: 'personRating',
          ...prompt,
        },
      ],
    });

    it('accepts a color from the ord-color-seq palette', () => {
      const protocol = createProtocol([
        ordinalBinStage({ color: 'ord-color-seq-5' }),
      ]);
      expect(
        ProtocolSchemaV9.safeParse(withFinishStage(protocol)).success,
      ).toBe(true);
    });

    it('rejects a prompt with no color', () => {
      const protocol = createProtocol([ordinalBinStage({})]);
      expect(
        parseIssues(ProtocolSchemaV9.safeParse(withFinishStage(protocol))),
      ).toEqual([{ path: 'stages.0.prompts.0.color', code: 'invalid_value' }]);
    });

    it('rejects a color outside the ord-color-seq palette', () => {
      const protocol = createProtocol([
        ordinalBinStage({ color: 'not-a-real-color' }),
      ]);
      expect(
        parseIssues(ProtocolSchemaV9.safeParse(withFinishStage(protocol))),
      ).toEqual([{ path: 'stages.0.prompts.0.color', code: 'invalid_value' }]);
    });
  });

  describe('NameGenerator(QuickAdd) behaviours node-limit refinement', () => {
    const nameGeneratorStage = (behaviours: Record<string, number>) => ({
      id: 'ng1',
      type: 'NameGenerator',
      label: localized('Generate Names'),
      minNodesNotice: localized(
        '{count, plural, one {You must create at least # item before you can continue.} other {You must create at least # items before you can continue.}}',
      ),
      maxNodesNotice: localized(
        'You have completed this task. Click the next arrow to continue.',
      ),
      subject: { entity: 'node', types: ['person'] },
      form: {
        title: localized('Add person'),
        ...formOf([
          {
            id: 'field-1',
            variable: 'personName',
            prompt: localized('Enter name'),
          },
        ]),
      },
      prompts: [{ id: 'p1', text: localized('Who do you know?') }],
      behaviours,
    });

    const quickAddStage = (behaviours: Record<string, number>) => ({
      id: 'ngqa1',
      type: 'NameGeneratorQuickAdd',
      addNamePlaceholder: localized('Type a name, then press Enter'),
      label: localized('Quick Add'),
      minNodesNotice: localized(
        '{count, plural, one {You must create at least # item before you can continue.} other {You must create at least # items before you can continue.}}',
      ),
      maxNodesNotice: localized(
        'You have completed this task. Click the next arrow to continue.',
      ),
      subject: { entity: 'node', types: ['person'] },
      quickAdd: 'personName',
      prompts: [{ id: 'p1', text: localized('Who do you know?') }],
      behaviours,
    });

    it('rejects NameGenerator with minNodes > maxNodes', () => {
      const protocol = createProtocol([
        nameGeneratorStage({ minNodes: 5, maxNodes: 3 }),
      ]);
      expect(
        parseIssues(ProtocolSchemaV9.safeParse(withFinishStage(protocol))),
      ).toEqual([
        {
          path: 'stages.0.behaviours.maxNodes',
          code: 'custom',
          message:
            'The maximum number of nodes cannot be smaller than the minimum number.',
        },
      ]);
    });

    it('rejects NameGenerator with maxNodes: 0', () => {
      const protocol = createProtocol([nameGeneratorStage({ maxNodes: 0 })]);
      expect(
        parseIssues(ProtocolSchemaV9.safeParse(withFinishStage(protocol))),
      ).toEqual([{ path: 'stages.0.behaviours.maxNodes', code: 'too_small' }]);
    });

    it('rejects NameGenerator with negative minNodes', () => {
      const protocol = createProtocol([nameGeneratorStage({ minNodes: -1 })]);
      expect(
        parseIssues(ProtocolSchemaV9.safeParse(withFinishStage(protocol))),
      ).toEqual([{ path: 'stages.0.behaviours.minNodes', code: 'too_small' }]);
    });

    it('rejects NameGeneratorQuickAdd with minNodes > maxNodes', () => {
      const protocol = createProtocol([
        quickAddStage({ minNodes: 5, maxNodes: 3 }),
      ]);
      expect(
        parseIssues(ProtocolSchemaV9.safeParse(withFinishStage(protocol))),
      ).toEqual([
        {
          path: 'stages.0.behaviours.maxNodes',
          code: 'custom',
          message:
            'The maximum number of nodes cannot be smaller than the minimum number.',
        },
      ]);
    });

    it('rejects NameGeneratorQuickAdd with maxNodes: 0', () => {
      const protocol = createProtocol([quickAddStage({ maxNodes: 0 })]);
      expect(
        parseIssues(ProtocolSchemaV9.safeParse(withFinishStage(protocol))),
      ).toEqual([{ path: 'stages.0.behaviours.maxNodes', code: 'too_small' }]);
    });

    it('accepts NameGenerator with consistent minNodes/maxNodes', () => {
      const protocol = createProtocol([
        nameGeneratorStage({ minNodes: 1, maxNodes: 5 }),
      ]);
      expect(
        ProtocolSchemaV9.safeParse(withFinishStage(protocol)).success,
      ).toBe(true);
    });

    it('accepts NameGeneratorQuickAdd with only maxNodes set', () => {
      const protocol = createProtocol([quickAddStage({ maxNodes: 5 })]);
      expect(
        ProtocolSchemaV9.safeParse(withFinishStage(protocol)).success,
      ).toBe(true);
    });
  });

  describe('prompt text non-empty', () => {
    const nameGeneratorStage = (text: string) => ({
      id: 'ng1',
      type: 'NameGenerator',
      label: localized('Generate Names'),
      subject: { entity: 'node', types: ['person'] },
      form: {
        title: localized('Add person'),
        ...formOf([
          {
            id: 'field-1',
            variable: 'personName',
            prompt: localized('Enter name'),
          },
        ]),
      },
      prompts: [{ id: 'p1', text: localized(text) }],
    });

    it('rejects a prompt with an empty text', () => {
      const protocol = createProtocol([nameGeneratorStage('')]);
      expect(
        parseIssues(ProtocolSchemaV9.safeParse(withFinishStage(protocol))),
      ).toEqual([{ path: 'stages.0.prompts.0.text.en', code: 'too_small' }]);
    });

    it('accepts a prompt with a non-empty text', () => {
      const protocol = createProtocol([nameGeneratorStage('Who do you know?')]);
      expect(
        ProtocolSchemaV9.safeParse(withFinishStage(protocol)).success,
      ).toBe(true);
    });
  });

  describe('form field prompt non-empty', () => {
    const nameGeneratorStage = (prompt: string) => ({
      id: 'ng1',
      type: 'NameGenerator',
      label: localized('Generate Names'),
      subject: { entity: 'node', types: ['person'] },
      form: {
        title: localized('Add person'),
        ...formOf([
          { id: 'field-1', variable: 'personName', prompt: localized(prompt) },
        ]),
      },
      prompts: [{ id: 'p1', text: localized('Who do you know?') }],
    });

    it('rejects a form field with an empty prompt', () => {
      const protocol = createProtocol([nameGeneratorStage('')]);
      expect(
        parseIssues(ProtocolSchemaV9.safeParse(withFinishStage(protocol))),
      ).toEqual([
        { path: 'stages.0.form.fields.0.prompt.en', code: 'too_small' },
      ]);
    });

    it('accepts a form field with a non-empty prompt', () => {
      const protocol = createProtocol([nameGeneratorStage('Enter name')]);
      expect(
        ProtocolSchemaV9.safeParse(withFinishStage(protocol)).success,
      ).toBe(true);
    });
  });

  // Instructions to participants live in an Information stage (#1938), or,
  // on an Ego Form, in the text of its form.
  describe('introductionPanel', () => {
    it('is no longer accepted on an Alter Form', () => {
      const protocol = createProtocol([
        {
          id: 'af1',
          type: 'AlterForm',
          label: localized('Alter Form'),
          subject: { entity: 'node', types: ['person'] },
          form: formOf([
            {
              id: 'field-1',
              variable: 'personName',
              prompt: localized('Their name?'),
            },
          ]),
          introductionPanel: {
            title: localized('Intro'),
            text: localized('Some text'),
          },
        },
      ]);
      expect(
        parseIssues(ProtocolSchemaV9.safeParse(withFinishStage(protocol))),
      ).toEqual([
        {
          path: 'stages.0',
          code: 'unrecognized_keys',
          keys: ['introductionPanel'],
        },
      ]);
    });
  });
});
