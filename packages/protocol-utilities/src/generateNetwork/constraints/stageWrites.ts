/**
 * What each stage writes onto nodes, and when those nodes enter the network,
 * and which edge variables an edge is given when it is created.
 *
 * Synthetic generation follows interview order: a creating stage fills only
 * what it collects, and later stages may write their own variables onto the
 * nodes they can reach. This model is derived from the handlers rather than
 * schema usage tags, because the handlers are the executable source of truth.
 */

import type { ColumnMapping, Stage } from '@codaco/protocol-validation';

import type { StageOfType } from '../context.ts';
import {
  type AlwaysMissing,
  askedFieldsOf,
  readAskedForm,
} from '../formAnswers.ts';
import {
  getComposerNodeEntries,
  getEdgeSubjectType,
  getSingleStageNodeType,
  getStageNodeTypes,
} from '../subject.ts';
import type { StageWrite } from './presence.ts';

function setOf(values: readonly (string | undefined)[]): Set<string> {
  return new Set(values.filter((value): value is string => Boolean(value)));
}

type CreationPrompt = {
  additionalAttributes?: readonly { variable: string }[];
};

function promptFixedVariables(stage: Stage, prompt?: CreationPrompt): string[] {
  if (
    stage.type !== 'NameGenerator' &&
    stage.type !== 'NameGeneratorQuickAdd' &&
    stage.type !== 'NameGeneratorRoster'
  ) {
    return [];
  }

  const prompts = prompt === undefined ? stage.prompts : [prompt];
  return prompts.flatMap((candidate) =>
    (candidate.additionalAttributes ?? []).map(
      (attribute) => attribute.variable,
    ),
  );
}

/**
 * The attributes that the panels of `stage` that list the rows of a data
 * file store on each person whom a participant adds from them: those that the
 * columns of the panel's data file are mapped to (`columnMapping`). Such a
 * person is added without the stage's form or quick-add field, with the
 * values of the row and of the prompt. Undefined when no panel of the stage
 * lists the rows of a data file.
 */
function dataFilePanelVariables(stage: Stage): Set<string> | undefined {
  if (
    stage.type !== 'NameGenerator' &&
    stage.type !== 'NameGeneratorQuickAdd'
  ) {
    return undefined;
  }
  const panels = (stage.panels ?? []).filter(
    (panel) => panel.dataSource !== 'existing',
  );
  if (panels.length === 0) return undefined;
  return setOf(
    panels.flatMap((panel) =>
      // Read as possibly absent, as a roster's mapping is.
      (panel.columnMapping ?? []).map(({ variable }) => variable),
    ),
  );
}

/**
 * Whether participants can add people already in the network to a prompt of
 * `stage` from a panel (`dataSource: 'existing'`).
 */
function listsNetworkInPanel(
  stage: Stage,
): stage is StageOfType<'NameGenerator' | 'NameGeneratorQuickAdd'> {
  return (
    (stage.type === 'NameGenerator' ||
      stage.type === 'NameGeneratorQuickAdd') &&
    (stage.panels ?? []).some((panel) => panel.dataSource === 'existing')
  );
}

/** Whether participants can add people to `stage` from a data file's panel. */
function addsPeopleFromDataFile(stage: Stage): boolean {
  return dataFilePanelVariables(stage) !== undefined;
}

/**
 * A Network Composer's node entries, of `nodeType` when given: each entry
 * adds the nodes of its own type, with its own quick-add field and form.
 */
function composerEntriesOf(
  stage: StageOfType<'NetworkComposer'>,
  nodeType: string | undefined,
): StageOfType<'NetworkComposer'>['nodes'] {
  return getComposerNodeEntries(stage).filter(
    (entry) => nodeType === undefined || entry.subject.type === nodeType,
  );
}

/**
 * The form that a creating stage asks about each node it creates, read as the
 * interview's language reads it (`readAskedForm`). With `writes`, a field
 * inside a conditional section that every interview shows is read as always
 * shown (`alwaysMissingOn`). A Network Composer asks the form of each node
 * entry of `nodeType` (of every entry, without one).
 */
