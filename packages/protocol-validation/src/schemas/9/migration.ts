import {
  asOneLine,
  CodebookNameSchema,
  holdsLineBreak,
  normalizeCodebookName,
  stripXmlIllegalCharacters,
} from '@codaco/shared-consts';

import { isBlankText } from '../../localization/blankText.ts';
import { labelComparisonKey } from '../../localization/duplicateLabels.ts';
import { DYNAMIC_VALUE_MARKER } from '../../localization/dynamicValueMessages.ts';
import type { LocalizationDeclaration } from '../../localization/localeTag.ts';
import {
  escapeMarkdownText,
  headingMarkdown,
} from '../../localization/markdownText.ts';
import { escapeMessageText } from '../../localization/messageSyntax.ts';
import {
  createMigration,
  type ProtocolDocument,
} from '../../migration/index.ts';
import { recordOriginalPositions } from '../../migration/originalPositions.ts';
import {
  collectLocalizedStringSites,
  type LocalizedStringSite,
} from '../../utils/collectLocalizedStrings.ts';
import { codebookOwnersIn } from '../../utils/textOwners.ts';
import {
  type DataFileColumns,
  mapDataFileColumns,
  SCHEMA_8_EXISTING_ORDER,
  type Schema8Names,
} from './data-file-column-migration.ts';
import {
  defaultNodeLabel,
  englishNodeLabelWording,
} from './default-node-label.ts';
import {
  migrateFamilyPedigreeStages,
  migrateNarrativePedigreeStages,
} from './family-pedigree-migration.ts';
import { isPresenceOperator } from './filters/filter.ts';
import { createDefaultFinishSessionStage } from './finish-session-defaults.ts';
import { convertFormsToDocuments } from './form-document-migration.ts';
import { createFunctionId, type FunctionUse } from './functions.ts';
import { combineInformationContent } from './information-content-migration.ts';
import {
  moveLayoutVariablesToLayouts,
  removeEgoAndEdgeLayoutVariables,
  splitSociogramsByLayout,
} from './layout-migration.ts';
import {
  legacyMarkdownAsStandard,
  type TextsWrittenAsStandard,
  textsWrittenAsStandard,
} from './legacy-markdown.ts';
import { assignCodebookIds } from './migration-codebook-ids.ts';
import {
  assignOptionIds,
  assignProtocolObjectIds,
} from './migration-object-ids.ts';
import { refuseMissingResources } from './missing-resource-migration.ts';
import { createProtocolObjectId } from './protocol-object-id.ts';
import { withoutUnshownWording } from './protocol-wording.ts';
import { removeRules } from './rule-removal.ts';
import { ProtocolSchemaV9 } from './schema.ts';
import { findValidationContradictions } from './variables/validation-contradictions.ts';
import { optionValueKey } from './variables/variable.ts';

// Schema 8 never recorded the language its copy was written in, and a schema 9
// protocol always has a real one, so migrated copy is recorded as English. The
// researcher can change it to the language it is really written in.
const DEFAULT_LOCALE = 'en';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Schema 9 refuses, in the protocol's name and in the names of its node types,
 * edge types and attributes, every character that XML 1.0 cannot store: these
 * names are written into each exported GraphML file. Schema 8 accepted them,
 * so each is removed here. Nothing else in a name changes, and nothing takes
 * the place of a removed character.
 *
 * A name made only of such characters is left empty, and a name that now
 * repeats another is left to repeat it: validation then refuses the protocol
 * at that name, as it refuses a blank or repeated name that the protocol
 * already had. The migration does not name anything itself (see
 * `findRefusedContent`).
 *
 * Returns the name that each attribute had before, where it changed: a data
 * file's headings name attributes as schema 8 named them
 * (`mapDataFileColumns`).
 */
const removeXmlIllegalCharactersFromNames = (
  protocol: Record<string, unknown>,
): Schema8Names => {
  const schema8Names = new Map<object, string>();
  const strip = (owner: unknown) => {
    if (isRecord(owner) && typeof owner.name === 'string') {
      const stripped = stripXmlIllegalCharacters(owner.name);
      if (stripped !== owner.name) schema8Names.set(owner, owner.name);
      owner.name = stripped;
    }
  };
  const stripVariables = (entity: unknown) => {
    if (!isRecord(entity) || !isRecord(entity.variables)) return;
    Object.values(entity.variables).forEach(strip);
  };

  strip(protocol);
  const { codebook } = protocol;
  if (!isRecord(codebook)) return schema8Names;
  for (const kind of ['node', 'edge'] as const) {
    const types = codebook[kind];
    if (!isRecord(types)) continue;
    for (const type of Object.values(types)) {
      strip(type);
      stripVariables(type);
    }
  }
  stripVariables(codebook.ego);
  return schema8Names;
};

// Under schema 8 the runtime encrypted an attribute marked `encrypted` only
// while `experiments.encryptedVariables` was on; otherwise it stored the
// plaintext. Schema 9 always encrypts, so a protocol migrated with the
// experiment off loses the mark, and an interview already under way goes on
// storing its answers as plaintext, as it did before.
const removeEncryptedMarks = (codebook: unknown) => {
  if (!isRecord(codebook) || !isRecord(codebook.node)) return;
  for (const type of Object.values(codebook.node)) {
    if (!isRecord(type) || !isRecord(type.variables)) continue;
    for (const variable of Object.values(type.variables)) {
      if (isRecord(variable)) Reflect.deleteProperty(variable, 'encrypted');
    }
  }
};

// Whether schema 8 encrypted the attributes marked `encrypted`. The schema 8
// alpha named the flag `encryptNames`, and its runtime encrypted those
// attributes while it was on, so a protocol from then is read by that name
// when it does not set `encryptedVariables` itself, as Fresco reads the
// experiments it stored.
const encryptionWasOn = (experiments: unknown) => {
  if (!isRecord(experiments)) return false;
  return typeof experiments.encryptedVariables === 'boolean'
    ? experiments.encryptedVariables
    : experiments.encryptNames === true;
};

// Schema 9 keeps `experiments` for features released within it, but
// encrypted attributes, under either name, are no longer one of them.
const withoutEncryptedVariables = (experiments: unknown) => {
  if (!isRecord(experiments)) return experiments;
  const {
    encryptedVariables: _released,
    encryptNames: _releasedAlpha,
    ...remaining
  } = experiments;
  return remaining;
};

// Schema 9 refuses an Anonymisation stage whose minimum passphrase length is
// above its maximum: no passphrase meets both, so a participant could never
// choose one. Both lengths go, as the 7 to 8 migration does with an inverted
// codebook pair, and the interview's default minimum applies instead.
const removeContradictoryPassphraseRules = (protocol: unknown) => {
  if (!isRecord(protocol) || !Array.isArray(protocol.stages)) return;
  for (const stage of protocol.stages) {
    if (!isRecord(stage) || stage.type !== 'Anonymisation') continue;
    const { validation } = stage;
    if (!isRecord(validation)) continue;
    const { minLength, maxLength } = validation;
    if (
      typeof minLength === 'number' &&
      typeof maxLength === 'number' &&
      minLength > maxLength
    ) {
      Reflect.deleteProperty(stage, 'validation');
    }
  }
};

/**
 * Schema 9 keeps an Anonymisation stage's explanation as one text, where
 * schema 8 had a title the interview showed as a heading above it. The title
 * becomes the text's first line, written as a heading and escaped to show as
 * written. A part that showed nothing is left out; when neither shows
 * anything, the explanation is left for validation to report. The text,
 * markdown of several lines, was read the legacy way, and is written as
 * standard markdown here, before the heading joins it (see
 * `legacyMarkdownAsStandard`).
 */
const moveAnonymisationTitlesIntoText = (
  protocol: unknown,
  written: TextsWrittenAsStandard,
) => {
  if (!isRecord(protocol) || !Array.isArray(protocol.stages)) return;
  for (const stage of protocol.stages) {
    if (!isRecord(stage) || stage.type !== 'Anonymisation') continue;
    const { explanationText } = stage;
    if (!isRecord(explanationText)) continue;
    const { title, body } = explanationText;
    const heading =
      typeof title === 'string' && !isBlankText(title)
        ? headingMarkdown(title)
        : undefined;
    const text =
      typeof body === 'string' && !isBlankText(body)
        ? legacyMarkdownAsStandard(body, { lines: 'multiple' })
        : undefined;
    const parts = [heading, text].filter((part) => part !== undefined);
    if (parts.length > 0) {
      stage.explanationText = parts.join('\n\n');
      written.add(stage, 'explanationText');
    } else if (typeof body === 'string') stage.explanationText = body;
  }
};

/** Every attribute record in a codebook: each node type's, each edge type's and the ego's. */
const variableRecordsOf = (codebook: unknown): Record<string, unknown>[] => {
  if (!isRecord(codebook)) return [];
  const records: Record<string, unknown>[] = [];
  for (const entity of ['node', 'edge'] as const) {
    const types = codebook[entity];
    if (!isRecord(types)) continue;
    for (const type of Object.values(types)) {
      if (isRecord(type) && isRecord(type.variables)) {
        records.push(type.variables);
      }
    }
  }
  if (isRecord(codebook.ego) && isRecord(codebook.ego.variables)) {
    records.push(codebook.ego.variables);
  }
  return records;
};

/**
 * Removes the validation rules that contradict each other once an attribute
 * has lost options, as the 7 to 8 migration does for every attribute. Only a
 * contradiction involving an attribute this step changed is repaired: any
 * other was already in the document, and validation reports it.
 *
 * Needed because the analyser counts `1` and `"1"` as two values where schema
 * 9 counts one, so a `minSelected` the 7 to 8 migration kept can exceed the
 * options left. Each pass removes at least one rule, so the passes are
 * bounded by the number of rules.
 */
const removeContradictionsOf = (
  variables: Record<string, unknown>,
  changed: ReadonlySet<string>,
) => {
  const ruleCount = Object.values(variables).reduce<number>(
    (count, variable) =>
      isRecord(variable) && isRecord(variable.validation)
        ? count + Object.keys(variable.validation).length
        : count,
    0,
  );
  for (let pass = 0; pass <= ruleCount; pass += 1) {
    const contradiction = findValidationContradictions(variables).find(
      ({ variableIds }) => variableIds.some((id) => changed.has(id)),
    );
    if (!contradiction) return;
    for (const { variableId, rule } of contradiction.strips) {
      const variable = variables[variableId];
      if (isRecord(variable) && isRecord(variable.validation)) {
        Reflect.deleteProperty(variable.validation, rule);
      }
    }
  }
};

