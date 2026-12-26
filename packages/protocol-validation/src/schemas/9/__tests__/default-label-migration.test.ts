import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { readableDataFiles } from '../../../__tests__/dataFiles.ts';
import { escapeMessageText } from '../../../localization/messageSyntax.ts';
import { migrateProtocol } from '../../../migration/migrate-protocol.ts';
import { valueAt } from '../../../utils/protocolObjectIdRewrite.ts';
import {
  DEFAULT_NODE_LABEL,
  defaultNodeLabel,
  englishNodeLabelWording,
} from '../default-node-label.ts';
import { dynamicValueNameFor } from '../dynamic-value-names.ts';
import { completeProtocol } from './complete-localized-protocol.ts';
import ecoGeneticTemplate from './fixtures/eco-genetic-relationship-maps.schema-8.json';
import { asSchema8Protocol } from './schema-8-protocol.ts';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The starting Label in English, as the migration writes it. */
const startingLabel = () => defaultNodeLabel(englishNodeLabelWording('en'));

const nodeTypesOf = (protocol: unknown): [string, unknown][] => {
  const types = valueAt(protocol, ['codebook', 'node']);
  return isRecord(types) ? Object.entries(types) : [];
};

describe('the starting label, in the 8 to 9 migration', () => {
  it('is written into every node type', () => {
    const document = asSchema8Protocol(completeProtocol());
    expect(nodeTypesOf(document).length).toBeGreaterThan(1);
    for (const [, definition] of nodeTypesOf(document)) {
      expect(isRecord(definition) && 'label' in definition).toBe(false);
    }

    const migrated = migrateProtocol(document, 9, readableDataFiles(document));

    expect(nodeTypesOf(migrated)).toHaveLength(nodeTypesOf(document).length);
    for (const [, definition] of nodeTypesOf(migrated)) {
      expect(definition).toMatchObject(startingLabel());
    }
  });

  it('is written into the node type of a converted Family Pedigree', () => {
    const migrated = migrateProtocol(
      structuredClone(ecoGeneticTemplate),
      9,
      readableDataFiles(ecoGeneticTemplate),
    );
    const pedigree = (migrated.stages as unknown[]).find(
      (stage) => isRecord(stage) && stage.type === 'FamilyPedigree',
    );
    const type = valueAt(pedigree, ['subject', 'types', 0]);

    expect(typeof type).toBe('string');
    expect(valueAt(migrated, ['codebook', 'node', String(type)])).toMatchObject(
      startingLabel(),
    );
  });

  it('stores the starting label in English, and the definitions it reads', () => {
    const document = asSchema8Protocol(completeProtocol());
    const migrated = migrateProtocol(document, 9, readableDataFiles(document));
    const { label, conditions, functions } = startingLabel();
    for (const [, definition] of nodeTypesOf(migrated)) {
      expect(valueAt(definition, ['label'])).toEqual(label);
      expect(valueAt(definition, ['conditions'])).toMatchObject(conditions);
      expect(valueAt(definition, ['functions'])).toMatchObject(functions);
    }
  });

  // Schema 8 accepted any key in the codebook. None of these had a meaning.
  it('removes what a schema 8 file has under the names of schema 9 definitions', () => {
    const document = asSchema8Protocol(completeProtocol());
    const stray = {
      dynamicAttributes: { a: { name: 'A', type: 'nonsense' } },
      conditions: { b: { rules: 'nonsense' } },
      functions: { c: { function: 'nonsense' } },
    };
    const codebook: unknown = valueAt(document, ['codebook']);
    if (!isRecord(codebook)) throw new Error('No codebook');
    const entitiesOf = (protocol: unknown): unknown[] => [
      ...(['node', 'edge'] as const).flatMap((entity) => {
        const types = valueAt(protocol, ['codebook', entity]);
        return isRecord(types) ? Object.values(types) : [];
      }),
      valueAt(protocol, ['codebook', 'ego']),
    ];
    const entities = entitiesOf(document);
    expect(entities.length).toBeGreaterThan(3);
    for (const entity of entities) {
      if (!isRecord(entity)) throw new Error('No definition');
      Object.assign(entity, structuredClone(stray));
    }
    codebook.interview = structuredClone(stray);

    const migrated = migrateProtocol(document, 9, readableDataFiles(document));

    expect(valueAt(migrated, ['codebook'])).not.toHaveProperty('interview');
    const { conditions, functions } = startingLabel();
    for (const entity of entitiesOf(migrated)) {
      expect(entity).not.toHaveProperty('dynamicAttributes');
      const isNode = isRecord(entity) && 'label' in entity;
      expect(valueAt(entity, ['conditions'])).toEqual(
        isNode ? conditions : undefined,
      );
      expect(valueAt(entity, ['functions'])).toEqual(
        isNode ? functions : undefined,
      );
    }
  });

  it('turns nothing in schema 8 text into conditional text: text that looks like an ICU select stays as written', () => {
    const document = asSchema8Protocol(completeProtocol());
    const select =
      '{gender, select, female {Is she} other {Is this person}} here?';
    const firstNameGenerator = (protocol: { stages: unknown[] }) =>
      protocol.stages.find(
        (stage) => isRecord(stage) && stage.type === 'NameGenerator',
      );
    const prompts = valueAt(firstNameGenerator(document), ['prompts']);
    if (!Array.isArray(prompts) || !isRecord(prompts[0])) {
      throw new Error('No prompt');
    }
    prompts[0].text = select;

    const migrated = migrateProtocol(document, 9, readableDataFiles(document));

    expect(
      valueAt(firstNameGenerator(migrated), ['prompts', 0, 'text']),
    ).toEqual({ en: escapeMessageText(select) });
    expect(escapeMessageText(select)).not.toBe(select);
  });
});