function creationFormFields(
  stage: Stage,
  writes?: ProtocolWrites,
  nodeType?: string,
) {
  if (stage.type === 'NameGenerator') {
    return askedFieldsOf(
      readAskedForm(stage.form),
      alwaysMissingOn(writes, getSingleStageNodeType(stage)),
    );
  }
  if (stage.type === 'NetworkComposer') {
    const asked = composerEntriesOf(stage, nodeType).map((entry) =>
      askedFieldsOf(
        readAskedForm(entry.form),
        alwaysMissingOn(writes, entry.subject.type),
      ),
    );
    return {
      always: new Set(asked.flatMap(({ always }) => [...always])),
      whenShown: new Set(asked.flatMap(({ whenShown }) => [...whenShown])),
    };
  }
  return undefined;
}

/**
 * The attributes that a roster stores on each person that it adds: those that
 * the columns of its data file are mapped to (`columnMapping`). The interview
 * stores no other column on the node (`applyColumnMapping`), and reads a
 * stage without a mapping as mapping no column.
 */
function rosterMappedVariables(
  stage: StageOfType<'NameGeneratorRoster'>,
): Set<string> {
  // Read as possibly absent: a hand-built stage may leave it out, although
  // the schema requires it.
  const mapping: ColumnMapping | undefined = stage.columnMapping;
  return setOf((mapping ?? []).map(({ variable }) => variable));
}

/**
 * The node variables that a creating stage draws on every node it creates,
 * as both the draw and the feasibility count read them. A field of its form
 * inside a conditional section is answered only when the section shows it, so
 * it is not among them (`answerForm`). Nor is a variable that a rule ties to
 * one of them: the stage does not ask it, so it is absent, and its rules do not
 * apply (`presentConstraints`).
 *
 * For a roster, these are the attributes of its mapping and its prompt's
 * values: the values of a person that the generator makes up when it has no
 * rows. A person added from a row, by a roster or from a panel that lists the
 * rows of a data file, has only the row's values for the mapped attributes
 * and the prompt's values (`createNodesForStage`).
 *
 * A Network Composer's node entries each draw their own, so with `nodeType`
 * only those of the entries of that type are read.
 */
export function nodeVariablesDrawnOnCreation(
  stage: Stage,
  prompt?: CreationPrompt,
  nodeType?: string,
): Set<string> {
  switch (stage.type) {
    case 'NameGenerator':
      return setOf([
        ...(creationFormFields(stage)?.always ?? []),
        ...promptFixedVariables(stage, prompt),
      ]);
    case 'NameGeneratorQuickAdd':
      return setOf([stage.quickAdd, ...promptFixedVariables(stage, prompt)]);
    case 'NameGeneratorRoster':
      return setOf([
        ...rosterMappedVariables(stage),
        ...promptFixedVariables(stage, prompt),
      ]);
    case 'NetworkComposer':
      return setOf([
        stage.convexHullVariable,
        ...composerEntriesOf(stage, nodeType).map((entry) => entry.quickAdd),
        ...(creationFormFields(stage, undefined, nodeType)?.always ?? []),
      ]);
    case 'AlterEdgeForm':
    case 'AlterForm':
    case 'Anonymisation':
    case 'CategoricalBin':
    case 'DyadCensus':
    case 'EgoForm':
    case 'FamilyPedigree':
    case 'FinishSession':
    case 'Geospatial':
    case 'Information':
    case 'LanguageChooser':
    case 'Narrative':
    case 'NarrativePedigree':
    case 'OneToManyDyadCensus':
    case 'OrdinalBin':
    case 'Sociogram':
    case 'TieStrengthCensus':
      return new Set();
    default: {
      const unhandled: never = stage;
      throw new Error('Unhandled stage type', { cause: unhandled });
    }
  }
}

/**
 * Whether a stage declares a collection surface for the nodes it creates.
 *
 * A roster always does: its column mapping names every attribute that it
 * stores, even when it names none. An incomplete hand-built fixture of any
 * other stage, with neither fields nor prompt assignments, gets a
 * conservative whole-type fallback: it may over-count, but cannot let a real
 * draw run out after feasibility under-counted it.
 */
export function declaresNodeCollection(
  stage: Stage,
  prompt?: CreationPrompt,
  nodeType?: string,
): boolean {
  if (stage.type === 'NameGeneratorRoster') return true;
  return (
    nodeVariablesDrawnOnCreation(stage, prompt, nodeType).size > 0 ||
    (creationFormFields(stage, undefined, nodeType)?.whenShown.size ?? 0) > 0
  );
}

const NO_VARIABLES: ReadonlySet<string> = new Set();

