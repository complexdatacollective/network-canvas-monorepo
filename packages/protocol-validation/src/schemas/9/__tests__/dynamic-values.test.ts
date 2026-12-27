import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { interfaceTextFor } from '../../../__tests__/suppliedWording.ts';
import {
  testId,
  testTypeId,
  testVariableId,
  withTestIds,
} from '../../../__tests__/testIds.ts';
import { CONTENT_DOCUMENT_PROBLEMS } from '../../../localization/contentDocumentProblems.ts';
import { fieldBlockMarkdown } from '../../../localization/fieldBlock.ts';
import {
  attributeName,
  conditionName,
  functionName,
} from '../../../testing/fixtures.ts';
import { collectEntityAttributeReferences } from '../../../utils/collectEntityAttributeReferences.ts';
import { collectLocalizedStrings } from '../../../utils/collectLocalizedStrings.ts';
import { contextualBinding, EVERY_VERSION } from '../contextual-values.ts';
import { withDefaultNodeLabel } from '../default-node-label.ts';
import {
  dynamicValueContextFor,
  findSiteMessageProblem,
  stageDynamicValueContext,
} from '../dynamic-value-validation.ts';
import {
  type AttributeDynamicValueRole,
  dynamicValueArgumentsAt,
  dynamicValueNameFor,
  dynamicValuePlacedRoleAt,
  type DynamicValueRole,
  type DynamicValueSiteContext,
  dynamicValueStatus,
  dynamicValueTypeOf,
  dynamicValueWithheldRolesAt,
  interfaceTextValueContext,
  type LabelledDynamicValueRole,
  labelValueContext,
  optionCaseKey,
  type ParsedDynamicValuePath,
} from '../dynamic-values.ts';
import type { FunctionUse } from '../functions.ts';
import { INTERFACE_TEXT_ENTRIES } from '../interface-text.ts';
import { getLocalizedStringDescriptor } from '../localized-string.ts';
import { ProtocolSchemaV9 } from '../schema.ts';
import { problemsOf } from './codebookFixtures.ts';
import { completeProtocol } from './complete-localized-protocol.ts';

type Protocol = ReturnType<typeof completeProtocol>;
type Stage = Record<string, unknown>;

// A stage by the readable id the fixture gives it, before or after
// `withTestIds` makes that id a UUID.
const isStage = (stage: Stage, id: string) =>
  stage.id === id || stage.id === testId(id);

const stageIn = (protocol: Protocol, id: string): Stage => {
  const stage = (protocol.stages as Stage[]).find((candidate) =>
    isStage(candidate, id),
  );
  if (stage === undefined) throw new Error(`No stage "${id}"`);
  return stage;
};

/** The complete protocol with one stage edited. */
const editing = (id: string, edit: (stage: Stage) => void) => {
  const protocol = completeProtocol();
  edit(stageIn(protocol, id));
  return withTestIds(protocol);
};

const stageIndex = (protocol: Protocol, id: string) =>
  (protocol.stages as Stage[]).findIndex((stage) => isStage(stage, id));

// Text names an attribute by the id `withTestIds` gives the fixture's
// readable key, so it names it the same before and after.
const attribute = (role: AttributeDynamicValueRole, key: string) =>
  attributeName(role, testVariableId(key));

const labelOf = (role: LabelledDynamicValueRole) =>
  dynamicValueNameFor({ kind: 'label', role });

// The case key of an option the fixture writes without an id: `withTestIds`
// gives it `testId` of its place in the codebook as written.
const optionKey = (
  entity: 'node' | 'edge',
  type: string,
  variable: string,
  index: number,
) =>
  optionCaseKey(
    testId(
      JSON.stringify([
        'codebook',
        entity,
        type,
        'variables',
        variable,
        'options',
        index,
      ]),
    ),
  );

const EGO_NAME = attribute('ego', 'egoName');
const EGO_AGE = attribute('ego', 'egoAge');
const NICKNAME = attribute('node', 'nickname');
const CATEGORY = attribute('node', 'category');
const FLAG = attribute('node', 'flag');
const FRIEND = optionKey('node', 'person', 'category', 0);
const FAMILY = optionKey('node', 'person', 'category', 1);

const guarded = (name: string) =>
  `{${name}, select, missing {Tell us about them.} other {Tell us about {${name}}.}}`;

/** The block that places the fixture forms' one field (`field-1`). */
const FIELD = fieldBlockMarkdown('field-1');

/**
 * A form's text: `text`, then the form's field, unless `text` places it
 * itself.
 */
const formText = (text: string) =>
  text.includes(FIELD) ? text : `${text}\n\n${FIELD}`;

/** An alter form whose text is `text`, with its one field. */
const askingInAlterForm = (text: string) =>
  editing('alterForm', (stage) => {
    stage.form = {
      content: { en: formText(text) },
      fields: [
        { id: 'field-1', variable: 'nickname', prompt: { en: 'Nickname?' } },
      ],
    };
  });

const NOTHING =
  'it does not refer to an attribute, a node’s label, a dynamic attribute, a function, a set of rules or a contextual attribute';