/**
 * The repository's own protocols, whose node types the design (§7.2) checked
 * the starting Label against: the development and sample protocols and every
 * template. They are read by path, as packages/protocols is a data package.
 */
const protocolsRoot = path.resolve(
  import.meta.dirname,
  '../../../../../protocols',
);
const templateRoot = path.join(protocolsRoot, 'templates');
const corpus = [
  'development',
  'sample',
  ...readdirSync(templateRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join('templates', entry.name))
    .toSorted(),
];

type Variable = { name: string; type: string };

const nameOf = (definition: unknown): string | undefined => {
  const name = valueAt(definition, ['name']);
  return typeof name === 'string' ? name : undefined;
};

const variablesOf = (definition: unknown): [string, Variable][] => {
  const variables = valueAt(definition, ['variables']);
  if (!isRecord(variables)) return [];
  return Object.entries(variables).flatMap(([id, variable]) =>
    isRecord(variable) &&
    typeof variable.name === 'string' &&
    typeof variable.type === 'string'
      ? [[id, { name: variable.name, type: variable.type }]]
      : [],
  );
};

// A node with an answer to every attribute that can label it: text answered
// with text, and numbers with a number.
const answerOf = ({ type }: Variable): string | number | undefined => {
  if (type === 'text') return 'answer';
  if (type === 'number') return 1;
  return undefined;
};

/**
 * The attribute that the interview's label heuristic chose before schema 9
 * (`getNodeLabelAttribute`), on a node that answers every attribute: one
 * named "name", then the first whose name contains "name", then the first
 * text attribute. (Its third step read a data file's columns, which the
 * roster mapping now declares as attributes.)
 */
const heuristicChoice = (variables: [string, Variable][]) => {
  const answered = variables.filter(
    ([, variable]) => answerOf(variable) !== undefined,
  );
  return (
    answered.find(([, { name }]) => name.toLowerCase() === 'name')?.[0] ??
    answered.find(([, { name }]) => /name/i.test(name))?.[0] ??
    answered.find(([, { type }]) => type === 'text')?.[0]
  );
};

/**
 * The attribute that the starting Label shows on a node that answers every
 * attribute, read from the definition: the first version whose Find
 * attribute has an answer. Find attribute looks among text attributes whose
 * name contains its text, ignoring case, one named exactly that first
 * (`functions.ts`).
 */
const defaultLabelChoice = (variables: [string, Variable][]) => {
  const { conditions, functions, argumentNames } = DEFAULT_NODE_LABEL;
  // The wording shows a name if the node has one, and a label otherwise.
  for (const argument of [argumentNames.hasName, argumentNames.hasLabel]) {
    const condition = Object.entries(conditions).find(
      ([id]) =>
        dynamicValueNameFor({ kind: 'condition', conditionId: id }) ===
        argument,
    )?.[1];
    const [rule] = condition?.rules ?? [];
    const use =
      rule?.type === 'function' ? functions[rule.options.function] : undefined;
    if (use?.function !== 'findAttribute' || !('text' in use.search))
      throw new Error('Not Find attribute with a text search');
    const search = use.search.text.toLowerCase();
    const candidates = variables.filter(
      ([, { name, type }]) =>
        type === 'text' && name.toLowerCase().includes(search),
    );
    const chosen =
      candidates.find(([, { name }]) => name.toLowerCase() === search) ??
      candidates[0];
    if (chosen !== undefined) return chosen[0];
  }
  return undefined;
};

describe("the starting label on the repository's protocols", () => {
  const types = corpus.flatMap((source) => {
    const protocol: unknown = JSON.parse(
      readFileSync(path.join(protocolsRoot, source, 'protocol.json'), 'utf8'),
    );
    return nodeTypesOf(protocol).map(([type, definition]) => ({
      source,
      type: nameOf(definition) ?? type,
      variables: variablesOf(definition),
    }));
  });

  it('covers the 18 node types that the design checked', () => {
    expect(types).toHaveLength(18);
  });

  it.each(types)(
    '$source $type is labelled by the attribute that the old heuristic chose',
    ({ variables }) => {
      const chosen = defaultLabelChoice(variables);
      expect(chosen).toBeDefined();
      expect(chosen).toBe(heuristicChoice(variables));
    },
  );
});