/**
 * What a stage writes onto nodes that existed before it ran (`StageWrite`),
 * with the node type it writes on: an Alter Form asks the fields of its form,
 * and a Sociogram, a bin or a map gives the value that the participant
 * places, without a form. A Name Generator with a panel that lists the
 * interview's network gives its prompts' values to the people added to a
 * prompt from the panel. A Sociogram highlight entry names its own type, so
 * a Sociogram that shows several types gives each variable on the nodes of
 * one of them.
 */
function nodeWritesOnExisting(
  stage: Stage,
  writes?: ProtocolWrites,
): { type: string; written: StageWrite }[] {
  // Only a stage that describes nodes writes onto them, so a stage of a type
  // that this module does not know is left to the run to refuse.
  if (getStageNodeTypes(stage) === undefined) return [];
  const onSingleType = (written: StageWrite) => {
    const type = getSingleStageNodeType(stage);
    return type === undefined ? [] : [{ type, written }];
  };
  switch (stage.type) {
    case 'Sociogram':
      return (getStageNodeTypes(stage) ?? []).map((type) => ({
        type,
        written: {
          asked: NO_VARIABLES,
          askedWhenShown: NO_VARIABLES,
          given: setOf(
            stage.prompts.flatMap((prompt) =>
              (prompt.highlight ?? []).flatMap((entry) =>
                entry.type === type ? [entry.variable] : [],
              ),
            ),
          ),
        },
      }));
    case 'CategoricalBin':
      // The bin's value is given, and the field of a prompt's other variable
      // is shown only for a person placed in the bin for other answers.
      return onSingleType({
        asked: NO_VARIABLES,
        askedWhenShown: setOf(
          stage.prompts.map((prompt) =>
            'otherVariable' in prompt ? prompt.otherVariable : undefined,
          ),
        ),
        given: setOf(stage.prompts.map((prompt) => prompt.variable)),
      });
    case 'OrdinalBin':
    case 'Geospatial':
      return onSingleType({
        asked: NO_VARIABLES,
        askedWhenShown: NO_VARIABLES,
        given: setOf(stage.prompts.map((prompt) => prompt.variable)),
      });
    case 'AlterForm': {
      // A field inside a conditional section is answered only where the section
      // shows it, so it is not written onto every node (`answerForm`).
      const asked = askedFieldsOf(
        readAskedForm(stage.form),
        alwaysMissingOn(writes, getSingleStageNodeType(stage)),
      );
      return onSingleType({
        asked: asked.always,
        askedWhenShown: asked.whenShown,
        given: NO_VARIABLES,
      });
    }
    case 'NameGenerator':
    case 'NameGeneratorQuickAdd':
      if (!listsNetworkInPanel(stage)) return [];
      return onSingleType({
        asked: NO_VARIABLES,
        askedWhenShown: NO_VARIABLES,
        given: setOf(promptFixedVariables(stage)),
      });
    case 'AlterEdgeForm':
    case 'Anonymisation':
    case 'DyadCensus':
    case 'EgoForm':
    case 'FamilyPedigree':
    case 'FinishSession':
    case 'Information':
    case 'LanguageChooser':
    case 'NameGeneratorRoster':
    case 'Narrative':
    case 'NarrativePedigree':
    case 'NetworkComposer':
    case 'OneToManyDyadCensus':
    case 'TieStrengthCensus':
      return [];
    default: {
      const unhandled: never = stage;
      throw new Error('Unhandled stage type', { cause: unhandled });
    }
  }
}

/**
 * The last stage that asks each variable on nodes that existed before it ran,
 * in a field that its form always shows, per node type: the stages whose
 * forms check that variable's rules on those nodes (`StageWrite`).
 */
export function lastExistingAskerByType(
  stages: readonly Stage[],
  respectSkipLogicAndFiltering = false,
): Map<string, Map<string, number>> {
  const byType = new Map<string, Map<string, number>>();
  const writes = protocolWrites(stages);

  for (const [stageIndex, stage] of stages.entries()) {
    // With filtering enabled, this stage may ask only a subset of the
    // existing population. Promoting its variables to every earlier creation
    // would turn a one-node question into a whole-type feasibility demand.
    // The creation tally remains authoritative for variables asked when those
    // nodes were made; filtered population writes are settled by the actual
    // filtered set at generation time.
    if (
      respectSkipLogicAndFiltering &&
      'filter' in stage &&
      stage.filter !== undefined
    ) {
      continue;
    }
    for (const { type, written } of nodeWritesOnExisting(stage, writes)) {
      if (written.asked === 'remaining' || written.asked.size === 0) continue;

      const forType = byType.get(type) ?? new Map<string, number>();
      for (const variable of written.asked) {
        forType.set(
          variable,
          Math.max(forType.get(variable) ?? -1, stageIndex),
        );
      }
      byType.set(type, forType);
    }
  }

  return byType;
}