describe('dynamic values in stage text', () => {
  it('accepts the complete protocol, which shows no values', () => {
    expect(problemsOf(withTestIds(completeProtocol()))).toEqual([]);
  });

  it('accepts an ego value guarded by a missing version on an Information screen', () => {
    const protocol = editing('information', (stage) => {
      stage.content = { en: guarded(EGO_NAME) };
    });
    expect(problemsOf(protocol)).toEqual([]);
  });

  it('shows a value that can be missing anywhere, since a missing value shows nothing', () => {
    const protocol = editing('information', (stage) => {
      stage.content = { en: `Hello {${EGO_NAME}}` };
    });
    expect(problemsOf(protocol)).toEqual([]);
  });

  it('refuses a choice by answer without a missing version, which is no conditional section', () => {
    const protocol = editing('information', (stage) => {
      stage.content = {
        en: `{${EGO_NAME}, select, other {Hi {${EGO_NAME}}}}`,
      };
    });
    expect(problemsOf(protocol)).toEqual([
      expect.objectContaining({
        message: expect.stringContaining('is not a conditional section'),
      }),
    ]);
  });

  it('needs no missing version for a value every host guarantees', () => {
    const protocol = editing('information', (stage) => {
      stage.content = { en: 'Interview {interviewId}' };
    });
    expect(problemsOf(protocol)).toEqual([]);
  });

  it.each([
    'interview_id',
    'protocol_hash',
    'stage_id',
    'someone',
    'ego',
    `ego_`,
    'ego_label',
    'edge_label',
    `edgeFrom_${testVariableId('nickname').replaceAll('-', '_')}`,
    'condition_',
  ])('refuses %s, which refers to nothing', (name) => {
    const protocol = editing('information', (stage) => {
      stage.content = { en: guarded(name) };
    });
    const index = stageIndex(protocol, 'information');
    expect(problemsOf(protocol)).toEqual([
      {
        path: `stages.${index}.content.en`,
        message: `This wording cannot use "${name}": ${NOTHING}.`,
      },
    ]);
  });

  it('refuses an attribute that does not exist, once, where the text names it', () => {
    const gone = attribute('ego', 'deleted');
    const protocol = editing('information', (stage) => {
      stage.content = { en: guarded(gone) };
    });
    const index = stageIndex(protocol, 'information');
    expect(problemsOf(protocol)).toEqual([
      {
        path: `stages.${index}.content.en`,
        message: 'This wording refers to an attribute that no longer exists.',
      },
    ]);
  });

  it('refuses a condition that does not exist', () => {
    const name = dynamicValueNameFor({
      kind: 'condition',
      conditionId: testId('no such condition'),
    });
    const protocol = editing('information', (stage) => {
      stage.content = {
        en: `{${name}, select, true {Yes.} other {No.}}`,
      };
    });
    expect(problemsOf(protocol)).toEqual([
      expect.objectContaining({
        message:
          'This wording has conditional text whose rules no longer exist.',
      }),
    ]);
  });

  it('refuses text that is blank in every case', () => {
    const protocol = editing('information', (stage) => {
      stage.content = { en: `{${EGO_NAME}, select, missing {} other {}}` };
    });
    const index = stageIndex(protocol, 'information');
    expect(problemsOf(protocol)).toEqual([
      expect.objectContaining({
        path: `stages.${index}.content.en`,
        message: expect.stringContaining('blank in every case'),
      }),
    ]);
  });

  it('refuses text whose only words are in a plural version its language never chooses', () => {
    const protocol = editing('information', (stage) => {
      stage.content = {
        en: `{${EGO_AGE}, select, missing {} other {{${EGO_AGE}, plural, few {Some} other {}}}}`,
      };
    });
    const index = stageIndex(protocol, 'information');
    expect(problemsOf(protocol)).toEqual([
      expect.objectContaining({
        path: `stages.${index}.content.en`,
        message: expect.stringContaining('blank in every case'),
      }),
    ]);
  });

  it('refuses text holding the marker the interview places values with', () => {
    const protocol = editing('information', (stage) => {
      stage.content = { en: 'Hello \uE000' };
    });
    expect(problemsOf(protocol)).toEqual([
      expect.objectContaining({
        message: expect.stringContaining('U+E000'),
      }),
    ]);
  });

  it('keeps sites outside the field boundary literal', () => {
    const protocol = editing('narrative', (stage) => {
      const presets = stage.presets as Record<string, unknown>[];
      presets[0]!.label = { en: guarded(EGO_NAME) };
    });
    const index = stageIndex(protocol, 'narrative');
    expect(problemsOf(protocol)).toEqual([
      expect.objectContaining({
        path: `stages.${index}.presets.0.label.en`,
        message: expect.stringContaining('cannot contain placeholders'),
      }),
    ]);
  });

  describe('cases', () => {
    it('lets a categorical value choose a version by the id of an option', () => {
      // `category` is not asked in this form, so it can already have a value.
      expect(
        problemsOf(
          askingInAlterForm(
            `{${CATEGORY}, select, missing {Their name?} ${FRIEND} {Your friend’s name?} other {Their name?}}`,
          ),
        ),
      ).toEqual([]);
    });

    it('refuses a case that is not an option of the attribute', () => {
      const strong = optionKey('node', 'person', 'strength', 1);
      for (const key of ['friend', strong]) {
        expect(
          problemsOf(
            askingInAlterForm(
              `{${CATEGORY}, select, missing {Them?} ${key} {Your friend?} other {Them?}}`,
            ),
          ),
        ).toEqual([
          expect.objectContaining({
            message:
              'This wording chooses between cases by the "Category" attribute of the node this stage is about, but one of its cases is for an option that no longer exists.',
          }),
        ]);
      }
    });

    it('refuses cases on a value without options', () => {
      expect(
        problemsOf(
          askingInAlterForm(
            `{${NICKNAME}, select, missing {Them?} bob {Bob?} other {{${NICKNAME}}?}}`,
          ),
        ),
      ).toEqual([
        expect.objectContaining({
          message:
            'This wording chooses between cases by each answer of the "Nickname" attribute of the node this stage is about, but only a categorical, ordinal or Boolean attribute can have a different case for each answer.',
        }),
      ]);
    });

    it('reads "other" only for an option the text gives no version for', () => {
      // With a version for every option, an answer always chooses one of
      // them, so words only in "other" are never shown.
      const everyOption = `{${CATEGORY}, select, missing {} ${FRIEND} {} ${FAMILY} {} other {${FIELD}}}`;
      expect(problemsOf(askingInAlterForm(everyOption))).toEqual([
        expect.objectContaining({
          message: expect.stringContaining('blank in every case'),
        }),
      ]);
      // With a version for only some, the others read "other".
      const someOptions = `{${CATEGORY}, select, missing {} ${FRIEND} {} other {${FIELD}}}`;
      expect(problemsOf(askingInAlterForm(someOptions))).toEqual([]);
    });
  });

  describe('yes/no attributes', () => {
    type Variables = Record<string, Record<string, unknown>>;
    const personVariables = (protocol: Protocol): Variables =>
      (protocol.codebook.node as Record<string, { variables: Variables }>)[
        testTypeId('person')
      ]!.variables;
    const UNLABELLED = `The "Flag" attribute of the node this stage is about cannot be shown as words. "Flag" is a Boolean attribute without labels for both of its answers. Add a label for true and a label for false to "Flag", or give the wording a different case for each answer.`;

    it('shows a yes/no attribute with a label for each answer', () => {
      expect(problemsOf(askingInAlterForm(guarded(FLAG)))).toEqual([]);
    });

    it('refuses text whose words are only in the version no answer reaches', () => {
      const protocol = askingInAlterForm(
        `{${FLAG}, select, missing {} true {} false {} other {${FIELD}}}`,
      );
      const index = stageIndex(protocol, 'alterForm');
      expect(problemsOf(protocol)).toEqual([
        expect.objectContaining({
          path: `stages.${index}.form.content.en`,
          message: expect.stringContaining('blank in every case'),
        }),
      ]);
      // With a version for only one answer, the other answer reads `other`.
      expect(
        problemsOf(
          askingInAlterForm(
            `{${FLAG}, select, missing {} true {} other {${FIELD}}}`,
          ),
        ),
      ).toEqual([]);
    });

    it('refuses a case other than true or false', () => {
      expect(
        problemsOf(
          askingInAlterForm(
            `{${FLAG}, select, missing {Anything else?} yes {Tell us why.} other {Anything else?}}`,
          ),
        ),
      ).toEqual([
        expect.objectContaining({
          message:
            'This wording chooses between cases by the "Flag" attribute of the node this stage is about, but one of its cases is neither for true nor for false.',
        }),
      ]);
    });

    it('refuses to show a yes/no attribute without labels as words', () => {
      const protocol = askingInAlterForm(guarded(FLAG));
      delete personVariables(protocol)[testVariableId('flag')]!.options;
      const index = stageIndex(protocol, 'alterForm');
      expect(problemsOf(protocol)).toEqual([
        {
          path: `stages.${index}.form.content.en`,
          message: UNLABELLED,
        },
      ]);
    });

    it('refuses a yes/no attribute with a label for only one answer', () => {
      const protocol = askingInAlterForm(guarded(FLAG));
      const flag = personVariables(protocol)[testVariableId('flag')]!;
      flag.options = (flag.options as { value: boolean }[]).filter(
        (option) => option.value,
      );
      expect(problemsOf(protocol)).toEqual([
        expect.objectContaining({ message: UNLABELLED }),
      ]);
    });

    it('lets text choose its wording by a Toggle, which has no labels, but not show it', () => {
      const byAnswer = askingInAlterForm(
        `{${FLAG}, select, missing {Anything else?} true {Tell us why.} other {Anything else?}}`,
      );
      const flag = personVariables(byAnswer)[testVariableId('flag')]!;
      flag.component = 'Toggle';
      delete flag.options;
      expect(problemsOf(byAnswer)).toEqual([]);

      const shown = askingInAlterForm(guarded(FLAG));
      const toggle = personVariables(shown)[testVariableId('flag')]!;
      toggle.component = 'Toggle';
      delete toggle.options;
      expect(problemsOf(shown)).toEqual([
        expect.objectContaining({ message: UNLABELLED }),
      ]);
    });
  });

  describe('where values are available', () => {
    // The names, among `names`, that a site's text can use.
    const argumentsAt = (
      protocol: Protocol,
      id: string,
      sitePath: (string | number)[],
      site: 'stageText' | 'prompt' | 'formField',
      names: readonly string[],
    ) => {
      const stage = stageIn(protocol, id);
      return Object.keys(
        dynamicValueArgumentsAt(
          names.map((name) => `{${name}}`).join(' '),
          dynamicValueContextFor({
            codebook: protocol.codebook,
            stage,
            sitePath,
            site,
          }),
        ),
      );
    };

    const YOU = EGO_NAME;
    const THEM = NICKNAME;
    const FIRST = attribute('dyadSource', 'nickname');
    const SECOND = attribute('dyadTarget', 'nickname');
    const FOCAL = attribute('focal', 'nickname');
    const TIE = attribute('edge', 'note');
    const ALL_ROLES = [YOU, THEM, FIRST, SECOND, FOCAL, TIE, 'interviewId'];

    const unedited = (id: string) => editing(id, () => undefined);
    const promptNames = (id: string, names = ALL_ROLES) =>
      argumentsAt(unedited(id), id, ['prompts', 0, 'text'], 'prompt', names);

    it('offers the participant and the interview on every stage', () => {
      expect(promptNames('sociogram')).toEqual([YOU, 'interviewId']);
    });

    it('offers no one person on an interface that shows many', () => {
      for (const id of [
        'sociogram',
        'ordinalBin',
        'categoricalBin',
        'nameGenerator',
      ]) {
        expect(promptNames(id)).toEqual([YOU, 'interviewId']);
      }
    });

    it('offers the pair to a Dyad Census and Tie Strength Census prompt', () => {
      for (const id of ['dyadCensus', 'tieStrength']) {
        expect(promptNames(id)).toEqual([YOU, FIRST, SECOND, 'interviewId']);
      }
    });

    it('offers only the focal person to a one-to-many census prompt', () => {
      expect(promptNames('oneToMany')).toEqual([YOU, FOCAL, 'interviewId']);
    });

    it('offers a form field every attribute of the node it asks about', () => {
      const names = [NICKNAME, attribute('node', 'name'), CATEGORY, TIE];
      const protocol = editing('alterForm', (stage) => {
        stage.form = {
          fields: [
            {
              id: 'field-1',
              variable: 'nickname',
              prompt: { en: 'Nickname?' },
            },
            { id: 'field-2', variable: 'name', prompt: { en: 'Name?' } },
            {
              id: 'field-3',
              variable: 'strength',
              prompt: { en: 'Strength?' },
            },
          ],
        };
      });
      for (const index of [0, 1, 2]) {
        expect(
          argumentsAt(
            protocol,
            'alterForm',
            ['form', 'fields', index, 'prompt'],
            'formField',
            names,
          ),
        ).toEqual(names.slice(0, 3));
      }
    });

    it('offers an ego form field every attribute of the participant', () => {
      const protocol = editing('egoForm', (stage) => {
        stage.form = {
          fields: [
            { id: 'field-1', variable: 'egoName', prompt: { en: 'Name?' } },
            { id: 'field-2', variable: 'egoAge', prompt: { en: 'Age?' } },
          ],
        };
      });
      for (const index of [0, 1]) {
        expect(
          argumentsAt(
            protocol,
            'egoForm',
            ['form', 'fields', index, 'prompt'],
            'formField',
            [EGO_NAME, EGO_AGE],
          ),
        ).toEqual([EGO_NAME, EGO_AGE]);
      }
    });

    it('offers an edge form the edge, and a Network Composer edge type form only the participant', () => {
      const fieldOf = (
        id: string,
        sitePath: (string | number)[],
        names = ALL_ROLES,
      ) => argumentsAt(unedited(id), id, sitePath, 'formField', names);
      expect(fieldOf('alterEdgeForm', ['form', 'fields', 0, 'prompt'])).toEqual(
        [YOU, TIE, 'interviewId'],
      );
      const tieStrength = attribute('edge', 'tieStrength');
      expect(
        fieldOf(
          'alterEdgeForm',
          ['form', 'fields', 0, 'prompt'],
          [tieStrength],
        ),
      ).toEqual([tieStrength]);
      expect(
        fieldOf('composer', ['nodes', 0, 'form', 'fields', 0, 'label']),
      ).toEqual([YOU, THEM, 'interviewId']);
      expect(
        fieldOf('composer', ['edges', 0, 'form', 'fields', 0, 'label']),
      ).toEqual([YOU, 'interviewId']);
    });

    describe('node labels', () => {
      const NODE_LABEL = labelOf('node');
      const FIRST_LABEL = labelOf('dyadSource');
      const SECOND_LABEL = labelOf('dyadTarget');
      const FOCAL_LABEL = labelOf('focal');
      const FROM_LABEL = labelOf('edgeFrom');
      const TO_LABEL = labelOf('edgeTo');
      const LABELS = [
        NODE_LABEL,
        FIRST_LABEL,
        SECOND_LABEL,
        FOCAL_LABEL,
        FROM_LABEL,
        TO_LABEL,
        THEM,
      ];
      const promptOf = (id: string) => promptNames(id, LABELS);

      it('offers the label of each node a prompt is about', () => {
        expect(promptOf('dyadCensus')).toEqual([FIRST_LABEL, SECOND_LABEL]);
        expect(promptOf('tieStrength')).toEqual([FIRST_LABEL, SECOND_LABEL]);
        expect(promptOf('oneToMany')).toEqual([FOCAL_LABEL]);
        expect(promptOf('geospatial')).toEqual([NODE_LABEL, THEM]);
        for (const id of ['sociogram', 'ordinalBin', 'categoricalBin']) {
          expect(promptOf(id)).toEqual([]);
        }
      });

      it('offers a bin prompt in select mode the node being placed', () => {
        for (const id of ['ordinalBin', 'categoricalBin']) {
          const protocol = editing(id, (stage) => {
            stage.behaviours = { interactionMode: 'select' };
          });
          expect(
            argumentsAt(protocol, id, ['prompts', 0, 'text'], 'prompt', LABELS),
          ).toEqual([NODE_LABEL, THEM]);
        }
        const dragging = editing('ordinalBin', (stage) => {
          stage.behaviours = { interactionMode: 'drag' };
        });
        expect(
          argumentsAt(
            dragging,
            'ordinalBin',
            ['prompts', 0, 'text'],
            'prompt',
            LABELS,
          ),
        ).toEqual([]);
      });

      it('shows the label of the node a bin is placing, which shows nothing once every node is placed', () => {
        const protocol = editing('ordinalBin', (stage) => {
          stage.behaviours = { interactionMode: 'select' };
          (stage.prompts as Stage[])[0]!.text = {
            en: `How close is {${NODE_LABEL}}?`,
          };
        });
        expect(problemsOf(protocol)).toEqual([]);
      });

      it('keeps the node a bin is placing out of the "other" bin\'s label', () => {
        const edited = editing('categoricalBin', (stage) => {
          stage.behaviours = { interactionMode: 'select' };
          (stage.prompts as Stage[])[0]!.otherOptionLabel = {
            en: `Not like {${NODE_LABEL}}`,
          };
        });
        // Placing by tapping also shows the bin's Place here button.
        const protocol = {
          ...edited,
          interfaceText: interfaceTextFor(edited),
        };
        expect(problemsOf(protocol)).toEqual([
          expect.objectContaining({
            message:
              'This wording cannot use the label of the node this stage is about, because the wording does not refer to that node.',
          }),
        ]);
      });

      it('offers the node a form is about by its label', () => {
        expect(
          argumentsAt(
            unedited('alterForm'),
            'alterForm',
            ['form', 'fields', 0, 'prompt'],
            'formField',
            LABELS,
          ),
        ).toEqual([NODE_LABEL, THEM]);
        expect(
          argumentsAt(
            unedited('composer'),
            'composer',
            ['nodes', 0, 'form', 'fields', 0, 'label'],
            'formField',
            LABELS,
          ),
        ).toEqual([NODE_LABEL, THEM]);
      });

      it('offers the question about a node put in the "other" bin that node, but not the bin\'s label', () => {
        const protocol = unedited('categoricalBin');
        expect(
          argumentsAt(
            protocol,
            'categoricalBin',
            ['prompts', 0, 'otherVariablePrompt'],
            'formField',
            LABELS,
          ),
        ).toEqual([NODE_LABEL, THEM]);
        const misplaced = editing('categoricalBin', (stage) => {
          (stage.prompts as Stage[])[0]!.otherOptionLabel = {
            en: `Not {${NODE_LABEL}}`,
          };
        });
        expect(problemsOf(misplaced)).toEqual([
          expect.objectContaining({
            message: expect.stringContaining(
              'This wording cannot use the label of the node this stage is about, because the wording does not refer to that node.',
            ),
          }),
        ]);
      });

      it('offers an edge form both ends of its edge by label alone', () => {
        expect(
          argumentsAt(
            unedited('alterEdgeForm'),
            'alterEdgeForm',
            ['form', 'fields', 0, 'prompt'],
            'formField',
            LABELS,
          ),
        ).toEqual([FROM_LABEL, TO_LABEL]);
        expect(
          argumentsAt(
            unedited('composer'),
            'composer',
            ['edges', 0, 'form', 'fields', 0, 'label'],
            'formField',
            LABELS,
          ),
        ).toEqual([FROM_LABEL, TO_LABEL]);
      });

      it("names every label the stage's text can show, edge type forms included", () => {
        const protocol = unedited('composer');
        const shown = Object.keys(
          dynamicValueArgumentsAt(
            LABELS.slice(0, -1)
              .map((name) => `{${name}}`)
              .join(' '),
            stageDynamicValueContext({
              codebook: protocol.codebook,
              stage: stageIn(protocol, 'composer'),
            }),
          ),
        );
        expect(shown).toEqual([NODE_LABEL, FROM_LABEL, TO_LABEL]);
      });

      // A preview or the protocol summary offers the ends of an edge only
      // where the stage has a form about an edge.
      it("gives a stage's text the ends of an edge only where the stage has an edge form", () => {
        const rolesOf = (protocol: Protocol, id: string) =>
          [
            ...stageDynamicValueContext({
              codebook: protocol.codebook,
              stage: stageIn(protocol, id),
            }).roles,
          ].toSorted();
        expect(rolesOf(unedited('egoForm'), 'egoForm')).toEqual(['ego']);
        expect(rolesOf(unedited('information'), 'information')).toEqual([
          'ego',
        ]);
        expect(rolesOf(unedited('alterEdgeForm'), 'alterEdgeForm')).toEqual([
          'edge',
          'edgeFrom',
          'edgeTo',
          'ego',
        ]);
        expect(rolesOf(unedited('composer'), 'composer')).toEqual(
          expect.arrayContaining(['edgeFrom', 'edgeTo']),
        );
        const withoutEdgeForms = editing('composer', (stage) => {
          for (const edge of (stage as { edges?: { form?: unknown }[] })
            .edges ?? []) {
            delete edge.form;
          }
        });
        expect(rolesOf(withoutEdgeForms, 'composer')).not.toEqual(
          expect.arrayContaining(['edgeFrom']),
        );
        expect(rolesOf(withoutEdgeForms, 'composer')).not.toEqual(
          expect.arrayContaining(['edgeTo']),
        );
      });

      it('needs no missing version for a label, which is never missing', () => {
        const protocol = editing('dyadCensus', (stage) => {
          (stage.prompts as Stage[])[0]!.text = {
            en: `Do {${FIRST_LABEL}} and {${SECOND_LABEL}} know each other?`,
          };
        });
        expect(problemsOf(protocol)).toEqual([]);
      });

      it('refuses cases on a label', () => {
        const protocol = askingInAlterForm(
          `{${NODE_LABEL}, select, missing {Who?} bob {Is it Bob?} other {Who is it?}}`,
        );
        expect(problemsOf(protocol)).toEqual([
          expect.objectContaining({
            message:
              'This wording chooses between cases by each value of the label of the node this stage is about, but only a categorical, ordinal or Boolean attribute can have a different case for each answer.',
          }),
        ]);
      });

      it('accepts conditional text inside a sentence', () => {
        const protocol = editing('dyadCensus', (stage) => {
          (stage.prompts as Stage[])[0]!.text = {
            en: `Do they know {${FIRST_LABEL}, select, missing {} other {{${FIRST_LABEL}}}}?`,
          };
        });
        expect(problemsOf(protocol)).toEqual([]);
      });

      it('refuses conditional text with a line break in a version', () => {
        const protocol = editing('dyadCensus', (stage) => {
          (stage.prompts as Stage[])[0]!.text = {
            en: `Do they know {${FIRST_LABEL}, select, missing {} other {each\nother}}?`,
          };
        });
        expect(problemsOf(protocol)).toContainEqual(
          expect.objectContaining({
            message: CONTENT_DOCUMENT_PROBLEMS.inlineChoice,
          }),
        );
      });
    });

    it('reports a value used where it is not available', () => {
      const protocol = editing('sociogram', (stage) => {
        (stage.prompts as Stage[])[0]!.text = {
          en: `Tell us about {${THEM}}.`,
        };
      });
      expect(problemsOf(protocol)).toEqual([
        expect.objectContaining({
          message:
            'This wording cannot use the "Nickname" attribute of the node this stage is about, because the wording does not refer to that node.',
        }),
      ]);
    });

    it('refuses an encrypted attribute', () => {
      const secret = attribute('node', 'name');
      const protocol = askingInAlterForm(guarded(secret));
      const person = (
        protocol.codebook.node as Record<
          string,
          { variables: Record<string, Record<string, unknown>> }
        >
      )[testTypeId('person')]!;
      person.variables[testVariableId('name')]!.encrypted = true;
      expect(problemsOf(protocol)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            message:
              'This wording cannot use the "Name" attribute of the node this stage is about, because the attribute is encrypted.',
          }),
        ]),
      );
    });
  });

  describe('translations', () => {
    const twoLanguages = (titles: Record<string, string>) => {
      const protocol = editing('information', (stage) => {
        stage.content = titles;
      });
      return {
        ...protocol,
        localization: {
          defaultLocale: 'en',
          locales: ['en', 'ar', 'de', 'fr', 'ru'],
        },
      };
    };

    const contentIssues = (titles: Record<string, string>) =>
      problemsOf(twoLanguages(titles)).filter((issue) =>
        issue.path.includes('content'),
      );

    it('accepts a translation showing what the default-language text shows', () => {
      expect(
        contentIssues({
          en: guarded(EGO_NAME),
          fr: `{${EGO_NAME}, select, missing {Parlez-nous d’eux.} other {Parlez-nous de {${EGO_NAME}}.}}`,
        }),
      ).toEqual([]);
    });

    it('accepts a translation that leaves out a value the default-language text shows', () => {
      // Piped values are optional: a translation may word the text without
      // them, in some version or in all of them.
      expect(
        contentIssues({
          en: guarded(EGO_NAME),
          fr: `{${EGO_NAME}, select, missing {Parlez-nous d’eux.} other {Parlez-nous de cette personne.}}`,
        }),
      ).toEqual([]);
      expect(
        contentIssues({ en: guarded(EGO_NAME), fr: 'Parlez-nous d’eux.' }),
      ).toEqual([]);
    });

    it('accepts a number left out of every plural version of a translation', () => {
      const count = EGO_AGE;
      expect(
        contentIssues({
          en: `{${count}, select, missing {Some years.} other {{${count}, plural, one {# year.} other {# years.}}}}`,
          de: 'Einige Jahre.',
          ru: `{${count}, select, missing {Годы.} other {{${count}, plural, one {Один год.} few {Несколько лет.} many {Много лет.} other {Несколько лет.}}}}`,
          ar: `{${count}, select, missing {Some years.} other {{${count}, plural, zero {No years.} other {Some years.}}}}`,
        }),
      ).toEqual([]);
    });

    it('accepts text that shows a value only in a translation', () => {
      expect(
        contentIssues({
          en: 'Tell us about them.',
          fr: guarded(EGO_NAME),
        }),
      ).toEqual([]);
    });

    it('still checks each translation on its own', () => {
      // Conditional text with a line break in a version.
      expect(
        contentIssues({
          en: guarded(EGO_NAME),
          fr: `Parlez-nous {${EGO_NAME}, select, missing {d’eux} other {de\n{${EGO_NAME}}}}.`,
        }),
      ).toEqual([
        expect.objectContaining({
          path: expect.stringMatching(/content\.fr$/),
          message: CONTENT_DOCUMENT_PROBLEMS.inlineChoice,
        }),
      ]);
      // A name that refers to nothing.
      expect(
        contentIssues({ en: guarded(EGO_NAME), fr: 'Parlez-nous de {other}.' }),
      ).toEqual([
        expect.objectContaining({
          path: expect.stringMatching(/content\.fr$/),
        }),
      ]);
    });
  });

  describe('a contextual value that built-in wording must show', () => {
    const context = interfaceTextValueContext(
      contextualBinding({
        name: { value: 'personName', required: EVERY_VERSION },
      }),
      {},
    );
    const problemIn = (message: string, locale = 'en') =>
      findSiteMessageProblem(message, context, locale);

    it('is enforced alike in the default language and in every translation', () => {
      expect(problemIn('Add parents for {name}')).toBeUndefined();
      expect(problemIn('Add parents')).toBe(
        'This wording must show the person’s name.',
      );
      expect(problemIn('Ajoutez des parents', 'fr')).toBe(
        'This wording must show the person’s name.',
      );
      expect(problemIn('Ajoutez les parents de {name}', 'fr')).toBeUndefined();
    });
  });

  describe('reference collection', () => {
    it('counts each attribute text names as a use of it, with the options it gives versions for', () => {
      const protocol = askingInAlterForm(
        `${guarded(EGO_NAME)} {${CATEGORY}, select, ${FRIEND} {Friend} other {{interviewId}}}`,
      );
      const index = stageIndex(protocol, 'alterForm');
      const path = ['stages', index, 'form', 'content', 'en'];
      const hits = collectEntityAttributeReferences(protocol).filter(
        (hit) => hit.inMessage !== undefined,
      );
      expect(hits).toEqual([
        {
          path,
          variableId: testVariableId('egoName'),
          subject: { entity: 'ego' },
          existence: 'unchecked',
          inMessage: { name: EGO_NAME, optionIds: [] },
        },
        {
          path,
          variableId: testVariableId('category'),
          subject: { entity: 'node', type: testTypeId('person') },
          existence: 'unchecked',
          inMessage: {
            name: CATEGORY,
            optionIds: [
              testId(
                JSON.stringify([
                  'codebook',
                  'node',
                  'person',
                  'variables',
                  'category',
                  'options',
                  0,
                ]),
              ),
            ],
          },
        },
      ]);
    });

    it('counts a label, a condition or a contextual attribute as a use of no attribute', () => {
      const protocol = askingInAlterForm(
        `{${labelOf('node')}} {interviewId} {${conditionName(testId('c'))}, select, true {Yes} other {No}}`,
      );
      expect(
        collectEntityAttributeReferences(protocol).filter(
          (hit) => hit.inMessage !== undefined,
        ),
      ).toEqual([]);
    });
  });

  it('tags exactly the inventoried stage sites, and none outside stages', () => {
    // Read from the schema itself, through every optional field and union
    // variant, so a site the complete protocol happens not to fill (a hint,
    // a scale's labels) is inventoried too.
    const allSites = schemaDynamicValueSites();
    // The sites outside stages are the Label of each node type, which shows
    // values about the node that it is on, and every interface text, which
    // shows the attributes of the interview and its own contextual values.
    const sites = allSites.filter((site) => site.startsWith('stages '));
    const interfaceText = allSites.filter((site) =>
      site.startsWith('interfaceText.'),
    );
    expect(interfaceText).toHaveLength(INTERFACE_TEXT_ENTRIES.length);
    expect(interfaceText.every((site) => site.endsWith(' interfaceText'))).toBe(
      true,
    );
    expect(
      allSites.filter(
        (site) =>
          !site.startsWith('stages ') && !site.startsWith('interfaceText.'),
      ),
    ).toEqual(['codebook.node.*.label codebookDefinition']);
    const inventory = sites.map((site) => site.slice('stages '.length));
    // What the walk of a document tags is a part of that inventory.
    const collected = collectLocalizedStrings(completeProtocol())
      .filter(
        (hit) => hit.dynamicValues !== undefined && hit.path[0] === 'stages',
      )
      .map((hit) => {
        const [, index, ...rest] = hit.path;
        const stage = (completeProtocol().stages as Stage[])[index as number];
        return `${String(stage?.type)} ${rest.map((step) => (typeof step === 'number' ? '#' : step)).join('.')} ${hit.dynamicValues}`;
      });
    expect(collected.filter((site) => !inventory.includes(site))).toEqual([]);
    expect(inventory).toMatchSnapshot();
  });
});

