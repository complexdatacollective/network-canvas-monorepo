/**
 * The two lists an editor asks before it decides how deep to address a change,
 * and what to do with what it assembled.
 *
 * Both are derived from the stage schemas rather than written beside them, so
 * what this file guards is the DERIVATION: that it finds every container the
 * schemas declare as a choice between shapes, that it finds nothing else, that
 * nothing in the schemas can hide such a choice from it — and that it finds
 * every container whose members constrain one another WITHOUT being rivals,
 * which is the case a choice between shapes cannot answer.
 */
import { describe, expect, it } from 'vitest';

import { withFinishStage } from '../../../__tests__/finishStage.ts';
import { parseIssues } from '../../../__tests__/schemaIssues.ts';
import { testId } from '../../../__tests__/testIds.ts';
import { createBaseProtocol, localized } from '../../../utils/test-utils.ts';
import {
  AMBIGUOUS_VARIANT_CONTAINERS,
  CONSTRAINED_CONTAINERS,
  EXCLUSIVE_VARIANT_CONTAINERS,
  isExclusiveVariantContainer,
  schemaRefusesContainer,
  UNREADABLE_STAGE_CONTAINERS,
} from '../exclusive-variant-containers.ts';
import { ProtocolSchemaV9 } from '../schema.ts';