/**
 * The node variables that a creating stage asks on each node it creates,
 * through a field of its form or its quick-add field (`StageWrite`): `always`,
 * those that it asks of every node, and `whenShown`, those that only a field
 * inside a conditional section asks.
 *
 * A person added from a data file's panel is asked nothing, so on a stage
 * with such a panel no field is asked of every person. With `throughForm`,
 * only the people whom a participant adds through the form or the quick-add
 * field are read, and they are asked the fields as on any other stage. The
 * generator asks these of the people that it makes up rather than takes from
 * a row.
 *
 * A Network Composer's node entries each ask their own quick-add field and
 * form, so with `nodeType` only those of the entries of that type are read.
 */
export function nodeVariablesAskedOnCreation(
  stage: Stage,
  writes?: ProtocolWrites,
  throughForm = false,
  nodeType?: string,
): Readonly<{
  always: ReadonlySet<string>;
  whenShown: ReadonlySet<string>;
}> {
  const fields = creationFormFields(stage, writes, nodeType);
  const quickAdd =
    stage.type === 'NameGeneratorQuickAdd'
      ? [stage.quickAdd]
      : stage.type === 'NetworkComposer'
        ? composerEntriesOf(stage, nodeType).map((entry) => entry.quickAdd)
        : [];
  const always = setOf([...quickAdd, ...(fields?.always ?? [])]);
  const whenShown = fields?.whenShown ?? NO_VARIABLES;
  if (!throughForm && addsPeopleFromDataFile(stage)) {
    return {
      always: NO_VARIABLES,
      whenShown: new Set([...always, ...whenShown]),
    };
  }
  return { always, whenShown };
}

/**
 * What a creating stage writes on each node it creates, for each of its
 * prompts (`StageWrite`): it asks the fields of its form and its quick-add
 * field, and gives the values of the prompt and the composer's groups. A
 * roster asks nothing and gives the attributes of its column mapping and the
 * values of its prompt: each person is a row of its data file, or a person
 * that the generator makes up when it has none, with values that no form
 * checks. A hand-built stage that declares no collection writes every
 * variable (`declaresNodeCollection`), as `createNodesForStage` does, and is
 * read as asking every variable that the prompt does not give. A Network
 * Composer writes on the nodes of each of its node entries' types what that
 * entry asks and gives.
 */
function nodeWritesOnCreation(
  stage: Stage,
  writes?: ProtocolWrites,
  throughForm = false,
): { type: string; written: StageWrite }[] {
  const writtenFor = (
    prompt?: CreationPrompt,
    nodeType?: string,
  ): StageWrite => {
    const given = setOf(promptFixedVariables(stage, prompt));
    if (!declaresNodeCollection(stage, prompt, nodeType)) {
      return { asked: 'remaining', askedWhenShown: NO_VARIABLES, given };
    }
    const asked = nodeVariablesAskedOnCreation(
      stage,
      writes,
      throughForm,
      nodeType,
    );
    for (const id of nodeVariablesDrawnOnCreation(stage, prompt, nodeType)) {
      if (!asked.always.has(id)) given.add(id);
    }
    return { asked: asked.always, askedWhenShown: asked.whenShown, given };
  };

  if (
    stage.type === 'NameGenerator' ||
    stage.type === 'NameGeneratorQuickAdd' ||
    stage.type === 'NameGeneratorRoster'
  ) {
    const type = getSingleStageNodeType(stage);
    if (type === undefined) return [];
    return stage.prompts.map((prompt) => ({
      type,
      written: writtenFor(prompt),
    }));
  }
  if (stage.type === 'NetworkComposer') {
    return (getStageNodeTypes(stage) ?? []).map((type) => ({
      type,
      written: writtenFor(undefined, type),
    }));
  }
  return [];
}

/**
 * The variables that some stage of a protocol asks or gives, on the
 * participant and on the nodes of each type; `all` for a node type that a
 * stage that declares no collection creates, since it may write every
 * variable (`declaresNodeCollection`). Undefined for a protocol with a Family
 * Pedigree, whose writes the generator does not read.
 */
type ProtocolWrites =
  | Readonly<{
      ego: ReadonlySet<string>;
      node: ReadonlyMap<string, ReadonlySet<string> | 'all'>;
    }>
  | undefined;