// Wrappers whose inner schema holds the same paths as the wrapper.
const unwrapSchema = (schema: z.ZodType): z.ZodType => {
  let current = schema;
  for (;;) {
    if (getLocalizedStringDescriptor(current)) return current;
    let inner: unknown;
    if (
      current instanceof z.ZodOptional ||
      current instanceof z.ZodNullable ||
      current instanceof z.ZodDefault ||
      current instanceof z.ZodPrefault ||
      current instanceof z.ZodNonOptional ||
      current instanceof z.ZodReadonly ||
      current instanceof z.ZodCatch
    ) {
      inner = current.def.innerType;
    } else if (current instanceof z.ZodLazy) {
      inner = current.def.getter();
    } else if (current instanceof z.ZodPipe) {
      inner = current.in;
    }
    if (!(inner instanceof z.ZodType)) return current;
    current = inner;
  }
};

/**
 * Every site in the protocol schema that may show dynamic values, as
 * "<first path step> <stage type> <path within the stage> <site kind>" for
 * sites under `stages`, with `#` for any array index and `*` for any record
 * key.
 */
const schemaDynamicValueSites = (): string[] => {
  const found = new Set<string>();
  const visit = (
    schema: z.ZodType,
    path: readonly string[],
    stageType: string | undefined,
    ancestors: ReadonlySet<z.ZodType>,
  ) => {
    const node = unwrapSchema(schema);
    if (ancestors.has(node)) return;
    const descriptor = getLocalizedStringDescriptor(node);
    if (descriptor !== undefined) {
      if (descriptor.dynamicValues === undefined) return;
      const [root, , ...rest] = path;
      found.add(
        root === 'stages'
          ? `stages ${String(stageType)} ${rest.join('.')} ${descriptor.dynamicValues}`
          : `${path.join('.')} ${descriptor.dynamicValues}`,
      );
      return;
    }
    const within = new Set(ancestors).add(node);
    if (node instanceof z.ZodObject) {
      let ownType = stageType;
      const type: unknown = node.shape.type;
      if (
        path.length === 2 &&
        path[0] === 'stages' &&
        type instanceof z.ZodType
      ) {
        const literal = unwrapSchema(type);
        if (literal instanceof z.ZodLiteral) ownType = String(literal.value);
      }
      for (const [key, child] of Object.entries(node.shape)) {
        if (child instanceof z.ZodType) {
          visit(child, [...path, key], ownType, within);
        }
      }
    } else if (node instanceof z.ZodArray) {
      const element: unknown = node.element;
      if (element instanceof z.ZodType) {
        visit(element, [...path, '#'], stageType, within);
      }
    } else if (node instanceof z.ZodRecord) {
      const valueType: unknown = node.valueType;
      if (valueType instanceof z.ZodType) {
        visit(valueType, [...path, '*'], stageType, within);
      }
    } else if (node instanceof z.ZodUnion) {
      for (const option of node.options) {
        if (option instanceof z.ZodType) {
          visit(option, path, stageType, within);
        }
      }
    }
  };
  visit(ProtocolSchemaV9, [], undefined, new Set());
  return [...found].toSorted();
};