describe('the exclusive-variant containers of a stage document', () => {
  /**
   * Written out rather than counted, because the point of the list is that a
   * stage type gaining a variant changes it — and that change has to be read
   * by somebody, since it changes how an editor's commands are addressed.
   *
   * At an object path, where a command can address a member directly:
   *
   * - `background` is a sociogram's, a narrative's and a network composer's:
   *   an image XOR a number of concentric circles, said once as an
   *   author-facing refinement and once as the union it narrows to.
   * - `skipLogic.destination` is every stage's, discriminated on `type`: a
   *   named stage to jump to, or the end of the interview.
   *
   * And inside a list ROW, where no command reaches but the merge that replays
   * a rewritten row does — leaf by leaf, which is the same granularity one
   * level down:
   *
   * - a filter rule is a choice of subject, discriminated on `type`, wherever
   *   a filter appears: on the stage's skip logic, on a network filter, on
   *   each of a name generator's panels, and on each of a narrative's presets.
   * - a content item — an Information stage's `items` — is text XOR an asset.
   * - a Network Composer form field — `nodes.*.form.fields.*` and
   *   `edges.*.form.fields.*` — is discriminated on `component`: a visual
   *   analog scale's `parameters` carry its localized end labels, and every
   *   other control's are an open record.
   * - a sort rule — `prompts.*.sortOrder.*`, `prompts.*.bucketSortOrder.*`,
   *   `prompts.*.binSortOrder.*` and `sortOptions.sortOrder.*` — sorts by a
   *   property XOR by a function, and in a direction XOR in an order of values.
   *   On a stage showing several node types it is about an attribute of one
   *   type, about a function, or about node type.
   *
   * A categorical bin's prompt is a choice too, but it lives at `prompts.*`,
   * the one path the stage types disagree about (below).
   */
  it('is every choice between object shapes the stage schemas declare', () => {
    expect(EXCLUSIVE_VARIANT_CONTAINERS).toEqual([
      ['background'],
      ['edges', '*', 'form', 'fields', '*'],
      ['filter', 'rules', '*'],
      ['nodes', '*', 'form', 'fields', '*'],
      ['panels', '*', 'filter', 'rules', '*'],
      ['presets', '*', 'filter', 'rules', '*'],
      ['prompts', '*', 'binSortOrder', '*'],
      ['prompts', '*', 'bucketSortOrder', '*'],
      ['prompts', '*', 'sortOrder', '*'],
      ['skipLogic', 'destination'],
      ['skipLogic', 'filter', 'rules', '*'],
      ['sortOptions', 'sortOrder', '*'],
    ]);
  });

  /**
   * The one path the stage types disagree about, and the reason the list above
   * is answerable at all without knowing which stage this is.
   *
   * A categorical bin's PROMPT is itself a choice between two shapes: one that
   * offers an 'other' option carries all three of the fields describing it,
   * and one that does not carries none of them. Every other stage type's
   * prompt is an ordinary row. Calling `prompts.*` a variant for all of them
   * would hand the researcher's whole prompt row to whoever touched it and
   * throw away a collaborator's edit to another property of the same row;
   * calling it ordinary for all of them lets a categorical bin prompt hold
   * half of each shape.
   *
   * Neither is said. The consumers that ask are handed a stage's fields and
   * not its type — a draft carries no `type` — so a question they cannot ask
   * gets no answer, and a categorical bin prompt row is merged property by
   * property like any other. Pinned here so that a stage type creating a new
   * disagreement is a failure rather than a silent one.
   */
  it('says nothing about a path the stage types disagree about', () => {
    expect(AMBIGUOUS_VARIANT_CONTAINERS).toEqual([['prompts', '*']]);
    expect(isExclusiveVariantContainer(['prompts', '*'])).toBe(false);
  });

  /**
   * The blind spot, kept empty.
   *
   * A variant declared with `.transform()` rather than `.pipe()` — the shape
   * `narrowTo` uses in `common/prompts.ts` — hides behind a function the
   * derivation cannot look through. Both of those declare themselves with
   * `asExclusiveVariants`, which is what puts them in the list above. One that
   * did not would be a variant nothing here can see, so it is reported and
   * this fails rather than being silently left out.
   */
  it('leaves nowhere for a variant to hide from it', () => {
    expect(UNREADABLE_STAGE_CONTAINERS).toEqual([]);
  });

  /**
   * The other half: an ordinary container is still addressed leaf by leaf, so
   * two researchers configuring different parts of one capability both keep
   * their work. `skipLogic` holds the variant and is not one itself.
   */
  it.each([
    ['skipLogic'],
    ['form'],
    ['behaviours'],
    ['nodeConfiguration'],
    ['edges'],
  ])('does not claim %s, whose members are not rivals', (key) => {
    expect(isExclusiveVariantContainer([key])).toBe(false);
  });

  /**
   * What "exclusive" means, said by the schema rather than by this list: a
   * value carrying members of two variants at once is a protocol the schema
   * refuses. That is the document a leaf-addressed write produces when the
   * other side has switched the variant, and the reason the whole container
   * travels instead.
   */
  it('refuses a background carrying both variants', () => {
    const base = createBaseProtocol();
    // The protocol these hybrids are made out of, so that a refusal below is
    // the mixture being refused and not the fixture.
    expect(ProtocolSchemaV9.safeParse(withFinishStage(base)).success).toBe(
      true,
    );
    const hybrid = {
      ...base,
      assetManifest: {
        map: { id: 'map', type: 'image', name: 'Map', source: 'map.png' },
      },
      stages: base.stages.map((stage) =>
        stage.type === 'Sociogram'
          ? { ...stage, background: { concentricCircles: 4, image: 'map' } }
          : stage,
      ),
    };

    expect(
      parseIssues(ProtocolSchemaV9.safeParse(withFinishStage(hybrid))),
    ).toEqual([
      {
        path: 'stages.1.background.concentricCircles',
        code: 'custom',
        message: 'A background with an image cannot also have circles.',
      },
    ]);
  });

  it('refuses a skip-logic destination carrying both variants', () => {
    const base = createBaseProtocol();
    expect(ProtocolSchemaV9.safeParse(withFinishStage(base)).success).toBe(
      true,
    );
    const hybrid = {
      ...base,
      stages: base.stages.map((stage, index) =>
        index === 1
          ? {
              ...stage,
              skipLogic: {
                action: 'SKIP',
                filter: {
                  rules: [
                    {
                      id: 'consent-rule',
                      type: 'ego',
                      options: { attribute: 'egoAge', operator: 'EXISTS' },
                    },
                  ],
                },
                destination: { type: 'finish', stageId: 'nameGenerator1' },
              },
            }
          : stage,
      ),
    };

    expect(
      parseIssues(ProtocolSchemaV9.safeParse(withFinishStage(hybrid))),
    ).toEqual([
      {
        path: 'stages.1.skipLogic.destination',
        code: 'unrecognized_keys',
        keys: ['stageId'],
      },
    ]);
  });
});