/**
 * Schema 9 refuses two options of one ordinal or categorical attribute with
 * the same value: they store the same answer, so a participant's choice
 * between them cannot be recovered, and their export columns collide. Each
 * later option whose value repeats an earlier one goes, compared as schema 9
 * compares them (`optionValueKey`), so `1` and `"1"` collide. Where the two
 * are exactly equal, filters and skip logic that name the value still refer
 * to the option kept; where they differ in type, `remapMergedOptionValues`
 * rewrites them to it.
 */
const removeDuplicateOptionValues = (codebook: unknown) => {
  for (const variables of variableRecordsOf(codebook)) {
    const changed = new Set<string>();
    for (const [id, variable] of Object.entries(variables)) {
      if (!isRecord(variable) || !Array.isArray(variable.options)) continue;
      if (variable.type !== 'categorical' && variable.type !== 'ordinal') {
        continue;
      }
      const rewrites = optionValueRewrites(variable.options);
      for (const option of variable.options) {
        if (!isRecord(option)) continue;
        const { value } = option;
        if (typeof value !== 'string' && typeof value !== 'number') continue;
        const rewritten = rewrites.get(value);
        if (rewritten !== undefined) option.value = rewritten;
      }
      const seen = new Set<string>();
      const options = variable.options.filter((option: unknown) => {
        const value = isRecord(option) ? option.value : undefined;
        // Any other value is already invalid, and is left for validation.
        if (typeof value !== 'string' && typeof value !== 'number') return true;
        const key = optionValueKey(value);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      if (options.length === variable.options.length) continue;
      variable.options = options;
      changed.add(id);
    }
    if (changed.size > 0) removeContradictionsOf(variables, changed);
  }
};

type OptionValue = string | number;

// Unicode category Cc, and the two noncharacters XML 1.0 cannot carry: what
// `CodebookNameSchema` refuses inside a name.
const UNNAMEABLE_CHARACTERS = /[\p{Cc}\uFFFE\uFFFF]/gu;

/**
 * A schema 8 option value as a schema 9 name. Schema 8 accepted any text, and
 * Architect saved values as typed, so a value can carry the spaces around it,
 * a decomposed spelling, or a pasted tab or line break. Each is repaired the
 * way Architect now writes a name as it is typed: control characters become
 * spaces, then the text is made NFC and trimmed. Undefined when nothing is
 * left to name the option by.
 */
const optionValueAsName = (value: string): string | undefined => {
  const name = normalizeCodebookName(
    value.toWellFormed().replace(UNNAMEABLE_CHARACTERS, ' '),
  );
  return CodebookNameSchema.safeParse(name).success ? name : undefined;
};

/**
 * Each schema 8 option value schema 9 replaces, mapped to its replacement:
 * a value that is not a valid name becomes one (`optionValueAsName`), and a
 * value that then repeats an earlier option's, compared as schema 9 compares
 * them (`optionValueKey`), becomes that option's value, so the two merge.
 * Options `1` then `"1"` map `"1"` to `1`, and `"Yes "` maps to `"Yes"`. A
 * value with nothing left to name it by, such as one that was empty or only
 * spaces, is kept as it was: what the option records cannot be known, so the
 * migration supplies no value and validation refuses the document.
 */
const optionValueRewrites = (
  options: readonly unknown[],
): Map<OptionValue, OptionValue> => {
  const values = options.map((option) =>
    isRecord(option) ? option.value : undefined,
  );
  const first = new Map<string, OptionValue>();
  const rewrites = new Map<OptionValue, OptionValue>();
  values.forEach((value) => {
    if (typeof value !== 'string' && typeof value !== 'number') return;
    // A value repeated exactly is one value, already rewritten.
    if (rewrites.has(value)) return;
    const name = typeof value === 'string' ? optionValueAsName(value) : value;
    if (name === undefined) return;
    const key = optionValueKey(name);
    const kept = first.get(key) ?? name;
    if (!first.has(key)) first.set(key, name);
    if (kept !== value) rewrites.set(value, kept);
  });
  return rewrites;
};

/**
 * An attribute whose option values `removeDuplicateOptionValues` rewrites,
 * each mapped to the value it becomes (`optionValueRewrites`): one that was
 * not a valid name, or that merges into an earlier option across types.
 * Rules and shape mappings compare option values exactly, so one still
 * holding the old value would name no option.
 */
type MergedOptionValues = {
  entity: 'node' | 'edge' | 'ego';
  type: string | undefined;
  attribute: string;
  kept: ReadonlyMap<OptionValue, OptionValue>;
};

const mergedOptionValuesOf = (codebook: unknown): MergedOptionValues[] => {
  const merged: MergedOptionValues[] = [];
  const visit = (
    entity: MergedOptionValues['entity'],
    type: string | undefined,
    variables: unknown,
  ) => {
    if (!isRecord(variables)) return;
    for (const [attribute, variable] of Object.entries(variables)) {
      if (!isRecord(variable) || !Array.isArray(variable.options)) continue;
      if (variable.type !== 'categorical' && variable.type !== 'ordinal') {
        continue;
      }
      const kept = optionValueRewrites(variable.options);
      if (kept.size > 0) merged.push({ entity, type, attribute, kept });
    }
  };
  if (!isRecord(codebook)) return merged;
  for (const entity of ['node', 'edge'] as const) {
    const types = codebook[entity];
    if (!isRecord(types)) continue;
    for (const [type, definition] of Object.entries(types)) {
      if (isRecord(definition)) visit(entity, type, definition.variables);
    }
  }
  if (isRecord(codebook.ego)) visit('ego', undefined, codebook.ego.variables);
  return merged;
};

/** A value of an option that the migration to schema 9 replaces. */
export type OptionValueChange = Readonly<{
  /** The name of the node or edge type, or `null` for the ego. */
  owner: string | null;
  /** The name of the attribute. */
  attribute: string;
  from: OptionValue;
  to: OptionValue;
}>;

/**
 * The option values of a schema 8 protocol that the migration to schema 9
 * replaces, so that a host can show them before the protocol is migrated.
 */
export const optionValueChanges = (protocol: {
  codebook: unknown;
}): OptionValueChange[] => {
  const nameOf = (container: unknown, key: string) => {
    const entry = isRecord(container) ? container[key] : undefined;
    return isRecord(entry) && typeof entry.name === 'string' ? entry.name : key;
  };
  const codebook = isRecord(protocol.codebook) ? protocol.codebook : {};
  return mergedOptionValuesOf(codebook).flatMap(
    ({ entity, type, attribute, kept }) => {
      const types = codebook[entity];
      const definition =
        type === undefined || !isRecord(types) ? types : types[type];
      const variables = isRecord(definition) ? definition.variables : undefined;
      return Array.from(kept, ([from, to]) => ({
        owner: type === undefined ? null : nameOf(types, type),
        attribute: nameOf(variables, attribute),
        from,
        to,
      }));
    },
  );
};

/**
 * An answer or rule value with each removed value replaced by the value
 * kept. A categorical answer that held both keeps the value once.
 */
const withKeptValues = (
  value: unknown,
  kept: ReadonlyMap<OptionValue, OptionValue>,
): unknown => {
  const keptValue = (item: unknown) =>
    typeof item === 'string' || typeof item === 'number'
      ? (kept.get(item) ?? item)
      : item;
  return Array.isArray(value)
    ? [...new Set(value.map(keptValue))]
    : keptValue(value);
};

/**
 * Rewrites the value of every filter and skip logic rule, wherever a stage
 * holds one, that names a removed option value to the value kept.
 */
const remapMergedOptionValues = (
  protocol: unknown,
  merged: readonly MergedOptionValues[],
) => {
  if (merged.length === 0 || !isRecord(protocol)) return;
  const visit = (value: unknown) => {
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (!isRecord(value)) return;
    const { type: entity, options } = value;
    if (isRecord(options) && typeof options.attribute === 'string') {
      const attribute = merged.find(
        (candidate) =>
          candidate.entity === entity &&
          candidate.attribute === options.attribute &&
          (entity === 'ego' || candidate.type === options.type),
      );
      if (attribute && 'value' in options) {
        options.value = withKeptValues(options.value, attribute.kept);
      }
    }
    Object.values(value).forEach(visit);
  };
  visit(protocol.stages);
  remapShapeMappings(protocol.codebook, merged);
};

/**
 * Rewrites each discrete node shape mapping on a merged attribute to the value
 * kept. An entry that then repeats an earlier one goes, as the later option
 * does, so the shape the first option had is the one the merged option keeps.
 */
const remapShapeMappings = (
  codebook: unknown,
  merged: readonly MergedOptionValues[],
) => {
  if (!isRecord(codebook) || !isRecord(codebook.node)) return;
  for (const [type, definition] of Object.entries(codebook.node)) {
    if (!isRecord(definition) || !isRecord(definition.shape)) continue;
    const mapping = definition.shape.dynamic;
    if (!isRecord(mapping) || mapping.type !== 'discrete') continue;
    if (!Array.isArray(mapping.map)) continue;
    const attribute = merged.find(
      (candidate) =>
        candidate.entity === 'node' &&
        candidate.type === type &&
        candidate.attribute === mapping.variable,
    );
    if (!attribute) continue;
    const seen = new Set<unknown>();
    mapping.map = mapping.map.flatMap((entry: unknown) => {
      if (!isRecord(entry)) return [entry];
      const value = withKeptValues(entry.value, attribute.kept);
      if (seen.has(value)) return [];
      seen.add(value);
      return [{ ...entry, value }];
    });
  }
};

/**
 * A schema 8 string that shows nothing becomes `undefined`. Anything else is
 * returned as it is, including the localized default an earlier repair
 * wrote, which always says something.
 */
const withoutBlankText = (text: unknown): unknown =>
  typeof text === 'string' && isBlankText(text) ? undefined : text;

/**
 * Text that says something: a schema 8 string, or the localized default an
 * earlier repair wrote.
 */
const shownText = (text: unknown) => {
  const shown = withoutBlankText(text);
  return typeof shown === 'string' || isRecord(shown) ? shown : undefined;
};

// The title a panel whose title shows nothing is given: the stage's name, as
// the 7 to 8 migration gives a panel with no title, else "Introduction". The
// name is a plain string, and so is the title made from it, which
// `informationPageContent` writes as a heading in the default language.
const fallbackPanelTitle = (label: unknown): string =>
  typeof label === 'string' && !isBlankText(label) ? label : 'Introduction';

/**
 * Schema 9 gives a participant instructions between tasks with an
 * Information stage. The introduction panel that opened an Alter Form, Alter
 * Edge Form, Dyad Census or Tie-Strength Census becomes an Information stage
 * just before it, titled and named with the panel's title and showing its
 * text. It takes the stage's
 * own skip logic, so the two still appear or are skipped together. A skip
 * that jumped to the stage now jumps to its introduction, so the participant
 * still reads it first.
 *
 * An Ego Form's introduction panel is repaired here and kept, for
 * `convertFormsToDocuments` to write as the heading and text at the top of
 * its form: it showed above the questions rather than as a screen of its own.
 *
 * Schema 8 accepted a panel whose title or text was only spaces, and
 * published protocols use a body of spaces on purpose to show a panel with
 * only a title. Text that shows nothing is left out, and a title that shows
 * nothing takes the stage's label, as the 7 to 8 migration does for a panel
 * with no title.
 */
const moveIntroductionPanelsToInformationStages = (protocol: unknown) => {
  if (!isRecord(protocol) || !Array.isArray(protocol.stages)) return;
  const retargets = new Map<string, string>();
  const stages: unknown[] = [];
  for (const stage of protocol.stages) {
    if (!isRecord(stage) || !isRecord(stage.introductionPanel)) {
      stages.push(stage);
      continue;
    }
    const { introductionPanel: panel, ...rest } = stage;
    const title =
      withoutBlankText(panel.title) ?? fallbackPanelTitle(stage.label);
    const text = withoutBlankText(panel.text);
    if (stage.type === 'EgoForm') {
      stage.introductionPanel =
        text === undefined ? { title } : { title, text };
      stages.push(stage);
      continue;
    }
    // Unique only so skip logic can be retargeted to the new stage below;
    // `assignProtocolObjectIds` replaces it with every other id.
    const id = createProtocolObjectId();
    if (typeof stage.id === 'string') retargets.set(stage.id, id);
    stages.push({
      id,
      type: 'Information',
      label:
        typeof title === 'string' ? title : fallbackPanelTitle(stage.label),
      title,
      items: text === undefined ? [] : [{ type: 'text', content: text }],
      ...(stage.skipLogic !== undefined && {
        skipLogic: structuredClone(stage.skipLogic),
      }),
    });
    stages.push(rest);
  }

  for (const stage of stages) {
    if (!isRecord(stage) || !isRecord(stage.skipLogic)) continue;
    const { destination } = stage.skipLogic;
    if (!isRecord(destination) || typeof destination.stageId !== 'string') {
      continue;
    }
    const retarget = retargets.get(destination.stageId);
    if (retarget !== undefined) destination.stageId = retarget;
  }
  protocol.stages = stages;
};

/**
 * Schema 9 requires the caption of a Categorical Bin's bin for answers not
 * listed to say something, where schema 8 accepted text of only spaces, which
 * showed an unlabelled bin. One that shows nothing takes the default the 7 to
 * 8 migration gives a missing one, "Other". The question that bin asks (`otherVariablePrompt`) is not repaired: the
 * migration does not write a question, so a blank one is refused.
 */
const repairOtherBinText = (
  protocol: unknown,
  { defaultLocale }: LocalizationDeclaration,
) => {
  if (!isRecord(protocol) || !Array.isArray(protocol.stages)) return;
  for (const stage of protocol.stages) {
    if (!isRecord(stage) || stage.type !== 'CategoricalBin') continue;
    if (!Array.isArray(stage.prompts)) continue;
    for (const prompt of stage.prompts) {
      if (!isRecord(prompt) || typeof prompt.otherVariable !== 'string') {
        continue;
      }
      if (prompt.otherVariable === '') continue;
      prompt.otherOptionLabel = shownText(prompt.otherOptionLabel) ?? {
        [defaultLocale]: 'Other',
      };
    }
  }
};

/**
 * A Tie-Strength Census prompt's decline label must say something in schema 9,
 * where schema 8 accepted text of only spaces, which showed the participant an
 * unnamed decline option. One that shows nothing takes the default the 7 to 8
 * migration gives a missing one, "No relationship".
 */
const repairTieStrengthDeclineLabels = (
  protocol: unknown,
  { defaultLocale }: LocalizationDeclaration,
) => {
  if (!isRecord(protocol) || !Array.isArray(protocol.stages)) return;
  for (const stage of protocol.stages) {
    if (!isRecord(stage) || stage.type !== 'TieStrengthCensus') continue;
    if (!Array.isArray(stage.prompts)) continue;
    for (const prompt of stage.prompts) {
      if (!isRecord(prompt)) continue;
      prompt.negativeLabel = shownText(prompt.negativeLabel) ?? {
        [defaultLocale]: 'No relationship',
      };
    }
  }
};

const nameOrKey = (definition: unknown, key: string) => {
  const name = isRecord(definition) ? definition.name : undefined;
  return typeof name === 'string' && !isBlankText(name) ? name : key;
};

/** The edge type definitions of a codebook. */
const edgeTypesOf = (codebook: unknown): Record<string, unknown> =>
  isRecord(codebook) && isRecord(codebook.edge) ? codebook.edge : {};

// Schema 8 edge types accepted any key, so a hand-edited file could carry the
// two that make a schema 9 edge type directed or limit what it connects.
// Every edge type the migration gives is undirected with no rules.
const removeEdgeDirection = (codebook: unknown) => {
  for (const definition of Object.values(edgeTypesOf(codebook))) {
    if (!isRecord(definition)) continue;
    delete definition.directed;
    delete definition.endpointRules;
  }
};

// Schema 8 accepted any key in the codebook, so a hand-edited file could contain
// the ones by which schema 9 defines dynamic attributes, with the conditions and
// functions that they and Labels use. Schema 8 had none of these, so what such a
// key contains is not a definition, and it is removed.
const removeCodebookDefinitions = (codebook: unknown) => {
  if (!isRecord(codebook)) return;
  delete codebook.interview;
  for (const { definition } of codebookOwnersIn(codebook)) {
    delete definition.dynamicAttributes;
    delete definition.conditions;
    delete definition.functions;
  }
};

// Schema 8 stages accepted any key, and schema 8 had no functions, so a key by
// which a schema 9 stage declares them is not one, and it is removed.
const removeStageFunctions = (protocol: unknown) => {
  const stages = isRecord(protocol) ? protocol.stages : undefined;
  for (const stage of Array.isArray(stages) ? stages : []) {
    if (isRecord(stage)) delete stage.functions;
  }
};

/**
 * A schema 9 Network Composer keeps its node types only in its node entries.
 * The schema 8 stage's node type, quick-add attribute and node form become
 * its one entry, labelled with the node type's name as the schema 8 toolbar
 * had no label to give, and the stage subject is removed. The label is
 * written as plain text, so the localization pass escapes it. Runs after
 * every step that reads a Composer's schema 8 `subject.type`.
 */
const composerNodeEntries = (protocol: unknown) => {
  if (!isRecord(protocol) || !Array.isArray(protocol.stages)) return;
  const nodeTypes = isRecord(protocol.codebook) ? protocol.codebook.node : {};
  for (const stage of protocol.stages) {
    if (!isRecord(stage) || stage.type !== 'NetworkComposer') continue;
    const type = isRecord(stage.subject) ? stage.subject.type : undefined;
    if (typeof type !== 'string') continue;
    const { quickAdd, nodeForm } = stage;
    stage.nodes = [
      {
        id: createProtocolObjectId(),
        subject: { entity: 'node', type },
        label: nameOrKey(
          isRecord(nodeTypes) ? nodeTypes[type] : undefined,
          type,
        ),
        quickAdd,
        ...(nodeForm !== undefined && { form: nodeForm }),
      },
    ];
    Reflect.deleteProperty(stage, 'subject');
    Reflect.deleteProperty(stage, 'quickAdd');
    Reflect.deleteProperty(stage, 'nodeForm');
  }
};

/**
 * A schema 9 node stage subject lists its node types. Only a stage's own
 * subject changes; a subject nested inside a stage keeps its single type.
 */
const nodeSubjectsToTypeLists = (protocol: unknown) => {
  const stages = isRecord(protocol) ? protocol.stages : undefined;
  if (!Array.isArray(stages)) return;
  for (const stage of stages) {
    if (!isRecord(stage) || !isRecord(stage.subject)) continue;
    const { entity, type } = stage.subject;
    if (entity !== 'node' || typeof type !== 'string') continue;
    stage.subject = { entity: 'node', types: [type] };
  }
};

/**
 * A schema 8 Sociogram prompt kept `allowPositioning` inside its `layout`,
 * which `moveLayoutVariablesToLayouts` removes. A prompt that did not let
 * participants position nodes keeps `allowPositioning: false` on the prompt
 * itself, for `sociogramPromptInteractions` to keep or remove. A prompt that
 * allowed positioning, as schema 8 did by default, gets no field.
 */
const sociogramAllowPositioningLeavesLayout = (protocol: unknown) => {
  const stages = isRecord(protocol) ? protocol.stages : undefined;
  if (!Array.isArray(stages)) return;
  for (const stage of stages) {
    if (!isRecord(stage) || stage.type !== 'Sociogram') continue;
    if (!Array.isArray(stage.prompts)) continue;
    for (const prompt of stage.prompts) {
      if (
        isRecord(prompt) &&
        isRecord(prompt.layout) &&
        prompt.layout.allowPositioning === false
      ) {
        prompt.allowPositioning = false;
      }
    }
  }
};

/**
 * Each schema 9 Sociogram prompt sets one task, which follows from its shape.
 * A prompt that created edges keeps `edges.create` and the edges it drew, and
 * is a connect task; else one that let participants highlight gets one
 * highlight entry for the stage's node type, and is a highlight task; any
 * other gets neither, and is a position task. A highlight or connect task
 * keeps `allowPositioning: false`. A position task always lets participants
 * position nodes, so a prompt that let them neither position, highlight nor
 * connect, and only showed the network, loses the setting. An `edges` setting
 * that neither creates nor displays edges is removed, as schema 9 refuses it.
 * A highlight participants could not change only coloured nodes, which schema
 * 9 does not do, so it is removed. The Sociogram's `allowRepositioning` and
 * `freeDraw`, which the interview ignored, are removed. Reads the schema 8
 * `subject.type`.
 */
const sociogramPromptInteractions = (protocol: unknown) => {
  const stages = isRecord(protocol) ? protocol.stages : undefined;
  if (!Array.isArray(stages)) return;
  for (const stage of stages) {
    if (!isRecord(stage) || stage.type !== 'Sociogram') continue;
    if (isRecord(stage.behaviours)) {
      delete stage.behaviours.allowRepositioning;
      delete stage.behaviours.freeDraw;
    }
    const nodeType = isRecord(stage.subject) ? stage.subject.type : undefined;
    if (!Array.isArray(stage.prompts)) continue;
    for (const prompt of stage.prompts) {
      if (!isRecord(prompt)) continue;
      const { highlight, edges } = prompt;
      delete prompt.highlight;
      if (isRecord(edges) && typeof edges.create === 'string') continue;
      if (isRecord(edges)) {
        delete edges.create;
        if (!Array.isArray(edges.display) || edges.display.length === 0) {
          delete prompt.edges;
        }
      }
      if (
        isRecord(highlight) &&
        highlight.allowHighlighting === true &&
        typeof highlight.variable === 'string' &&
        typeof nodeType === 'string'
      ) {
        prompt.highlight = [
          {
            id: createProtocolObjectId(),
            type: nodeType,
            variable: highlight.variable,
          },
        ];
      } else {
        delete prompt.allowPositioning;
      }
    }
  }
};

const EXISTING_ORDER: FunctionUse = {
  function: 'existingOrder',
  about: 'node',
};

/**
 * In schema 9 the order in which items already are is the function "Existing
 * order", and a sort rule names a use of it that its stage declares. So each
 * sort rule by the schema 8 key for that order names a use of its own, and
 * keeps its direction. Runs after the columns of data files are mapped, which
 * reads the key, and after a Sociogram is split, so that each part declares only
 * the functions that its own rules use.
 */
const existingOrderSortRules = (protocol: unknown) => {
  const stages = isRecord(protocol) ? protocol.stages : undefined;
  if (!Array.isArray(stages)) return;
  for (const stage of stages) {
    if (!isRecord(stage)) continue;
    const functions: Record<string, FunctionUse> = {};
    const convert = (container: unknown, key: string) => {
      if (!isRecord(container)) return;
      const rules = container[key];
      if (!Array.isArray(rules)) return;
      container[key] = rules.map((rule: unknown) => {
        if (!isRecord(rule) || rule.property !== SCHEMA_8_EXISTING_ORDER) {
          return rule;
        }
        const { property: _property, ...rest } = rule;
        const id = createFunctionId();
        functions[id] = { ...EXISTING_ORDER };
        return { ...rest, function: id };
      });
    };
    for (const prompt of Array.isArray(stage.prompts) ? stage.prompts : []) {
      if (stage.type === 'Sociogram') convert(prompt, 'sortOrder');
      if (
        stage.type === 'OrdinalBin' ||
        stage.type === 'CategoricalBin' ||
        stage.type === 'OneToManyDyadCensus'
      ) {
        convert(prompt, 'bucketSortOrder');
        convert(prompt, 'binSortOrder');
      }
    }
    if (stage.type === 'NameGeneratorRoster') {
      convert(stage.sortOptions, 'sortOrder');
    }
    if (Object.keys(functions).length > 0) stage.functions = functions;
  }
};

/**
 * A schema 9 sort rule about an attribute names the node type that the
 * attribute belongs to, which is the schema 8 stage's one node type. A rule
 * by a function applies to every node, so it names no type.
 */
const withSortRuleNodeType = (rule: unknown, nodeType: string): unknown => {
  if (!isRecord(rule)) return rule;
  const id = createProtocolObjectId();
  return 'function' in rule ? { ...rule, id } : { ...rule, id, type: nodeType };
};

/**
 * A schema 9 Sociogram can sort several node types, so each sort rule about
 * an attribute names the stage's one node type. Reads the schema 8
 * `subject.type`.
 */
const sociogramSortRulesGainNodeType = (protocol: unknown) => {
  const stages = isRecord(protocol) ? protocol.stages : undefined;
  if (!Array.isArray(stages)) return;
  for (const stage of stages) {
    if (!isRecord(stage) || stage.type !== 'Sociogram') continue;
    const nodeType = isRecord(stage.subject) ? stage.subject.type : undefined;
    if (typeof nodeType !== 'string' || !Array.isArray(stage.prompts)) continue;
    for (const prompt of stage.prompts) {
      if (!isRecord(prompt) || !Array.isArray(prompt.sortOrder)) continue;
      prompt.sortOrder = prompt.sortOrder.map((rule: unknown) =>
        withSortRuleNodeType(rule, nodeType),
      );
    }
  }
};

const CENSUS_STAGE_TYPES: ReadonlySet<unknown> = new Set([
  'DyadCensus',
  'TieStrengthCensus',
  'OneToManyDyadCensus',
]);

/**
 * A schema 9 census stage has no subject: each prompt names the node types
 * it asks about. Each Dyad Census and Tie Strength Census prompt's node
 * types are the stage's one node type. Each One-to-Many Dyad Census
 * prompt's focal and listed node types are that type, and each bucket and
 * bin sort rule about an attribute names it, because a prompt can sort
 * several node types. The stage's subject is removed. Reads the schema 8
 * `subject.type`.
 */
const censusPromptsGainNodeTypes = (protocol: unknown) => {
  const stages = isRecord(protocol) ? protocol.stages : undefined;
  if (!Array.isArray(stages)) return;
  for (const stage of stages) {
    if (!isRecord(stage) || !CENSUS_STAGE_TYPES.has(stage.type)) continue;
    const nodeType = isRecord(stage.subject) ? stage.subject.type : undefined;
    Reflect.deleteProperty(stage, 'subject');
    if (typeof nodeType !== 'string' || !Array.isArray(stage.prompts)) continue;
    for (const prompt of stage.prompts) {
      if (!isRecord(prompt)) continue;
      if (stage.type !== 'OneToManyDyadCensus') {
        prompt.nodeTypes = [nodeType];
        continue;
      }
      prompt.focalTypes = [nodeType];
      prompt.listedTypes = [nodeType];
      for (const key of ['bucketSortOrder', 'binSortOrder'] as const) {
        const rules = prompt[key];
        if (!Array.isArray(rules)) continue;
        prompt[key] = rules.map((rule: unknown) =>
          withSortRuleNodeType(rule, nodeType),
        );
      }
    }
  }
};

/**
 * A schema 9 One-to-Many Dyad Census decides for each prompt whether a node
 * that has taken its turn is removed from the list. When the stage's
 * `behaviours.removeAfterConsideration` is true, each of its prompts gets
 * `removeAfterConsideration: true`; a prompt that keeps nodes in the list has
 * no such key. The stage setting is removed, with `behaviours` when nothing
 * else is left in it.
 */
const oneToManyRemovalMovesToPrompts = (protocol: unknown) => {
  const stages = isRecord(protocol) ? protocol.stages : undefined;
  if (!Array.isArray(stages)) return;
  for (const stage of stages) {
    if (!isRecord(stage) || stage.type !== 'OneToManyDyadCensus') continue;
    if (!isRecord(stage.behaviours)) continue;
    const { removeAfterConsideration, ...otherBehaviours } = stage.behaviours;
    if (removeAfterConsideration === true) {
      for (const prompt of Array.isArray(stage.prompts) ? stage.prompts : []) {
        if (isRecord(prompt)) prompt.removeAfterConsideration = true;
      }
    }
    if (Object.keys(otherBehaviours).length === 0) delete stage.behaviours;
    else stage.behaviours = otherBehaviours;
  }
};

/**
 * A schema 9 Narrative highlight is a switch with a label that lights one
 * boolean attribute per node type, so each schema 8 highlight becomes an entry
 * naming the stage's one node type. The interview can light only a boolean
 * attribute, so a highlight of any other attribute is removed. Reads the
 * schema 8 `subject.type`; runs after the labels are added and repaired.
 */
const narrativeHighlightEntries = (protocol: unknown) => {
  if (!isRecord(protocol) || !Array.isArray(protocol.stages)) return;
  const { codebook } = protocol;
  for (const stage of protocol.stages) {
    if (!isRecord(stage) || stage.type !== 'Narrative') continue;
    if (!Array.isArray(stage.presets)) continue;
    const nodeType = isRecord(stage.subject) ? stage.subject.type : undefined;
    const variables = subjectVariables(codebook, 'node', stage.subject);
    for (const preset of stage.presets) {
      if (!isRecord(preset) || !Array.isArray(preset.highlight)) continue;
      const entries = preset.highlight.flatMap((highlight: unknown) => {
        if (!isRecord(highlight) || typeof highlight.variable !== 'string') {
          return [highlight];
        }
        const { variable, ...rest } = highlight;
        const definition = variables[variable];
        if (
          typeof nodeType !== 'string' ||
          !isRecord(definition) ||
          definition.type !== 'boolean'
        ) {
          return [];
        }
        return [
          {
            ...rest,
            attributes: [
              { id: createProtocolObjectId(), type: nodeType, variable },
            ],
          },
        ];
      });
      preset.highlight = entries;
    }
  }
};

/** The attribute definitions of the entity type a stage subject names. */
const subjectVariables = (
  codebook: unknown,
  entity: 'node' | 'edge',
  subject: unknown,
): Record<string, unknown> => {
  const types =
    isRecord(codebook) && isRecord(codebook[entity]) ? codebook[entity] : {};
  const type = isRecord(subject) ? subject.type : undefined;
  const definition = typeof type === 'string' ? types[type] : undefined;
  return isRecord(definition) && isRecord(definition.variables)
    ? definition.variables
    : {};
};

// Whether a rule compares the value of an encrypted node attribute. A rule
// that only asks whether the attribute is answered still works on one.
const comparesEncryptedAttribute = (codebook: unknown, rule: unknown) => {
  if (!isRecord(rule) || rule.type !== 'node' || !isRecord(rule.options)) {
    return false;
  }
  const { type, attribute, operator } = rule.options;
  if (typeof type !== 'string' || typeof attribute !== 'string') return false;
  if (isPresenceOperator(operator)) return false;
  const variables = subjectVariables(codebook, 'node', { type });
  const variable = variables[attribute];
  return isRecord(variable) && variable.encrypted === true;
};

// Schema 9 refuses a rule that compares an encrypted attribute's value: rules
// are checked without the participant's passphrase, so under schema 8 such a
// rule only ever compared the ciphertext. These rules are removed from stage
// filters, skip logic and the filters of side panels that list the
// interview's network, as `removeRules` describes. A side panel that lists a
// data file read the researcher's own unencrypted rows, so the reason above
// does not apply to it: its rules are left to `mapDataFileColumns`, which
// removes each rule about an attribute that no column is stored in, encrypted
// ones included, and whose migration note gives that reason.
const removeEncryptedAttributeComparisons = (protocol: unknown) => {
  if (!isRecord(protocol) || !Array.isArray(protocol.stages)) return;
  const { codebook } = protocol;
  const isRemoved = (rule: unknown) =>
    comparesEncryptedAttribute(codebook, rule);
  for (const stage of protocol.stages) {
    if (!isRecord(stage)) continue;
    removeRules(stage, 'filter', isRemoved);
    removeRules(stage, 'skipLogic', isRemoved);
    if (!Array.isArray(stage.panels)) continue;
    for (const panel of stage.panels) {
      if (!isRecord(panel) || panel.dataSource !== 'existing') continue;
      removeRules(panel, 'filter', isRemoved);
    }
  }
};

const isEgoRule = (rule: unknown) => isRecord(rule) && rule.type === 'ego';

// Schema 9 refuses a rule about the participant (an ego rule) in a filter
// that has no participant to test: a stage's filter (and so a Narrative
// preset's, which is copied from it), which keeps nodes and edges, and a side
// panel that lists the rows of a data file. Schema 8 accepted one there, and
// the interview ignored it, so these rules are removed, as `removeRules`
// describes. Where the filter keeps other rules, it shows the same people as
// before. A filter whose rules were all about the participant showed everyone
// under schema 8 if its join was AND, and no one otherwise; it is removed, so
// it now shows everyone in both cases. A side panel that lists the interview's network keeps its
// rules about the participant, which schema 9 checks during the interview, so
// it can list different people than it did under schema 8; the migration
// notes say so.
const removeEgoRulesFromNetworkFilters = (protocol: unknown) => {
  if (!isRecord(protocol) || !Array.isArray(protocol.stages)) return;
  for (const stage of protocol.stages) {
    if (!isRecord(stage)) continue;
    removeRules(stage, 'filter', isEgoRule);
    if (!Array.isArray(stage.panels)) continue;
    for (const panel of stage.panels) {
      if (!isRecord(panel) || panel.dataSource === 'existing') continue;
      removeRules(panel, 'filter', isEgoRule);
    }
  }
};

/**
 * A schema 8 Narrative filtered the whole stage. Schema 9 lets each preset
 * show a different part of the network, so the stage's filter is copied to
 * every preset and the stage keeps none: each preset then shows what the
 * stage showed. A stage with no preset keeps its filter where it is, for the
 * schema to refuse.
 */
const moveNarrativeFiltersIntoPresets = (protocol: unknown) => {
  if (!isRecord(protocol) || !Array.isArray(protocol.stages)) return;
  for (const stage of protocol.stages) {
    if (!isRecord(stage) || stage.type !== 'Narrative') continue;
    if (!Object.hasOwn(stage, 'filter')) continue;
    const presets = Array.isArray(stage.presets)
      ? stage.presets.filter(isRecord)
      : [];
    if (presets.length === 0) continue;
    for (const preset of presets) {
      if (stage.filter !== undefined && !Object.hasOwn(preset, 'filter')) {
        preset.filter = structuredClone(stage.filter);
      }
    }
    Reflect.deleteProperty(stage, 'filter');
  }
};

/**
 * A schema 8 Narrative legend showed each highlighted attribute's name, so
 * each highlight keeps that name as its label. The attribute is looked up on
 * the stage subject's node type, and its id stands in for a missing or empty
 * name. Each edge type the legend shows keeps its type's name as its label in
 * the same way.
 */
const addLegendLabels = (protocol: unknown) => {
  if (!isRecord(protocol) || !Array.isArray(protocol.stages)) return;
  const { codebook } = protocol;
  const edgeTypes = edgeTypesOf(codebook);
  for (const stage of protocol.stages) {
    if (!isRecord(stage) || stage.type !== 'Narrative') continue;
    if (!Array.isArray(stage.presets)) continue;
    const variables = subjectVariables(codebook, 'node', stage.subject);
    for (const preset of stage.presets) {
      if (!isRecord(preset)) continue;
      if (Array.isArray(preset.highlight)) {
        preset.highlight = preset.highlight.map((variable: unknown) =>
          typeof variable === 'string'
            ? { variable, label: nameOrKey(variables[variable], variable) }
            : variable,
        );
      }
      if (isRecord(preset.edges) && Array.isArray(preset.edges.display)) {
        preset.edges.display = preset.edges.display.map((type: unknown) =>
          typeof type === 'string'
            ? { type, label: nameOrKey(edgeTypes[type], type) }
            : type,
        );
      }
    }
  }
};

const addFieldCaptions = (
  form: unknown,
  variables: Record<string, unknown>,
  written: TextsWrittenAsStandard,
) => {
  if (!isRecord(form) || !Array.isArray(form.fields)) return;
  for (const field of form.fields) {
    if (!isRecord(field) || typeof field.variable !== 'string') continue;
    if (field.label !== undefined) continue;
    field.label = escapeMarkdownText(
      nameOrKey(variables[field.variable], field.variable),
    );
    written.add(field, 'label');
  }
};

/**
 * An optional field the researcher left out gets the default the interview
 * showed; a field the researcher filled with nothing is blank content, and is
 * refused.
 *
 * A Network Composer field's caption was optional in schema 8, and the schema
 * 8 interview captioned a field without one with its attribute's name
 * (`createFieldMetadata`: `codebookEntry.name ?? variable`). Schema 9 requires
 * the caption, so a field with none gets that name. The caption is markdown,
 * so the name is escaped to render as written. The attribute is looked up on
 * the stage subject's node type for the node form and on each edge type for
 * its form, and its id stands in for a missing or empty name.
 *
 * A caption that is present but empty or only spaces is the question the form
 * asks for that field, left blank, like a blank form field prompt. It is
 * copied as written and schema 9 refuses it, so the protocol is corrected in
 * the Architect that made it (see `findRefusedContent`).
 */
const addComposerCaptions = (
  protocol: unknown,
  written: TextsWrittenAsStandard,
) => {
  if (!isRecord(protocol) || !Array.isArray(protocol.stages)) return;
  const { codebook } = protocol;
  for (const stage of protocol.stages) {
    if (!isRecord(stage) || stage.type !== 'NetworkComposer') continue;
    addFieldCaptions(
      stage.nodeForm,
      subjectVariables(codebook, 'node', stage.subject),
      written,
    );
    if (!Array.isArray(stage.edges)) continue;
    for (const edge of stage.edges) {
      if (!isRecord(edge)) continue;
      addFieldCaptions(
        edge.form,
        subjectVariables(codebook, 'edge', edge.subject),
        written,
      );
      // A schema 8 toolbar named each edge type by its name, so each edge
      // keeps that name as its label.
      const type = isRecord(edge.subject) ? edge.subject.type : undefined;
      if (edge.label === undefined && typeof type === 'string') {
        edge.label = nameOrKey(edgeTypesOf(codebook)[type], type);
      }
    }
  }
};

/**
 * Schema 9 requires a Narrative preset's label, and the label of each
 * attribute it highlights, to say something, where schema 8 accepted a preset
 * label of only spaces, which showed a preset with no name. A preset label
 * that shows nothing takes the default the 7 to 8 migration gives a missing
 * one, "Preset" and its position; a highlight label, the attribute's name, as
 * `addLegendLabels` gives one.
 */
const repairNarrativeLabels = (protocol: unknown) => {
  if (!isRecord(protocol) || !Array.isArray(protocol.stages)) return;
  const { codebook } = protocol;
  for (const stage of protocol.stages) {
    if (!isRecord(stage) || stage.type !== 'Narrative') continue;
    if (!Array.isArray(stage.presets)) continue;
    const variables = subjectVariables(codebook, 'node', stage.subject);
    stage.presets.forEach((preset: unknown, index: number) => {
      if (!isRecord(preset)) return;
      preset.label = shownText(preset.label) ?? `Preset ${index + 1}`;
      if (!Array.isArray(preset.highlight)) return;
      for (const highlight of preset.highlight) {
        if (!isRecord(highlight) || typeof highlight.variable !== 'string') {
          continue;
        }
        highlight.label =
          shownText(highlight.label) ??
          nameOrKey(variables[highlight.variable], highlight.variable);
      }
    });
  }
};

/**
 * Schema 9 requires the title of a Name Generator's form to say something,
 * where schema 8 accepted a title of only spaces, which showed a form with no
 * heading. One that shows nothing takes the default the 7 to 8 migration
 * gives a missing one: "Add" and the name of the stage's node type, or "Add"
 * alone.
 */
const repairFormTitles = (protocol: unknown) => {
  if (!isRecord(protocol) || !Array.isArray(protocol.stages)) return;
  const { codebook } = protocol;
  const types = isRecord(codebook) ? codebook.node : undefined;
  for (const stage of protocol.stages) {
    if (!isRecord(stage) || stage.type !== 'NameGenerator') continue;
    if (!isRecord(stage.form)) continue;
    const subjectType = isRecord(stage.subject) ? stage.subject.type : '';
    const definition =
      isRecord(types) && typeof subjectType === 'string'
        ? types[subjectType]
        : undefined;
    const name = isRecord(definition) ? definition.name : undefined;
    stage.form.title =
      shownText(stage.form.title) ??
      (typeof name === 'string' && !isBlankText(name) ? `Add ${name}` : 'Add');
  }
};

/**
 * Whether a value is text the repairs below may replace: a schema 8 string.
 * Anything else, missing or of another type, schema 8 already rejected, so it
 * is left for validation to report.
 */
const isText = (value: unknown): value is string => typeof value === 'string';

/**
 * Schema 9 requires a stage's name to say something, as the stages menu lists
 * it, where schema 8 accepted a name of only spaces. One that shows nothing
 * takes the name the 7 to 8 migration gives a stage with none, "Stage" and
 * its position, such as "Stage 3". It runs before the migration adds any
 * stage, so the position is the one the stage had in schema 8, and before
 * anything that reads the name.
 */
const repairStageLabels = (protocol: unknown) => {
  if (!isRecord(protocol) || !Array.isArray(protocol.stages)) return;
  protocol.stages.forEach((stage: unknown, index: number) => {
    if (!isRecord(stage) || !isText(stage.label)) return;
    stage.label = shownText(stage.label) ?? `Stage ${index + 1}`;
  });
};

/**
 * The text an option whose label shows nothing is given: a Boolean choice's
 * is "Yes" or "No", as the interview shows a choice that has no label, and
 * any other option's is its value, which participants' answers already
 * record. Undefined for a value that is itself blank, which validation
 * refuses: the migration does not invent what an option means.
 */
const optionLabelFor = (value: unknown): string | undefined => {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string' && !isBlankText(value)) return value;
  return undefined;
};

/**
 * Schema 9 requires the label of every categorical, ordinal and Boolean
 * option to say something, where schema 8 accepted an empty label or one of
 * only spaces, which showed the participant an option with no words. A label
 * that shows nothing takes the option's value as text (`optionLabelFor`). It
 * runs after the option values are normalized, so the label reads the value
 * as schema 9 stores it. The label is markdown, so the value is escaped to
 * show as written. Only the label changes, never the value an answer records.
 */
const repairOptionLabels = (
  codebook: unknown,
  written: TextsWrittenAsStandard,
) => {
  for (const variables of variableRecordsOf(codebook)) {
    for (const variable of Object.values(variables)) {
      if (!isRecord(variable) || !Array.isArray(variable.options)) continue;
      if (
        variable.type !== 'categorical' &&
        variable.type !== 'ordinal' &&
        variable.type !== 'boolean'
      ) {
        continue;
      }
      for (const option of variable.options) {
        if (!isRecord(option) || !isText(option.label)) continue;
        const shown = shownText(option.label);
        const fallback = optionLabelFor(option.value);
        if (shown !== undefined) option.label = shown;
        else if (fallback !== undefined) {
          option.label = escapeMarkdownText(fallback);
          written.add(option, 'label');
        }
      }
    }
  }
};

/**
 * Schema 9 requires the title of a Name Generator's side panel to say
 * something, where schema 8 accepted a title of only spaces, which showed a
 * panel with no heading. One that shows nothing takes the default the 7 to 8
 * migration gives a missing one, "Panel" and its position, such as "Panel 1".
 */
const repairPanelTitles = (protocol: unknown) => {
  if (!isRecord(protocol) || !Array.isArray(protocol.stages)) return;
  for (const stage of protocol.stages) {
    if (!isRecord(stage) || !Array.isArray(stage.panels)) continue;
    stage.panels.forEach((panel: unknown, index: number) => {
      if (!isRecord(panel) || !isText(panel.title)) return;
      panel.title = shownText(panel.title) ?? `Panel ${index + 1}`;
    });
  }
};

/**
 * Schema 9 requires the label of each property a Name Generator Roster's
 * cards show, and of each property they can be sorted by, to say something,
 * where schema 8 accepted a label of only spaces, which showed the property
 * with no name. One that shows nothing takes the name of the attribute it
 * reads, as a form field's question does, looked up on the stage's node
 * type; the roster column's own name stands in when the node type has no
 * such attribute.
 */
const repairRosterPropertyLabels = (protocol: unknown) => {
  if (!isRecord(protocol) || !Array.isArray(protocol.stages)) return;
  const { codebook } = protocol;
  for (const stage of protocol.stages) {
    if (!isRecord(stage) || stage.type !== 'NameGeneratorRoster') continue;
    const variables = subjectVariables(codebook, 'node', stage.subject);
    const properties = [
      isRecord(stage.cardOptions)
        ? stage.cardOptions.additionalProperties
        : undefined,
      isRecord(stage.sortOptions)
        ? stage.sortOptions.sortableProperties
        : undefined,
    ].flatMap((list) => (Array.isArray(list) ? list : []));
    for (const property of properties) {
      if (!isRecord(property) || typeof property.variable !== 'string') {
        continue;
      }
      if (!isText(property.label)) continue;
      property.label =
        shownText(property.label) ??
        nameOrKey(variables[property.variable], property.variable);
    }
  }
};

/**
 * Schema 9 requires a Narrative Pedigree condition's label to say something,
 * where schema 8 accepted a label of only spaces, which showed the participant
 * an unnamed condition. One that shows nothing takes the name of the attribute
 * that marks who has the condition, as a form field's question does, looked up
 * on the node type of the Family Pedigree the stage shows; the attribute's id
 * stands in for a missing name. Two conditions on one stage must have
 * different labels, so a name another condition already uses is followed by a
 * number, such as "Diabetes 2".
 */
const repairDiseaseLabels = (protocol: unknown) => {
  if (!isRecord(protocol) || !Array.isArray(protocol.stages)) return;
  const { codebook, stages } = protocol;
  for (const stage of stages) {
    if (!isRecord(stage) || stage.type !== 'NarrativePedigree') continue;
    if (!Array.isArray(stage.diseases)) continue;
    const source: unknown = stages.find(
      (candidate: unknown) =>
        isRecord(candidate) && candidate.id === stage.sourceStageId,
    );
    const variables = subjectVariables(
      codebook,
      'node',
      isRecord(source) ? source.subject : undefined,
    );
    const diseases = stage.diseases.filter(isRecord);
    for (const disease of diseases) {
      if (typeof disease.attribute !== 'string') continue;
      if (!isText(disease.label)) continue;
      const shown = shownText(disease.label);
      if (shown !== undefined) {
        disease.label = shown;
        continue;
      }
      const used = new Set(
        diseases
          .filter((other) => other !== disease)
          .flatMap((other) =>
            isText(other.label) && !isBlankText(other.label)
              ? [other.label]
              : [],
          )
          .map(labelComparisonKey),
      );
      const name = nameOrKey(variables[disease.attribute], disease.attribute);
      let label = name;
      for (let suffix = 2; used.has(labelComparisonKey(label)); suffix += 1) {
        label = `${name} ${suffix}`;
      }
      disease.label = label;
    }
  }
};

/**
 * Schema 8 ended every interview with a built-in screen the runtime added.
 * Schema 9 makes that screen a stage, so every migrated protocol gains one at
 * the end, carrying the text that screen showed, in English, the language
 * the migrated protocol is recorded in.
 */
const finishStageFor = (localization: LocalizationDeclaration) =>
  createDefaultFinishSessionStage({
    // Replaced, with every other id, by `assignProtocolObjectIds`.
    id: createProtocolObjectId(),
    localization,
  });

type SiteChange =
  | { kind: 'set'; value: unknown }
  | { kind: 'remove' }
  | { kind: 'keep' };

/**
 * A string that shows nothing follows the site's own rule: where the field
 * accepts it, it is kept as data, and where it does not, an optional field is
 * left out. A required field is wrapped regardless, so validation reports what
 * schema 8 already rejected.
 *
 * Schema 9 reserves `DYNAMIC_VALUE_MARKER` in text that may show dynamic
 * values, as the place the interview puts each value. Schema 8 text could
 * hold it, as a private-use character no font draws, so it is dropped there
 * rather than leaving the text invalid, or an optional text left out.
 *
 * Schema 8 typed every site as a string except the end labels of a Network
 * Composer scale, whose parameter record accepted any value. The interview
 * only ever rendered string end labels there, so any other value is dropped.
 * A non-string anywhere else was already invalid and is left for validation.
 * The localized default an earlier repair wrote is kept as it is.
 *
 * A string in a markdown field was read the legacy way, and is written as
 * standard markdown first (see `legacyMarkdownAsStandard`), before it is
 * escaped as a message, unless the migration wrote it itself (`standard`).
 */
const localizeSite = (
  site: LocalizedStringSite,
  defaultLocale: string,
  standard: boolean,
): SiteChange => {
  if (typeof site.value === 'string') {
    const text =
      site.dynamicValues === undefined
        ? site.value
        : site.value.replaceAll(DYNAMIC_VALUE_MARKER, '');
    const markdown =
      site.format === 'markdown' && !standard
        ? legacyMarkdownAsStandard(text, { lines: site.lines })
        : text;
    const localized = { [defaultLocale]: escapeMessageText(markdown) };
    if (site.schema.safeParse(localized).success || !site.optional) {
      return { kind: 'set', value: localized };
    }
    return { kind: 'remove' };
  }
  if (site.schema.safeParse(site.value).success) return { kind: 'keep' };
  return site.looseContainer && site.optional
    ? { kind: 'remove' }
    : { kind: 'keep' };
};

/**
 * Text in a field schema 9 declares one line holds no line break: each run of
 * line breaks, with the spaces around it, becomes one space, and the ends are
 * trimmed. That is every stage's name, and every localized string declared
 * one line. Text left blank by that is left as it was, for the rules on blank
 * text to settle.
 */
const joinSingleLineText = (protocol: unknown) => {
  if (isRecord(protocol) && Array.isArray(protocol.stages)) {
    for (const stage of protocol.stages) {
      if (!isRecord(stage) || !isText(stage.label)) continue;
      if (!holdsLineBreak(stage.label)) continue;
      const line = asOneLine(stage.label);
      if (!isBlankText(line)) stage.label = line;
    }
  }
  for (const site of collectLocalizedStringSites(ProtocolSchemaV9, protocol)) {
    const key = site.path.at(-1);
    if (site.lines !== 'single' || key === undefined) continue;
    if (typeof site.value !== 'string' || !holdsLineBreak(site.value)) {
      continue;
    }
    const line = asOneLine(site.value);
    if (isBlankText(line)) continue;
    Reflect.set(containerAt(protocol, site.path.slice(0, -1)), key, line);
  }
};

const containerAt = (
  root: unknown,
  path: readonly (string | number)[],
): object => {
  let node = root;
  for (const key of path) {
    if (typeof node !== 'object' || node === null) break;
    node = Reflect.get(node, key);
  }
  if (typeof node !== 'object' || node === null) {
    throw new Error(`No container at ${JSON.stringify(path)}`);
  }
  return node;
};

/**
 * Every node type in schema 9 has a Label, the translatable string that labels
 * each node of the type wherever the interview shows one. Schema
 * 8 had no Label of any kind (the interview chose an attribute to show by
 * itself), so each node type is given the starting Label in English, the
 * language that the migrated protocol is recorded in
 * (`defaultNodeLabel`, see `default-node-label.ts`), including any type that
 * an earlier step created: it shows the node's name or label where one of
 * its Text attributes has one, and its number otherwise, as the schema 8
 * interview did. The node type has no conditions and functions but those of its
 * Label (`removeCodebookDefinitions`). Nothing in schema 8 text becomes
 * conditional text: `localizeSite` escapes each schema 8 string, so text that
 * looks like ICU syntax is shown as written.
 */
const addDefaultNodeLabels = (codebook: unknown) => {
  if (!isRecord(codebook) || !isRecord(codebook.node)) return;
  for (const [type, definition] of Object.entries(codebook.node)) {
    if (!isRecord(definition)) continue;
    codebook.node[type] = {
      ...definition,
      ...defaultNodeLabel(englishNodeLabelWording(DEFAULT_LOCALE)),
    };
  }
};

const migrateDocument = (
  input: ProtocolDocument<8>,
  {
    dataFileColumns,
    suppliedAssetIds,
  }: { dataFileColumns?: DataFileColumns; suppliedAssetIds?: unknown },
) => {
  const { experiments, ...doc } = input;
  const migrated = structuredClone(doc);
  // Before any repair removes or reorders a list item, so a refusal names
  // each item where the researcher will find it.
  recordOriginalPositions(migrated);
  // Before anything reads a name, so no label is made from one that still
  // has the characters. The names it changes are kept for matching the
  // headings of data files, which name attributes as schema 8 did.
  const schema8Names = removeXmlIllegalCharactersFromNames(migrated);
  const localization = {
    defaultLocale: DEFAULT_LOCALE,
    locales: [DEFAULT_LOCALE],
  };
  // Text the migration writes as standard markdown itself, which is not
  // read the legacy way again when it is localized.
  const written = textsWrittenAsStandard();
  // Before any stage is added, and before anything reads a stage's name.
  repairStageLabels(migrated);
  if (!encryptionWasOn(experiments)) removeEncryptedMarks(migrated.codebook);
  removeEdgeDirection(migrated.codebook);
  removeCodebookDefinitions(migrated.codebook);
  removeStageFunctions(migrated);
  removeContradictoryPassphraseRules(migrated);
  moveAnonymisationTitlesIntoText(migrated, written);
  removeEncryptedAttributeComparisons(migrated);
  // Before the Narrative's filter is copied into its presets below.
  removeEgoRulesFromNetworkFilters(migrated);
  // Before the pedigree conversion, which reads the options it keeps.
  remapMergedOptionValues(migrated, mergedOptionValuesOf(migrated.codebook));
  removeDuplicateOptionValues(migrated.codebook);
  // Before the localization pass, so the attribute and stage the
  // conversion adds are localized with the rest.
  migrateFamilyPedigreeStages(migrated);
  migrateNarrativePedigreeStages(migrated);
  // Before the roster's card and sort labels are repaired below, which read
  // the attributes that the settings now name.
  mapDataFileColumns(migrated, dataFileColumns, schema8Names);
  addLegendLabels(migrated);
  // After the filters are rewritten above, which read each stage's own.
  moveNarrativeFiltersIntoPresets(migrated);
  addComposerCaptions(migrated, written);
  moveIntroductionPanelsToInformationStages(migrated);
  combineInformationContent(migrated, localization, written);
  // After the Ego Form's introduction panel is repaired above.
  convertFormsToDocuments(migrated, localization, written);
  repairNarrativeLabels(migrated);
  repairFormTitles(migrated);
  // After the option values are normalized and the pedigree conversion has
  // given its options their labels.
  repairOptionLabels(migrated.codebook, written);
  repairPanelTitles(migrated);
  repairRosterPropertyLabels(migrated);
  repairDiseaseLabels(migrated);
  repairOtherBinText(migrated, localization);
  repairTieStrengthDeclineLabels(migrated, localization);
  // Before the layout variables leave the codebook, which the split reads.
  splitSociogramsByLayout(migrated);
  // Before each prompt's layout settings are removed.
  sociogramAllowPositioningLeavesLayout(migrated);
  moveLayoutVariablesToLayouts(migrated, schema8Names);
  removeEgoAndEdgeLayoutVariables(migrated);
  sociogramPromptInteractions(migrated);
  // After `mapDataFileColumns` and `splitSociogramsByLayout`.
  existingOrderSortRules(migrated);
  sociogramSortRulesGainNodeType(migrated);
  censusPromptsGainNodeTypes(migrated);
  oneToManyRemovalMovesToPrompts(migrated);
  // After the legend labels are added and repaired.
  narrativeHighlightEntries(migrated);
  // After every other step that reads a Composer's `subject.type`.
  composerNodeEntries(migrated);
  // After every step that reads a stage's schema 8 `subject.type`.
  nodeSubjectsToTypeLists(migrated);
  joinSingleLineText(migrated);

  // Every site is found before any is rewritten, so the walk reads the
  // document as schema 8 left it.
  for (const site of collectLocalizedStringSites(ProtocolSchemaV9, migrated)) {
    const key = site.path.at(-1);
    if (key === undefined) continue;
    const container = containerAt(migrated, site.path.slice(0, -1));
    const change = localizeSite(
      site,
      localization.defaultLocale,
      written.has(container, key),
    );
    if (change.kind === 'keep') continue;
    if (change.kind === 'set') Reflect.set(container, key, change.value);
    else Reflect.deleteProperty(container, key);
  }

  // After the localization pass: the Label is schema 9 data already.
  addDefaultNodeLabels(migrated.codebook);

  const assembled = {
    ...migrated,
    stages: [
      ...(Array.isArray(migrated.stages) ? migrated.stages : []),
      finishStageFor(localization),
    ],
    ...(experiments !== undefined && {
      experiments: withoutEncryptedVariables(experiments),
    }),
    schemaVersion: 9 as const,
    localization,
  };
  // Last, so that every object the steps above add or move is given its id
  // where it ends up, and every stage reference they wrote is rewritten.
  assignProtocolObjectIds(assembled);
  // Before the codebook's keys change: each option's id is named by where
  // its variable is in the codebook the protocol was written with.
  assignOptionIds(assembled);
  // Last for the same reason: the steps above add variables (a Family
  // Pedigree's relativesNotRecorded) and read and write references by the
  // keys schema 8 gave, so one pass at the end renames each type and
  // variable that needs a new id, and every reference any step wrote.
  assignCodebookIds(assembled);
  // After every step that writes or moves a reference to a file, such as the
  // blocks of an Information page.
  refuseMissingResources(
    assembled,
    localization.defaultLocale,
    suppliedAssetIds,
  );

  // None of the wording Network Canvas supplies is written in: the
  // interview shows it for a protocol that does not hold it.
  return withoutUnshownWording(assembled);
};

// The placeholders that declare the optional dependencies: no file's
// columns, and no files.
const NO_DATA_FILE_COLUMNS: DataFileColumns = {};
const NO_SUPPLIED_ASSETS: readonly string[] = [];

const migrationV8toV9 = createMigration({
  from: 8,
  to: 9,
  dependencies: {},
  // What the host knows about the protocol's files
  // (`collectMigrationResources`): the columns of each data file that a stage
  // creates nodes from, by asset id, and the ids of the resources whose files
  // the host has. A protocol with a stage that reads a data file whose columns
  // are not given, or whose resources list a file that the host does not
  // have, is refused (`MigrationResourceError`).
  optionalDependencies: {
    dataFileColumns: NO_DATA_FILE_COLUMNS,
    suppliedAssetIds: NO_SUPPLIED_ASSETS,
  },
  notes: `- Introduction panels have been removed from every interface. The introduction panel of an Ego Form is now the heading and text at the top of its form. On other stages, instructions for participants are now shown on an Information stage: the content of the introduction panel of a Per Alter Form, Per Alter Edge Form, Dyad Census or Tie-Strength Census stage is moved to a new Information stage just before it. The new stage is skipped whenever the original stage is skipped, and skip logic that jumped to the original stage now jumps to the new one.
- The page heading, text and media of an Information stage are now one piece of text, which you edit as a single document. The page heading is now a heading at the top of the text, and each image, each audio recording and each video is a block within the text, in the place where it was shown before. Each block is on a line of its own and is centered on that line, so an audio player that was shown where a line of text starts is now centered. A page heading that contained only spaces is left out; if the page then has nothing to show, it shows the name of the stage as its heading. A protocol with a page that shows a file that is no longer among the protocol's resources cannot be migrated: in the version of Architect that was used to make the protocol, add the file again or remove it from the page. A description that you had written for one of the separate pieces of text that the page used to contain is not kept. Participants never saw these descriptions.
- The form of an Ego Form, Per Alter Form, Per Alter Edge Form, Name Generator or Family Pedigree stage is now one piece of text, which you edit as a single document. Each question is a field within the text, in the order in which the form showed it. The forms of a Network Composer stage are unchanged.
- Protocols can now be written in multiple languages. Existing protocols are presumed to be in English. If your protocol is written in another language, change its default language on the Languages page in Architect.
- The screen that ends the interview is now a Finish Screen stage at the end of your protocol, so you can change its heading and text and translate them like the rest of your protocol.
- Encrypted attributes are no longer experimental: the Anonymisation interface can be added in Architect like any other interface.
- Attribute names can now use letters from any language, as well as spaces and punctuation.
- A protocol cannot be migrated while a prompt or question, the value of an option of an ordinal or categorical attribute, or the name of a node type, edge type or attribute is empty or contains only spaces, because there is no way to tell what it should be. This includes form field questions, the label given to a field of a Network Composer form, a Family Pedigree's prompt and nomination prompts, and the question a Categorical Bin stage asks participants to describe an answer that is not listed. Correct each in the version of Architect that was used to make the protocol, then open the protocol again.
- If an Anonymisation stage required a minimum passphrase length longer than its maximum, no participant could choose a passphrase, so both lengths are removed and the default minimum length applies.
- Ordinal and categorical option values must now be unique. Where existing options shared a value, the first is kept and the later ones are removed. Values are compared as written, except that a number and text that read the same, such as 1 and "1", count as the same value. If removing options leaves an attribute requiring more selections than it has options, that requirement is removed.
- The rules for ordinal and categorical option values are now stricter. Spaces at either end of a value are removed, each tab or line break inside it becomes a space, and its characters are stored in one standard Unicode form. Options whose values are then identical are merged as above, and skip logic, filters and node shapes are updated to the new value. Data already collected with the original protocol is not changed, so the answers in it keep the old option values.
- Several places that accepted empty text, or text made up only of spaces, now require some text:
  - On a Categorical Bin stage, the label of the bin for answers not listed must now contain some text. Where it contained only spaces, it now reads "Other".
  - On a Tie-Strength Census stage, the label of the option for declining to rate a relationship must now contain some text. Where it contained only spaces, it now reads "No relationship".
  - Some other text that participants see must now contain some text. Where it contained only spaces, the label of a Narrative preset now reads "Preset" followed by its position, such as "Preset 1"; the title of a Name Generator's form for adding a node now reads "Add" followed by the name of the node type, such as "Add Person", or "Add" alone. A text item on an Information stage that contained only spaces is removed, as is any hint, label at either end of a scale, or description of an image, audio or video that contained only spaces.
  - The name of a stage must now contain some text. Where it was empty or contained only spaces, it now reads "Stage" followed by the stage's position, such as "Stage 3".
  - The label of each option of a categorical, ordinal or Boolean attribute must now contain some text. Where it was empty or contained only spaces, it now shows the option's value; on a Boolean attribute it reads "Yes" for the true choice and "No" for the false one instead. Answers already recorded are not changed.
  - Other titles and labels that participants see must now contain some text. Where one was empty or contained only spaces, the title of a side panel on a Name Generator stage now reads "Panel" followed by its position, such as "Panel 1"; the label of a property shown on the cards of a Name Generator Roster stage, or used to sort them, now uses the name of its attribute; and the label of a condition on a Narrative Pedigree stage now uses the name of the attribute that records it, followed by a number if another condition on the stage already has that label.
- Skip logic and filters can no longer compare the answers to an encrypted attribute. Rules are checked without the participant's passphrase, so under schema 8 a rule like this only ever compared the encrypted text, never the answer. These rules are removed. Rules that only check whether an encrypted attribute is answered still work, so they are kept, except in a side panel that adds nodes from a data file. There they are removed, because no column of a data file can be stored in an encrypted attribute. Check the stages that used the removed rules.
- Under schema 8, rules about the participant in a filter were ignored during the interview. These rules are removed from the filters of stages, and from the filters of side panels that add nodes from a data file, because schema 9 does not allow them there. They are kept in the filters of side panels that list people who are already in the interview's network, and they are now checked during the interview, so these side panels may list different people than they did before.
- Where the migration removes rules from a filter or from skip logic, as described in this list, the other rules are kept and are combined in the same way as before. A filter that is left with no rules is removed, so it no longer limits what its stage or side panel shows. Skip logic that is left with no rules is removed, so it no longer hides or skips its stage.
- Family Pedigree stages are converted to the redesigned Family Pedigree:
  - The Family Pedigree answers for sex assigned at birth and for the kind of each relationship keep the values already recorded, but their labels change to the wording of the redesigned interface.
  - The old Family Pedigree always required two of the participant's parents. A converted Family Pedigree requires both of the participant's biological parents or, where it required recording grandparents, the family up to the grandparents, which also includes siblings, children, the other biological parent of each of the participant's children, aunts and uncles. Where it recommended recording grandparents, it now recommends recording the family up to the grandparents, so recording both parents becomes a recommendation rather than a requirement, because a stage has only one completeness setting. Only biological parents and gamete donors now count as parents; the old interface also counted adoptive parents and surrogates.
  - A new attribute, "relativesNotRecorded", is added for the people in every converted Family Pedigree, to record when a participant says someone has no siblings or no children, or does not know. If the person type already has an attribute with that name, the new attribute's name ends in a number instead, such as "relativesNotRecorded2".
  - Two Family Pedigree settings change because the redesigned interface does not use them as they were. Requiring the other biological parent of the participant's children is now part of every completeness setting from parents, siblings and children upwards, and that parent's own family is no longer required. The attribute for which gamete each parent gave is removed, because the interface now works the gamete out from sex assigned at birth; it stays in the codebook with any answers already recorded, but is no longer filled in.
  - The old Family Pedigree could write each person's relationship to the participant as English text. The redesigned interface records it in a categorical attribute with fixed values that do not depend on language, which a text attribute cannot hold, so a converted stage records no relationship. To keep recording it, for example to filter later stages to the participant's parents, choose or create a categorical attribute for it in the Family Pedigree stage in Architect. The old attribute stays in the codebook with any answers already recorded, but is no longer filled in.
  - A Family Pedigree cannot be converted if two of its answers use the same attribute: two nomination prompts, a nomination prompt and an additional person field, or the name and another answer. Each now needs an attribute of its own. Give each answer its own attribute in the version of Architect that was used to make the protocol, then open the protocol again.
  - A Family Pedigree stage's own wording is now part of the stage, so you can change it and translate it like the rest of your protocol: the question asking each person's name and its hint, and, where the family must be complete, the list of what is still needed. It starts with the wording that participants have always seen.
- A Narrative stage's filter now belongs to each of its presets, so each preset can show a different part of the network. A filter on an existing Narrative stage is copied to every preset of that stage, so each preset shows the same people as the stage did, except where the filter's rules are changed as described in this list.
- A Name Generator Roster stage now has a panel title, shown above the list of people participants choose from, so you can change it and translate it like the rest of your protocol. It starts with the heading that participants have always seen there, "Available to add".
- A Sociogram stage now places its nodes in one layout, which every prompt on the stage uses. A Sociogram whose prompts used different layout attributes is split into consecutive stages, one for each run of prompts that use the same layout attribute. Each new stage has the name and settings of the original, and skip logic that jumped to the original stage now jumps to the first of them.
- Layouts are no longer attributes of a node type. Each layout attribute becomes a layout with the same name, which any stage that places nodes can use for nodes of every type. Positions already recorded are kept. Where several node types shared one layout attribute, it becomes one layout. Where the name of a layout would be the same as the name of another layout or of a node attribute, or would give an export column the same name as one of theirs, the name of the node type is added to it, followed by a number if that name is also taken.
- Layout attributes of edge types and of the ego are removed, because only nodes can have positions and no stage could record one. Skip logic and filter rules that used these attributes are removed too.
- Each prompt of a Sociogram stage now has one task: positioning nodes, nominating nodes or connecting nodes. A prompt that let participants create edges becomes a connecting task, one that let participants highlight nodes becomes a nominating task, and any other becomes a positioning task. During a nominating or connecting task, participants can also position nodes, unless the prompt did not let them position nodes before. A prompt that did not let participants position nodes, highlight nodes or create edges only showed the network. It becomes a positioning task, so participants can now position nodes during it. A highlight that participants could not change is removed, because a Sociogram now highlights nodes only during a nominating task, to show which nodes the participant has nominated. The settings for repositioning nodes and for drawing on the canvas, which were not used on a Sociogram during the interview, are removed.
- A highlight on a Narrative preset can now show only a Boolean attribute, as a highlight on a Sociogram prompt does. A highlight of any other kind of attribute, or of an attribute that is no longer in the codebook, is removed, because it cannot be shown during the interview. Each highlight that remains keeps its label.
- On a One-to-Many Dyad Census stage, the setting that removes a node from the list after it has taken its turn as the focal node now belongs to each prompt. Each prompt of an existing stage has the setting that its stage had.
- A Dyad Census, Tie-Strength Census or One-to-Many Dyad Census stage no longer has a node type of its own. Instead, each prompt names the node types that it asks about, so the prompts of one stage can ask about different node types. Each prompt of an existing stage asks about the node type that its stage used.
- Text that is shown on a single line, such as the name of a stage, a prompt, a form field question and its hint, or the label of an answer, can no longer contain line breaks. Where it did, each line break, together with any spaces around it, is replaced by a single space.
- Every node type now has a label, which names each node of that type wherever it is shown during the interview. The label shows the answer to one of the node's Text attributes whose name contains "name". When attribute names are compared, capital and lower-case letters are treated as the same. An attribute called just "name" is tried first, then the others in the order of the codebook, and the label shows the answer to the first one that has an answer. If none of them has an answer, the label searches in the same way for Text attributes whose name contains "label". If neither search finds an answer, the label shows the word "Node" followed by the node's number, such as "Node 3". During the interview, this word is shown in the participant's language if Network Canvas supplies built-in wording for that language. For a participant who uses any other language, it is shown in another of the protocol's languages until it is translated in Architect's translation table. Earlier versions of Network Canvas may have shown the answer to another attribute instead, so some nodes may now be labeled differently. You can change the label of each node type in Architect.
- Each Name Generator Roster stage, and each side panel that adds nodes from a data file, now lists the columns of its data file that are stored on the nodes that the stage or side panel adds, and the attribute in which each column is stored. Columns that are not listed are not stored. A column whose heading is the name or the ID of an attribute of the stage's node type is stored in that attribute. If that attribute is encrypted, the column is not stored, because data files are not encrypted. In a CSV file, a heading can also consist of three parts in this order: the name or the ID of a categorical attribute of the stage's node type, then "_", then the value of one of the attribute's options, as in "Category_friend". A column with a heading of this kind is stored in the attribute that the first part of its heading names, and no new attribute is created for it. If a node's value in such a column is "true", in any letter case, the option that the last part of the heading names is selected for that node. A column with a heading of this kind is not read in this way if the last part of its heading is "x" or "y". It is also not read in this way if the data file has another column whose heading is only the name or the ID of the attribute that the first part of the three-part heading names, or if an earlier column of the file is already read as the same option of that attribute. A column that is not read in this way for one of these reasons is given a new attribute of its own instead, as described below. If a column contains a value that does not suit the type of the attribute in which the column is stored, such as a word in a column that is stored in a Number attribute, that value is not stored, and Architect shows a message about the column when you edit the stage. A column whose heading is the name or the ID of a layout attribute of the stage's node type is not listed, and neither is a column in a CSV file whose heading is that name or ID followed by "_x" or "_y". The values in these columns are stored as the positions of the nodes in the layout that replaces the layout attribute, and a setting that referred to one of these columns is removed. The protocol cannot be migrated if two of these columns in one data file give the same position, or the same coordinate of a position, in one layout attribute. It also cannot be migrated if the data files of a node type refer to two different layout attributes by the same name, because that name is the ID of one layout attribute and the name of the other. For each column whose heading is not the name or the ID of an attribute of the stage's node type, and that does not give the positions of nodes in a layout, a new attribute named after its heading is created, so the nodes keep the values in these columns. The new attribute is a Number if every value in the column is a number, a Date if every value is a date written as YYYY-MM-DD or every value is a month written as YYYY-MM, and Text otherwise. Empty values are not counted, and a column that has only empty values gets a Text attribute. If data files for the same node type have columns with the same heading, these columns are stored in one new attribute, and its type is chosen from the values in all of these columns. If the node type already has an attribute whose name is the same as the heading, or differs from the heading only in capital or lower-case letters, the new attribute's name ends in a number, such as "age 2". A column whose heading cannot be used as the name of an attribute is not stored. The card, sort and search settings of a Name Generator Roster stage now refer to these attributes, and a setting that referred to a column that is not stored is removed. A side panel also lists each column whose heading is the name of an attribute that one of the side panel's filter rules tests. A filter rule that tests an attribute in which no column can be stored, such as an encrypted attribute, is removed. A column that a setting or a filter rule refers to is listed even if the data file does not have it, so that the setting or rule works as it did before the migration. When you edit a stage that has one of these lists, Architect shows a message about each listed column that the data file does not have. For each of these columns, either remove the column from the list and change the settings or rules that refer to it, or choose a data file that has the column. The protocol cannot be migrated if a data file that a stage or side panel uses is not included in the protocol, or cannot be read as a CSV file or a JSON network file.
- Participants can now search a roster only by Text and Number attributes. If a Name Generator Roster stage was searched by an attribute of another type, such as a Categorical or Date attribute, that attribute is removed from its search settings. If the stage was searched only by such attributes, its search is turned off.
- Under schema 8, when a node was added from a data file and its value for a categorical attribute was a single option, such as "friend", that option was stored on its own, and a list of options was stored as a list. Schema 9 stores a single option as a list that contains only that option, in the same way as an answer that is given during the interview. Filter rules treat these two kinds of value differently. Under schema 8, an "includes" rule that names two or more options matched a single option that was any one of them, an "is exactly" rule that names one option never matched a single option, and a rule about the number of selected options counted a single option as no selected options. In each side panel that adds nodes from a data file, these rules are changed so that the side panel lists the same rows as before, unless the attribute's column in the data file contains lists. For example, a rule that "Category" includes "friend" and "family" becomes two rules, that "Category" includes "friend" and that "Category" includes "family", of which any one must match. If all of the filter's rules must match, the rule becomes two different rules: that "Category" excludes every option of the attribute other than "friend" and "family", and that "Category" has an answer. Any rule that matched every row is removed, and if only one of the rules of the filter that contains such a rule had to match, that whole filter is removed, because it listed every row. Any rule that matched no row is also removed, because schema 9 has no rule that matches no row. A side panel that listed no rows because of such a rule may therefore now list rows. Other filters and skip logic are not changed, and neither are the filters of side panels whose data file contains lists for the attribute. These rules now compare the answers of nodes that were added from a data file in the same way as answers that are given during the interview. On a Name Generator Roster stage whose cards are sorted by such an attribute, the cards whose value is a single option are now sorted in the order of the attribute's options. Under schema 8, these cards were sorted as if they had no answer, so they were placed after the cards whose value was a list.`,
  migrate: migrateDocument,
});

export default migrationV8toV9;