describe('what a node type’s label can show', () => {
  const PERSON = testTypeId('person');
  const KNOWS = testTypeId('knows');
  const NICKNAME_ID = testVariableId('nickname');
  const AGE = testVariableId('age');
  const PRONOUN = testId('pronoun');
  const WAVE = testId('wave');
  const NODE_NUMBER = testId('node-number');
  const PAIR_NUMBER = testId('pair-number');
  const INITIALS = testId('initials');
  const EGO_INITIALS = testId('ego-initials');
  const CHAINED = testId('chained');
  const COUNT_PEOPLE = testId('count-people');

  const codebook = {
    node: {
      [PERSON]: withDefaultNodeLabel({
        name: 'Person',
        color: 'node-color-seq-1',
        shape: { default: 'circle' },
        variables: { [NICKNAME_ID]: { name: 'Nickname', type: 'text' } },
        dynamicAttributes: {
          [PRONOUN]: {
            name: 'Pronoun',
            type: 'categorical',
            options: [
              { id: testId('they'), value: 'they', label: { en: 'they' } },
            ],
          },
        },
        functions: {
          [NODE_NUMBER]: { function: 'numberOfEdges', about: 'node' },
          [PAIR_NUMBER]: { function: 'numberOfEdges', about: 'dyadSource' },
          [INITIALS]: {
            function: 'initials',
            from: {
              value: attributeName('node', NICKNAME_ID),
            },
          },
          [EGO_INITIALS]: {
            function: 'initials',
            from: {
              value: attributeName('ego', AGE),
            },
          },
          [CHAINED]: {
            function: 'firstLetters',
            from: {
              value: functionName(EGO_INITIALS),
            },
            count: { number: 1 },
          },
          [COUNT_PEOPLE]: { function: 'numberOfNodes', nodeType: PERSON },
        },
      }),
    },
    edge: { [KNOWS]: { name: 'Knows' } },
    ego: { variables: { [AGE]: { name: 'Age', type: 'number' } } },
    interview: {
      dynamicAttributes: { [WAVE]: { name: 'Wave', type: 'number' } },
    },
  } as const;
  const context = labelValueContext({ codebook, type: PERSON });
  const statusOf = (
    value: ParsedDynamicValuePath,
    at: DynamicValueSiteContext = context,
    caseKeys: readonly string[] = [],
  ) => dynamicValueStatus(value, at, caseKeys);

  it('is about the node that the label is on', () => {
    expect([...context.roles]).toEqual(['node']);
    expect(context.entityTypeOf?.('node')).toBe(PERSON);
    expect(
      statusOf({ kind: 'attribute', role: 'node', variableId: NICKNAME_ID }),
    ).toMatchObject({
      status: 'available',
      argument: {
        description: 'the "Nickname" attribute of the node that it is about',
      },
    });
    expect(statusOf({ kind: 'label', role: 'node' }).status).toBe('available');
  });

  it('shows nothing about the participant, and no value that an export cannot work out', () => {
    expect(
      statusOf({ kind: 'attribute', role: 'ego', variableId: AGE }),
    ).toEqual({
      status: 'unavailable',
      problem:
        'cannot use an attribute of the ego, because this wording can show only the values of the node that the label describes and the values of the interview',
    });
    expect(
      statusOf({ kind: 'contextualAttribute', attribute: 'interviewLanguage' }),
    ).toEqual({
      status: 'unavailable',
      problem:
        'cannot use the interview’s language, because it can change during the interview and is not saved with it',
    });
    expect(
      statusOf({
        kind: 'contextualAttribute',
        attribute: 'nodeType',
        role: 'node',
      }),
    ).toEqual({
      status: 'unavailable',
      problem:
        'cannot use the node type of the node that it is about, because it is the same for every node of a node type',
    });
  });

  it('shows the interview’s ID, the protocol’s name, today’s date and the node’s number', () => {
    for (const key of ['interviewId', 'protocolName', 'today'] as const) {
      expect(
        statusOf({ kind: 'contextualAttribute', attribute: key }).status,
      ).toBe('available');
    }
    expect(
      statusOf({
        kind: 'contextualAttribute',
        attribute: 'nodeNumber',
        role: 'node',
      }),
    ).toMatchObject({
      status: 'available',
      argument: { numeric: true, optional: false },
    });
  });

  it('shows the node type’s own dynamic attributes by name, and none that it lacks', () => {
    expect(
      statusOf({ kind: 'dynamicAttribute', role: 'node', id: PRONOUN }),
    ).toEqual({
      status: 'available',
      argument: {
        description:
          'the "Pronoun" dynamic attribute of the node that it is about',
        cases: [],
        numeric: false,
        optional: true,
      },
    });
    expect(
      statusOf({ kind: 'dynamicAttribute', role: 'node', id: testId('gone') }),
    ).toEqual({
      status: 'unknown',
      problem: 'refers to a dynamic attribute that no longer exists',
    });
    expect(
      statusOf({ kind: 'dynamicAttribute', role: 'dyadSource', id: PRONOUN })
        .status,
    ).toBe('unavailable');
    // It chooses between cases by its own options only.
    const choosing = (caseKey: string) =>
      statusOf(
        { kind: 'dynamicAttribute', role: 'node', id: PRONOUN },
        context,
        [caseKey],
      ).status;
    expect(choosing(optionCaseKey(testId('they')))).toBe('available');
    expect(choosing(optionCaseKey(testId('gone')))).not.toBe('available');
  });

  it('shows the dynamic attributes of the interview', () => {
    expect(
      statusOf({ kind: 'interviewDynamicAttribute', id: WAVE }),
    ).toMatchObject({
      status: 'available',
      argument: { numeric: true, optional: true },
    });
    expect(
      statusOf({ kind: 'interviewDynamicAttribute', id: testId('gone') }),
    ).toEqual({
      status: 'unknown',
      problem: 'refers to a dynamic attribute that no longer exists',
    });
  });

  it('shows the node type’s own functions: numbers, and text that may be missing', () => {
    expect(statusOf({ kind: 'function', id: NODE_NUMBER })).toEqual({
      status: 'available',
      argument: {
        description: 'the "Number of edges" function',
        cases: [],
        numeric: true,
        optional: false,
      },
    });
    expect(statusOf({ kind: 'function', id: COUNT_PEOPLE })).toMatchObject({
      status: 'available',
      argument: { numeric: true, optional: false },
    });
    expect(statusOf({ kind: 'function', id: INITIALS })).toMatchObject({
      status: 'available',
      argument: {
        description: 'the "Initials" function',
        numeric: false,
        optional: true,
      },
    });
    expect(statusOf({ kind: 'function', id: testId('gone') })).toEqual({
      status: 'unknown',
      problem: 'refers to a function that no longer exists',
    });
  });

  it('refuses a function about a node, or reading a value, that the definition does not refer to', () => {
    expect(statusOf({ kind: 'function', id: PAIR_NUMBER })).toEqual({
      status: 'unavailable',
      problem:
        'has a function that is about another node, but this wording can show only the values of the node that the label describes and the values of the interview',
    });
    expect(statusOf({ kind: 'function', id: EGO_INITIALS })).toEqual({
      status: 'unavailable',
      problem:
        'has a function that cannot use an attribute of the ego, because this wording can show only the values of the node that the label describes and the values of the interview',
    });
    // Through any number of other functions.
    expect(statusOf({ kind: 'function', id: CHAINED }).status).toBe(
      'unavailable',
    );
  });

  // A label belongs to no stage, so a value of another entity is refused for
  // that reason, never described by a stage's role.
  it('names another entity’s value without a stage’s roles', () => {
    const cases: readonly [ParsedDynamicValuePath, string][] = [
      [{ kind: 'label', role: 'focal' }, 'the label of another node'],
      [
        { kind: 'dynamicAttribute', role: 'dyadSource', id: PRONOUN },
        'a dynamic attribute of another node',
      ],
      [
        { kind: 'attribute', role: 'edge', variableId: AGE },
        'an attribute of another edge',
      ],
    ];
    for (const [value, what] of cases) {
      const status = statusOf(value);
      expect(status).toEqual({
        status: 'unavailable',
        problem: `cannot use ${what}, because this wording can show only the values of the node that the label describes and the values of the interview`,
      });
      expect(JSON.stringify(status)).not.toMatch(
        /this stage|of the pair|being asked about/,
      );
    }
    // Conditional text about another node.
    const about = labelValueContext({
      codebook: {
        node: {
          [PERSON]: {
            conditions: {
              [testId('about-node')]: { about: 'dyadSource', rules: [] },
            },
          },
        },
      },
      type: PERSON,
    });
    expect(
      dynamicValueStatus(
        { kind: 'condition', conditionId: testId('about-node') },
        about,
        ['true', 'other'],
      ),
    ).toEqual({
      status: 'unavailable',
      problem:
        'has conditional text whose rules are about another node, but this wording can show only the values of the node that the label describes and the values of the interview',
    });
  });
});