export function protocolWrites(stages: readonly Stage[]): ProtocolWrites {
  if (stages.some((stage) => stage.type === 'FamilyPedigree')) {
    return undefined;
  }
  const ego = new Set<string>();
  const node = new Map<string, Set<string> | 'all'>();
  const addOnNodes = (type: string, written: StageWrite) => {
    const known = node.get(type) ?? new Set<string>();
    if (known === 'all') return;
    if (written.asked === 'remaining') {
      node.set(type, 'all');
      return;
    }
    for (const id of [
      ...written.asked,
      ...written.askedWhenShown,
      ...written.given,
    ]) {
      known.add(id);
    }
    node.set(type, known);
  };
  for (const stage of stages) {
    for (const { type, written } of nodeWritesOnCreation(stage)) {
      addOnNodes(type, written);
      // A person added from a data file's panel has the values of its row
      // for the attributes that the panel's columns are mapped to.
      const fromPanels = dataFilePanelVariables(stage);
      if (fromPanels !== undefined) {
        addOnNodes(type, {
          asked: NO_VARIABLES,
          askedWhenShown: NO_VARIABLES,
          given: fromPanels,
        });
      }
    }
    for (const { ref, written } of writesOnExisting(stage)) {
      if (ref.entity === 'node') addOnNodes(ref.type, written);
      if (ref.entity === 'ego' && written.asked !== 'remaining') {
        for (const id of [...written.asked, ...written.askedWhenShown]) {
          ego.add(id);
        }
      }
    }
  }
  return { ego, node };
}

/**
 * The values that are missing in every interview on a form that describes a
 * node of `nodeType`, or no node: the participant's values and the node's
 * values that no stage asks or gives (`protocolWrites`). Without `writes`,
 * no value is read as always missing. Values of edges are not read so.
 */
function alwaysMissingOn(
  writes: ProtocolWrites,
  nodeType: string | undefined,
): AlwaysMissing {
  if (writes === undefined) return () => false;
  const onNodes =
    nodeType === undefined
      ? undefined
      : (writes.node.get(nodeType) ?? NO_VARIABLES);
  return (role, variableId) => {
    if (role === 'ego') return !writes.ego.has(variableId);
    if (role !== 'node' || onNodes === undefined || onNodes === 'all') {
      return false;
    }
    return !onNodes.has(variableId);
  };
}

/** A key for an entity scope: the ego, or a node or edge type. */
function scopeKeyOf(ref: WriteScope): string {
  return ref.entity === 'ego' ? 'ego' : `${ref.entity}:${ref.type}`;
}

type WriteScope =
  | Readonly<{ entity: 'ego' }>
  | Readonly<{ entity: 'node' | 'edge'; type: string }>;

/**
 * What a stage writes onto entities that existed before it ran, for each
 * scope (`StageWrite`): the fields that its form asks, inside a conditional
 * section or not, and the values that it gives without a form.
 */
function writesOnExisting(
  stage: Stage,
  protocol?: ProtocolWrites,
): { ref: WriteScope; written: StageWrite }[] {
  const writes: { ref: WriteScope; written: StageWrite }[] =
    nodeWritesOnExisting(stage, protocol).map(({ type, written }) => ({
      ref: { entity: 'node', type },
      written,
    }));
  // An Ego Form or an Alter Edge Form describes no node, so only the
  // participant's values can be always missing on it.
  const egoAlwaysMissing = alwaysMissingOn(protocol, undefined);

  if (stage.type === 'EgoForm') {
    const asked = askedFieldsOf(readAskedForm(stage.form), egoAlwaysMissing);
    writes.push({
      ref: { entity: 'ego' },
      written: {
        asked: asked.always,
        askedWhenShown: asked.whenShown,
        given: NO_VARIABLES,
      },
    });
  } else if (stage.type === 'AlterEdgeForm') {
    const type = getEdgeSubjectType(stage);
    const asked = askedFieldsOf(readAskedForm(stage.form), egoAlwaysMissing);
    if (type !== undefined) {
      writes.push({
        ref: { entity: 'edge', type },
        written: {
          asked: asked.always,
          askedWhenShown: asked.whenShown,
          given: NO_VARIABLES,
        },
      });
    }
  } else if (stage.type === 'TieStrengthCensus') {
    // An answer on a pair that already has an edge is written onto that edge.
    // The participant picks it from the prompt's options, without a form.
    for (const prompt of stage.prompts) {
      if (prompt.createEdge && prompt.edgeVariable) {
        writes.push({
          ref: { entity: 'edge', type: prompt.createEdge },
          written: {
            asked: NO_VARIABLES,
            askedWhenShown: NO_VARIABLES,
            given: new Set([prompt.edgeVariable]),
          },
        });
      }
    }
  }
  return writes;
}