/**
 * The other list the same walk derives: the containers whose members are not
 * rivals but still constrain one another, so that a merge assembling one out
 * of two people's work can produce a container the schema refuses.
 */
describe('the jointly constrained containers of a stage document', () => {
  /**
   * Written out for the same reason the variant list is: a stage type gaining
   * a rule about two of a container's members TOGETHER changes what happens to
   * a collaborator's edit inside that container, so the change has to be read
   * by somebody.
   *
   * - `prompts.*` is the one this exists for. A sociogram prompt's `edges`
   *   says which edges to draw and which the participant may create, and an
   *   `edges` setting neither has no effect, so the schema refuses it; nor
   *   may a prompt both create edges and highlight nodes. It is
   *   also the path `AMBIGUOUS_VARIANT_CONTAINERS` reports, and this is the
   *   only rule that reaches a categorical bin's prompt.
   * - `behaviours` is the name generators': a node-count window whose
   *   `maxNodes` falls below its `minNodes` can never be satisfied.
   * - `panels.*` is a name generator's panel: a panel that shows the nodes
   *   already in the network has no data file, so it cannot map a data
   *   file's columns.
   * - `filter`, `skipLogic.filter`, `panels.*.filter` and `presets.*.filter`
   *   are `FilterSchema`:
   *   more than one rule has to say how the rules combine.
   *
   * The exclusive-variant containers are deliberately absent: the whole
   * container travels there, so nothing is ever assembled to ask about.
   */
  it('is every container whose members constrain one another', () => {
    expect(CONSTRAINED_CONTAINERS).toEqual([
      ['behaviours'],
      ['filter'],
      ['panels', '*'],
      ['panels', '*', 'filter'],
      ['presets', '*', 'filter'],
      ['prompts', '*'],
      ['skipLogic', 'filter'],
    ]);
  });

  it('says nothing about a path whose members do not constrain each other', () => {
    // `edges` holds the two members the sociogram prompt's rule is ABOUT, and
    // is not itself where the rule lives: it is the prompt row that carries
    // it, which is why the question is asked one level up.
    expect(schemaRefusesContainer(['edges'], {})).toBe(false);
    // A variant container is answered whole by `isExclusiveVariantContainer`,
    // so nothing is assembled at one for this to judge.
    expect(schemaRefusesContainer(['background'], {})).toBe(false);
  });

  /**
   * What the rule is FOR, said by the schema: a prompt row assembled out of
   * two edits each side was entitled to make, which neither of them held.
   */
  it('refuses a sociogram prompt assembled to both highlight and connect nodes', () => {
    const prompt = (fields: Record<string, unknown>) => ({
      id: testId('p1'),
      text: localized('Who do you know?'),
      ...fields,
    });

    const highlight = [
      { id: testId('highlight'), type: 'person', variable: 'close' },
    ];
    // A highlighting prompt given the edge type a collaborator's prompt creates.
    expect(
      schemaRefusesContainer(
        ['prompts', '*'],
        prompt({ highlight, edges: { create: 'knows' } }),
      ),
    ).toBe(true);
    // Each side's own prompt, which is what makes the one above an invention.
    expect(
      schemaRefusesContainer(['prompts', '*'], prompt({ highlight })),
    ).toBe(false);
    expect(
      schemaRefusesContainer(
        ['prompts', '*'],
        prompt({ edges: { create: 'knows' } }),
      ),
    ).toBe(false);
  });

  /**
   * And the half that keeps it from answering for every stage type at once: a
   * prompt row is `prompts.*` whatever stage it belongs to, so a name
   * generator's row must not be judged by the sociogram's schema.
   */
  it('accepts a row any stage type’s schema at that path accepts', () => {
    expect(
      schemaRefusesContainer(['prompts', '*'], {
        id: testId('p1'),
        text: localized('Who do you know?'),
        additionalAttributes: [
          { id: testId('isClose'), variable: 'isClose', value: true },
        ],
      }),
    ).toBe(false);
    // A row NO stage type can read is refused, which is the answer that makes
    // the acceptance above a judgement rather than a shrug.
    expect(
      schemaRefusesContainer(['prompts', '*'], {
        id: testId('p1'),
        text: localized(''),
      }),
    ).toBe(true);
  });
});