describe('what a stage’s text can show of entities’ dynamic attributes and functions', () => {
  const FIND_NAME = testId('find-name');
  const context: DynamicValueSiteContext = {
    roles: new Set<DynamicValueRole>(['ego', 'dyadSource', 'dyadTarget']),
    variablesFor: () => ({}),
    functions: {
      [FIND_NAME]: {
        function: 'findAttribute',
        about: 'dyadTarget',
        search: { text: 'name' },
      },
    },
    dynamicAttributesFor: (role) =>
      role === 'dyadSource' || role === 'dyadTarget'
        ? { [testId('pronoun')]: { name: 'Pronoun', type: 'text' } }
        : undefined,
  };

  it('shows a dynamic attribute of either node of a pair, but of no node that it does not refer to', () => {
    expect(
      dynamicValueStatus(
        { kind: 'dynamicAttribute', role: 'dyadTarget', id: testId('pronoun') },
        context,
      ),
    ).toMatchObject({
      status: 'available',
      argument: {
        description:
          'the "Pronoun" dynamic attribute of the second node of the pair',
      },
    });
    expect(
      dynamicValueStatus(
        { kind: 'dynamicAttribute', role: 'node', id: testId('pronoun') },
        context,
      ),
    ).toEqual({
      status: 'unavailable',
      problem:
        'cannot use a dynamic attribute of the node this stage is about, because the wording does not refer to that node',
    });
  });

  it('chooses by a Boolean dynamic attribute, which always has a value and cannot be shown', () => {
    const CLOSE = testId('close');
    const at: DynamicValueSiteContext = {
      ...context,
      dynamicAttributesFor: () => ({
        [CLOSE]: { name: 'Close', type: 'boolean' },
      }),
    };
    const close: ParsedDynamicValuePath = {
      kind: 'dynamicAttribute',
      role: 'dyadSource',
      id: CLOSE,
    };
    expect(dynamicValueStatus(close, at, ['true', 'false'])).toMatchObject({
      status: 'available',
      argument: {
        cases: ['true', 'false'],
        exhaustive: true,
        optional: false,
        unshowable:
          'It is a Boolean dynamic attribute, which has no labels for its values. Give the wording a case for when it is true and a case for when it is not.',
      },
    });
    // Where there may be no node, there may be no value.
    expect(
      dynamicValueStatus(close, {
        ...at,
        absentRoles: new Set<DynamicValueRole>(['dyadSource']),
      }),
    ).toMatchObject({ argument: { optional: true } });
  });

  it('shows no dynamic attribute of a node that can be of several types, but one of the interview', () => {
    const WAVE = testId('wave');
    const at: DynamicValueSiteContext = {
      ...context,
      labelOnlyRoles: new Set<DynamicValueRole>(['dyadSource']),
      interviewDynamicAttributes: { [WAVE]: { name: 'Wave', type: 'number' } },
    };
    expect(
      dynamicValueStatus(
        { kind: 'dynamicAttribute', role: 'dyadSource', id: testId('pronoun') },
        at,
      ),
    ).toEqual({
      status: 'unavailable',
      problem: expect.stringContaining('asks about several node types'),
    });
    expect(
      dynamicValueStatus({ kind: 'interviewDynamicAttribute', id: WAVE }, at)
        .status,
    ).toBe('available');
  });

  it('shows the dynamic attributes of the interview in interface text', () => {
    const WAVE = testId('wave');
    const at = interfaceTextValueContext(undefined, {
      interview: {
        dynamicAttributes: { [WAVE]: { name: 'Wave', type: 'number' } },
      },
    });
    const statusOf = (id: string) =>
      dynamicValueStatus({ kind: 'interviewDynamicAttribute', id }, at).status;
    expect(statusOf(WAVE)).toBe('available');
    expect(statusOf(testId('gone'))).toBe('unknown');
  });

  it('always has a number of nodes, but not always a result of a calculation', () => {
    const optionalOf = (use: FunctionUse) => {
      const status = dynamicValueStatus(
        { kind: 'function', id: FIND_NAME },
        { ...context, functions: { [FIND_NAME]: use } },
      );
      return status.status === 'available'
        ? status.argument.optional
        : undefined;
    };
    expect(
      optionalOf({ function: 'numberOfNodes', nodeType: testTypeId('person') }),
    ).toBe(false);
    expect(
      optionalOf({ function: 'add', values: [{ number: 1 }, { number: 2 }] }),
    ).toBe(true);
  });

  it('shows a function read on a node of the pair, and every contextual attribute of the interview', () => {
    expect(
      dynamicValueStatus({ kind: 'function', id: FIND_NAME }, context),
    ).toMatchObject({
      status: 'available',
      argument: {
        description: 'the "Find attribute" function',
        optional: true,
      },
    });
    for (const key of [
      'protocolName',
      'interviewLanguage',
      'interviewId',
      'today',
    ] as const) {
      expect(
        dynamicValueStatus(
          { kind: 'contextualAttribute', attribute: key },
          context,
        ).status,
      ).toBe('available');
    }
    expect(
      dynamicValueStatus(
        { kind: 'contextualAttribute', attribute: 'interviewId' },
        context,
      ),
    ).toMatchObject({
      argument: { description: 'the interview’s ID', optional: true },
    });
  });

  it('refuses a function whose count reads a node that the wording does not refer to', () => {
    const LETTERS = testId('letters-counting');
    const AGE_ID = testVariableId('age-for-count');
    const counting: DynamicValueSiteContext = {
      roles: new Set<DynamicValueRole>(['ego', 'dyadSource']),
      variablesFor: (role) =>
        role === 'dyadSource' || role === 'dyadTarget'
          ? { [AGE_ID]: { name: 'Age', type: 'number' } }
          : undefined,
      functions: {
        [LETTERS]: {
          function: 'firstLetters',
          from: { value: 'protocolName' },
          count: {
            value: attributeName('dyadTarget', AGE_ID),
          },
        },
      },
    };
    expect(
      dynamicValueStatus({ kind: 'function', id: LETTERS }, counting),
    ).toEqual({
      status: 'unavailable',
      problem:
        'has a function that cannot use the "Age" attribute of the second node of the pair, because the wording does not refer to that node',
    });
    expect(
      dynamicValueStatus(
        { kind: 'function', id: LETTERS },
        {
          ...counting,
          roles: new Set<DynamicValueRole>(['ego', 'dyadSource', 'dyadTarget']),
        },
      ).status,
    ).toBe('available');
  });

  it('gives the type of each kind of value', () => {
    const AGE_ID = testVariableId('typed-age');
    const NUMBER = testId('typed-number');
    const RULES = testId('typed-rules');
    const typed: DynamicValueSiteContext = {
      roles: new Set<DynamicValueRole>(['node']),
      variablesFor: () => ({ [AGE_ID]: { name: 'Age', type: 'scalar' } }),
      functions: {
        [FIND_NAME]: {
          function: 'findAttribute',
          about: 'node',
          search: { text: 'name' },
        },
        [NUMBER]: { function: 'numberOfEdges', about: 'node' },
      },
      dynamicAttributesFor: () => ({
        [testId('pronoun')]: { name: 'Pronoun', type: 'datetime' },
      }),
      interviewDynamicAttributes: {
        [testId('wave')]: { name: 'Wave', type: 'number' },
      },
      conditions: new Map([[RULES, {}]]),
    };
    const typeOf = (parsed: ParsedDynamicValuePath) =>
      dynamicValueTypeOf(parsed, typed);
    expect(
      typeOf({ kind: 'attribute', role: 'node', variableId: AGE_ID }),
    ).toBe('scalar');
    expect(typeOf({ kind: 'label', role: 'node' })).toBe('text');
    expect(
      typeOf({ kind: 'dynamicAttribute', role: 'node', id: testId('pronoun') }),
    ).toBe('datetime');
    expect(
      typeOf({ kind: 'interviewDynamicAttribute', id: testId('wave') }),
    ).toBe('number');
    expect(typeOf({ kind: 'function', id: FIND_NAME })).toBe('text');
    expect(typeOf({ kind: 'function', id: NUMBER })).toBe('number');
    expect(
      typeOf({ kind: 'contextualAttribute', attribute: 'interviewLanguage' }),
    ).toBe('categorical');
    expect(typeOf({ kind: 'contextualAttribute', attribute: 'today' })).toBe(
      'datetime',
    );
    expect(
      typeOf({
        kind: 'contextualAttribute',
        attribute: 'nodeNumber',
        role: 'node',
      }),
    ).toBe('number');
    expect(typeOf({ kind: 'condition', conditionId: RULES })).toBe('boolean');
    // A name that refers to nothing here has no type.
    expect(
      typeOf({ kind: 'attribute', role: 'node', variableId: testId('gone') }),
    ).toBeUndefined();
    expect(typeOf({ kind: 'function', id: testId('gone') })).toBeUndefined();
    expect(
      typeOf({ kind: 'condition', conditionId: testId('gone') }),
    ).toBeUndefined();
  });

  it('counts a node’s number as missing where that node may have nothing on screen', () => {
    const NUMBER = testId('number');
    const COUNT = testId('count');
    const EDGES = testId('edges');
    const OWN_EDGES = testId('own edges');
    const placing: DynamicValueSiteContext = {
      roles: new Set<DynamicValueRole>(['ego', 'node', 'dyadSource']),
      absentRoles: new Set<DynamicValueRole>(['node']),
      variablesFor: () => ({}),
      functions: {
        [NUMBER]: { function: 'numberOfEdges', about: 'node' },
        [COUNT]: { function: 'numberOfNodes', nodeType: testTypeId('person') },
        [EDGES]: { function: 'numberOfEdges', about: 'node' },
        [OWN_EDGES]: { function: 'numberOfEdges', about: 'dyadSource' },
      },
    };
    for (const id of [EDGES]) {
      expect(
        dynamicValueStatus({ kind: 'function', id }, placing),
      ).toMatchObject({
        status: 'available',
        argument: { numeric: true, optional: true },
      });
    }
    // A node that is on screen always has a number of edges.
    expect(
      dynamicValueStatus({ kind: 'function', id: OWN_EDGES }, placing),
    ).toMatchObject({
      status: 'available',
      argument: { numeric: true, optional: false },
    });
    // A count is always there.
    expect(
      dynamicValueStatus({ kind: 'function', id: COUNT }, placing),
    ).toMatchObject({
      status: 'available',
      argument: { numeric: true, optional: false },
    });
  });

  it('refuses conditional text whose function rules read a node that the wording does not refer to', () => {
    const ABOUT_SOURCE = testId('about-source');
    const ABOUT_TARGET = testId('about-target');
    const CHAINED = testId('chained-letters');
    const SOURCE_RULES = testId('source-rules');
    const TARGET_RULES = testId('target-rules');
    const CHAINED_RULES = testId('chained-rules');
    const functionRule = (functionId: string) => ({
      type: 'function',
      id: testId(`rule-${functionId}`),
      options: { function: functionId, operator: 'EXISTS' },
    });
    const conditions = new Map([
      [SOURCE_RULES, { functions: [ABOUT_SOURCE] }],
      [TARGET_RULES, { functions: [ABOUT_TARGET] }],
      [CHAINED_RULES, { functions: [CHAINED] }],
    ]);
    // Read from stored conditions, which need no `about` of their own.
    const stored = labelValueContext({
      codebook: {
        node: {
          [testTypeId('person')]: {
            conditions: {
              [SOURCE_RULES]: { rules: [functionRule(ABOUT_SOURCE)] },
            },
          },
        },
      },
      type: testTypeId('person'),
    }).conditions;
    expect(stored?.get(SOURCE_RULES)).toEqual({ functions: [ABOUT_SOURCE] });
    const at: DynamicValueSiteContext = {
      roles: new Set<DynamicValueRole>(['ego', 'dyadTarget']),
      variablesFor: () => ({}),
      functions: {
        [ABOUT_SOURCE]: {
          function: 'findAttribute',
          about: 'dyadSource',
          search: { text: 'name' },
        },
        [ABOUT_TARGET]: {
          function: 'findAttribute',
          about: 'dyadTarget',
          search: { text: 'name' },
        },
        [CHAINED]: {
          function: 'firstLetters',
          from: {
            value: functionName(ABOUT_SOURCE),
          },
          count: { number: 1 },
        },
      },
      conditions,
    };
    expect(
      dynamicValueStatus({ kind: 'condition', conditionId: SOURCE_RULES }, at),
    ).toEqual({
      status: 'unavailable',
      problem:
        'has conditional text whose rules use a function that is about the first node of the pair, which this wording does not refer to',
    });
    expect(
      dynamicValueStatus({ kind: 'condition', conditionId: CHAINED_RULES }, at)
        .status,
    ).toBe('unavailable');
    expect(
      dynamicValueStatus({ kind: 'condition', conditionId: TARGET_RULES }, at)
        .status,
    ).toBe('available');
  });
});