/**
 * For each node type, what the stages write on each set of nodes that one
 * stage creates (one for each prompt), in interview order: what the creating
 * stage writes on them, then what each later stage writes on them. Read by
 * `checkedConstraints`, which keeps the rules that the interview checks.
 *
 * Each lineage names the stage that creates its nodes and, for a prompted
 * stage, the prompt, so a prompt's `additionalAttributes` can be read with
 * the rules that are checked on the nodes it creates.
 *
 * With `throughForm`, a stage with a data file's panel is read as asking its
 * form of the nodes that it creates, as it asks the people whom a participant
 * adds through the form (`nodeVariablesAskedOnCreation`).
 */
export type NodeLineage = Readonly<{
  stageIndex: number;
  promptIndex: number | undefined;
  steps: readonly StageWrite[];
}>;

export function nodeWriteLineages(
  stages: readonly Stage[],
  throughForm = false,
): Map<string, NodeLineage[]> {
  const lineages = new Map<string, NodeLineage[]>();
  const open: { type: string; steps: StageWrite[] }[] = [];
  const protocol = protocolWrites(stages);

  for (const [stageIndex, stage] of stages.entries()) {
    for (const { ref, written } of writesOnExisting(stage, protocol)) {
      if (ref.entity !== 'node') continue;
      for (const { type, steps } of open) {
        if (type === ref.type) steps.push(written);
      }
    }
    const created = nodeWritesOnCreation(stage, protocol, throughForm);
    for (const [index, { type, written }] of created.entries()) {
      const steps: StageWrite[] = [written];
      // A person added on one prompt can be added from a panel that lists the
      // interview's network to each later prompt, which gives them its values.
      const laterPrompts = laterPromptsGiving(stage, index);
      if (laterPrompts !== undefined) steps.push(laterPrompts);
      open.push({ type, steps });
      lineages.set(type, [
        ...(lineages.get(type) ?? []),
        {
          stageIndex,
          promptIndex: stage.type === 'NetworkComposer' ? undefined : index,
          steps,
        },
      ]);
    }
  }
  return lineages;
}

/**
 * What the prompts after the prompt at `promptIndex` give to the people whom
 * that prompt adds, on a Name Generator with a panel that lists the
 * interview's network: the prompts' values, given to a person added to a
 * prompt from the panel. Undefined when they give nothing.
 */
function laterPromptsGiving(
  stage: Stage,
  promptIndex: number,
): StageWrite | undefined {
  if (!listsNetworkInPanel(stage)) return undefined;
  const given = setOf(
    stage.prompts
      .slice(promptIndex + 1)
      .flatMap((prompt) => promptFixedVariables(stage, prompt)),
  );
  if (given.size === 0) return undefined;
  return { asked: NO_VARIABLES, askedWhenShown: NO_VARIABLES, given };
}

/** What the Ego Forms write on the ego, in interview order. */
export function egoWrites(stages: readonly Stage[]): StageWrite[] {
  const protocol = protocolWrites(stages);
  return stages.flatMap((stage) =>
    writesOnExisting(stage, protocol)
      .filter(({ ref }) => ref.entity === 'ego')
      .map(({ written }) => written),
  );
}

/**
 * What a stage writes on the edges that it creates, for each edge type and
 * each prompt or edge form that creates them (`StageWrite`): a Network
 * Composer's edge form asks its fields, a Tie Strength Census prompt gives
 * its answer, and a Dyad Census, a One-to-many Dyad Census or a Sociogram
 * gives nothing.
 */
