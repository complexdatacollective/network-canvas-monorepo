import { describe, expect, it } from 'vitest';

import {
  collectLocalizedStringFields,
  findDynamicValueProblems,
  type MessageNode,
  messageStructure,
  readConditionalText,
  SUPPLIED_LANGUAGES,
  SUPPLIED_TEXTS,
  withDefaultNodeLabel,
} from '@codaco/protocol-validation';

import {
  SUPPLIED_WORDING,
  suppliedInterfaceText,
  suppliedStageText,
} from '../suppliedWording';

// What a text may and must show is its field's to declare, in the schema: the
// site it sits at and the contextual values its binding gives it. The
// interview's wording is held to the declaration like anyone's: each
// language's catalogue, for each text, must be text the schema accepts in
// that field, and text that its site accepts, every value its binding
// requires included.

const setAt = (
  target: Record<string, unknown>,
  path: readonly string[],
  value: unknown,
) => {
  let node = target;
  for (const key of path.slice(0, -1)) {
    const next = node[key];
    if (typeof next === 'object' && next !== null) {
      node = next as Record<string, unknown>;
    } else {
      const made: Record<string, unknown> = {};
      node[key] = made;
      node = made;
    }
  }
  const last = path.at(-1);
  if (last !== undefined) node[last] = value;
};

/** Every language Network Canvas words a text in: the supplied ones, and each variant. */
const WORDED_LANGUAGES = [
  ...new Set([
    ...SUPPLIED_LANGUAGES,
    ...SUPPLIED_TEXTS.flatMap(({ variants }) => variants ?? []),
  ]),
];

const STAGE_TYPES = [
  ...new Set(
    SUPPLIED_TEXTS.flatMap((text) =>
      text.kind === 'stageSetting' ? [text.stageType] : [],
    ),
  ),
];

/**
 * The starting Label, as Network Canvas words it in `locale`, where it words
 * it there: in a supplied language, or in a variant that the schema lists
 * for it.
 */
const startingLabelIn = (locale: string) => {
  const text = SUPPLIED_TEXTS.find(({ kind }) => kind === 'nodeLabel');
  if (text === undefined) return undefined;
  if (
    !SUPPLIED_LANGUAGES.includes(locale) &&
    !(text.variants ?? []).includes(locale)
  ) {
    return undefined;
  }
  return SUPPLIED_WORDING[locale]?.[text.wording];
};

/**
 * A protocol holding every text Network Canvas words, as it words it in
 * `locale`, so each text sits in the field the schema declares for it: the
 * starting Label as the Label of a node type.
 */
const protocolWordedIn = (locale: string) => {
  const localization = { defaultLocale: locale, locales: [locale] };
  const interfaceText: Record<string, unknown> = {};
  for (const text of SUPPLIED_TEXTS) {
    if (text.kind !== 'interfaceText') continue;
    const value = suppliedInterfaceText(text.group, text.key, localization);
    if (value !== undefined && Object.keys(value).length > 0) {
      setAt(interfaceText, [text.group, text.key], value);
    }
  }
  const startingLabel = startingLabelIn(locale);
  return {
    schemaVersion: 9,
    localization,
    interfaceText,
    codebook: {
      node:
        startingLabel === undefined
          ? {}
          : {
              person: withDefaultNodeLabel(
                {
                  name: 'Person',
                  color: 'node-color-seq-1',
                  shape: { default: 'circle' },
                },
                { [locale]: startingLabel },
              ),
            },
    },
    stages: STAGE_TYPES.map((type) => {
      const stage: Record<string, unknown> = { id: type, type };
      for (const { path, value } of suppliedStageText(type, localization)) {
        if (Object.keys(value).length > 0) setAt(stage, path, value);
      }
      return stage;
    }),
  };
};

const fieldsWordedIn = (locale: string) =>
  collectLocalizedStringFields(protocolWordedIn(locale)).map((field) => ({
    ...field,
    site: field.path.join('.'),
  }));

/** Every switch of a message, at any depth. */
const switchesIn = (nodes: readonly MessageNode[]): MessageNode[] =>
  nodes.flatMap((node) =>
    node.kind === 'switch'
      ? [
          node,
          ...node.versions.flatMap(({ nodes: inner }) => switchesIn(inner)),
        ]
      : [],
  );

describe('the contextual values Network Canvas’s wording must show', () => {
  it('reaches every text Network Canvas words, in the field the schema declares for it', () => {
    const sites = fieldsWordedIn('en').map(({ site }) => site);
    // Each stage type holds its settings once, and a setting two types share
    // is a field of each.
    expect(sites).toHaveLength(SUPPLIED_TEXTS.length);
    expect(sites).toContain('interfaceText.validation.minLength');
    expect(sites).toContain('codebook.node.person.label');
    expect(sites).toContain(
      `stages.${STAGE_TYPES.indexOf('FamilyPedigree')}.wording.connectParent`,
    );
    expect(sites).toContain(
      `stages.${STAGE_TYPES.indexOf('FamilyPedigree')}.completeness.itemText.parents.listItem`,
    );
    expect(sites).toContain(
      `stages.${STAGE_TYPES.indexOf('NameGenerator')}.minNodesNotice`,
    );
    expect(sites).toContain(
      `stages.${STAGE_TYPES.indexOf('NarrativePedigree')}.conditionText.snapshotInheritance`,
    );
    const bound = fieldsWordedIn('en').filter(
      ({ contextualValues }) => contextualValues !== undefined,
    );
    expect(bound.length).toBeGreaterThan(60);
    // Every built-in wording field sits at a site, so that it is edited with
    // the standard editor and resolved as any other text.
    expect(
      fieldsWordedIn('en').filter(
        ({ dynamicValues }) => dynamicValues === undefined,
      ),
    ).toEqual([]);
  });

  it.each(WORDED_LANGUAGES)(
    'is text the schema and its site accept, showing every value it must, in %s',
    (locale) => {
      const fields = fieldsWordedIn(locale);
      // A variant words only the texts the schema lists it for.
      expect(fields.length).toBeGreaterThan(0);
      if (SUPPLIED_LANGUAGES.includes(locale)) {
        expect.soft(fields).toHaveLength(SUPPLIED_TEXTS.length);
      }
      for (const { site, value, schema } of fields) {
        const message = value[locale];
        expect(message, site).toBeTypeOf('string');
        if (message === undefined) continue;
        expect(schema.safeParse(value).success, `${site}: ${message}`).toBe(
          true,
        );
        // Every choice is logic that the editor's Logic tool opens.
        const structure = messageStructure(message);
        const nodes = 'nodes' in structure ? structure.nodes : [];
        for (const node of switchesIn(nodes)) {
          if (node.kind !== 'switch') continue;
          expect(
            readConditionalText(node),
            `${site}: ${message}`,
          ).toBeDefined();
        }
      }
      // Each text's site, with its binding: the values it shows and chooses
      // by, and those it must show.
      const protocol = protocolWordedIn(locale);
      expect(
        findDynamicValueProblems(
          { codebook: protocol.codebook, stages: protocol.stages },
          fieldsWordedIn(locale),
        ),
      ).toEqual([]);
    },
  );
});