describe('the conditions that a site reads', () => {
  const CONDITION = testId('condition');
  const conditions = {
    [CONDITION]: { about: 'nowhere', rules: [] },
  };

  // A stage's text and a node type's Label read the same
  // conditions in the same way: an `about` that names no role is left out,
  // and reported where the condition is declared.
  it('leaves out an `about` that is not a role, on a stage and in the codebook', () => {
    const stage = dynamicValueContextFor({
      codebook: {},
      stage: { type: 'NameGenerator', conditions },
      sitePath: [],
      site: 'prompt',
    });
    const definitions = labelValueContext({
      codebook: { node: { [testTypeId('person')]: { conditions } } },
      type: testTypeId('person'),
    });
    expect(stage.conditions?.get(CONDITION)).toEqual({});
    expect(definitions.conditions?.get(CONDITION)).toEqual({});
  });
});

/**
 * Architect lists a node that a stage offers only in another setting,
 * disabled with the reason (design §21.3), and describes the node that a
 * prompt is placing (design §21.1). Both come from the site context, so a
 * stage whose context stopped reporting them would lose the disabled Node
 * group or the description of the Label in the Insert attribute menu.
 */
describe('the nodes that a prompt withholds or places', () => {
  const PROMPT = ['prompts', 0, 'text'];
  const contextAt = (
    protocol: Protocol,
    id: string,
    sitePath: (string | number)[],
    site: 'stageText' | 'prompt' | 'formField',
  ) =>
    dynamicValueContextFor({
      codebook: protocol.codebook,
      stage: stageIn(protocol, id),
      sitePath,
      site,
    });
  const binIn = (id: string, interactionMode: 'drag' | 'select' | undefined) =>
    editing(id, (stage) => {
      stage.behaviours =
        interactionMode === undefined ? undefined : { interactionMode };
    });

  for (const id of ['ordinalBin', 'categoricalBin']) {
    describe(id, () => {
      it('withholds the node from a prompt set to drag and drop, and places none', () => {
        for (const mode of ['drag', undefined] as const) {
          const context = contextAt(binIn(id, mode), id, PROMPT, 'prompt');
          expect([...(context.withheldRoles ?? new Map())]).toEqual([
            ['node', 'placesByDragging'],
          ]);
          expect(context.roles.has('node')).toBe(false);
          expect(context.placedRole).toBeUndefined();
        }
      });

      it('offers a prompt set to tap to place the node being placed, and withholds nothing', () => {
        const context = contextAt(binIn(id, 'select'), id, PROMPT, 'prompt');
        expect(context.withheldRoles?.size).toBe(0);
        expect(context.roles.has('node')).toBe(true);
        expect(context.placedRole).toBe('node');
      });

      it('withholds and places nothing outside the prompts', () => {
        for (const mode of ['drag', 'select'] as const) {
          const context = contextAt(
            binIn(id, mode),
            id,
            ['introductionPanel', 'text'],
            'stageText',
          );
          expect(context.withheldRoles?.size).toBe(0);
          expect(context.placedRole).toBeUndefined();
        }
      });
    });
  }

  it('places the node that a Geospatial prompt asks about, and withholds nothing', () => {
    const protocol = editing('geospatial', () => undefined);
    const context = contextAt(protocol, 'geospatial', PROMPT, 'prompt');
    expect(context.placedRole).toBe('node');
    expect(context.withheldRoles?.size).toBe(0);
  });

  it('withholds and places nothing on a stage that places no node', () => {
    for (const id of ['sociogram', 'dyadCensus', 'oneToMany']) {
      const context = contextAt(
        editing(id, () => undefined),
        id,
        PROMPT,
        'prompt',
      );
      expect(context.withheldRoles?.size).toBe(0);
      expect(context.placedRole).toBeUndefined();
    }
  });

  it('reads the setting alone, at every site', () => {
    const dragging = {
      type: 'OrdinalBin',
      behaviours: { interactionMode: 'drag' },
    };
    const tapping = {
      type: 'CategoricalBin',
      behaviours: { interactionMode: 'select' },
    };
    const sites = ['stageText', 'formField', 'codebookDefinition'] as const;
    expect([...dynamicValueWithheldRolesAt(dragging, 'prompt')]).toEqual([
      ['node', 'placesByDragging'],
    ]);
    expect(dynamicValuePlacedRoleAt(tapping, 'prompt')).toBe('node');
    expect(dynamicValuePlacedRoleAt({ type: 'Geospatial' }, 'prompt')).toBe(
      'node',
    );
    for (const site of sites) {
      expect(dynamicValueWithheldRolesAt(dragging, site).size).toBe(0);
      expect(dynamicValuePlacedRoleAt(tapping, site)).toBeUndefined();
      expect(
        dynamicValuePlacedRoleAt({ type: 'Geospatial' }, site),
      ).toBeUndefined();
    }
  });
});

describe("a Network Composer node entry's form", () => {
  // The composer given a second node entry, for relatives, whose form asks a
  // question showing `name` when it is not missing.
  const withRelativeEntry = (name: string) =>
    editing('composer', (stage) => {
      const nodes: unknown[] = Array.isArray(stage.nodes) ? stage.nodes : [];
      // Groups are drawn only on a stage with one node entry.
      delete stage.convexHullVariable;
      stage.nodes = [
        ...nodes,
        {
          id: 'relativeEntry',
          subject: { entity: 'node', type: 'relative' },
          label: { en: 'Relative' },
          quickAdd: 'displayName',
          form: {
            fields: [
              {
                id: 'relativeField',
                variable: 'birthYear',
                component: 'Number',
                label: { en: guarded(name) },
              },
            ],
          },
        },
      ];
    });

  it("offers its own type's attributes on a stage with two entries", () => {
    expect(
      problemsOf(withRelativeEntry(attribute('node', 'displayName'))),
    ).toEqual([]);
    expect(
      problemsOf(withRelativeEntry(NICKNAME)).map(({ path }) => path),
    ).toEqual([expect.stringMatching(/\.nodes\.1\.form\.fields\.0\.label\./)]);
  });
});