function edgeWritesOnCreation(
  stage: Stage,
): { type: string; written: StageWrite }[] {
  const nothing: StageWrite = {
    asked: NO_VARIABLES,
    askedWhenShown: NO_VARIABLES,
    given: NO_VARIABLES,
  };
  if (stage.type === 'NetworkComposer') {
    return (stage.edges ?? []).map((edge) => {
      const asked = askedFieldsOf(readAskedForm(edge.form));
      return {
        type: edge.subject.type,
        written: {
          asked: asked.always,
          askedWhenShown: asked.whenShown,
          given: NO_VARIABLES,
        },
      };
    });
  }
  if (stage.type === 'TieStrengthCensus') {
    return stage.prompts.flatMap((prompt) =>
      prompt.createEdge
        ? [
            {
              type: prompt.createEdge,
              written: { ...nothing, given: setOf([prompt.edgeVariable]) },
            },
          ]
        : [],
    );
  }
  if (stage.type === 'DyadCensus' || stage.type === 'OneToManyDyadCensus') {
    return stage.prompts.flatMap((prompt) =>
      prompt.createEdge ? [{ type: prompt.createEdge, written: nothing }] : [],
    );
  }
  if (stage.type === 'Sociogram') {
    return stage.prompts.flatMap((prompt) =>
      prompt.edges?.create
        ? [{ type: prompt.edges.create, written: nothing }]
        : [],
    );
  }
  // No other stage creates an edge.
  return [];
}

/**
 * The variables that a Network Composer draws on each edge that it creates,
 * for each of its edge definitions in order: those that the definition's edge
 * form always shows (`edgeWritesOnCreation`). An edge that any other stage
 * creates is drawn nothing: a census or a Sociogram asks no form about it,
 * and a Tie Strength Census gives its answer once the edge exists. An edge
 * has a value only for a variable that some stage writes on it.
 */
export function edgeVariablesDrawnOnCreation(
  stage: StageOfType<'NetworkComposer'>,
): ReadonlySet<string>[] {
  return edgeWritesOnCreation(stage).map(({ written }) =>
    written.asked === 'remaining' ? NO_VARIABLES : written.asked,
  );
}

/**
 * For each edge type, what the stages write on each set of edges that one
 * prompt or edge form creates, in interview order: what the creating stage
 * writes on them, then what each later stage writes on them (an Alter Edge
 * Form's fields, a Tie Strength Census answer on an edge that already
 * exists). Read by `checkedConstraints`, as `nodeWriteLineages` is for nodes.
 */
export function edgeWriteLineages(
  stages: readonly Stage[],
): Map<string, { stageIndex: number; steps: StageWrite[] }[]> {
  const lineages = new Map<
    string,
    { stageIndex: number; steps: StageWrite[] }[]
  >();
  const protocol = protocolWrites(stages);
  for (const [stageIndex, stage] of stages.entries()) {
    for (const { ref, written } of writesOnExisting(stage, protocol)) {
      if (ref.entity !== 'edge') continue;
      for (const { steps } of lineages.get(ref.type) ?? []) steps.push(written);
    }
    for (const { type, written } of edgeWritesOnCreation(stage)) {
      lineages.set(type, [
        ...(lineages.get(type) ?? []),
        { stageIndex, steps: [written] },
      ]);
    }
  }
  return lineages;
}

/**
 * The stages that ask a variable on edges, for each edge type: each Alter
 * Edge Form, with the variables that its form always shows, which it asks on
 * every edge that exists by then, and each Network Composer, with the
 * variables that its edge forms always show, which it asks on each edge that
 * it creates. With `respectSkipLogicAndFiltering`, an Alter Edge Form with a
 * filter is left out, as `lastExistingAskerByType` leaves out an Alter Form.
 */
export type EdgeAsker = Readonly<{
  stageIndex: number;
  onExisting: boolean;
  variables: ReadonlySet<string>;
}>;

export function edgeAskersByType(
  stages: readonly Stage[],
  respectSkipLogicAndFiltering = false,
): Map<string, EdgeAsker[]> {
  const byType = new Map<string, EdgeAsker[]>();
  const protocol = protocolWrites(stages);
  const add = (type: string, asker: EdgeAsker) => {
    if (asker.variables.size === 0) return;
    byType.set(type, [...(byType.get(type) ?? []), asker]);
  };
  for (const [stageIndex, stage] of stages.entries()) {
    if (stage.type === 'NetworkComposer') {
      for (const { type, written } of edgeWritesOnCreation(stage)) {
        if (written.asked === 'remaining') continue;
        add(type, { stageIndex, onExisting: false, variables: written.asked });
      }
      continue;
    }
    if (
      respectSkipLogicAndFiltering &&
      'filter' in stage &&
      stage.filter !== undefined
    ) {
      continue;
    }
    for (const { ref, written } of writesOnExisting(stage, protocol)) {
      if (ref.entity !== 'edge' || written.asked === 'remaining') continue;
      add(ref.type, { stageIndex, onExisting: true, variables: written.asked });
    }
  }
  return byType;
}

/**
 * The variables that each of the stages after each one may ask on an entity
 * of a scope that exists by then, in interview order, read for the stage at
 * `index` of `stages`: one set for each form that asks on the scope, with its
 * fields inside a conditional section. A value that a later stage gives without
 * a form is not among them: no rule is checked when it is written. Only the
 * stages of `reachable` are read: one that no route reaches writes nothing.
 */
export function writtenAfter(
  stages: readonly Stage[],
  reachable: ReadonlySet<Stage>,
): (ref: WriteScope, index: number) => readonly ReadonlySet<string>[] {
  const after: Map<string, ReadonlySet<string>[]>[] = [];
  let following = new Map<string, ReadonlySet<string>[]>();
  for (let index = stages.length - 1; index >= 0; index--) {
    after[index] = following;
    const stage = stages[index];
    if (stage === undefined || !reachable.has(stage)) continue;
    const asks = writesOnExisting(stage).flatMap(({ ref, written }) => {
      if (written.asked === 'remaining') return [];
      const asked = new Set([...written.asked, ...written.askedWhenShown]);
      return asked.size === 0 ? [] : [{ ref, asked }];
    });
    if (asks.length === 0) continue;
    following = new Map(following);
    for (const { ref, asked } of asks.toReversed()) {
      const key = scopeKeyOf(ref);
      following.set(key, [asked, ...(following.get(key) ?? [])]);
    }
  }

  const none: readonly ReadonlySet<string>[] = [];
  return (ref, index) => after[index]?.get(scopeKeyOf(ref)) ?? none;
}

/**
 * The values of `values` that no later form asks, read from what `writtenAfter`
 * gives for the stage that writes them. A form that shows a variable's field
 * gives the stored value as the field's initial value, and the participant can
 * change it before the form is submitted, so only the values that no later form
 * asks stay as they were given. A roster row is judged by these values.
 */
export function valuesNoLaterFormAsks<Value>(
  values: Readonly<Record<string, Value>>,
  later: readonly ReadonlySet<string>[],
): Record<string, Value> {
  return Object.fromEntries(
    Object.entries(values).filter(
      ([id]) => !later.some((asked) => asked.has(id)),
    ),
  );
}

/** Variable ids per entity type, for the types that have any. */
type VariablesByType = Map<string, ReadonlySet<string>>;

/**
 * The variables of each node and edge type that no form of the protocol
 * asks, not even inside a conditional section (`StageWrite`): those that only a
 * prompt, a roster, a bin, a map, a highlight or a Tie Strength Census
 * gives, and those that no stage writes. The interview never checks their
 * rules, so the values that a stage gives them are given without their
 * rules, and feasibility does not analyse them. A variable that no stage
 * writes has no value. A rule of a variable that a form asks still compares
 * with their values.
 *
 * No node variable is named for a protocol with a Family Pedigree, whose
 * writes the generator does not read.
 */
export function variablesNoFormAsks(
  codebook: Readonly<{
    node?: Readonly<Record<string, Readonly<{ variables?: object }>>>;
    edge?: Readonly<Record<string, Readonly<{ variables?: object }>>>;
  }>,
  stages: readonly Stage[],
): Readonly<{ node: VariablesByType; edge: VariablesByType }> {
  const unasked = (
    definitions:
      | Readonly<Record<string, Readonly<{ variables?: object }>>>
      | undefined,
    lineagesOf: (type: string) => readonly (readonly StageWrite[])[],
  ): VariablesByType => {
    const byType: VariablesByType = new Map();
    for (const [type, definition] of Object.entries(definitions ?? {})) {
      const asked = new Set<string>();
      let askedAll = false;
      for (const step of lineagesOf(type).flat()) {
        if (step.asked === 'remaining') askedAll = true;
        else for (const id of step.asked) asked.add(id);
        for (const id of step.askedWhenShown) asked.add(id);
      }
      if (askedAll) continue;
      const none = Object.keys(definition.variables ?? {}).filter(
        (id) => !asked.has(id),
      );
      if (none.length > 0) byType.set(type, new Set(none));
    }
    return byType;
  };

  const nodeLineages = nodeWriteLineages(stages);
  const edgeLineages = edgeWriteLineages(stages);
  return {
    node: stages.some((stage) => stage.type === 'FamilyPedigree')
      ? new Map()
      : unasked(codebook.node, (type) =>
          (nodeLineages.get(type) ?? []).map(({ steps }) => steps),
        ),
    edge: unasked(codebook.edge, (type) =>
      (edgeLineages.get(type) ?? []).map(({ steps }) => steps),
    ),
  };
}
