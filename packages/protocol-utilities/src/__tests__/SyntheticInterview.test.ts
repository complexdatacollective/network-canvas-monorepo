import { describe, expect, expectTypeOf, it } from 'vitest';

import {
  collectProtocolObjectIds,
  isEntityTypeId,
  isProtocolObjectId,
  isVariableId,
  PEDIGREE_DEFAULT_GENDER_IDENTITIES,
  PEDIGREE_RELATIONSHIP_KIND_OPTIONS,
  PEDIGREE_SEX_ASSIGNED_AT_BIRTH_OPTIONS,
  stageSchema,
  validateProtocol,
  analyzeProtocolLocalization,
  assetBlocksInMarkdown,
  CurrentProtocolSchema,
  dynamicMessageParts,
  dynamicValueNameFor,
  escapeMessageText,
  defaultNodeLabel,
  englishNodeLabelWording,
  isEmailAddress,
  type LocalizedString,
  messageText,
} from '@codaco/protocol-validation';
import { formOf } from '@codaco/protocol-validation/testing';
import {
  NcNetworkSchema,
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  isUnanswered,
  type NcNetwork,
} from '@codaco/shared-consts';

import { generateNetwork } from '../generateNetwork.ts';
import { SyntheticDataConstraintError } from '../generateNetwork/constraints/error.ts';
import {
  DEFAULT_SYNTHETIC_SEED,
  SyntheticInterview,
} from '../SyntheticInterview.ts';
import type {
  AddStageInputFor,
  FilterInput,
  StageSubjectInput,
} from '../types.ts';
import { ENGLISH_FORMS } from './englishForms.ts';

const anObjectId = expect.toSatisfy(isProtocolObjectId);

/** The id of a use of Number of edges, as a stage's `functions` stores it. */
const NUMBER_OF_EDGES = '0d4f7a6e-2b1c-4c3d-8e5f-9a0b1c2d3e4f';
const numberOfEdges = {
  [NUMBER_OF_EDGES]: { function: 'numberOfEdges', about: 'node' },
} as const;

/**
 * Validates a built protocol against the current schema. The builder emits the
 * interview payload's `id` and `assets` in place of a protocol file's `name`.
 */
function validateSynthetic(
  protocol: ReturnType<SyntheticInterview['getProtocol']>,
) {
  const { id: _id, assets: _assets, ...file } = protocol;
  return validateProtocol({
    ...file,
    name: 'Synthetic protocol',
  } as unknown as Parameters<typeof validateProtocol>[0]);
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** The type of one variable of an entity type in a built codebook section. */
function variableType(
  entities: Record<string, unknown>,
  entityType: string,
  variable: string,
) {
  const definition = entities[entityType];
  if (!isRecord(definition) || !isRecord(definition.variables))
    return undefined;
  const entry = definition.variables[variable];
  return isRecord(entry) ? entry.type : undefined;
}

/** The type of one variable of the node type a built stage is about. */
function subjectVariableType(
  nodes: Record<string, unknown>,
  stage: Record<string, unknown>,
  variable: unknown,
) {
  const types = isRecord(stage.subject) ? stage.subject.types : undefined;
  const subjectType = Array.isArray(types) ? types[0] : undefined;
  return typeof subjectType === 'string' && typeof variable === 'string'
    ? variableType(nodes, subjectType, variable)
    : undefined;
}

describe('SyntheticInterview', () => {
  describe('determinism', () => {
    it('uses the shared synthetic seed by default', () => {
      const implicit = new SyntheticInterview();
      const explicit = new SyntheticInterview(DEFAULT_SYNTHETIC_SEED);

      implicit.addStage('Sociogram', { initialNodes: { count: 5 } });
      explicit.addStage('Sociogram', { initialNodes: { count: 5 } });

      expect(implicit.getInterviewPayload()).toEqual(
        explicit.getInterviewPayload(),
      );
    });

    it('produces identical protocol output for the same seed', () => {
      const a = new SyntheticInterview(42);
      const b = new SyntheticInterview(42);

      a.addStage('Sociogram');
      b.addStage('Sociogram');

      expect(a.getProtocol()).toEqual(b.getProtocol());
    });

    it('produces identical network output for the same seed', () => {
      const a = new SyntheticInterview(42);
      const b = new SyntheticInterview(42);

      const stageA = a.addStage('Sociogram', { initialNodes: { count: 5 } });
      stageA.addPrompt();

      const stageB = b.addStage('Sociogram', { initialNodes: { count: 5 } });
      stageB.addPrompt();

      const network = a.getNetwork();
      expect(network).toEqual(b.getNetwork());
      expect(NcNetworkSchema.parse(network)).toStrictEqual(network);
    });

    it('produces different output for different seeds', () => {
      const a = new SyntheticInterview(1);
      const b = new SyntheticInterview(2);

      a.addStage('Sociogram', { initialNodes: { count: 3 } });
      b.addStage('Sociogram', { initialNodes: { count: 3 } });

      expect(a.getProtocol().id).not.toBe(b.getProtocol().id);

      const netA = a.getNetwork();
      const netB = b.getNetwork();
      expect(netA.nodes[0]![entityPrimaryKeyProperty]).not.toBe(
        netB.nodes[0]![entityPrimaryKeyProperty],
      );
    });
  });

  describe('auto-creation', () => {
    it('auto-creates node type when adding a stage without subject', () => {
      const si = new SyntheticInterview();
      si.addStage('Sociogram');

      const protocol = si.getProtocol();
      const nodeTypeIds = Object.keys(protocol.codebook.node);
      expect(nodeTypeIds).toHaveLength(1);
    });

    it('reuses existing node type for subsequent stages', () => {
      const si = new SyntheticInterview();
      si.addStage('Sociogram');
      si.addStage('Narrative');

      const protocol = si.getProtocol();
      const nodeTypeIds = Object.keys(protocol.codebook.node);
      expect(nodeTypeIds).toHaveLength(1);
    });

    it('auto-creates a layout for a Sociogram', () => {
      const si = new SyntheticInterview();
      const stage = si.addStage('Sociogram');
      stage.addPrompt();

      const protocol = si.getProtocol();
      const stageConfig = protocol.stages[0] as Record<string, unknown>;
      expect(Object.keys(protocol.codebook.layouts ?? {})).toEqual([
        stageConfig.layout,
      ]);
    });

    it('getNetwork writes positions for layouts', () => {
      const si = new SyntheticInterview();
      const person = si.addNodeType({ name: 'Person' });
      const place = si.addNodeType({ name: 'Place' });
      const layout = si.addLayout({ name: 'map' });
      si.addStage('Sociogram', {
        subject: { entity: 'node', types: [person.id] },
        layout: layout.id,
        initialNodes: { count: 2 },
      });
      si.addStage('NameGenerator', {
        subject: { entity: 'node', types: [place.id] },
        initialNodes: { count: 1 },
      });

      const nodes = si.getNetwork().nodes;
      const positionOf = (type: string) =>
        nodes
          .filter((node) => node.type === type)
          .map((node) => node[entityAttributesProperty][layout.id]);
      expect(positionOf(person.id)).toEqual([
        expect.objectContaining({ x: expect.any(Number) }),
        expect.objectContaining({ y: expect.any(Number) }),
      ]);
      expect(positionOf(place.id)).toEqual([undefined]);
    });

    it('getNetwork writes positions for the layouts a Narrative preset shows', () => {
      const si = new SyntheticInterview();
      const person = si.addNodeType({ name: 'Person' });
      const layout = si.addLayout({ name: 'story' });
      si.addStage('NameGenerator', {
        subject: { entity: 'node', types: [person.id] },
        initialNodes: { count: 2 },
      });
      si.addStage('Narrative', {
        subject: { entity: 'node', types: [person.id] },
      }).addPreset({ layout: layout.id });

      expect(
        si
          .getNetwork()
          .nodes.map((node) => node[entityAttributesProperty][layout.id]),
      ).toEqual([
        expect.objectContaining({ x: expect.any(Number) }),
        expect.objectContaining({ x: expect.any(Number) }),
      ]);
    });

    it('auto-creates edge type for Sociogram prompt with edges.create=true', () => {
      const si = new SyntheticInterview();
      const stage = si.addStage('Sociogram');
      stage.addPrompt({ edges: { create: true } });

      const protocol = si.getProtocol();
      const edgeTypeIds = Object.keys(protocol.codebook.edge);
      expect(edgeTypeIds).toHaveLength(1);
    });

    it('auto-creates boolean variable for highlight=true', () => {
      const si = new SyntheticInterview();
      const stage = si.addStage('Sociogram');
      stage.addPrompt({ highlight: [{ variable: true }] });

      const protocol = si.getProtocol();
      const nodeTypeId = Object.keys(protocol.codebook.node)[0]!;
      const nodeType = protocol.codebook.node[nodeTypeId] as Record<
        string,
        unknown
      >;
      const variables = nodeType.variables as Record<string, { type: string }>;
      const boolVars = Object.values(variables).filter(
        (v) => v.type === 'boolean',
      );
      expect(boolVars).toHaveLength(1);
    });
  });

  describe('manual codebook', () => {
    it('creates node type with custom name and color', () => {
      const si = new SyntheticInterview();
      const handle = si.addNodeType({
        name: 'Organization',
        color: 'node-color-seq-3',
      });

      const protocol = si.getProtocol();
      const nodeType = protocol.codebook.node[handle.id] as Record<
        string,
        unknown
      >;
      expect(nodeType.name).toBe('Organization');
      expect(nodeType.color).toBe('node-color-seq-3');
    });

    it('labels every node type with the starting Label, in English in the default language', () => {
      const si = new SyntheticInterview();
      const person = si.addNodeType({ name: 'Person' });
      const place = si.addNodeType({ name: 'Place' });

      const protocol = si.getProtocol();
      const startingLabel = defaultNodeLabel(
        englishNodeLabelWording(protocol.localization.defaultLocale),
      );
      const { node } = protocol.codebook;
      expect(node[person.id]).toMatchObject(startingLabel);
      expect(node[place.id]).toMatchObject(startingLabel);
    });

    it('gives a node type its own Label, with the conditions and functions that it reads', async () => {
      const si = new SyntheticInterview();
      const person = si.addNodeType({ name: 'Person' });
      const close = person.addVariable({ type: 'boolean', name: 'close' });
      const IS_CLOSE = '0b1f4c2e-6a7d-4e8f-9a0b-1c2d3e4f5a6b';
      const INITIALS = '1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f';
      const name = (spec: Parameters<typeof dynamicValueNameFor>[0]) =>
        `{${dynamicValueNameFor(spec)}}`;
      const text = {
        'en-US': `{${dynamicValueNameFor({ kind: 'condition', conditionId: IS_CLOSE })}, select, true {Close: ${name({ kind: 'function', id: INITIALS })}} other {${name({ kind: 'function', id: INITIALS })}}}`,
      };
      const [nameVariable] = si.getVariableIds(person.id);
      person.setLabel({
        text,
        conditions: {
          [IS_CLOSE]: {
            about: 'node',
            rules: [
              {
                id: 'close',
                type: 'node',
                options: {
                  type: person.id,
                  attribute: close.id,
                  operator: 'EXACTLY',
                  value: true,
                },
              },
            ],
          },
        },
        functions: {
          [INITIALS]: {
            function: 'initials',
            from: {
              value: dynamicValueNameFor({
                kind: 'attribute',
                role: 'node',
                variableId: nameVariable!,
              }),
            },
          },
        },
      });
      si.addStage('DyadCensus').addPrompt({
        text: 'Who?',
        nodeTypes: [person.id],
      });

      const protocol = si.getProtocol();
      const definition = protocol.codebook.node[person.id] as Record<
        string,
        unknown
      >;
      expect(definition.label).toEqual(text);
      expect(definition.conditions).toEqual({
        [IS_CLOSE]: expect.objectContaining({
          rules: [expect.objectContaining({ id: anObjectId, type: 'node' })],
        }),
      });
      expect(Object.keys(definition.functions as object)).toEqual([INITIALS]);
      const result = await validateSynthetic(protocol);
      expect(result.error?.issues ?? []).toEqual([]);

      person.setDefaultLabel();
      expect(si.getProtocol().codebook.node[person.id]).toMatchObject(
        defaultNodeLabel(
          englishNodeLabelWording(protocol.localization.defaultLocale),
        ),
      );
    });

    it('writes the uses of functions that a stage’s text shows', async () => {
      const si = new SyntheticInterview();
      const person = si.addNodeType({ name: 'Person' });
      const PEOPLE = '2d3e4f5a-6b7c-4d8e-9f0a-1b2c3d4e5f6a';
      const functions = {
        [PEOPLE]: { function: 'numberOfNodes' as const, nodeType: person.id },
      };
      si.addStage('DyadCensus', { functions }).addPrompt({
        nodeTypes: [person.id],
        text: {
          'en-US': `You have named {${dynamicValueNameFor({ kind: 'function', id: PEOPLE })}} people.`,
        },
      });

      const protocol = si.getProtocol();
      expect((protocol.stages[0] as Record<string, unknown>).functions).toEqual(
        functions,
      );
      const result = await validateSynthetic(protocol);
      expect(result.error?.issues ?? []).toEqual([]);
    });

    it('adds variables to node type', () => {
      const si = new SyntheticInterview();
      const nt = si.addNodeType();
      const varRef = nt.addVariable({ type: 'number', name: 'Age' });

      const protocol = si.getProtocol();
      const nodeType = protocol.codebook.node[nt.id] as Record<string, unknown>;
      const variables = nodeType.variables as Record<
        string,
        { name: string; type: string }
      >;
      expect(variables[varRef.id]).toEqual(
        expect.objectContaining({ name: 'Age', type: 'number' }),
      );
    });

    it('infers variable type from component', () => {
      const si = new SyntheticInterview();
      const nt = si.addNodeType();
      const varRef = nt.addVariable({ component: 'RadioGroup' });

      const protocol = si.getProtocol();
      const nodeType = protocol.codebook.node[nt.id] as Record<string, unknown>;
      const variables = nodeType.variables as Record<
        string,
        { type: string; options: unknown[] }
      >;
      expect(variables[varRef.id]!.type).toBe('ordinal');
      expect(variables[varRef.id]!.options).toHaveLength(5);
    });

    it('auto-generates options for categorical variables', () => {
      const si = new SyntheticInterview();
      const nt = si.addNodeType();
      const varRef = nt.addVariable({ component: 'CheckboxGroup' });

      const protocol = si.getProtocol();
      const nodeType = protocol.codebook.node[nt.id] as Record<string, unknown>;
      const variables = nodeType.variables as Record<
        string,
        { type: string; options: unknown[] }
      >;
      expect(variables[varRef.id]!.type).toBe('categorical');
      expect(variables[varRef.id]!.options).toHaveLength(4);
    });

    it('keys every type and variable by a UUID, the same for the same seed and calls', () => {
      const build = (seed: number) => {
        const si = new SyntheticInterview(seed);
        const person = si.addNodeType({ name: 'Person' });
        const place = si.addNodeType({ name: 'Place' });
        const knows = si.addEdgeType({ name: 'Knows' });
        return {
          person: person.id,
          place: place.id,
          knows: knows.id,
          age: person.addVariable({ type: 'number', name: 'Age' }).id,
          personCode: person.addVariable({ id: 'code', name: 'Code' }).id,
          placeCode: place.addVariable({ id: 'code', name: 'Code' }).id,
          since: knows.addVariable({ type: 'datetime', name: 'Since' }).id,
          mood: si.addEgoVariable({ name: 'Mood' }).id,
        };
      };

      const ids = build(7);
      for (const id of [ids.person, ids.place, ids.knows]) {
        expect(id).toSatisfy(isEntityTypeId);
      }
      for (const id of [
        ids.age,
        ids.personCode,
        ids.placeCode,
        ids.since,
        ids.mood,
      ]) {
        expect(id).toSatisfy(isVariableId);
      }
      // A label the caller gives names the variable within its own type.
      expect(ids.personCode).not.toBe(ids.placeCode);
      expect(build(7)).toEqual(ids);
      expect(build(8).person).not.toBe(ids.person);
    });

    it('creates an edge type that is directed and limits the node types it connects', () => {
      const si = new SyntheticInterview();
      const person = si.addNodeType({ name: 'Person' });
      const place = si.addNodeType({ name: 'Place' });
      const visits = si.addEdgeType({
        name: 'Visits',
        directed: true,
        endpointRules: [{ sourceType: person.id, targetType: place.id }],
      });
      const knows = si.addEdgeType({ name: 'Knows' });

      const { codebook } = si.getProtocol();
      expect(codebook.edge?.[visits.id]).toEqual(
        expect.objectContaining({
          directed: true,
          endpointRules: [{ sourceType: person.id, targetType: place.id }],
        }),
      );
      expect(Object.keys(codebook.edge?.[knows.id] ?? {})).not.toEqual(
        expect.arrayContaining(['directed']),
      );
      expect(Object.keys(codebook.edge?.[knows.id] ?? {})).not.toEqual(
        expect.arrayContaining(['endpointRules']),
      );
    });

    it('keeps a variable id the caller gives as a UUID', () => {
      const si = new SyntheticInterview();
      const nt = si.addNodeType();
      const id = '0e1c9a52-4b7d-4c3e-8f21-6a5d3b9c7e10';
      expect(nt.addVariable({ id, name: 'Kept' }).id).toBe(id);
    });
  });

  describe('NameGenerator', () => {
    it('creates form fields that auto-create variables', () => {
      const si = new SyntheticInterview();
      si.addStage('NameGenerator', {
        form: {
          fields: [{ component: 'Text' }, { component: 'Number' }],
        },
      });

      const protocol = si.getProtocol();
      const stageConfig = protocol.stages[0] as Record<string, unknown>;
      const form = stageConfig.form as {
        fields: { variable: string }[];
      };
      expect(form.fields).toHaveLength(2);
      // The strict form schemas reject field-level `component`; the control
      // is resolved from the codebook variable instead.
      expect(form.fields[0]).not.toHaveProperty('component');
      expect(form.fields[1]).not.toHaveProperty('component');

      // Variables should exist in codebook, carrying the component
      const nodeTypeId = Object.keys(protocol.codebook.node)[0]!;
      const nodeType = protocol.codebook.node[nodeTypeId] as Record<
        string,
        unknown
      >;
      const variables = nodeType.variables as Record<
        string,
        { type: string; component?: string }
      >;
      const varTypes = Object.values(variables).map((v) => v.type);
      expect(varTypes).toContain('text');
      expect(varTypes).toContain('number');
      const components = Object.values(variables).map((v) => v.component);
      expect(components).toContain('Text');
      expect(components).toContain('Number');
    });

    it('supports addFormField on stage handle', () => {
      const si = new SyntheticInterview();
      const stage = si.addStage('NameGenerator');
      stage.addFormField({ component: 'RadioGroup' });

      const protocol = si.getProtocol();
      const stageConfig = protocol.stages[0] as Record<string, unknown>;
      const form = stageConfig.form as { fields: { variable: string }[] };
      expect(form.fields).toHaveLength(1);
      expect(form.fields[0]).not.toHaveProperty('component');

      // The component lives on the auto-created codebook variable.
      const nodeTypeId = Object.keys(protocol.codebook.node)[0]!;
      const nodeType = protocol.codebook.node[nodeTypeId] as {
        variables: Record<string, { component?: string }>;
      };
      expect(nodeType.variables[form.fields[0]!.variable]?.component).toBe(
        'RadioGroup',
      );
    });

    it('supports prompts and panels', () => {
      const si = new SyntheticInterview();
      const stage = si.addStage('NameGenerator');
      stage.addPrompt({ text: 'Name your friends' });
      stage.addPanel({ title: 'Previous contacts' });

      const protocol = si.getProtocol();
      const stageConfig = protocol.stages[0] as Record<string, unknown>;
      const prompts = stageConfig.prompts as { text: LocalizedString }[];
      const panels = stageConfig.panels as { title: LocalizedString }[];
      expect(prompts).toHaveLength(1);
      expect(prompts[0]!.text).toEqual({ 'en-US': 'Name your friends' });
      expect(panels).toHaveLength(1);
      expect(panels[0]!.title).toEqual({ 'en-US': 'Previous contacts' });
    });

    it('generates initial nodes', () => {
      const si = new SyntheticInterview();
      si.addStage('NameGenerator', { initialNodes: { count: 5 } });

      const network = si.getNetwork();
      expect(network.nodes).toHaveLength(5);
    });

    it('generates initial nodes from a count for each node type', () => {
      const si = new SyntheticInterview();
      const person = si.addNodeType({ name: 'Person' });
      si.addStage('NameGenerator', {
        subject: { entity: 'node', types: [person.id] },
        initialNodes: { count: { [person.id]: 3 } },
      });

      const network = si.getNetwork();
      expect(network.nodes.map((node) => node.type)).toEqual([
        person.id,
        person.id,
        person.id,
      ]);
    });

    it('generates initial nodes for each type a stage lists, in the order it lists them', () => {
      const si = new SyntheticInterview();
      const person = si.addNodeType({ name: 'Person' });
      const place = si.addNodeType({ name: 'Place' });
      const subject = { entity: 'node' as const, types: [person.id, place.id] };
      si.addStage('NameGenerator', {
        subject,
        initialNodes: { count: { [place.id]: 2, [person.id]: 1 } },
      });

      expect(si.getNetwork().nodes.map((node) => node.type)).toEqual([
        person.id,
        place.id,
        place.id,
      ]);
    });

    it('generates no initial nodes for a listed type the count leaves out', () => {
      const si = new SyntheticInterview();
      const person = si.addNodeType({ name: 'Person' });
      const place = si.addNodeType({ name: 'Place' });
      si.addStage('NameGenerator', {
        subject: { entity: 'node', types: [person.id, place.id] },
        initialNodes: { count: { [place.id]: 2 } },
      });

      expect(si.getNetwork().nodes.map((node) => node.type)).toEqual([
        place.id,
        place.id,
      ]);
    });

    it('refuses a single count on a stage listing several node types', () => {
      const si = new SyntheticInterview();
      const person = si.addNodeType({ name: 'Person' });
      const place = si.addNodeType({ name: 'Place' });
      expect(() => {
        si.addStage('NameGenerator', {
          subject: { entity: 'node', types: [person.id, place.id] },
          initialNodes: { count: 2 },
        });
        si.getNetwork();
      }).toThrow('This stage builder works with exactly one node type');
    });

    it('refuses a count for a node type the stage does not list', () => {
      const si = new SyntheticInterview();
      const person = si.addNodeType({ name: 'Person' });
      const place = si.addNodeType({ name: 'Place' });
      expect(() =>
        si.addStage('NameGenerator', {
          subject: { entity: 'node', types: [person.id] },
          initialNodes: { count: { [place.id]: 2 } },
        }),
      ).toThrow(`The stage does not list node type "${place.id}"`);
    });
  });

  describe('Sociogram', () => {
    it('creates a positioning, a connect and a highlight prompt', () => {
      const si = new SyntheticInterview();
      const stage = si.addStage('Sociogram');
      stage.addPrompt({ text: 'Place people' });
      stage.addPrompt({ text: 'Link people', edges: { create: true } });
      stage.addPrompt({ text: 'Tap people', highlight: [{ variable: true }] });

      const protocol = si.getProtocol();
      const stageConfig = protocol.stages[0] as Record<string, unknown>;
      const prompts = stageConfig.prompts as {
        text: LocalizedString;
        edges?: { create: string; display: string[] };
        highlight?: { id: string; type: string; variable: string }[];
      }[];
      for (const prompt of prompts) expect(prompt).not.toHaveProperty('task');

      const [position, connect, highlight] = prompts;
      expect(position?.text).toEqual({ 'en-US': 'Place people' });
      expect(position).not.toHaveProperty('edges');
      expect(position).not.toHaveProperty('highlight');
      expect(connect).not.toHaveProperty('highlight');
      expect(highlight).not.toHaveProperty('edges');
      const nodeVariableType = (variable: unknown) =>
        subjectVariableType(protocol.codebook.node, stageConfig, variable);
      expect(protocol.codebook.layouts?.[String(stageConfig.layout)]).toEqual({
        name: 'sociogramLayout',
      });
      expect(Object.keys(protocol.codebook.edge)).toContain(
        connect?.edges?.create,
      );
      const [entry] = highlight?.highlight ?? [];
      expect(entry?.type).toBe(
        (stageConfig.subject as { types: string[] }).types[0],
      );
      expect(nodeVariableType(entry?.variable)).toBe('boolean');
    });

    it('refuses a prompt that both connects and highlights', () => {
      const si = new SyntheticInterview();
      const stage = si.addStage('Sociogram');
      expect(() =>
        stage.addPrompt({
          edges: { create: true },
          highlight: [{ variable: true }],
        }),
      ).toThrow('A Sociogram prompt can highlight nodes or connect them');
    });

    it.each([
      ['no create and no display', {}],
      ['create turned off', { create: false }],
      ['an empty display list', { display: [] }],
    ])(
      'leaves out an edges setting with %s, so the protocol is valid',
      async (_description, edges) => {
        const si = new SyntheticInterview();
        const stage = si.addStage('Sociogram');
        stage.addPrompt({ edges });

        const protocol = si.getProtocol();
        const [sociogram] = protocol.stages;
        expect(sociogram?.type).toBe('Sociogram');
        if (sociogram?.type !== 'Sociogram') return;
        expect(sociogram.prompts[0]).not.toHaveProperty('edges');
        const result = await validateSynthetic(protocol);
        expect(result.error?.issues ?? []).toEqual([]);
      },
    );

    it('writes allowPositioning only when it is false, and positions follow it', () => {
      const si = new SyntheticInterview();
      const names = si.addStage('NameGenerator', {
        form: { fields: [{ component: 'Text' }] },
        behaviours: { minNodes: 3, maxNodes: 3 },
      });
      names.addPrompt({ text: 'Name three people' });
      const fixed = si.addStage('Sociogram', {
        layout: si.addLayout({ name: 'fixed' }).id,
      });
      fixed.addPrompt({ highlight: [{}], allowPositioning: false });
      fixed.addPrompt({ edges: { create: true }, allowPositioning: false });
      const mixed = si.addStage('Sociogram', {
        layout: si.addLayout({ name: 'mixed' }).id,
      });
      mixed.addPrompt({ edges: { create: true }, allowPositioning: false });
      mixed.addPrompt({ highlight: [{}], allowPositioning: true });
      mixed.addPrompt({});

      const protocol = expectValid(si);
      const [fixedStage, mixedStage] = protocol.stages.filter(
        (stage) => stage.type === 'Sociogram',
      );
      if (
        fixedStage?.type !== 'Sociogram' ||
        mixedStage?.type !== 'Sociogram'
      ) {
        throw new Error('Expected two Sociogram stages');
      }
      expect(
        fixedStage.prompts.map((prompt) => prompt.allowPositioning),
      ).toEqual([false, false]);
      expect(mixedStage.prompts[0]?.allowPositioning).toBe(false);
      expect(mixedStage.prompts[1]).not.toHaveProperty('allowPositioning');
      expect(mixedStage.prompts[2]).not.toHaveProperty('allowPositioning');

      // Only the stage with a prompt that allows positioning places nodes,
      // unless the layout is automatic.
      const positionedIn = (
        stages: typeof protocol.stages,
        layout: string,
      ): number =>
        generateNetwork({
          ...ENGLISH_FORMS,
          codebook: protocol.codebook,
          stages,
          seed: 1,
        }).network.nodes.filter(
          (node) => node[entityAttributesProperty][layout] != null,
        ).length;
      expect(positionedIn(protocol.stages, fixedStage.layout)).toBe(0);
      expect(positionedIn(protocol.stages, mixedStage.layout)).toBe(3);
      const automatic = protocol.stages.map((stage) =>
        stage === fixedStage
          ? { ...fixedStage, behaviours: { automaticLayout: true } }
          : stage,
      );
      expect(positionedIn(automatic, fixedStage.layout)).toBe(3);
    });

    it('creates Sociogram with background options', () => {
      const si = new SyntheticInterview();
      si.addStage('Sociogram', {
        background: { concentricCircles: 4, skewedTowardCenter: true },
      });

      const protocol = si.getProtocol();
      const stageConfig = protocol.stages[0] as Record<string, unknown>;
      const bg = stageConfig.background as Record<string, unknown>;
      expect(bg.concentricCircles).toBe(4);
      expect(bg.skewedTowardCenter).toBe(true);
    });

    it('creates Sociogram with automatic layout', () => {
      const si = new SyntheticInterview();
      si.addStage('Sociogram', {
        behaviours: { automaticLayout: true },
      });

      const protocol = si.getProtocol();
      const stageConfig = protocol.stages[0] as Record<string, unknown>;
      const behaviours = stageConfig.behaviours as Record<string, unknown>;
      expect(behaviours.automaticLayout).toBe(true);
    });
  });

  describe('Narrative', () => {
    it('creates presets with all options auto-created', () => {
      const si = new SyntheticInterview();
      const stage = si.addStage('Narrative');
      stage.addPreset({
        label: 'Full View',
        groupVariable: true,
        highlight: true,
      });

      const protocol = si.getProtocol();
      const stageConfig = protocol.stages[0] as Record<string, unknown>;
      const presets = stageConfig.presets as {
        label: LocalizedString;
        layout: string;
        groupVariable: string;
        highlight: {
          label: LocalizedString;
          attributes: { type: string; variable: string }[];
        }[];
      }[];
      expect(presets).toHaveLength(1);

      const preset = presets[0]!;
      expect(preset.label).toEqual({ 'en-US': 'Full View' });
      const nodeVariableType = (variable: unknown) =>
        subjectVariableType(protocol.codebook.node, stageConfig, variable);
      expect(Object.keys(protocol.codebook.layouts ?? {})).toEqual([
        preset.layout,
      ]);
      expect(nodeVariableType(preset.groupVariable)).toBe('categorical');
      expect(preset.highlight).toEqual([
        {
          id: anObjectId,
          label: { 'en-US': 'Highlighted' },
          attributes: [
            {
              id: anObjectId,
              type: expect.any(String),
              variable: expect.any(String),
            },
          ],
        },
      ]);
      expect(
        nodeVariableType(preset.highlight[0]!.attributes[0]!.variable),
      ).toBe('boolean');
    });

    it("labels each highlight with its attribute's name, as copy in the default language", () => {
      const si = new SyntheticInterview();
      const person = si.addNodeType({ name: 'Person' });
      const close = person.addVariable({
        type: 'boolean',
        name: "Friend's {nickname}",
      });
      const stage = si.addStage('Narrative', {
        subject: { entity: 'node', types: [person.id] },
      });
      stage.addPreset({
        highlight: [{ attributes: [{ variable: close.id }] }],
      });

      const { stages } = expectValid(si);
      const narrative = stages[0];
      expect(narrative?.type === 'Narrative' && narrative.presets[0]).toEqual(
        expect.objectContaining({
          highlight: [
            {
              id: anObjectId,
              label: { 'en-US': escapeMessageText("Friend's {nickname}") },
              attributes: [
                { id: anObjectId, type: person.id, variable: close.id },
              ],
            },
          ],
        }),
      );
    });

    it('a Narrative preset highlight holds one attribute per stage type', () => {
      const si = new SyntheticInterview();
      const person = si.addNodeType({ name: 'Person' });
      const place = si.addNodeType({ name: 'Place' });
      const stage = si.addStage('Narrative', {
        subject: { entity: 'node', types: [person.id, place.id] },
      });
      stage.addPreset({ highlight: [{ label: 'Important' }] });

      const { codebook, stages } = expectValid(si);
      const narrative = stages[0];
      const [entry] =
        (narrative?.type === 'Narrative' && narrative.presets[0]?.highlight) ||
        [];
      expect(entry?.label).toEqual({ 'en-US': 'Important' });
      expect(entry?.attributes.map(({ type }) => type)).toEqual([
        person.id,
        place.id,
      ]);
      for (const { type, variable } of entry?.attributes ?? []) {
        expect(codebook.node?.[type]?.variables?.[variable]?.type).toBe(
          'boolean',
        );
      }
    });

    it('creates presets with explicit edge display', () => {
      const si = new SyntheticInterview();
      const et = si.addEdgeType({ name: 'Friendship' });
      const stage = si.addStage('Narrative');
      stage.addPreset({
        edges: { display: [et.id] },
      });

      const protocol = si.getProtocol();
      const stageConfig = protocol.stages[0] as Record<string, unknown>;
      const presets = stageConfig.presets as {
        edges: { display: { type: string; label: Record<string, string> }[] };
      }[];
      expect(presets[0]!.edges.display).toEqual([
        { id: anObjectId, type: et.id, label: { 'en-US': 'Friendship' } },
      ]);
    });

    it('supports behaviours (freeDraw, allowRepositioning)', () => {
      const si = new SyntheticInterview();
      si.addStage('Narrative', {
        behaviours: { freeDraw: true, allowRepositioning: true },
      });

      const protocol = si.getProtocol();
      const stageConfig = protocol.stages[0] as Record<string, unknown>;
      const behaviours = stageConfig.behaviours as Record<string, unknown>;
      expect(behaviours.freeDraw).toBe(true);
      expect(behaviours.allowRepositioning).toBe(true);
    });

    it('creates Narrative with an image background', () => {
      const si = new SyntheticInterview();
      si.addStage('Narrative', {
        background: { image: 'narrative-background' },
      });

      const protocol = si.getProtocol();
      const stageConfig = protocol.stages[0] as Record<string, unknown>;
      expect(stageConfig.background).toEqual({
        image: 'narrative-background',
      });
    });
  });

  describe('node attributes (deferred fill)', () => {
    it('fills all codebook variables on nodes at getNetwork time', () => {
      const si = new SyntheticInterview();
      const nt = si.addNodeType();
      nt.addVariable({ type: 'number', name: 'Age' });
      nt.addVariable({ type: 'boolean', name: 'Active' });

      si.addStage('Sociogram', {
        initialNodes: { count: 3 },
        subject: { entity: 'node', types: [nt.id] },
      });

      const network = si.getNetwork();
      for (const node of network.nodes) {
        const attrs = node[entityAttributesProperty];
        // Should have 2 added variables (Age, Active)
        expect(Object.keys(attrs).length).toBeGreaterThanOrEqual(2);
      }
    });

    it('fills variables added after addStage', () => {
      const si = new SyntheticInterview();
      const nt = si.addNodeType();
      const stage = si.addStage('Sociogram', {
        initialNodes: { count: 3 },
        subject: { entity: 'node', types: [nt.id] },
      });

      // Add variable after stage and nodes were created
      const varRef = nt.addVariable({ type: 'number', name: 'Score' });

      // Also add a prompt
      stage.addPrompt();

      const network = si.getNetwork();
      for (const node of network.nodes) {
        const attrs = node[entityAttributesProperty];
        expect(attrs[varRef.id]).toBeDefined();
      }
    });
  });

  describe('manual nodes', () => {
    it('defaults unset attributes on manual nodes to neutral values instead of randomising', () => {
      const si = new SyntheticInterview();
      const nt = si.addNodeType();
      const isEgo = nt.addVariable({ type: 'boolean', name: 'isEgo' });
      const affected = nt.addVariable({
        type: 'boolean',
        name: 'affected',
        component: 'Boolean',
        options: [
          { label: 'Yes', value: true },
          { label: 'No', value: false },
        ],
      });
      const relationship = nt.addVariable({
        type: 'text',
        name: 'relationship',
      });
      const tags = nt.addVariable({
        type: 'categorical',
        name: 'tags',
        options: [
          { label: 'A', value: 'a' },
          { label: 'B', value: 'b' },
        ],
      });
      const score = nt.addVariable({ type: 'number', name: 'score' });
      const nickname = nt.addVariable({ type: 'text', name: 'nickname' });

      const stage = si.addStage('Narrative', {
        subject: { entity: 'node', types: [nt.id] },
      });
      si.addManualNode(stage.id, nt.id, 'person-1', {
        [isEgo.id]: true,
        [score.id]: null,
        [nickname.id]: undefined,
      });

      const network = si.getNetwork();
      const node = network.nodes.find(
        (n) => n[entityPrimaryKeyProperty] === 'person-1',
      )!;
      const attrs = node[entityAttributesProperty];

      // Explicitly-seeded attribute is preserved.
      expect(attrs[isEgo.id]).toBe(true);
      // Unset attributes get type-appropriate neutrals, never random values.
      expect(attrs[affected.id]).toBe(false);
      expect(attrs[relationship.id]).toBe('');
      expect(attrs[tags.id]).toEqual([]);
      expect(attrs).not.toHaveProperty(score.id);
      expect(attrs).not.toHaveProperty(nickname.id);
    });

    it('rejects malformed defined attributes on manual nodes', () => {
      const si = new SyntheticInterview();
      const nt = si.addNodeType();
      const flag = nt.addVariable({ type: 'boolean', name: 'flag' });
      const stage = si.addStage('Narrative', {
        subject: { entity: 'node', types: [nt.id] },
      });

      si.addManualNode(stage.id, nt.id, 'person-1', {
        [flag.id]: Symbol('not the omission sentinel'),
      });

      expect(() => si.getNetwork()).toThrow();
    });

    it('still randomises unset attributes on procedurally-generated nodes', () => {
      const si = new SyntheticInterview();
      const nt = si.addNodeType();
      const label = nt.addVariable({ type: 'text', name: 'label' });

      si.addStage('Narrative', {
        initialNodes: { count: 1 },
        subject: { entity: 'node', types: [nt.id] },
      });

      const node = si.getNetwork().nodes[0]!;
      const value = node[entityAttributesProperty][label.id];
      expect(typeof value).toBe('string');
      expect(value).not.toBe('');
    });

    it('omits an attribute whose variable has no drawable value', () => {
      const si = new SyntheticInterview();
      const nt = si.addNodeType();
      const unanswered = nt.addVariable({
        type: 'ordinal',
        name: 'Unanswered',
        options: [],
      });

      si.addStage('Narrative', {
        initialNodes: { count: 1 },
        subject: { entity: 'node', types: [nt.id] },
      });

      expect(
        si.getNetwork().nodes[0]![entityAttributesProperty],
      ).not.toHaveProperty(unanswered.id);
    });
  });

  describe('edge generation', () => {
    it('creates edges between initial nodes', () => {
      const si = new SyntheticInterview();
      si.addEdgeType({ name: 'Friendship' });
      si.addStage('Sociogram', {
        initialNodes: { count: 5 },
        initialEdges: [
          [0, 1],
          [1, 2],
          [2, 3],
        ],
      });

      const network = si.getNetwork();
      expect(network.edges).toHaveLength(3);

      // Verify from/to reference valid node UIDs
      const nodeUids = new Set(
        network.nodes.map((n) => n[entityPrimaryKeyProperty]),
      );
      for (const edge of network.edges) {
        expect(nodeUids.has(edge.from)).toBe(true);
        expect(nodeUids.has(edge.to)).toBe(true);
      }
    });
  });

  describe('getInterviewPayload', () => {
    it('returns interview payload matching expected shape', () => {
      const si = new SyntheticInterview();
      si.addStage('Sociogram', { initialNodes: { count: 3 } });

      const payload = si.getInterviewPayload();

      expect(payload.network.nodes).toHaveLength(3);
      expect(Object.keys(payload.protocol.codebook.node)).toEqual([
        ...new Set(payload.network.nodes.map((node) => node.type)),
      ]);
      expect(payload.protocol.name).toBe('Synthetic Protocol');
      expect(payload.startTime).toBeInstanceOf(Date);
      expect(payload.stageMetadata).toBeNull();
    });
  });

  describe('cross-stage nodes', () => {
    it('nodes from earlier stages are in the network for later stages', () => {
      const si = new SyntheticInterview();
      si.addStage('NameGenerator', { initialNodes: { count: 3 } });
      si.addStage('Sociogram', { initialNodes: { count: 2 } });

      const network = si.getNetwork();
      expect(network.nodes).toHaveLength(5);
    });
  });

  describe('initialNodes promptIndex assignment', () => {
    it('assigns initial nodes to the prompt at the given index', () => {
      const si = new SyntheticInterview();
      const stage = si.addStage('NameGenerator', {
        initialNodes: { count: 3, promptIndex: 0 },
      });
      stage.addPrompt({ text: 'Prompt 1' });
      stage.addPrompt({ text: 'Prompt 2' });

      const network = si.getNetwork();
      const protocol = si.getProtocol();
      const stageConfig = protocol.stages[0] as { prompts: { id: string }[] };
      const firstPromptId = stageConfig.prompts[0]!.id;

      expect(network.nodes).toHaveLength(3);
      for (const node of network.nodes) {
        expect(node.promptIDs).toEqual([firstPromptId]);
      }
    });

    it('leaves promptIDs empty when no promptIndex is provided', () => {
      const si = new SyntheticInterview();
      const stage = si.addStage('NameGenerator', {
        initialNodes: { count: 2 },
      });
      stage.addPrompt();

      const network = si.getNetwork();
      for (const node of network.nodes) {
        expect(node.promptIDs).toEqual([]);
      }
    });

    it('throws when promptIndex resolves to a non-existent prompt', () => {
      const si = new SyntheticInterview();
      const stage = si.addStage('NameGenerator', {
        initialNodes: { count: 1, promptIndex: 5 },
      });
      stage.addPrompt({ text: 'Only prompt' });

      expect(() => si.getNetwork()).toThrow(/prompt index 5/);
    });

    it('nominates a manual node on the prompts it names', () => {
      const si = new SyntheticInterview();
      const nt = si.addNodeType();
      const stage = si.addStage('NameGenerator', {
        subject: { entity: 'node', types: [nt.id] },
      });
      stage.addPrompt({ text: 'Prompt 1' });
      stage.addPrompt({ text: 'Prompt 2' });
      si.addManualNode(stage.id, nt.id, 'seeded', {}, { promptIndices: [1] });
      si.addManualNode(stage.id, nt.id, 'unprompted', {});

      const protocol = si.getProtocol();
      const stageConfig = protocol.stages[0] as { prompts: { id: string }[] };
      const nodes = new Map(
        si.getNetwork().nodes.map((n) => [n[entityPrimaryKeyProperty], n]),
      );

      expect(nodes.get('seeded')?.promptIDs).toEqual([
        stageConfig.prompts[1]!.id,
      ]);
      expect(nodes.get('unprompted')?.promptIDs).toEqual([]);
    });
  });

  describe('NameGeneratorQuickAdd', () => {
    it('creates stage with quickAdd field', () => {
      const si = new SyntheticInterview();
      const stage = si.addStage('NameGeneratorQuickAdd');
      stage.addPrompt({ text: 'Name your friends' });

      const protocol = si.getProtocol();
      const stageConfig = protocol.stages[0] as Record<string, unknown>;
      expect(stageConfig.type).toBe('NameGeneratorQuickAdd');
      expect(
        subjectVariableType(
          protocol.codebook.node,
          stageConfig,
          stageConfig.quickAdd,
        ),
      ).toBe('text');
      const prompts = stageConfig.prompts as { text: LocalizedString }[];
      expect(prompts).toHaveLength(1);
      expect(prompts[0]!.text).toEqual({ 'en-US': 'Name your friends' });
    });

    it('supports panels', () => {
      const si = new SyntheticInterview();
      const stage = si.addStage('NameGeneratorQuickAdd');
      stage.addPrompt();
      stage.addPanel({ title: 'Existing' });

      const protocol = si.getProtocol();
      const stageConfig = protocol.stages[0] as Record<string, unknown>;
      const panels = stageConfig.panels as { title: LocalizedString }[];
      expect(panels).toHaveLength(1);
      expect(panels[0]!.title).toEqual({ 'en-US': 'Existing' });
      // Nodes already in the network come from no data file.
      expect(panels[0]).not.toHaveProperty('columnMapping');
    });

    it('maps the columns of a panel’s data file to the attributes with their headings as names', () => {
      const si = new SyntheticInterview();
      const person = si.addNodeType({ name: 'Person' });
      const age = person.addVariable({ name: 'age', type: 'number' });
      const stage = si.addStage('NameGeneratorQuickAdd', {
        subject: { entity: 'node', types: [person.id] },
      });
      stage.addPrompt();
      stage.addPanel({ title: 'Previous contacts', dataSource: 'contacts' });
      stage.addPanel({
        title: 'Classmates',
        dataSource: 'classmates',
        columnMapping: [{ column: 'Years', variable: age.id }],
      });

      const panels = (si.getProtocol().stages[0] as Record<string, unknown>)
        .panels as { columnMapping?: unknown }[];
      const [name] = si.getVariableIds(person.id);
      expect(panels.map((panel) => panel.columnMapping)).toEqual([
        [
          { column: 'name', variable: name },
          { column: 'age', variable: age.id },
        ],
        [{ column: 'Years', variable: age.id }],
      ]);
    });
  });

  describe('NameGeneratorRoster', () => {
    it('creates stage with dataSource and card/sort/search options', () => {
      const si = new SyntheticInterview();
      const stage = si.addStage('NameGeneratorRoster', {
        dataSource: 'externalData',
        cardOptions: {
          additionalProperties: [{ label: 'Name', variable: 'name' }],
        },
        sortOptions: {
          sortOrder: [{ property: 'name', direction: 'asc' }],
          sortableProperties: [{ variable: 'name', label: 'Name' }],
        },
        searchOptions: {
          fuzziness: 0.6,
          matchProperties: ['name'],
        },
      });
      stage.addPrompt({ text: 'Select people' });

      const protocol = si.getProtocol();
      const stageConfig = protocol.stages[0] as Record<string, unknown>;
      expect(stageConfig.type).toBe('NameGeneratorRoster');
      expect(stageConfig.dataSource).toBe('externalData');
      expect(stageConfig.cardOptions).toBeDefined();
      expect(stageConfig.sortOptions).toBeDefined();
      expect(stageConfig.searchOptions).toBeDefined();
    });

    it('sorts and searches by the id of the name attribute when no attribute is given', () => {
      const si = new SyntheticInterview();
      const stage = si.addStage('NameGeneratorRoster', {
        dataSource: 'externalData',
        sortOptions: {},
        searchOptions: {},
      });
      stage.addPrompt({ text: 'Select people' });

      const protocol = si.getProtocol();
      const stageConfig = protocol.stages[0] as {
        subject: { types: string[] };
        sortOptions: { sortOrder: { property: string }[] };
        searchOptions: { matchProperties: string[] };
      };
      const nodeTypes = protocol.codebook.node as Record<
        string,
        { variables: Record<string, { name: string }> }
      >;
      const variables =
        nodeTypes[stageConfig.subject.types[0]!]?.variables ?? {};
      const [nameId] = Object.entries(variables).find(
        ([, variable]) => variable.name === 'name',
      ) ?? [undefined];
      expect(nameId).toBeDefined();
      expect(stageConfig.sortOptions.sortOrder[0]?.property).toBe(nameId);
      expect(stageConfig.searchOptions.matchProperties).toEqual([nameId]);
    });

    it('maps each column of its data file whose heading is an attribute’s name to that attribute, including attributes added later', () => {
      const si = new SyntheticInterview();
      const person = si.addNodeType({ name: 'Person' });
      const stage = si.addStage('NameGeneratorRoster', {
        subject: { entity: 'node', types: [person.id] },
      });
      stage.addPrompt();
      const age = person.addVariable({ name: 'age', type: 'number' });

      const [name] = si.getVariableIds(person.id);
      expect(
        (si.getProtocol().stages[0] as Record<string, unknown>).columnMapping,
      ).toEqual([
        { column: 'name', variable: name },
        { column: 'age', variable: age.id },
      ]);
    });

    // A data file is stored in the protocol without encryption, so
    // validation refuses a column mapped to an encrypted attribute.
    it('leaves encrypted attributes out of the mapping it writes for a data file', async () => {
      const si = new SyntheticInterview();
      const person = si.addNodeType({ name: 'Person' });
      person.addVariable({ name: 'secret', type: 'text', encrypted: true });
      si.addStage('NameGeneratorRoster', {
        subject: { entity: 'node', types: [person.id] },
      }).addPrompt();
      const quickAdd = si.addStage('NameGeneratorQuickAdd', {
        subject: { entity: 'node', types: [person.id] },
      });
      quickAdd.addPrompt();
      quickAdd.addPanel({ title: 'Contacts', dataSource: 'contacts' });

      const protocol = si.getProtocol();
      const [roster, panelStage] = protocol.stages as Record<string, unknown>[];
      const [name] = si.getVariableIds(person.id);
      const byName = [{ column: 'name', variable: name }];
      expect(roster!.columnMapping).toEqual(byName);
      expect(
        (panelStage!.panels as { columnMapping?: unknown }[])[0]!.columnMapping,
      ).toEqual(byName);

      const result = await validateSynthetic(protocol);
      expect(
        (result.error?.issues ?? []).filter((issue) =>
          issue.path.includes('columnMapping'),
        ),
      ).toEqual([]);
    });

    it('writes the column mapping it is given', () => {
      const si = new SyntheticInterview();
      const person = si.addNodeType({ name: 'Person' });
      const [name] = si.getVariableIds(person.id);
      const mapping = [{ column: 'Full name', variable: name! }];
      si.addStage('NameGeneratorRoster', {
        subject: { entity: 'node', types: [person.id] },
        columnMapping: mapping,
      }).addPrompt();

      expect(
        (si.getProtocol().stages[0] as Record<string, unknown>).columnMapping,
      ).toEqual(mapping);
    });
  });

  describe('TieStrengthCensus', () => {
    it('creates stage with edge variable on prompt', () => {
      const si = new SyntheticInterview();
      const et = si.addEdgeType({ name: 'Friendship' });
      const varRef = et.addVariable({
        type: 'ordinal',
        name: 'Strength',
        options: [
          { label: 'Weak', value: 1 },
          { label: 'Strong', value: 3 },
        ],
      });

      const stage = si.addStage('TieStrengthCensus', {
        initialNodes: { count: 3 },
      });
      stage.addPrompt({
        createEdge: et.id,
        edgeVariable: varRef.id,
        negativeLabel: 'No Friendship',
      });

      const protocol = si.getProtocol();
      const stageConfig = protocol.stages[0] as Record<string, unknown>;
      expect(stageConfig.type).toBe('TieStrengthCensus');

      const prompts = stageConfig.prompts as {
        createEdge: string;
        edgeVariable: string;
        negativeLabel: LocalizedString;
      }[];
      expect(prompts).toHaveLength(1);
      expect(prompts[0]!.createEdge).toBe(et.id);
      expect(prompts[0]!.edgeVariable).toBe(varRef.id);
      expect(prompts[0]!.negativeLabel).toEqual({ 'en-US': 'No Friendship' });
    });

    it('auto-creates edge type and variable when none provided', () => {
      const si = new SyntheticInterview();
      const stage = si.addStage('TieStrengthCensus', {
        initialNodes: { count: 3 },
      });
      stage.addPrompt();

      const protocol = si.getProtocol();
      const [stageConfig] = protocol.stages;
      if (stageConfig?.type !== 'TieStrengthCensus') {
        throw new Error('expected a TieStrengthCensus stage');
      }
      const [prompt] = stageConfig.prompts;
      expect(
        prompt &&
          variableType(
            protocol.codebook.edge,
            prompt.createEdge,
            prompt.edgeVariable,
          ),
      ).toBe('ordinal');
    });
  });

  describe('census prompt node types', () => {
    it('takes no stage subject for a census stage', () => {
      expectTypeOf<{ subject: StageSubjectInput }>().toExtend<
        AddStageInputFor<'Sociogram'>
      >();
      expectTypeOf<{ subject: StageSubjectInput }>().not.toExtend<
        AddStageInputFor<'DyadCensus'>
      >();
      expectTypeOf<{ subject: StageSubjectInput }>().not.toExtend<
        AddStageInputFor<'TieStrengthCensus'>
      >();
      expectTypeOf<{ subject: StageSubjectInput }>().not.toExtend<
        AddStageInputFor<'OneToManyDyadCensus'>
      >();
    });

    it('defaults a prompt to the first node type and leaves the stage without a subject', () => {
      const si = new SyntheticInterview();
      const person = si.addNodeType({ name: 'Person' });
      const place = si.addNodeType({ name: 'Place' });
      const dyad = si.addStage('DyadCensus', { initialNodes: { count: 3 } });
      dyad.addPrompt();
      dyad.addPrompt({ nodeTypes: [place.id, person.id] });
      const tieStrength = si.addStage('TieStrengthCensus');
      tieStrength.addPrompt();
      tieStrength.addPrompt({ nodeTypes: [place.id] });

      const [dyadConfig, tieStrengthConfig] = si.getProtocol().stages;
      if (
        dyadConfig?.type !== 'DyadCensus' ||
        tieStrengthConfig?.type !== 'TieStrengthCensus'
      ) {
        throw new Error('expected a DyadCensus and a TieStrengthCensus stage');
      }
      expect('subject' in dyadConfig).toBe(false);
      expect('subject' in tieStrengthConfig).toBe(false);
      expect(dyadConfig.prompts.map((prompt) => prompt.nodeTypes)).toEqual([
        [person.id],
        [place.id, person.id],
      ]);
      expect(
        tieStrengthConfig.prompts.map((prompt) => prompt.nodeTypes),
      ).toEqual([[person.id], [place.id]]);
      expectValid(si);
    });

    it('creates a node type for a prompt when the codebook has none', () => {
      const si = new SyntheticInterview();
      si.addStage('DyadCensus').addPrompt();
      si.addStage('OneToManyDyadCensus').addPrompt();

      const protocol = si.getProtocol();
      const nodeTypeIds = Object.keys(protocol.codebook.node ?? {});
      expect(nodeTypeIds).toHaveLength(1);
      expect(protocol.stages.slice(0, 2)).toMatchObject([
        { prompts: [{ nodeTypes: nodeTypeIds }] },
        { prompts: [{ focalTypes: nodeTypeIds, listedTypes: nodeTypeIds }] },
      ]);
      expectValid(si);
    });

    it('creates initial nodes of the first node type, or of the types a count names', () => {
      const si = new SyntheticInterview();
      const person = si.addNodeType({ name: 'Person' });
      const place = si.addNodeType({ name: 'Place' });
      si.addStage('DyadCensus', { initialNodes: { count: 2 } });
      si.addStage('TieStrengthCensus', {
        initialNodes: { count: { [place.id]: 1, [person.id]: 1 } },
      });

      expect(si.getNetwork().nodes.map(({ type }) => type)).toEqual([
        person.id,
        person.id,
        place.id,
        person.id,
      ]);
      expect(() =>
        si.addStage('OneToManyDyadCensus', {
          initialNodes: { count: { unknown: 1 } },
        }),
      ).toThrow('The codebook has no node type "unknown"');
    });
  });

  describe('AlterForm', () => {
    it('creates stage with form fields for node attributes', () => {
      const si = new SyntheticInterview();
      const stage = si.addStage('AlterForm', {
        initialNodes: { count: 3 },
      });
      stage.addFormField({ component: 'Text', prompt: 'Nickname' });
      stage.addFormField({ component: 'Number', prompt: 'Age' });

      const protocol = si.getProtocol();
      const stageConfig = protocol.stages[0] as Record<string, unknown>;
      expect(stageConfig.type).toBe('AlterForm');
      expect(stageConfig).not.toHaveProperty('introductionPanel');

      const form = stageConfig.form as {
        fields: { variable: string; component: string }[];
      };
      expect(form.fields).toHaveLength(2);
    });
  });

  describe('EgoForm', () => {
    it('writes the heading and fields its author gives in the document', () => {
      const si = new SyntheticInterview();
      const nickname = si.addEgoVariable({ type: 'text', name: 'nickname' });
      si.addStage('EgoForm', {
        form: {
          fields: [
            { component: 'Text', variable: nickname.id, prompt: 'Nickname' },
          ],
          content: ({ field }) =>
            `# Your details\n\nA few questions.\n\n${field(nickname.id)}`,
        },
      });

      const stageConfig = si.getProtocol().stages[0] as Record<string, unknown>;
      expect(stageConfig).not.toHaveProperty('introductionPanel');
      const form = stageConfig.form as {
        content: Record<string, string>;
        fields: { id: string }[];
      };
      expect(form).not.toHaveProperty('title');
      expect(form.fields).toHaveLength(1);
      expect(form.content).toEqual(
        formOf(form.fields, {
          before: '# Your details\n\nA few questions.',
          locale: 'en-US',
        }).content,
      );
    });

    it('places every field below the heading "About you" by default', () => {
      const si = new SyntheticInterview();
      const stage = si.addStage('EgoForm');
      stage.addFormField({ component: 'Text', prompt: 'Nickname' });
      stage.addFormField({ component: 'Number', prompt: 'Age' });

      const form = (si.getProtocol().stages[0] as Record<string, unknown>)
        .form as { content: Record<string, string>; fields: { id: string }[] };
      expect(form.content).toEqual(
        formOf(form.fields, { before: '# About you', locale: 'en-US' }).content,
      );
    });

    it('refuses a document that places a field the form does not have', () => {
      const si = new SyntheticInterview();
      si.addStage('EgoForm', {
        form: { fields: [], content: ({ field }) => field('not-a-variable') },
      });

      expect(() => si.getProtocol()).toThrow(
        /no field for the variable not-a-variable/,
      );
    });
  });

  describe('AlterEdgeForm', () => {
    it('creates stage with edge subject and form fields', () => {
      const si = new SyntheticInterview();
      const nt = si.addNodeType();
      const et = si.addEdgeType({ name: 'Friendship' });

      si.addStage('NameGenerator', {
        initialNodes: { count: 3 },
        subject: { entity: 'node', types: [nt.id] },
      });
      si.addEdges(
        [
          [0, 1],
          [1, 2],
        ],
        et.id,
      );

      const stage = si.addStage('AlterEdgeForm', {
        subject: { entity: 'edge', type: et.id },
      });
      stage.addFormField({ component: 'RadioGroup', prompt: 'Closeness' });

      const protocol = si.getProtocol();
      // AlterEdgeForm is the second stage
      const stageConfig = protocol.stages[1] as Record<string, unknown>;
      expect(stageConfig.type).toBe('AlterEdgeForm');
      const subject = stageConfig.subject as { entity: string; type: string };
      expect(subject.entity).toBe('edge');

      const form = stageConfig.form as {
        fields: { variable: string; component: string }[];
      };
      expect(form.fields).toHaveLength(1);

      expect(
        variableType(protocol.codebook.edge, et.id, form.fields[0]!.variable),
      ).toBe('ordinal');
    });
  });

  describe('Anonymisation', () => {
    it('creates subjectless stage with explanationText', () => {
      const si = new SyntheticInterview();
      si.addStage('Anonymisation', {
        explanationText: '# Protect Your Data\n\nEnter a passphrase.',
      });

      const protocol = si.getProtocol();
      const stageConfig = protocol.stages[0] as Record<string, unknown>;
      expect(stageConfig.type).toBe('Anonymisation');
      expect(stageConfig.subject).toBeUndefined();
      expect(stageConfig.explanationText).toEqual({
        'en-US': '# Protect Your Data\n\nEnter a passphrase.',
      });
    });

    it('provides default explanationText', () => {
      const si = new SyntheticInterview();
      si.addStage('Anonymisation');

      const protocol = si.getProtocol();
      const stageConfig = protocol.stages[0] as Record<string, unknown>;
      const explText = stageConfig.explanationText as LocalizedString;
      expect(explText['en-US']).toMatch(/^# .+\n\n.+/);
    });
  });

  describe('FamilyPedigree', () => {
    it('builds a valid stage with its person and family types and default prompt', async () => {
      const si = new SyntheticInterview();
      const stage = si.addStage('FamilyPedigree');

      const protocol = si.getProtocol();
      const result = await validateSynthetic(protocol);
      expect(result.error?.issues ?? []).toEqual([]);
      expect(result.success).toBe(true);

      const config = protocol.stages[0] as unknown as Record<string, unknown>;
      expect(config.type).toBe('FamilyPedigree');
      expect(config.subject).toEqual({
        entity: 'node',
        types: [stage.personType],
      });
      expect(config.prompt).toEqual({ 'en-US': expect.any(String) });
      expect(config.nodeConfiguration).toEqual({
        nameAttribute: stage.name,
        genderIdentity: {
          attribute: stage.genderIdentity,
          terms: [...PEDIGREE_DEFAULT_GENDER_IDENTITIES],
        },
        sexAssignedAtBirthAttribute: stage.sexAssignedAtBirth,
        egoAttribute: stage.ego,
      });
      expect(config.edgeConfiguration).toEqual({
        type: stage.edgeType,
        kindAttribute: stage.kind,
        gestationalCarrierAttribute: stage.gestationalCarrier,
        currentPartnerAttribute: stage.currentPartner,
      });
      expect(config).not.toHaveProperty('form');
      // The name question's words are Network Canvas's, which the interview
      // shows for a stage that holds none.
      expect(config.nodeConfiguration).not.toHaveProperty('nameField');
    });

    it('seeds the gender identity variable with the six default options and gives the other owned variables exactly the interface options', () => {
      const si = new SyntheticInterview();
      const stage = si.addStage('FamilyPedigree');
      const { codebook } = si.getProtocol();

      type Typed = Record<string, { variables: Record<string, unknown> }>;
      const person = (codebook.node as Typed)[stage.personType]!.variables;
      const family = (codebook.edge as Typed)[stage.edgeType]!.variables;
      expect(person[stage.name]).toMatchObject({ type: 'text' });
      expect(person[stage.ego]).toMatchObject({ type: 'boolean' });
      expect(person[stage.genderIdentity!]).toMatchObject({
        type: 'categorical',
        options: PEDIGREE_DEFAULT_GENDER_IDENTITIES.map(({ value }) => ({
          value,
          label: { 'en-US': expect.any(String) },
        })),
      });
      expect(person[stage.sexAssignedAtBirth]).toMatchObject({
        type: 'categorical',
        options: PEDIGREE_SEX_ASSIGNED_AT_BIRTH_OPTIONS.map(
          ({ value, label }) => ({ value, label: { 'en-US': label } }),
        ),
      });
      expect(family[stage.kind]).toMatchObject({
        type: 'categorical',
        options: PEDIGREE_RELATIONSHIP_KIND_OPTIONS.map(({ value, label }) => ({
          value,
          label: { 'en-US': label },
        })),
      });
      expect(family[stage.gestationalCarrier]).toMatchObject({
        type: 'boolean',
      });
      expect(family[stage.currentPartner]).toMatchObject({ type: 'boolean' });
    });

    it('takes researcher-defined gender identity options and the words each takes', async () => {
      const si = new SyntheticInterview();
      const stage = si.addStage('FamilyPedigree', {
        genderIdentities: [
          { value: 'transWoman', label: 'Trans woman', words: 'feminine' },
          { value: 'agender', label: 'Agender', words: 'neutral' },
        ],
      });
      const protocol = si.getProtocol();
      const config = protocol.stages[0] as unknown as {
        nodeConfiguration: { genderIdentity: { terms: unknown } };
      };
      expect(config.nodeConfiguration.genderIdentity.terms).toEqual([
        { value: 'transWoman', words: 'feminine' },
        { value: 'agender', words: 'neutral' },
      ]);
      type Typed = Record<string, { variables: Record<string, unknown> }>;
      expect(
        (protocol.codebook.node as Typed)[stage.personType]!.variables[
          stage.genderIdentity!
        ],
      ).toMatchObject({
        options: [
          { value: 'transWoman', label: { 'en-US': 'Trans woman' } },
          { value: 'agender', label: { 'en-US': 'Agender' } },
        ],
      });
      const result = await validateSynthetic(protocol);
      expect(result.error?.issues ?? []).toEqual([]);
      expect(result.success).toBe(true);
    });

    it("keeps a stage's own wording and leaves the rest to Network Canvas", async () => {
      const si = new SyntheticInterview();
      si.addStage('FamilyPedigree', {
        nameField: { prompt: 'What do you call them?' },
        completeness: {
          scope: 'firstDegree',
          enforcement: 'recommended',
          itemText: {
            siblings: {
              listItem:
                '{isYou, select, true {Your brothers and sisters} other {{name}’s brothers and sisters}}',
            },
          },
          recommendedNote: 'Next again skips these.',
        },
      });
      const protocol = si.getProtocol();
      const config = protocol.stages[0] as unknown as {
        nodeConfiguration: { nameField: unknown };
        completeness: {
          itemText: Record<string, Record<string, unknown>>;
          recommendedNote: unknown;
        };
      };
      // The hint is Network Canvas's, which the interview shows for a stage
      // that holds none.
      expect(config.nodeConfiguration.nameField).toEqual({
        prompt: { 'en-US': 'What do you call them?' },
      });
      // A message is written as given, its arguments intact.
      expect(config.completeness.itemText.siblings!.listItem).toEqual({
        'en-US':
          '{isYou, select, true {Your brothers and sisters} other {{name}’s brothers and sisters}}',
      });
      // The rest of the checklist's words are Network Canvas's, so not held.
      expect(config.completeness.itemText).toEqual({
        siblings: { listItem: expect.any(Object) as unknown },
      });
      expect(config.completeness.recommendedNote).toEqual({
        'en-US': 'Next again skips these.',
      });
      const result = await validateSynthetic(protocol);
      expect(result.error?.issues ?? []).toEqual([]);
      expect(result.success).toBe(true);
    });

    it('leaves gender identity out when the stage does not ask about it', async () => {
      const si = new SyntheticInterview();
      const stage = si.addStage('FamilyPedigree', {
        askGenderIdentity: false,
      });
      const protocol = si.getProtocol();
      expect(stage.genderIdentity).toBeUndefined();
      const config = protocol.stages[0] as unknown as {
        nodeConfiguration: Record<string, unknown>;
      };
      expect(config.nodeConfiguration).toEqual({
        nameAttribute: stage.name,
        sexAssignedAtBirthAttribute: stage.sexAssignedAtBirth,
        egoAttribute: stage.ego,
      });
      // No gender identity variable is created either.
      type Typed = Record<string, { variables: Record<string, unknown> }>;
      const variables = (protocol.codebook.node as Typed)[stage.personType]!
        .variables;
      expect(Object.keys(variables)).toHaveLength(3);
      const result = await validateSynthetic(protocol);
      expect(result.error?.issues ?? []).toEqual([]);
      expect(result.success).toBe(true);
    });

    it('reuses a supplied person type and adds researcher form fields', async () => {
      const si = new SyntheticInterview();
      const person = si.addNodeType({ name: 'Relative' });
      const stage = si.addStage('FamilyPedigree', {
        subject: { entity: 'node', types: [person.id] },
        prompt: 'Draw your family',
        form: {
          fields: [{ component: 'Text', prompt: 'Occupation' }],
        },
      });
      stage.addFormField({ component: 'Toggle', prompt: 'Deceased' });

      const protocol = si.getProtocol();
      expect(stage.personType).toBe(person.id);
      const config = protocol.stages[0] as unknown as {
        prompt: LocalizedString;
        form: { fields: { prompt: LocalizedString }[] };
      };
      expect(config.prompt).toEqual({ 'en-US': 'Draw your family' });
      expect(config.form.fields.map((field) => field.prompt)).toEqual([
        { 'en-US': 'Occupation' },
        { 'en-US': 'Deceased' },
      ]);
      expect(config.form).not.toHaveProperty('title');

      const result = await validateSynthetic(protocol);
      expect(result.error?.issues ?? []).toEqual([]);
      expect(result.success).toBe(true);
    });

    it('seeds people and relationships a story writes onto it', () => {
      const si = new SyntheticInterview();
      const stage = si.addStage('FamilyPedigree', {
        initialNodes: { count: 2 },
      });
      si.setNodeAttribute(0, stage.ego, true);
      si.setNodeAttribute(1, stage.genderIdentity!, ['woman']);
      si.addEdges([[1, 0]], stage.edgeType);
      si.setEdgeAttribute(0, stage.kind, ['biological']);

      const network = si.getNetwork();
      expect(network.nodes).toHaveLength(2);
      expect(network.edges).toHaveLength(1);
      expect(network.edges[0]![entityAttributesProperty][stage.kind]).toEqual([
        'biological',
      ]);
    });
  });

  describe('edge variable codebook serialization', () => {
    it('serializes edge type variables in codebook', () => {
      const si = new SyntheticInterview();
      const et = si.addEdgeType({ name: 'Friendship' });
      et.addVariable({
        type: 'ordinal',
        name: 'Strength',
        options: [
          { label: 'Weak', value: 1 },
          { label: 'Strong', value: 3 },
        ],
      });

      const protocol = si.getProtocol();
      const edgeCodebook = protocol.codebook.edge[et.id] as Record<
        string,
        unknown
      >;
      const variables = edgeCodebook.variables as Record<
        string,
        { name: string; type: string }
      >;
      const varEntries = Object.values(variables);
      expect(varEntries).toHaveLength(1);
      expect(varEntries[0]!.name).toBe('Strength');
      expect(varEntries[0]!.type).toBe('ordinal');
    });
  });

  describe('setEdgeAttribute', () => {
    it('sets explicit attribute values on edges', () => {
      const si = new SyntheticInterview();
      const et = si.addEdgeType({ name: 'Friendship' });
      const varRef = et.addVariable({
        type: 'ordinal',
        name: 'Strength',
        options: [
          { label: 'Weak', value: 1 },
          { label: 'Strong', value: 3 },
        ],
      });

      si.addStage('NameGenerator', { initialNodes: { count: 3 } });
      si.addEdges(
        [
          [0, 1],
          [1, 2],
        ],
        et.id,
      );

      si.setEdgeAttribute(0, varRef.id, 3);
      si.setEdgeAttribute(1, varRef.id, 1);

      const network = si.getNetwork();
      expect(network.edges[0]![entityAttributesProperty][varRef.id]).toBe(3);
      expect(network.edges[1]![entityAttributesProperty][varRef.id]).toBe(1);
    });

    it('throws for out-of-range edge index', () => {
      const si = new SyntheticInterview();
      expect(() => si.setEdgeAttribute(0, 'var', 1)).toThrow(/out of range/);
    });

    it('keeps explicitly unset node and edge variables absent', () => {
      const si = new SyntheticInterview(21);
      const nt = si.addNodeType({ name: 'Person' });
      const nodeVariable = nt.addVariable({ type: 'boolean', name: 'Flag' });
      const et = si.addEdgeType({ name: 'Friendship' });
      const edgeVariable = et.addVariable({ type: 'boolean', name: 'Flag' });

      si.addStage('NameGenerator', {
        subject: { entity: 'node', types: [nt.id] },
        initialNodes: { count: 2 },
      });
      si.addEdges([[0, 1]], et.id);
      si.unsetNodeAttribute(0, nodeVariable.id);
      si.unsetEdgeAttribute(0, edgeVariable.id);

      const network = si.getNetwork();
      expect(network.nodes[0]![entityAttributesProperty]).not.toHaveProperty(
        nodeVariable.id,
      );
      expect(network.edges[0]![entityAttributesProperty]).not.toHaveProperty(
        edgeVariable.id,
      );
    });

    it('rejects malformed defined attributes on manual edges', () => {
      const si = new SyntheticInterview();
      const et = si.addEdgeType({ name: 'Friendship' });
      const flag = et.addVariable({ type: 'boolean', name: 'Flag' });

      si.addManualEdge(et.id, 'edge-1', 'person-1', 'person-2', {
        [flag.id]: { invalid: true },
      });

      expect(() => si.getNetwork()).toThrow();
    });
  });

  describe('stageMetadata passthrough', () => {
    it('passes stageMetadata through to interview payload', () => {
      const si = new SyntheticInterview();
      si.addStage('FamilyPedigree', { initialNodes: { count: 2 } });

      const metadata = {
        1: { hasSeenScaffoldPrompt: true, nodes: [] },
      };

      const payload = si.getInterviewPayload({
        currentStep: 1,
        stageMetadata: metadata,
      });

      expect(payload.stageMetadata).toEqual(metadata);
    });
  });

  describe('NetworkComposer', () => {
    it('auto-creates quickAdd, layout, and a default edge type', () => {
      const si = new SyntheticInterview();
      const stage = si.addStage('NetworkComposer', {
        initialNodes: { count: 3 },
      });
      stage.addEdgeType();

      const protocol = si.getProtocol();
      const stageConfig = protocol.stages[0] as Record<string, unknown>;

      expect(stageConfig.type).toBe('NetworkComposer');

      const [entry] = stageConfig.nodes as {
        subject: { entity: string; type: string };
        quickAdd: string;
      }[];
      expect(entry?.subject.entity).toBe('node');
      expect(
        variableType(
          protocol.codebook.node,
          entry?.subject.type ?? '',
          entry?.quickAdd ?? '',
        ),
      ).toBe('text');
      expect(protocol.codebook.layouts?.[String(stageConfig.layout)]).toEqual({
        name: 'composerLayout',
      });

      const edges = stageConfig.edges as {
        id: string;
        subject: { entity: string; type: string };
      }[];
      expect(edges).toHaveLength(1);
      expect(edges[0]!.id).toBeTruthy();
      expect(edges[0]!.subject.entity).toBe('edge');
      expect(Object.keys(protocol.codebook.edge)).toContain(
        edges[0]!.subject.type,
      );
    });

    it('produces a stage that passes the NetworkComposer schema', () => {
      const si = new SyntheticInterview(1);
      const nt = si.addNodeType({ name: 'Person' });
      const quickAddVar = nt.addVariable({ type: 'text', name: 'name' });
      const layout = si.addLayout({ name: 'Composer_Layout' });
      const friendship = si.addEdgeType({ name: 'Friendship' });

      const stage = si.addStage('NetworkComposer', {
        nodes: [{ type: nt.id, quickAdd: quickAddVar.id }],
        layout: layout.id,
        initialNodes: { count: 6 },
      });
      stage.addNodeFormField({ component: 'Number', label: 'Age' });
      stage.addEdgeType({
        type: friendship.id,
        form: { fields: [{ component: 'Toggle', label: 'Close friend?' }] },
      });
      stage.addEdgeType();

      const protocol = si.getProtocol();
      const builtStage = protocol.stages[0];

      const result = stageSchema.safeParse(builtStage);
      expect(result.success).toBe(true);
    });

    it('captions a field given no label with its variable name, as markdown that shows it as written', () => {
      const si = new SyntheticInterview();
      const person = si.addNodeType({ name: 'Person' });
      const nickname = person.addVariable({
        type: 'text',
        name: 'nick_name',
        component: 'Text',
      });
      const knows = si.addEdgeType({ name: 'Knows' });
      const note = knows.addVariable({
        type: 'text',
        name: 'Note',
        component: 'Text',
      });
      const stage = si.addStage('NetworkComposer', {
        nodes: [{ type: person.id }],
      });
      stage.addNodeFormField({ variable: nickname.id, component: 'Text' });
      stage.addEdgeType({
        type: knows.id,
        form: { fields: [{ variable: note.id, component: 'Text' }] },
      });

      const builtStage = si.getProtocol().stages[0];
      if (builtStage?.type !== 'NetworkComposer') {
        throw new Error('Expected a NetworkComposer stage');
      }
      expect(builtStage.nodes[0]?.form?.fields?.[0]?.label).toEqual({
        'en-US': 'nick\\_name',
      });
      expect(builtStage.edges?.[0]?.form?.fields?.[0]?.label).toEqual({
        'en-US': 'Note',
      });
      expect(stageSchema.safeParse(builtStage).success).toBe(true);
    });

    it('rejects duplicate edge subject types through the protocol schema', () => {
      const si = new SyntheticInterview(2);
      const friendship = si.addEdgeType({ name: 'Friendship' });
      const stage = si.addStage('NetworkComposer');
      stage.addEdgeType({ type: friendship.id });
      stage.addEdgeType({ type: friendship.id });

      const { localization, schemaVersion, codebook, stages, interfaceText } =
        si.getProtocol();
      const result = CurrentProtocolSchema.safeParse({
        name: 'Duplicate edge entries',
        localization,
        schemaVersion,
        codebook,
        stages,
        interfaceText,
      });
      expect(
        result.error?.issues.map(({ path, message }) => ({
          path: path.join('.'),
          message,
        })),
      ).toEqual([
        {
          path: 'stages.0.edges.1.subject.type',
          message:
            'Network Composer edge entries list edge type "Friendship" more than once.',
        },
      ]);
    });

    it('omits a node entry’s form when no node form fields are added', () => {
      const si = new SyntheticInterview();
      const stage = si.addStage('NetworkComposer');
      stage.addEdgeType();

      const builtStage = si.getProtocol().stages[0];
      if (builtStage?.type !== 'NetworkComposer') {
        throw new Error('Expected a NetworkComposer stage');
      }
      expect(builtStage.nodes).toHaveLength(1);
      expect(builtStage.nodes[0]).not.toHaveProperty('form');
    });

    it('emits the component on a NetworkComposer node attribute field', () => {
      const si = new SyntheticInterview();
      const node = si.addNodeType({ name: 'person' });
      const stage = si.addStage('NetworkComposer', {
        nodes: [{ type: node.id }],
      });
      stage.addNodeFormField({ component: 'Number', label: 'Age' });
      const payload = si.getInterviewPayload();
      const composer = payload.protocol.stages.find(
        (s) => s.type === 'NetworkComposer',
      );
      if (composer?.type !== 'NetworkComposer') {
        throw new Error('Expected a NetworkComposer stage');
      }
      expect(composer.nodes[0]?.form?.fields?.[0]?.component).toBe('Number');
    });

    it('draws builder nodes inside a NetworkComposer field date window', () => {
      const si = new SyntheticInterview(7);
      const node = si.addNodeType({ name: 'Person' });
      const born = node.addVariable({
        name: 'Born',
        type: 'datetime',
        component: 'DatePicker',
      });
      const stage = si.addStage('NetworkComposer', {
        nodes: [{ type: node.id }],
        initialNodes: { count: 3 },
      });
      stage.addNodeFormField({
        variable: born.id,
        component: 'RelativeDatePicker',
        parameters: { anchor: '2020-06-15', before: 0, after: 0 },
      });

      const values = si
        .getNetwork()
        .nodes.map((entry) => entry[entityAttributesProperty][born.id]);

      expect(values).toEqual(['2020-06-15', '2020-06-15', '2020-06-15']);
    });

    it('refuses disjoint ordinary-form and composer date windows', () => {
      const si = new SyntheticInterview(7);
      const node = si.addNodeType({ name: 'Person' });
      const born = node.addVariable({
        name: 'Born',
        type: 'datetime',
        component: 'DatePicker',
        parameters: {
          type: 'full',
          min: '2000-01-01',
          max: '2010-12-31',
        },
      });
      si.addStage('AlterForm', {
        subject: { entity: 'node', types: [node.id] },
        form: {
          fields: [
            {
              variable: born.id,
              component: 'DatePicker',
              prompt: 'When?',
            },
          ],
        },
      });
      const composer = si.addStage('NetworkComposer', {
        nodes: [{ type: node.id }],
        initialNodes: { count: 1 },
      });
      composer.addNodeFormField({
        variable: born.id,
        component: 'DatePicker',
        parameters: {
          type: 'full',
          min: '2020-01-01',
          max: '2030-12-31',
        },
      });

      expect(() => si.getNetwork()).toThrow(
        'this protocol renders one attribute with incompatible date controls',
      );
    });

    it('rejects a stage subject, since node entries name the node types', () => {
      const si = new SyntheticInterview();
      const person = si.addNodeType({ name: 'Person' });
      expect(() =>
        si.addStage('NetworkComposer', {
          subject: { entity: 'node', types: [person.id] },
        }),
      ).toThrow(/names its node types in `nodes`/);
    });
  });
});

describe('e2e-matrix builder extensions', () => {
  const filter: FilterInput = {
    join: 'AND',
    rules: [
      {
        id: 'rule-1',
        type: 'node',
        options: { type: 'person', operator: 'EXISTS' },
      },
    ],
  };

  // The filter as emitted: each rule given its own id.
  const emittedFilter = {
    ...filter,
    rules: filter.rules.map((rule) => ({ ...rule, id: anObjectId })),
  };

  it('emits skipLogic and stage-level filter on stage configs', () => {
    const synth = new SyntheticInterview();
    const person = synth.addNodeType({ name: 'Person' });
    synth.addStage('NameGenerator', {
      subject: { entity: 'node', types: [person.id] },
      skipLogic: { action: 'SKIP', filter },
      filter,
    });
    const stage = synth.getProtocol().stages[0] as Record<string, unknown>;
    expect(stage.skipLogic).toEqual({ action: 'SKIP', filter: emittedFilter });
    expect(stage.filter).toEqual(emittedFilter);
  });

  it('emits skipLogic destinations (stage and finish) on stage configs', () => {
    const synth = new SyntheticInterview();
    const source = synth.addInformationStage({ title: 'Source' });
    synth.addInformationStage({
      title: 'Finish source',
      skipLogic: { action: 'SKIP', filter, destination: { type: 'finish' } },
    });
    const target = synth.addInformationStage({ title: 'Target' });
    // The handle's stageEntry is the stored entry, so setting skipLogic after
    // the destination stage exists flows into the emitted protocol.
    source.stageEntry.skipLogic = {
      action: 'SKIP',
      filter,
      destination: { type: 'stage', stageId: target.id },
    };
    const stages = synth.getProtocol().stages;
    expect(stages[0]?.skipLogic).toEqual({
      action: 'SKIP',
      filter: emittedFilter,
      destination: { type: 'stage', stageId: target.id },
    });
    expect(stages[1]?.skipLogic).toEqual({
      action: 'SKIP',
      filter: emittedFilter,
      destination: { type: 'finish' },
    });
  });

  it('emits panel filter', () => {
    const synth = new SyntheticInterview();
    const person = synth.addNodeType({ name: 'Person' });
    const ng = synth.addStage('NameGenerator', {
      subject: { entity: 'node', types: [person.id] },
    });
    ng.addPanel({ title: 'Filtered', dataSource: 'existing', filter });
    const stage = synth.getProtocol().stages[0] as {
      panels: { filter?: unknown }[];
    };
    expect(stage.panels[0]?.filter).toEqual(emittedFilter);
  });

  it('passes hint/showValidationHints/inline/parameters through form fields', () => {
    const synth = new SyntheticInterview();
    const person = synth.addNodeType({ name: 'Person' });
    const af = synth.addStage('AlterForm', {
      subject: { entity: 'node', types: [person.id] },
    });
    af.addFormField({
      component: 'Text',
      hint: 'A helpful hint',
      showValidationHints: true,
      inline: true,
      parameters: { minLabel: 'Low' },
    });
    af.addFormField({ component: 'Number' });
    const stage = synth.getProtocol().stages[0] as {
      form: { fields: Record<string, unknown>[] };
    };
    expect(stage.form.fields[0]?.hint).toEqual({ 'en-US': 'A helpful hint' });
    expect(stage.form.fields[0]?.showValidationHints).toBe(true);
    expect(stage.form.fields[0]?.inline).toBe(true);
    expect(stage.form.fields[1]).not.toHaveProperty('inline');
  });

  it('passes inline through the fields of every other form', () => {
    const synth = new SyntheticInterview();
    const person = synth.addNodeType({ name: 'Person' });
    const knows = synth.addEdgeType({ name: 'Knows' });
    synth
      .addStage('EgoForm', {})
      .addFormField({ component: 'Text', inline: true });
    synth
      .addStage('NameGenerator', {
        subject: { entity: 'node', types: [person.id] },
      })
      .addFormField({ component: 'Text', inline: true });
    synth
      .addStage('AlterEdgeForm', {
        subject: { entity: 'edge', type: knows.id },
      })
      .addFormField({ component: 'Text', inline: false });
    const stages = synth.getProtocol().stages as {
      type: string;
      form?: { fields: Record<string, unknown>[] };
    }[];
    expect(
      stages
        .filter((stage) => stage.form !== undefined)
        .map((stage) => [stage.type, stage.form?.fields[0]?.inline]),
    ).toEqual([
      ['EgoForm', true],
      ['NameGenerator', true],
      ['AlterEdgeForm', false],
    ]);
  });

  it('never emits form.title on AlterForm/AlterEdgeForm', () => {
    const synth = new SyntheticInterview();
    const person = synth.addNodeType({ name: 'Person' });
    synth.addStage('AlterForm', {
      subject: { entity: 'node', types: [person.id] },
      form: { title: 'Should be dropped', fields: [] },
    });
    const stage = synth.getProtocol().stages[0] as {
      form: Record<string, unknown>;
    };
    expect(stage.form).not.toHaveProperty('title');
  });

  it('passes sortOrder through Sociogram prompts', () => {
    const synth = new SyntheticInterview();
    const person = synth.addNodeType({ name: 'Person' });
    const soc = synth.addStage('Sociogram', {
      subject: { entity: 'node', types: [person.id] },
    });
    soc.addPrompt({
      sortOrder: [{ property: 'name', direction: 'asc' }],
    });
    const stage = synth.getProtocol().stages[0] as {
      prompts: { sortOrder?: unknown }[];
    };
    expect(stage.prompts[0]?.sortOrder).toEqual([
      { id: anObjectId, type: person.id, property: 'name', direction: 'asc' },
    ]);
  });

  it('builds a Sociogram prompt that sorts and orders several node types', () => {
    const synth = new SyntheticInterview();
    const person = synth.addNodeType({ name: 'Person' });
    const place = synth.addNodeType({ name: 'Place' });
    const soc = synth.addStage('Sociogram', {
      subject: { entity: 'node', types: [person.id, place.id] },
      initialNodes: { count: { [person.id]: 2, [place.id]: 1 } },
      functions: numberOfEdges,
    });
    soc.addPrompt({
      sortOrder: [
        { contextual: 'nodeType', order: [place.id, person.id] },
        { type: place.id, property: 'name', direction: 'desc' },
        { function: NUMBER_OF_EDGES, direction: 'desc' },
        { contextual: 'existingOrder', direction: 'asc' },
      ],
    });
    // The rules by node type and by a function name no node type.
    const stage = synth.getProtocol().stages[0] as {
      prompts: { sortOrder?: unknown }[];
    };
    expect(stage.prompts[0]?.sortOrder).toEqual([
      { id: anObjectId, contextual: 'nodeType', order: [place.id, person.id] },
      { id: anObjectId, type: place.id, property: 'name', direction: 'desc' },
      { id: anObjectId, function: NUMBER_OF_EDGES, direction: 'desc' },
      { id: anObjectId, contextual: 'existingOrder', direction: 'asc' },
    ]);
    expect(synth.getNetwork().nodes.map(({ type }) => type)).toEqual([
      person.id,
      person.id,
      place.id,
    ]);
    expectValid(synth);
  });

  it('builds a One-to-Many prompt with a focal role and typed sort rules for several node types', () => {
    const synth = new SyntheticInterview();
    const person = synth.addNodeType({ name: 'Person' });
    const place = synth.addNodeType({ name: 'Place' });
    const visits = synth.addEdgeType({ name: 'Visits', directed: true });
    const census = synth.addStage('OneToManyDyadCensus', {
      initialNodes: { count: { [person.id]: 2, [place.id]: 1 } },
    });
    census.addPrompt({
      createEdge: visits.id,
      focalTypes: [place.id],
      listedTypes: [place.id, person.id],
      focalRole: 'target',
      bucketSortOrder: [{ property: 'name', direction: 'asc' }],
      binSortOrder: [
        { contextual: 'nodeType', order: [person.id, place.id] },
        { type: person.id, property: 'name', direction: 'desc' },
      ],
    });
    expect(synth.getProtocol().stages[0]).toMatchObject({
      prompts: [
        {
          createEdge: visits.id,
          focalTypes: [place.id],
          listedTypes: [place.id, person.id],
          focalRole: 'target',
          bucketSortOrder: [
            {
              id: anObjectId,
              type: place.id,
              property: 'name',
              direction: 'asc',
            },
          ],
          binSortOrder: [
            {
              id: anObjectId,
              contextual: 'nodeType',
              order: [person.id, place.id],
            },
            {
              id: anObjectId,
              type: person.id,
              property: 'name',
              direction: 'desc',
            },
          ],
        },
      ],
    });
    expectValid(synth);
  });

  it('sorts bins and a roster by Existing order', async () => {
    const synth = new SyntheticInterview();
    const person = synth.addNodeType({ name: 'Person' });
    const sortOrder = [
      { contextual: 'existingOrder' as const, direction: 'desc' as const },
    ];
    const subject = { entity: 'node' as const, types: [person.id] };
    const options = { subject };
    synth.addStage('OrdinalBin', options).addPrompt({
      bucketSortOrder: sortOrder,
    });
    synth.addStage('CategoricalBin', options).addPrompt({
      binSortOrder: sortOrder,
    });
    synth
      .addStage('NameGeneratorRoster', {
        ...options,
        sortOptions: { sortOrder },
      })
      .addPrompt();

    const written = [{ id: anObjectId, ...sortOrder[0] }];
    expect(synth.getProtocol().stages).toMatchObject([
      { prompts: [{ bucketSortOrder: written }] },
      { prompts: [{ binSortOrder: written }] },
      { sortOptions: { sortOrder: written } },
      { type: 'FinishSession' },
    ]);
    // The roster's data file is only a name here, and is reported as missing.
    const { error } = await validateSynthetic(synth.getProtocol());
    expect(
      (error?.issues ?? []).filter(({ path }) => !path.includes('dataSource')),
    ).toEqual([]);
  });

  it('defaults the node types of a One-to-Many prompt to those that the edge type connects', () => {
    const synth = new SyntheticInterview();
    const person = synth.addNodeType({ name: 'Person' });
    const place = synth.addNodeType({ name: 'Place' });
    const visits = synth.addEdgeType({
      name: 'Visits',
      directed: true,
      endpointRules: [{ sourceType: person.id, targetType: place.id }],
    });
    const census = synth.addStage('OneToManyDyadCensus');
    census.addPrompt({ createEdge: visits.id });
    census.addPrompt({ createEdge: visits.id, focalRole: 'target' });
    census.addPrompt({ createEdge: visits.id, listedTypes: [place.id] });
    census.addPrompt({ createEdge: visits.id, focalTypes: [person.id] });
    expect(synth.getProtocol().stages[0]).toMatchObject({
      prompts: [
        { focalTypes: [person.id], listedTypes: [place.id] },
        {
          focalTypes: [place.id],
          listedTypes: [person.id],
          focalRole: 'target',
        },
        { focalTypes: [person.id], listedTypes: [place.id] },
        { focalTypes: [person.id], listedTypes: [place.id] },
      ],
    });
    expectValid(synth);
  });

  it('gives a One-to-Many prompt a focal role only when its edge type is directed', () => {
    const synth = new SyntheticInterview();
    synth.addNodeType({ name: 'Person' });
    const knows = synth.addEdgeType({ name: 'Knows' });
    const census = synth.addStage('OneToManyDyadCensus');
    census.addPrompt({ createEdge: knows.id, focalRole: 'target' });
    const stage = synth.getProtocol().stages[0] as {
      prompts: Record<string, unknown>[];
    };
    expect(stage.prompts[0]).not.toHaveProperty('focalRole');
    expectValid(synth);
  });

  it('emits Anonymisation validation', () => {
    const synth = new SyntheticInterview();
    synth.addStage('Anonymisation', {
      validation: { minLength: 4, maxLength: 12 },
    });
    const stage = synth.getProtocol().stages[0] as Record<string, unknown>;
    expect(stage.validation).toEqual({ minLength: 4, maxLength: 12 });
  });

  it('emits protocol experiments only once they are set', () => {
    const synth = new SyntheticInterview();
    expect(synth.getInterviewPayload().protocol).not.toHaveProperty(
      'experiments',
    );

    synth.setExperiments({});
    expect(synth.getInterviewPayload().protocol.experiments).toStrictEqual({});
  });

  it('passes additionalAttributes through NameGenerator-family prompts', () => {
    const synth = new SyntheticInterview();
    const person = synth.addNodeType({ name: 'Person' });
    const closeTie = person.addVariable({ type: 'boolean', name: 'closeTie' });
    const ng = synth.addStage('NameGenerator', {
      subject: { entity: 'node', types: [person.id] },
    });
    ng.addPrompt({
      text: 'Who is close to you?',
      additionalAttributes: [{ variable: closeTie.id, value: true }],
    });
    const stage = synth.getProtocol().stages[0] as {
      prompts: { additionalAttributes?: unknown }[];
    };
    expect(stage.prompts[0]?.additionalAttributes).toEqual([
      { id: anObjectId, variable: closeTie.id, value: true },
    ]);
  });

  it('emits encrypted on node text variables and rejects it on edge/ego', () => {
    const synth = new SyntheticInterview();
    const person = synth.addNodeType({ name: 'Person' });
    const nameVar = person.addVariable({
      type: 'text',
      name: 'name',
      encrypted: true,
    });
    const codebook = synth.getProtocol().codebook as {
      node: Record<
        string,
        { variables: Record<string, { encrypted?: boolean }> }
      >;
    };
    expect(codebook.node[person.id]?.variables[nameVar.id]?.encrypted).toBe(
      true,
    );

    // Redeclaring an existing node variable with encrypted:true mutates the
    // existing entry rather than being silently dropped by the dedupe branch.
    const nameVarAgain = person.addVariable({
      type: 'text',
      name: 'name',
      encrypted: true,
    });
    expect(nameVarAgain.id).toBe(nameVar.id);

    // Edge/ego variables never carry `encrypted` — protocol-validation's
    // variable schema rejects it outright for those entities, so the builder
    // must not thread it through those paths at all.
    const colleague = synth.addEdgeType({ name: 'Colleague' });
    const edgeVar = colleague.addVariable({ type: 'text', name: 'note' });
    const codebookWithEdge = synth.getProtocol().codebook as {
      edge: Record<
        string,
        { variables: Record<string, { encrypted?: boolean }> }
      >;
    };
    expect(
      codebookWithEdge.edge[colleague.id]?.variables[edgeVar.id],
    ).not.toHaveProperty('encrypted');
  });

  it('emits interviewScript verbatim on stage configs', () => {
    const synth = new SyntheticInterview();
    const person = synth.addNodeType({ name: 'Person' });
    synth.addStage('NameGenerator', {
      subject: { entity: 'node', types: [person.id] },
      interviewScript: 'Ask the participant who they trust.',
    });
    const stage = synth.getProtocol().stages[0] as Record<string, unknown>;
    expect(stage.interviewScript).toBe('Ask the participant who they trust.');
  });

  it('passes hint/showValidationHints through NetworkComposer form fields', () => {
    const synth = new SyntheticInterview();
    const person = synth.addNodeType({ name: 'Person' });
    const nc = synth.addStage('NetworkComposer', {
      nodes: [{ type: person.id }],
    });
    nc.addNodeFormField({
      component: 'Text',
      label: 'Age',
      hint: 'Enter age in years',
      showValidationHints: true,
    });
    const stage = synth.getProtocol().stages[0];
    if (stage?.type !== 'NetworkComposer') {
      throw new Error('Expected a NetworkComposer stage');
    }
    const [field] = stage.nodes[0]?.form?.fields ?? [];
    expect(field?.hint).toEqual({ 'en-US': 'Enter age in years' });
    expect(field?.showValidationHints).toBe(true);
  });
});

describe('quickAdd variable reference', () => {
  it('defaults NameGeneratorQuickAdd.quickAdd to the seeded name variable id', () => {
    const synth = new SyntheticInterview();
    const person = synth.addNodeType({ name: 'Person' });
    const stage = synth.addStage('NameGeneratorQuickAdd', {
      subject: { entity: 'node', types: [person.id] },
    });
    stage.addPrompt();
    const config = synth.getProtocol().stages[0] as { quickAdd: string };
    // The auto-seeded "name" variable is the node type's first variable.
    const nameVarId = synth.getVariableIds(person.id)[0];
    expect(config.quickAdd).toBe(nameVarId);
    expect(config.quickAdd).not.toBe('name');
  });
});

describe('addInformationStage content', () => {
  const contentOf = (synth: SyntheticInterview) =>
    (
      synth.getProtocol().stages[0] as {
        content: Record<string, string>;
        interviewScript?: string;
      }
    ).content;

  it('writes the title as a heading and the text as the body, with the interviewScript verbatim', () => {
    const synth = new SyntheticInterview();
    synth.setLocalization({ defaultLocale: 'en', locales: ['en'] });
    synth.addInformationStage({
      title: 'Media stage',
      text: 'Hello',
      interviewScript: 'Internal note.',
    });
    const stage = synth.getProtocol().stages[0] as {
      interviewScript?: string;
    };
    expect(contentOf(synth)).toEqual({ en: '# Media stage\n\nHello' });
    expect(stage.interviewScript).toBe('Internal note.');
  });

  it('writes each block as an asset image after the text', () => {
    const synth = new SyntheticInterview();
    synth.setLocalization({ defaultLocale: 'en', locales: ['en'] });
    synth.addInformationStage({
      title: 'Media',
      text: 'Look',
      blocks: [
        { assetId: 'img-1', description: 'A map', size: 'large' },
        { assetId: 'vid-1', autoplay: false, loop: false },
      ],
    });
    expect(contentOf(synth).en).toBe(
      '# Media\n\nLook\n\n![A map](asset:img-1?size=large)\n\n![](asset:vid-1?autoplay=false&loop=false)',
    );
  });

  it('composes a page per language when the inputs are written per language', () => {
    const synth = new SyntheticInterview();
    synth.setLocalization({ defaultLocale: 'en', locales: ['en', 'fr'] });
    synth.addInformationStage({
      title: { en: 'Welcome', fr: 'Bienvenue' },
      blocks: [{ assetId: 'img-1', description: { en: 'Map', fr: 'Carte' } }],
    });
    expect(contentOf(synth)).toEqual({
      en: '# Welcome\n\n![Map](asset:img-1)',
      fr: '# Bienvenue\n\n![Carte](asset:img-1)',
    });
  });

  // Each part was once a text of its own, which a participant read in their
  // language or, without a translation there, as the interview falls back.
  // The page in each language is those parts as they were read there.
  describe('a part without a translation reads as the interview falls back', () => {
    const informationIn = (
      localization: { defaultLocale: string; locales: string[] },
      opts: Parameters<SyntheticInterview['addInformationStage']>[0],
    ) => {
      const synth = new SyntheticInterview();
      synth.setLocalization(localization);
      synth.addInformationStage(opts);
      return contentOf(synth);
    };
    const EN_FR = { defaultLocale: 'en', locales: ['en', 'fr'] };

    it('keeps text written once under a translated title', () => {
      expect(
        informationIn(EN_FR, {
          title: { en: 'Welcome', fr: 'Bienvenue' },
          text: 'Please read these instructions.',
        }),
      ).toEqual({
        en: '# Welcome\n\nPlease read these instructions.',
        fr: '# Bienvenue\n\nPlease read these instructions.',
      });
    });

    it('keeps a title written once above translated text', () => {
      expect(
        informationIn(EN_FR, {
          title: 'Welcome',
          text: { en: 'Hello', fr: 'Bonjour' },
        }),
      ).toEqual({
        en: '# Welcome\n\nHello',
        fr: '# Welcome\n\nBonjour',
      });
    });

    it('keeps a translated part missing one language in the default language', () => {
      expect(
        informationIn(EN_FR, {
          title: { en: 'Welcome', fr: 'Bienvenue' },
          text: { en: 'Hello' },
        }),
      ).toEqual({ en: '# Welcome\n\nHello', fr: '# Bienvenue\n\nHello' });
    });

    it('keeps a description written once, and one missing a language', () => {
      expect(
        informationIn(EN_FR, {
          title: { en: 'Welcome', fr: 'Bienvenue' },
          blocks: [
            { assetId: 'img-1', description: 'A map' },
            { assetId: 'img-2', description: { en: 'A tree' } },
            { assetId: 'img-3' },
          ],
        }),
      ).toEqual({
        en: '# Welcome\n\n![A map](asset:img-1)\n\n![A tree](asset:img-2)\n\n![](asset:img-3)',
        fr: '# Bienvenue\n\n![A map](asset:img-1)\n\n![A tree](asset:img-2)\n\n![](asset:img-3)',
      });
    });

    it('keeps a translated description under a title written once', () => {
      expect(
        informationIn(EN_FR, {
          title: 'Welcome',
          blocks: [
            { assetId: 'img-1', description: { en: 'Map', fr: 'Carte' } },
          ],
        }),
      ).toEqual({
        en: '# Welcome\n\n![Map](asset:img-1)',
        fr: '# Welcome\n\n![Carte](asset:img-1)',
      });
    });

    // The page is written in the languages a part is written in; a
    // participant reading the default language falls back to it, as they
    // fell back to the text.
    it('writes a page only in the language a part alone is written in', () => {
      expect(
        informationIn(EN_FR, { title: 'Welcome', text: { fr: 'Bonjour' } }),
      ).toEqual({ fr: '# Welcome\n\nBonjour' });
    });

    it("reads a part without a language in that language's closest relative", () => {
      expect(
        informationIn(
          { defaultLocale: 'en', locales: ['en', 'fr', 'fr-CA'] },
          {
            title: { 'en': 'Welcome', 'fr-CA': 'Bienvenue' },
            text: { en: 'Hello', fr: 'Bonjour' },
          },
        ),
      ).toEqual({
        'en': '# Welcome\n\nHello',
        'fr': '# Bienvenue\n\nBonjour',
        'fr-CA': '# Bienvenue\n\nBonjour',
      });
    });

    it('writes no page in a language no part has', () => {
      expect(
        informationIn(
          { defaultLocale: 'en', locales: ['en', 'fr', 'es'] },
          { title: { en: 'Welcome', fr: 'Bienvenue' }, text: 'Hello' },
        ),
      ).toEqual({ en: '# Welcome\n\nHello', fr: '# Bienvenue\n\nHello' });
    });

    // Schema 9 holds no blank translation: it is left out, and the
    // language falls back to another, as the migration does.
    it('leaves out a translation that is blank', () => {
      expect(
        informationIn(EN_FR, {
          title: { en: 'Welcome', fr: '  ' },
          text: 'Hello',
        }),
      ).toEqual({ en: '# Welcome\n\nHello' });
    });
  });

  // A part written per language is a message, and a participant is shown it
  // with its values filled in, read as markdown. Its words are escaped to
  // show as written; the values, versions and count it shows are left as
  // they are. A part written as a string is the words as typed.
  describe('a part shows its values, and its words as written', () => {
    type Value = string | number;
    // The page as the interview reads it for these values (see
    // `dynamicMessageParts`): a number is a plural's count, any other value
    // a select's case, and each is shown as its text.
    const shown = (message: string, values: Record<string, Value> = {}) =>
      dynamicMessageParts(message, 'en', (name) => {
        const value = values[name];
        if (value === undefined) return { missing: true };
        return typeof value === 'number'
          ? { missing: false, count: value }
          : { missing: false, case: value };
      })
        .map((part) =>
          typeof part === 'string' ? part : String(values[part.argument]),
        )
        .join('');
    const page = (
      opts: Parameters<SyntheticInterview['addInformationStage']>[0],
    ) => {
      const synth = new SyntheticInterview();
      synth.setLocalization({ defaultLocale: 'en', locales: ['en'] });
      synth.addInformationStage(opts);
      return contentOf(synth).en ?? '';
    };
    // What a participant reads as a file's description: the image's
    // alternative text, as the interview's markdown reads it.
    const description = (message: string, values: Record<string, Value>) =>
      assetBlocksInMarkdown(shown(message, values))[0]?.block.description;

    const COUNT = '{count, plural, one {# item} other {# items}}';

    it("shows a plural title's count as the number", () => {
      const message = page({ title: { en: COUNT } });
      expect(shown(message, { count: 1 })).toBe('# 1 item');
      expect(shown(message, { count: 3 })).toBe('# 3 items');
    });

    it("escapes the words in a title's versions, and not its count", () => {
      const message = page({
        title: {
          en: '{count, plural, one {# *new* item} other {# new_items <here>}}',
        },
      });
      expect(shown(message, { count: 1 })).toBe('# 1 \\*new\\* item');
      expect(shown(message, { count: 3 })).toBe('# 3 new\\_items &lt;here&gt;');
    });

    it("keeps a title's select and its values", () => {
      const message = page({
        title: {
          en: 'Hi {name}: {relation, select, parent {*your* parent} other {someone}}',
        },
      });
      expect(shown(message, { name: 'Ana', relation: 'parent' })).toBe(
        '# Hi Ana: \\*your\\* parent',
      );
      expect(shown(message, { name: 'Ana', relation: 'friend' })).toBe(
        '# Hi Ana: someone',
      );
    });

    it("reads a title's quoted text as the words it quotes", () => {
      expect(shown(page({ title: { en: "'<'tag> and ''quote''" } }))).toBe(
        "# &lt;tag&gt; and 'quote'",
      );
      expect(shown(page({ title: { en: "Rock 'n' roll '{'live'}'" } }))).toBe(
        "# Rock 'n' roll {live}",
      );
    });

    it('escapes markdown in the words of a title', () => {
      expect(shown(page({ title: { en: '1. *A*_b_ #\nnext' } }))).toBe(
        '# 1\\. \\*A\\*\\_b\\_ \\# next',
      );
      // Standard markdown strikes nothing through, so a tilde is words.
      expect(shown(page({ title: { en: '~{name}~' } }), { name: 'Ana' })).toBe(
        '# ~Ana~',
      );
    });

    it('does not let a run of # ending a title close the heading', () => {
      expect(
        shown(page({ title: { en: '{n, select, other {Chapter ##}}' } }), {
          n: 'x',
        }),
      ).toBe('# Chapter \\##');
      expect(shown(page({ title: { en: '#' } }))).toBe('# \\#');
    });

    it('shows a title written as a string as typed', () => {
      expect(shown(page({ title: "Rock 'n' roll {live}" }))).toBe(
        "# Rock 'n' roll {live}",
      );
      expect(shown(page({ title: 'Item #3 *x*' }))).toBe('# Item #3 \\*x\\*');
      // Each `#` of a run that opens a line is escaped, as a run that a
      // space follows is anywhere.
      expect(shown(page({ title: '##' }))).toBe('# \\#\\#');
    });

    it('keeps the text as the markdown it is written in', () => {
      const message = page({
        title: 'T',
        text: {
          en: '{count, plural, one {# *new* item} other {# *new* items}}',
        },
      });
      expect(shown(message, { count: 3 })).toBe('# T\n\n3 *new* items');
      expect(shown(page({ title: 'T', text: '*Hi* {name}' }))).toBe(
        '# T\n\n*Hi* {name}',
      );
    });

    it("reads a description's quoted text as the words it quotes", () => {
      const message = page({
        title: 'T',
        blocks: [
          { assetId: 'img-1', description: { en: "'<'tag> [b] ''quote''" } },
        ],
      });
      expect(description(message, {})).toBe("<tag> [b] 'quote'");
    });

    // Validation refuses a block whose description shows a value or chooses
    // between versions, so no participant reads this one; the page keeps
    // the message as written, for that to be reported of it.
    it("keeps the values and count a description's message shows", () => {
      const message = page({
        title: 'T',
        blocks: [
          {
            assetId: 'img-1',
            description: {
              en: '{count, plural, one {# photo} other {# photos}} of {place} [draft] \\ *x*',
            },
          },
        ],
      });
      expect(description(message, { count: 1, place: 'Oslo' })).toBe(
        '1 photo of Oslo [draft] \\ *x*',
      );
      expect(description(message, { count: 3, place: 'Oslo' })).toBe(
        '3 photos of Oslo [draft] \\ *x*',
      );
    });

    it('shows a description written as a string as typed', () => {
      const message = page({
        title: 'T',
        blocks: [{ assetId: 'img-1', description: "A [b] c\\d {e} it's #1" }],
      });
      expect(description(message, {})).toBe("A [b] c\\d {e} it's #1");
    });
  });

  // The title, the text and each file were once drawn apart, so what the
  // text left open ended with it. In one page it would run on over the
  // files below, as the Information migration closes it for.
  describe('text that leaves something open', () => {
    const page = (
      opts: Parameters<SyntheticInterview['addInformationStage']>[0],
    ) => {
      const synth = new SyntheticInterview();
      synth.setLocalization({ defaultLocale: 'en', locales: ['en'] });
      synth.addInformationStage(opts);
      return contentOf(synth).en ?? '';
    };
    // The files a participant is shown, as the interview's markdown reads
    // the page: a file swallowed by a code block or a comment is not one.
    const filesShown = (text: string | LocalizedString) =>
      assetBlocksInMarkdown(
        messageText(
          page({
            title: 'T',
            text,
            blocks: [{ assetId: 'photo', description: 'Map' }],
          }),
        ),
      ).map(({ block }) => block);

    it.each([
      ['a code block fenced with backticks', '```\nExample'],
      ['a code block with a longer fence', '````\nExample'],
      ['a code block fenced with tildes', '~~~\nExample'],
      ['an HTML comment', '<!-- note'],
      ['a pre element', '<pre>\nkept as typed'],
      ['a processing instruction', '<?php echo 1'],
    ])('closes %s, so the file below it is still shown', (_what, text) => {
      expect(filesShown(text)).toEqual([
        { assetId: 'photo', description: 'Map' },
      ]);
    });

    it('closes each language of text written per language', () => {
      expect(filesShown({ en: '```\nExample' })).toEqual([
        { assetId: 'photo', description: 'Map' },
      ]);
    });

    // Raw HTML is shown as the characters typed, so an element it opens
    // holds nothing below it, and no end is written for it.
    it.each([
      ['bold', 'Read <strong>this'],
      ['a raw block', '<div>\n\nInside'],
    ])(
      'writes no end for %s the text left open before the file',
      (_what, text) => {
        expect(
          page({
            title: 'T',
            text,
            blocks: [{ assetId: 'photo' }],
          }),
        ).toBe(`# T\n\n${text}\n\n![](asset:photo)`);
      },
    );
  });

  it('takes the stage label as the heading of a page with nothing else', () => {
    const synth = new SyntheticInterview();
    synth.setLocalization({ defaultLocale: 'en', locales: ['en'] });
    synth.addInformationStage({ title: ' ', text: ' ', label: 'Intro screen' });
    expect(contentOf(synth)).toEqual({ en: '# Intro screen' });
  });

  it('writes text given as a string in the default language set after the stage is added', () => {
    const synth = new SyntheticInterview();
    synth.addInformationStage({ title: 'Bienvenue', text: 'Lisez ceci.' });
    synth.setLocalization({ defaultLocale: 'fr', locales: ['fr'] });
    expect(contentOf(synth)).toEqual({ fr: '# Bienvenue\n\nLisez ceci.' });
  });
});

describe('validation rules on generated nodes', () => {
  // Enough seeds that a rule satisfied by luck on one of them cannot pass:
  // two booleans agree half the time by chance, so a single seed proves
  // nothing about `sameAs`.
  const SEEDS = [1, 2, 7, 42, 99, 1234, 20260727];

  const attributesOf = (network: NcNetwork) =>
    network.nodes.map((node) => node[entityAttributesProperty]);

  it('gives every member of a sameAs pair one value', () => {
    for (const seed of SEEDS) {
      const si = new SyntheticInterview(seed);
      const nt = si.addNodeType();
      const flagA = nt.addVariable({ type: 'boolean', name: 'flagA' });
      const flagB = nt.addVariable({
        type: 'boolean',
        name: 'flagB',
        validation: { sameAs: flagA.id },
      });
      si.addStage('Sociogram', {
        subject: { entity: 'node', types: [nt.id] },
        initialNodes: { count: 8 },
      });

      for (const attrs of attributesOf(si.getNetwork())) {
        expect(attrs[flagB.id]).toBe(attrs[flagA.id]);
      }
    }
  });

  it('orders a comparison rule against the value its counterpart was given', () => {
    for (const seed of SEEDS) {
      const si = new SyntheticInterview(seed);
      const nt = si.addNodeType();
      const low = nt.addVariable({
        type: 'number',
        name: 'low',
        validation: { minValue: 0, maxValue: 100 },
      });
      const high = nt.addVariable({
        type: 'number',
        name: 'high',
        validation: { minValue: 0, maxValue: 100, greaterThanVariable: low.id },
      });
      si.addStage('Sociogram', {
        subject: { entity: 'node', types: [nt.id] },
        initialNodes: { count: 8 },
      });

      for (const attrs of attributesOf(si.getNetwork())) {
        expect(Number(attrs[high.id])).toBeGreaterThan(Number(attrs[low.id]));
      }
    }
  });

  it('keeps a differentFrom pair apart', () => {
    for (const seed of SEEDS) {
      const si = new SyntheticInterview(seed);
      const nt = si.addNodeType();
      // A two-option ordinal, so a colliding draw is likely rather than
      // merely possible.
      const first = nt.addVariable({
        type: 'ordinal',
        name: 'first',
        options: [
          { label: 'A', value: 1 },
          { label: 'B', value: 2 },
        ],
      });
      const second = nt.addVariable({
        type: 'ordinal',
        name: 'second',
        options: [
          { label: 'A', value: 1 },
          { label: 'B', value: 2 },
        ],
        validation: { differentFrom: first.id },
      });
      si.addStage('Sociogram', {
        subject: { entity: 'node', types: [nt.id] },
        initialNodes: { count: 8 },
      });

      for (const attrs of attributesOf(si.getNetwork())) {
        expect(attrs[second.id]).not.toBe(attrs[first.id]);
      }
    }
  });

  it('issues a unique variable no value twice across the whole network', () => {
    for (const seed of SEEDS) {
      const si = new SyntheticInterview(seed);
      const nt = si.addNodeType();
      const codeName = nt.addVariable({
        type: 'text',
        name: 'codeName',
        validation: { unique: true },
      });
      // Two stages, so the registry has to be shared across them rather than
      // reset per stage.
      si.addStage('Sociogram', {
        subject: { entity: 'node', types: [nt.id] },
        initialNodes: { count: 12 },
      });
      si.addStage('Narrative', {
        subject: { entity: 'node', types: [nt.id] },
        initialNodes: { count: 12 },
      });

      const issued = attributesOf(si.getNetwork()).map(
        (attrs) => attrs[codeName.id],
      );
      expect(new Set(issued).size).toBe(issued.length);
    }
  });

  it('draws around a value the caller set outright', () => {
    const si = new SyntheticInterview(42);
    const nt = si.addNodeType();
    const anchor = nt.addVariable({
      type: 'number',
      name: 'anchor',
      validation: { minValue: 0, maxValue: 100 },
    });
    const echo = nt.addVariable({
      type: 'number',
      name: 'echo',
      validation: { minValue: 0, maxValue: 100, sameAs: anchor.id },
    });
    const above = nt.addVariable({
      type: 'number',
      name: 'above',
      validation: {
        minValue: 0,
        maxValue: 100,
        greaterThanVariable: anchor.id,
      },
    });
    si.addStage('Sociogram', {
      subject: { entity: 'node', types: [nt.id] },
      initialNodes: { count: 4 },
    });
    si.setNodeAttribute(0, anchor.id, 12);

    const attrs = attributesOf(si.getNetwork())[0]!;
    expect(attrs[anchor.id]).toBe(12);
    expect(attrs[echo.id]).toBe(12);
    expect(Number(attrs[above.id])).toBeGreaterThan(12);
  });

  it('never issues a unique value another node was given outright', () => {
    for (const seed of SEEDS) {
      const si = new SyntheticInterview(seed);
      const nt = si.addNodeType();
      const flag = nt.addVariable({
        type: 'boolean',
        name: 'flag',
        validation: { unique: true },
      });
      // A boolean holds two values, so a node fixed to one leaves exactly one
      // for the draw — and the fixed node is the *last*, which a registry
      // populated as nodes are reached would not have seen in time.
      si.addStage('Sociogram', {
        subject: { entity: 'node', types: [nt.id] },
        initialNodes: { count: 2 },
      });
      si.setNodeAttribute(1, flag.id, true);

      const issued = attributesOf(si.getNetwork()).map(
        (attrs) => attrs[flag.id],
      );
      expect(issued).toEqual([false, true]);
    }
  });

  it('refuses a unique value the caller sets on two nodes', () => {
    const si = new SyntheticInterview(42);
    const nt = si.addNodeType();
    const codeName = nt.addVariable({
      type: 'text',
      name: 'codeName',
      validation: { unique: true },
    });
    si.addStage('Sociogram', {
      subject: { entity: 'node', types: [nt.id] },
      initialNodes: { count: 2 },
    });
    si.setNodeAttribute(0, codeName.id, 'Raven');
    si.setNodeAttribute(1, codeName.id, 'Raven');

    // The values are the caller's rather than drawn, so both would be copied
    // into the network: the draw never sees them, and claiming one value twice
    // keys the same set entry.
    expect(() => si.getNetwork()).toThrow(SyntheticDataConstraintError);
    expect(() => si.getNetwork()).toThrow(
      /the caller sets this to "Raven" on two nodes, but unique allows one node to hold a value/,
    );
  });

  it('refuses a unique value two manual nodes were built with', () => {
    const si = new SyntheticInterview(42);
    const nt = si.addNodeType();
    const codeName = nt.addVariable({
      type: 'text',
      name: 'codeName',
      validation: { unique: true },
    });
    const stage = si.addStage('Narrative', {
      subject: { entity: 'node', types: [nt.id] },
    });
    si.addManualNode(stage.id, nt.id, 'person-1', { [codeName.id]: 'Raven' });
    si.addManualNode(stage.id, nt.id, 'person-2', { [codeName.id]: 'Raven' });

    // A manual node keeps its unset attributes neutral, but the ones it was
    // built with are in the network verbatim — the same duplicate.
    expect(() => si.getNetwork()).toThrow(SyntheticDataConstraintError);
  });

  it('reports every variable of a group the caller duplicated one value across', () => {
    const si = new SyntheticInterview(42);
    const nt = si.addNodeType();
    const codeName = nt.addVariable({
      type: 'text',
      name: 'codeName',
      validation: { unique: true },
    });
    nt.addVariable({
      type: 'text',
      name: 'alias',
      validation: { sameAs: codeName.id },
    });
    si.addStage('Sociogram', {
      subject: { entity: 'node', types: [nt.id] },
      initialNodes: { count: 2 },
    });
    si.setNodeAttribute(0, codeName.id, 'Raven');
    si.setNodeAttribute(1, codeName.id, 'Raven');

    expect(() => si.getNetwork()).toThrow(
      /"codeName" and "alias" \(unique\): the caller sets these variables, which are held equal, to "Raven" on two nodes/,
    );
  });

  it('refuses a unique value the caller sets on two nodes through variables held equal, in either order', () => {
    // Every variable of a procedural node is drawn, so a node given Alias
    // answers Code name with the same value. Which node is given which
    // variable does not matter.
    for (const order of [
      ['codeName', 'alias'],
      ['alias', 'codeName'],
    ] as const) {
      const si = new SyntheticInterview(42);
      const nt = si.addNodeType();
      const codeName = nt.addVariable({
        type: 'text',
        name: 'codeName',
        validation: { unique: true },
      });
      const alias = nt.addVariable({
        type: 'text',
        name: 'alias',
        validation: { sameAs: codeName.id },
      });
      const ids = { codeName: codeName.id, alias: alias.id };
      si.addStage('Sociogram', {
        subject: { entity: 'node', types: [nt.id] },
        initialNodes: { count: 2 },
      });
      si.setNodeAttribute(0, ids[order[0]], 'Raven');
      si.setNodeAttribute(1, ids[order[1]], 'Raven');

      expect(() => si.getNetwork(), order.join(' then ')).toThrow(
        /the caller sets these variables, which are held equal, to "Raven" on two nodes/,
      );
    }
  });

  it('lets a manual node hold a value that another node holds in a unique variable held equal to it, in either order', () => {
    // A manual node keeps the variables that it was not built with neutral,
    // so the node built with Alias holds no Code name of "Raven".
    for (const order of [
      ['codeName', 'alias'],
      ['alias', 'codeName'],
    ] as const) {
      const si = new SyntheticInterview(42);
      const nt = si.addNodeType();
      const codeName = nt.addVariable({
        type: 'text',
        name: 'codeName',
        validation: { unique: true },
      });
      const alias = nt.addVariable({
        type: 'text',
        name: 'alias',
        validation: { sameAs: codeName.id },
      });
      const ids = { codeName: codeName.id, alias: alias.id };
      const stage = si.addStage('Narrative', {
        subject: { entity: 'node', types: [nt.id] },
      });
      si.addManualNode(stage.id, nt.id, 'person-1', {
        [ids[order[0]]]: 'Raven',
      });
      si.addManualNode(stage.id, nt.id, 'person-2', {
        [ids[order[1]]]: 'Raven',
      });

      const codeNames = attributesOf(si.getNetwork()).map(
        (attrs) => attrs[codeName.id],
      );
      expect(codeNames, order.join(' then ')).toEqual(
        order.map((variable) => (variable === 'codeName' ? 'Raven' : '')),
      );
    }
  });

  it('lets one node hold a unique value across every variable of its group', () => {
    const si = new SyntheticInterview(42);
    const nt = si.addNodeType();
    const codeName = nt.addVariable({
      type: 'text',
      name: 'codeName',
      validation: { unique: true },
    });
    const alias = nt.addVariable({
      type: 'text',
      name: 'alias',
      validation: { sameAs: codeName.id },
    });
    si.addStage('Sociogram', {
      subject: { entity: 'node', types: [nt.id] },
      initialNodes: { count: 2 },
    });
    // Held equal, so they are issued from one slot: setting both spends a
    // single claim rather than colliding with itself.
    si.setNodeAttribute(0, codeName.id, 'Raven');
    si.setNodeAttribute(0, alias.id, 'Raven');

    const attrs = attributesOf(si.getNetwork());
    expect(attrs[0]![codeName.id]).toBe('Raven');
    expect(attrs[0]![alias.id]).toBe('Raven');
    expect(attrs[1]![codeName.id]).not.toBe('Raven');
  });

  it('lets the caller repeat a value a variable does not declare unique', () => {
    const si = new SyntheticInterview(42);
    const nt = si.addNodeType();
    const label = nt.addVariable({ type: 'text', name: 'label' });
    si.addStage('Sociogram', {
      subject: { entity: 'node', types: [nt.id] },
      initialNodes: { count: 2 },
    });
    si.setNodeAttribute(0, label.id, 'Raven');
    si.setNodeAttribute(1, label.id, 'Raven');

    const issued = attributesOf(si.getNetwork()).map(
      (attrs) => attrs[label.id],
    );
    expect(issued).toEqual(['Raven', 'Raven']);
  });

  it('leaves blank the answer of a node that no unique value is left for, rather than refusing', () => {
    // No feasibility pass runs here — its verdict is measured against how many
    // entities a `generateNetwork` run would fabricate, and this builder's
    // nodes are the ones the caller asked for. A boolean holds two values and
    // this asks for three distinct ones, so the third node is left without
    // one rather than given a value that another node holds.
    const si = new SyntheticInterview(42);
    const nt = si.addNodeType();
    const flag = nt.addVariable({
      type: 'boolean',
      name: 'flag',
      validation: { unique: true },
    });
    si.addStage('Sociogram', {
      subject: { entity: 'node', types: [nt.id] },
      initialNodes: { count: 3 },
    });

    const flags = attributesOf(si.getNetwork()).map((attrs) => attrs[flag.id]);
    const given = flags.filter((value) => value !== undefined);
    expect(new Set(given)).toEqual(new Set([false, true]));
    expect(given).toHaveLength(2);
    expect(flags).toHaveLength(3);
  });

  it('refuses a pair of values the caller sets that sameAs cannot hold', () => {
    const si = new SyntheticInterview(42);
    const nt = si.addNodeType();
    const anchor = nt.addVariable({
      type: 'number',
      name: 'anchor',
      validation: { minValue: 0, maxValue: 100 },
    });
    const echo = nt.addVariable({
      type: 'number',
      name: 'echo',
      validation: { minValue: 0, maxValue: 100, sameAs: anchor.id },
    });
    si.addStage('Sociogram', {
      subject: { entity: 'node', types: [nt.id] },
      initialNodes: { count: 1 },
    });
    // Held to one value and given two: the node can carry either, and both are
    // the caller's, so there is no assignment that honours what was asked.
    si.setNodeAttribute(0, anchor.id, 10);
    si.setNodeAttribute(0, echo.id, 20);

    expect(() => si.getNetwork()).toThrow(SyntheticDataConstraintError);
    expect(() => si.getNetwork()).toThrow(
      /"anchor" and "echo" \(sameAs\): the caller sets these variables on one node to 10 and 20, which sameAs cannot hold/,
    );
  });

  it('refuses a comparator the caller sets the wrong way round', () => {
    const si = new SyntheticInterview(42);
    const nt = si.addNodeType();
    const low = nt.addVariable({
      type: 'number',
      name: 'low',
      validation: { minValue: 0, maxValue: 100 },
    });
    const high = nt.addVariable({
      type: 'number',
      name: 'high',
      validation: { minValue: 0, maxValue: 100, greaterThanVariable: low.id },
    });
    si.addStage('Sociogram', {
      subject: { entity: 'node', types: [nt.id] },
      initialNodes: { count: 1 },
    });
    si.setNodeAttribute(0, low.id, 80);
    si.setNodeAttribute(0, high.id, 20);

    expect(() => si.getNetwork()).toThrow(/greaterThanVariable cannot hold/);
  });

  it('keeps a value the caller sets outside its own bounds', () => {
    // The deliberate counterpart to the two tests above. One value, named by
    // the caller, with nothing to weigh it against: setting an attribute is how
    // a story puts chosen data in front of an interface, and stories set values
    // no participant could have entered — an off-list option among them.
    const si = new SyntheticInterview(42);
    const nt = si.addNodeType();
    const age = nt.addVariable({
      type: 'number',
      name: 'age',
      validation: { minValue: 18, maxValue: 90 },
    });
    const community = nt.addVariable({
      type: 'categorical',
      name: 'community',
      options: [
        { label: 'Family', value: 'family' },
        { label: 'Work', value: 'work' },
      ],
    });
    si.addStage('Sociogram', {
      subject: { entity: 'node', types: [nt.id] },
      initialNodes: { count: 1 },
    });
    si.setNodeAttribute(0, age.id, 5);
    si.setNodeAttribute(0, community.id, ['biological']);

    const attrs = attributesOf(si.getNetwork())[0]!;
    expect(attrs[age.id]).toBe(5);
    expect(attrs[community.id]).toEqual(['biological']);
  });

  it('refuses length rules that leave the draw no string to reach', () => {
    // The draw finds no string that meets both rules, and leaves the answer
    // blank. Its rules contradict one another, so it is blank on every node,
    // and the builder refuses it, naming the rules.
    const si = new SyntheticInterview(42);
    const nt = si.addNodeType();
    nt.addVariable({
      type: 'text',
      name: 'bio',
      validation: { minLength: 10, maxLength: 5 },
    });
    si.addStage('Sociogram', {
      subject: { entity: 'node', types: [nt.id] },
      initialNodes: { count: 2 },
    });

    expect(() => si.getNetwork()).toThrow(SyntheticDataConstraintError);
    expect(() => si.getNetwork()).toThrow(
      /"bio" \(minLength, maxLength\): minLength 10 exceeds maxLength 5/,
    );
  });

  it('refuses value bounds that cross over', () => {
    const si = new SyntheticInterview(42);
    const nt = si.addNodeType();
    nt.addVariable({
      type: 'number',
      name: 'age',
      validation: { minValue: 50, maxValue: 10 },
    });
    si.addStage('Sociogram', {
      subject: { entity: 'node', types: [nt.id] },
      initialNodes: { count: 1 },
    });

    expect(() => si.getNetwork()).toThrow(/minValue 50 exceeds maxValue 10/);
  });

  it('refuses a selection ceiling the variable requires an answer above', () => {
    const si = new SyntheticInterview(42);
    const nt = si.addNodeType();
    nt.addVariable({
      type: 'categorical',
      name: 'interests',
      validation: { required: true, maxSelected: 0 },
    });
    si.addStage('Sociogram', {
      subject: { entity: 'node', types: [nt.id] },
      initialNodes: { count: 1 },
    });

    expect(() => si.getNetwork()).toThrow(/which required rejects/);
  });

  it('refuses a sameAs group whose members leave no value between them', () => {
    // Each variable's own bounds are satisfiable; held to one value they are
    // not. The draw leaves both blank, and because no other answer took part,
    // the builder refuses the declared bounds that do not overlap.
    const si = new SyntheticInterview(42);
    const nt = si.addNodeType();
    const early = nt.addVariable({
      type: 'number',
      name: 'early',
      validation: { minValue: 0, maxValue: 10 },
    });
    nt.addVariable({
      type: 'number',
      name: 'late',
      validation: { minValue: 20, maxValue: 30, sameAs: early.id },
    });
    si.addStage('Sociogram', {
      subject: { entity: 'node', types: [nt.id] },
      initialNodes: { count: 1 },
    });

    expect(() => si.getNetwork()).toThrow(SyntheticDataConstraintError);
    expect(() => si.getNetwork()).toThrow(
      /"early" and "late" \(sameAs, minValue, maxValue\): these attributes are held to a single value, but their bounds do not overlap/,
    );
  });

  it('leaves blank a drawn variable that a value the caller set outside its bounds is held equal to', () => {
    // The caller's value is kept whatever its bounds say, as the test above
    // this one says. `sameAs` gives the drawn variable no other value, and
    // that one breaks its own bounds, so it is left blank rather than given a
    // value that its rules reject. The value is the caller's, so nothing is
    // refused.
    const si = new SyntheticInterview(42);
    const nt = si.addNodeType();
    const anchor = nt.addVariable({
      type: 'number',
      name: 'anchor',
      validation: { minValue: 18, maxValue: 90 },
    });
    const echo = nt.addVariable({
      type: 'number',
      name: 'echo',
      validation: { minValue: 18, maxValue: 90, sameAs: anchor.id },
    });
    si.addStage('Sociogram', {
      subject: { entity: 'node', types: [nt.id] },
      initialNodes: { count: 1 },
    });
    si.setNodeAttribute(0, anchor.id, 5);

    const attrs = attributesOf(si.getNetwork())[0]!;
    expect(attrs[anchor.id]).toBe(5);
    expect(attrs).not.toHaveProperty(echo.id);
  });

  it('leaves blank, without refusing, a sameAs member whose bounds miss the value the caller set on the other', () => {
    // The two members' bounds do not overlap, which the builder refuses
    // where the draw leaves both blank. Here the caller sets `early`, so the
    // draw leaves `late` blank because of the caller's value, not because of
    // its declared rules alone, and nothing is refused.
    const si = new SyntheticInterview(42);
    const nt = si.addNodeType();
    const early = nt.addVariable({
      type: 'number',
      name: 'early',
      validation: { minValue: 0, maxValue: 10 },
    });
    const late = nt.addVariable({
      type: 'number',
      name: 'late',
      validation: { minValue: 20, maxValue: 30, sameAs: early.id },
    });
    si.addStage('Sociogram', {
      subject: { entity: 'node', types: [nt.id] },
      initialNodes: { count: 1 },
    });
    si.setNodeAttribute(0, early.id, 5);

    const attrs = attributesOf(si.getNetwork())[0]!;
    expect(attrs[early.id]).toBe(5);
    expect(attrs).not.toHaveProperty(late.id);
  });

  it('leaves a manual node its neutral values rather than solving them', () => {
    const si = new SyntheticInterview(42);
    const nt = si.addNodeType();
    const flagA = nt.addVariable({ type: 'boolean', name: 'flagA' });
    const flagB = nt.addVariable({
      type: 'boolean',
      name: 'flagB',
      validation: { sameAs: flagA.id },
    });
    const stage = si.addStage('Narrative', {
      subject: { entity: 'node', types: [nt.id] },
    });
    si.addManualNode(stage.id, nt.id, 'person-1', { [flagA.id]: true });

    const attrs = attributesOf(si.getNetwork())[0]!;
    expect(attrs[flagA.id]).toBe(true);
    // `sameAs` would make this true; the manual contract says unanswered.
    expect(attrs[flagB.id]).toBe(false);
  });

  it('draws a codebook carrying no cross-variable rule to the values it always has', () => {
    // Every Storybook story's fixture is a codebook of this shape, so a drift
    // in what it draws rewrites every visual baseline at once. These values are
    // the ones the builder produces with personal names drawn from their own
    // deterministic stream for the attributes the starting Label may show
    // ("name" and "label"), pinned so that moving them has to be a deliberate
    // act rather than a side effect of a change to the constraint machinery.
    // Date variables are left out: an open date window ends at today, which no
    // fixed expectation survives.
    const si = new SyntheticInterview(42);
    const nt = si.addNodeType();
    nt.addVariable({ type: 'text', name: 'label' });
    nt.addVariable({
      type: 'number',
      name: 'age',
      validation: { minValue: 18, maxValue: 90 },
    });
    nt.addVariable({
      type: 'number',
      name: 'small',
      validation: { maxValue: 9 },
    });
    nt.addVariable({ type: 'boolean', name: 'active' });
    nt.addVariable({ type: 'ordinal', name: 'rating' });
    nt.addVariable({ type: 'categorical', name: 'interests' });
    nt.addVariable({
      type: 'scalar',
      name: 'closeness',
      component: 'VisualAnalogScale',
    });
    const position = si.addLayout({ name: 'position' });
    si.addStage('Sociogram', {
      subject: { entity: 'node', types: [nt.id] },
      layout: position.id,
      initialNodes: { count: 4 },
    });

    const ids = [...si.getVariableIds(nt.id), position.id];
    const byName = attributesOf(si.getNetwork()).map((attrs) =>
      Object.fromEntries(
        [
          'name',
          'label',
          'age',
          'small',
          'active',
          'rating',
          'interests',
          'closeness',
          'position',
          // The node type seeds its own "name" variable ahead of these.
        ].map((name, at) => [name, attrs[ids[at]!]]),
      ),
    );

    expect(byName).toEqual([
      {
        name: 'Nikita Crist',
        label: 'Lilliana Wisozk',
        age: 45,
        small: 6,
        active: false,
        rating: 1,
        interests: ['family'],
        closeness: 0.6,
        position: { x: 0.1, y: 0.1 },
      },
      {
        name: 'Collin Leffler',
        label: 'Lola Hilll',
        age: 29,
        small: -44,
        active: true,
        rating: 2,
        interests: ['work', 'school'],
        closeness: 0.87,
        position: { x: 0.27, y: 0.33 },
      },
      {
        name: 'Ciara Bayer',
        label: 'Art Schowalter-Haag',
        age: 61,
        small: -9,
        active: true,
        rating: 3,
        interests: ['school'],
        closeness: 0.97,
        position: { x: 0.44000000000000006, y: 0.56 },
      },
      {
        name: 'Janelle Barton',
        label: 'Major Lockman',
        age: 78,
        small: -40,
        active: true,
        rating: 4,
        interests: ['neighborhood', 'family'],
        closeness: 0.18,
        position: { x: 0.61, y: 0.79 },
      },
    ]);
  });
});

describe('validation rules on generated edges', () => {
  // As for nodes: enough seeds that a rule satisfied by luck on one of them
  // cannot pass.
  const SEEDS = [1, 2, 7, 42, 99, 1234, 20260727];

  const attributesOf = (network: NcNetwork) =>
    network.edges.map((edge) => edge[entityAttributesProperty]);

  /** Two nodes and one edge type, the smallest thing that can carry an edge. */
  const twoNodes = (si: SyntheticInterview, count = 2) => {
    const nt = si.addNodeType();
    si.addStage('Sociogram', {
      subject: { entity: 'node', types: [nt.id] },
      initialNodes: { count },
    });
  };

  it('gives a procedural edge the variables its type declares', () => {
    const si = new SyntheticInterview(42);
    const et = si.addEdgeType();
    const strength = et.addVariable({
      type: 'number',
      name: 'strength',
      validation: { required: true, minValue: 1, maxValue: 10 },
    });
    twoNodes(si);
    si.addEdges([[0, 1]], et.id);

    // The edge's attribute store starts empty and `getNetwork` once copied it
    // verbatim, so a required variable was absent rather than answered.
    const attrs = attributesOf(si.getNetwork())[0]!;
    expect(attrs[strength.id]).toBeGreaterThanOrEqual(1);
    expect(attrs[strength.id]).toBeLessThanOrEqual(10);
  });

  it('gives every member of a sameAs pair one value', () => {
    for (const seed of SEEDS) {
      const si = new SyntheticInterview(seed);
      const et = si.addEdgeType();
      const flagA = et.addVariable({ type: 'boolean', name: 'flagA' });
      const flagB = et.addVariable({
        type: 'boolean',
        name: 'flagB',
        validation: { sameAs: flagA.id },
      });
      twoNodes(si, 8);
      si.addEdges(
        [
          [0, 1],
          [1, 2],
          [2, 3],
          [3, 4],
          [4, 5],
          [5, 6],
          [6, 7],
        ],
        et.id,
      );

      for (const attrs of attributesOf(si.getNetwork())) {
        expect(attrs[flagB.id]).toBe(attrs[flagA.id]);
      }
    }
  });

  it('orders a comparison rule against the value its counterpart was given', () => {
    for (const seed of SEEDS) {
      const si = new SyntheticInterview(seed);
      const et = si.addEdgeType();
      const low = et.addVariable({
        type: 'number',
        name: 'low',
        validation: { minValue: 0, maxValue: 100 },
      });
      const high = et.addVariable({
        type: 'number',
        name: 'high',
        validation: { minValue: 0, maxValue: 100, greaterThanVariable: low.id },
      });
      twoNodes(si, 4);
      si.addEdges(
        [
          [0, 1],
          [1, 2],
          [2, 3],
        ],
        et.id,
      );

      for (const attrs of attributesOf(si.getNetwork())) {
        expect(Number(attrs[high.id])).toBeGreaterThan(Number(attrs[low.id]));
      }
    }
  });

  it('issues a unique edge variable no value twice across the whole network', () => {
    for (const seed of SEEDS) {
      const si = new SyntheticInterview(seed);
      const et = si.addEdgeType();
      const codeName = et.addVariable({
        type: 'text',
        name: 'codeName',
        validation: { unique: true },
      });
      twoNodes(si, 6);
      si.addEdges(
        [
          [0, 1],
          [1, 2],
          [2, 3],
          [3, 4],
          [4, 5],
        ],
        et.id,
      );

      const issued = attributesOf(si.getNetwork()).map(
        (attrs) => attrs[codeName.id],
      );
      expect(new Set(issued).size).toBe(issued.length);
    }
  });

  it('draws around a value the caller set outright', () => {
    const si = new SyntheticInterview(42);
    const et = si.addEdgeType();
    const anchor = et.addVariable({
      type: 'number',
      name: 'anchor',
      validation: { minValue: 0, maxValue: 100 },
    });
    const echo = et.addVariable({
      type: 'number',
      name: 'echo',
      validation: { minValue: 0, maxValue: 100, sameAs: anchor.id },
    });
    const above = et.addVariable({
      type: 'number',
      name: 'above',
      validation: {
        minValue: 0,
        maxValue: 100,
        greaterThanVariable: anchor.id,
      },
    });
    twoNodes(si);
    si.addEdges([[0, 1]], et.id);
    si.setEdgeAttribute(0, anchor.id, 12);

    const attrs = attributesOf(si.getNetwork())[0]!;
    expect(attrs[anchor.id]).toBe(12);
    expect(attrs[echo.id]).toBe(12);
    expect(Number(attrs[above.id])).toBeGreaterThan(12);
  });

  it('refuses a pair of values the caller sets on one edge that sameAs cannot hold', () => {
    const si = new SyntheticInterview(42);
    const et = si.addEdgeType();
    const anchor = et.addVariable({
      type: 'number',
      name: 'anchor',
      validation: { minValue: 0, maxValue: 100 },
    });
    const echo = et.addVariable({
      type: 'number',
      name: 'echo',
      validation: { minValue: 0, maxValue: 100, sameAs: anchor.id },
    });
    twoNodes(si);
    si.addEdges([[0, 1]], et.id);
    si.setEdgeAttribute(0, anchor.id, 10);
    si.setEdgeAttribute(0, echo.id, 20);

    expect(() => si.getNetwork()).toThrow(SyntheticDataConstraintError);
    expect(() => si.getNetwork()).toThrow(
      /the caller sets these variables on one edge to 10 and 20, which sameAs cannot hold/,
    );
  });

  it('refuses length rules that leave an edge draw no string to reach', () => {
    const si = new SyntheticInterview(42);
    const et = si.addEdgeType();
    et.addVariable({
      type: 'text',
      name: 'note',
      validation: { minLength: 10, maxLength: 5 },
    });
    twoNodes(si);
    si.addEdges([[0, 1]], et.id);

    expect(() => si.getNetwork()).toThrow(SyntheticDataConstraintError);
    expect(() => si.getNetwork()).toThrow(/minLength 10 exceeds maxLength 5/);
  });

  it('never issues a unique value another edge was given outright', () => {
    for (const seed of SEEDS) {
      const si = new SyntheticInterview(seed);
      const et = si.addEdgeType();
      const flag = et.addVariable({
        type: 'boolean',
        name: 'flag',
        validation: { unique: true },
      });
      twoNodes(si, 3);
      si.addEdges(
        [
          [0, 1],
          [1, 2],
        ],
        et.id,
      );
      // A boolean holds two values, so an edge fixed to one leaves exactly one
      // for the draw — and the fixed edge is the *last*, which a registry
      // populated as edges are reached would not have seen in time.
      si.setEdgeAttribute(1, flag.id, true);

      const issued = attributesOf(si.getNetwork()).map(
        (attrs) => attrs[flag.id],
      );
      expect(issued).toEqual([false, true]);
    }
  });

  it('refuses a unique value the caller sets on two edges', () => {
    const si = new SyntheticInterview(42);
    const et = si.addEdgeType();
    const codeName = et.addVariable({
      type: 'text',
      name: 'codeName',
      validation: { unique: true },
    });
    twoNodes(si, 3);
    si.addEdges(
      [
        [0, 1],
        [1, 2],
      ],
      et.id,
    );
    si.setEdgeAttribute(0, codeName.id, 'Raven');
    si.setEdgeAttribute(1, codeName.id, 'Raven');

    expect(() => si.getNetwork()).toThrow(SyntheticDataConstraintError);
    expect(() => si.getNetwork()).toThrow(
      /the caller sets this to "Raven" on two edges, but unique allows one edge to hold a value/,
    );
  });

  it('refuses a unique value two manual edges were built with', () => {
    const si = new SyntheticInterview(42);
    const et = si.addEdgeType();
    const codeName = et.addVariable({
      type: 'text',
      name: 'codeName',
      validation: { unique: true },
    });
    twoNodes(si);

    const [from, to] = si.getNodeEntries();
    si.addManualEdge(et.id, 'edge-1', from!.uid, to!.uid, {
      [codeName.id]: 'Raven',
    });
    si.addManualEdge(et.id, 'edge-2', to!.uid, from!.uid, {
      [codeName.id]: 'Raven',
    });

    // A manual edge keeps its unset attributes neutral, but the ones it was
    // built with are in the network verbatim — the same duplicate.
    expect(() => si.getNetwork()).toThrow(SyntheticDataConstraintError);
  });

  it('leaves a manual edge its neutral values rather than solving them', () => {
    const si = new SyntheticInterview(42);
    const et = si.addEdgeType();
    const flagA = et.addVariable({ type: 'boolean', name: 'flagA' });
    const flagB = et.addVariable({
      type: 'boolean',
      name: 'flagB',
      validation: { sameAs: flagA.id },
    });
    twoNodes(si);

    const [from, to] = si.getNodeEntries();
    si.addManualEdge(et.id, 'edge-1', from!.uid, to!.uid, {
      [flagA.id]: true,
    });

    const attrs = attributesOf(si.getNetwork())[0]!;
    expect(attrs[flagA.id]).toBe(true);
    // `sameAs` would make this true; the manual contract says unanswered.
    expect(attrs[flagB.id]).toBe(false);
  });

  it('lets the caller repeat a value an edge variable does not declare unique', () => {
    const si = new SyntheticInterview(42);
    const et = si.addEdgeType();
    const label = et.addVariable({ type: 'text', name: 'label' });
    twoNodes(si, 3);
    si.addEdges(
      [
        [0, 1],
        [1, 2],
      ],
      et.id,
    );
    si.setEdgeAttribute(0, label.id, 'Raven');
    si.setEdgeAttribute(1, label.id, 'Raven');

    const issued = attributesOf(si.getNetwork()).map(
      (attrs) => attrs[label.id],
    );
    expect(issued).toEqual(['Raven', 'Raven']);
  });

  it('leaves blank the answer of an edge that no unique value is left for, rather than refusing', () => {
    // No feasibility pass runs for edges either: `requiredEntityCounts` models
    // what a `generateNetwork` run fabricates from stage behaviours, while
    // these edges are the ones the caller asked for by name. A boolean holds
    // two values and this asks for three distinct ones, so the third edge is
    // left without one.
    const si = new SyntheticInterview(42);
    const et = si.addEdgeType();
    const flag = et.addVariable({
      type: 'boolean',
      name: 'flag',
      validation: { unique: true },
    });
    twoNodes(si, 4);
    si.addEdges(
      [
        [0, 1],
        [1, 2],
        [2, 3],
      ],
      et.id,
    );

    const flags = attributesOf(si.getNetwork()).map((attrs) => attrs[flag.id]);
    const given = flags.filter((value) => value !== undefined);
    expect(new Set(given)).toEqual(new Set([false, true]));
    expect(given).toHaveLength(2);
    expect(flags).toHaveLength(3);
  });

  it('leaves an edge type carrying no variables its empty attributes', () => {
    // Most story fixtures declare edge types with no variables at all, and
    // this is why generating edge attributes leaves them untouched.
    const si = new SyntheticInterview(42);
    const et = si.addEdgeType();
    twoNodes(si, 3);
    si.addEdges(
      [
        [0, 1],
        [1, 2],
      ],
      et.id,
    );

    expect(attributesOf(si.getNetwork())).toEqual([{}, {}]);
  });
});

describe('validation rules on the generated ego', () => {
  // As for nodes and edges: enough seeds that a rule satisfied by luck on one
  // of them cannot pass. There is only ever one ego, so a seed is the only
  // repetition available.
  const SEEDS = [1, 2, 7, 42, 99, 1234, 20260727];

  const egoAttributesOf = (network: NcNetwork) =>
    network.ego[entityAttributesProperty];

  it('answers a required ego variable rather than leaving it absent', () => {
    const si = new SyntheticInterview(42);
    const age = si.addEgoVariable({
      type: 'number',
      name: 'age',
      validation: { required: true, minValue: 18, maxValue: 90 },
    });
    si.addStage('EgoForm');

    // `getNetwork` once hard-coded the ego's attributes to `{}`, so a required
    // ego variable arrived absent and every ego form rendered empty.
    const attrs = egoAttributesOf(si.getNetwork());
    expect(attrs).toHaveProperty(age.id);
    expect(attrs[age.id]).toBeGreaterThanOrEqual(18);
    expect(attrs[age.id]).toBeLessThanOrEqual(90);
  });

  it('gives every member of a sameAs pair one value', () => {
    for (const seed of SEEDS) {
      const si = new SyntheticInterview(seed);
      const code = si.addEgoVariable({ type: 'text', name: 'code' });
      const codeConfirm = si.addEgoVariable({
        type: 'text',
        name: 'codeConfirm',
        validation: { sameAs: code.id },
      });

      const attrs = egoAttributesOf(si.getNetwork());
      expect(attrs[codeConfirm.id]).toBe(attrs[code.id]);
      expect(attrs[code.id]).not.toBeUndefined();
    }
  });

  it('orders a comparison rule against the value its counterpart was given', () => {
    for (const seed of SEEDS) {
      const si = new SyntheticInterview(seed);
      const age = si.addEgoVariable({
        type: 'number',
        name: 'age',
        validation: { minValue: 18, maxValue: 65 },
      });
      const retirementAge = si.addEgoVariable({
        type: 'number',
        name: 'retirementAge',
        validation: {
          minValue: 18,
          maxValue: 90,
          greaterThanVariable: age.id,
        },
      });

      const attrs = egoAttributesOf(si.getNetwork());
      expect(Number(attrs[retirementAge.id])).toBeGreaterThan(
        Number(attrs[age.id]),
      );
    }
  });

  it('keeps a differentFrom pair apart', () => {
    for (const seed of SEEDS) {
      // A two-option ordinal, so a colliding draw is likely rather than
      // merely possible.
      const options = [
        { label: 'A', value: 1 },
        { label: 'B', value: 2 },
      ];
      const si = new SyntheticInterview(seed);
      const first = si.addEgoVariable({
        type: 'ordinal',
        name: 'first',
        options,
      });
      const second = si.addEgoVariable({
        type: 'ordinal',
        name: 'second',
        options,
        validation: { differentFrom: first.id },
      });

      const attrs = egoAttributesOf(si.getNetwork());
      expect(attrs[second.id]).not.toBe(attrs[first.id]);
    }
  });

  it('refuses an ego codebook whose rules leave ego no value', () => {
    const si = new SyntheticInterview(42);
    si.addEgoVariable({
      type: 'text',
      name: 'bio',
      validation: { minLength: 10, maxLength: 5 },
    });

    // Reported without an entity type, because the codebook holds one ego
    // section rather than a map of named types.
    expect(() => si.getNetwork()).toThrow(SyntheticDataConstraintError);
    try {
      si.getNetwork();
    } catch (error) {
      expect(error).toBeInstanceOf(SyntheticDataConstraintError);
      const [conflict] = (error as SyntheticDataConstraintError).conflicts;
      expect(conflict).toMatchObject({
        entity: 'ego',
        variableNames: ['bio'],
        rules: ['minLength', 'maxLength'],
        reasonCode: 'invertedBounds',
      });
      expect(conflict).not.toHaveProperty('entityType');
      expect(conflict).not.toHaveProperty('entityTypeName');
    }
  });

  it('leaves an interview declaring no ego variables its empty attributes', () => {
    const si = new SyntheticInterview(42);
    si.addStage('Sociogram', { initialNodes: { count: 2 } });

    expect(egoAttributesOf(si.getNetwork())).toEqual({});
  });

  it('draws without disturbing the values its nodes and edges were given', () => {
    // Ego is drawn after the entities precisely so that adding an ego variable
    // to a fixture cannot move the node and edge values a story or a snapshot
    // was built around.
    const build = (withEgo: boolean) => {
      const si = new SyntheticInterview(42);
      if (withEgo) {
        si.addEgoVariable({ type: 'text', name: 'nickname' });
        si.addEgoVariable({ type: 'number', name: 'age' });
      }
      const nt = si.addNodeType();
      nt.addVariable({ type: 'number', name: 'closeness' });
      const et = si.addEdgeType();
      et.addVariable({ type: 'text', name: 'note' });
      si.addStage('Sociogram', {
        subject: { entity: 'node', types: [nt.id] },
        initialNodes: { count: 4 },
      });
      si.addEdges(
        [
          [0, 1],
          [1, 2],
          [2, 3],
        ],
        et.id,
      );
      return si.getNetwork();
    };

    // Compared as values rather than whole entities: declaring an ego variable
    // advances the builder's own id counter, so the variable ids the two
    // networks key their attributes by differ while the drawn values do not.
    const drawnValues = (network: NcNetwork) => [
      ...network.nodes.map((node) =>
        Object.values(node[entityAttributesProperty]),
      ),
      ...network.edges.map((edge) =>
        Object.values(edge[entityAttributesProperty]),
      ),
    ];

    const withEgo = build(true);
    const withoutEgo = build(false);
    expect(drawnValues(withEgo)).toEqual(drawnValues(withoutEgo));
    expect(Object.keys(egoAttributesOf(withEgo))).toHaveLength(2);
  });

  it('refuses unique on an ego variable', () => {
    // Unlike a node or edge type, ego has exactly one instance, so `unique`
    // is trivially satisfiable and the draw below would happily emit it —
    // but the runtime `unique` validator invariants on `stageSubject.entity
    // !== 'ego'` and throws the moment an EgoForm submits one (see `unique`
    // in packages/fresco-ui/src/form/validation/functions.ts), and
    // generateNetwork's own feasibility pass refuses the same declaration
    // before drawing anything (see `analyseEntity` in
    // generateNetwork/constraints/feasibility.ts). This builder must refuse
    // it the same way, at construction, rather than handing a schema-valid
    // payload to an EgoForm that crashes on submit.
    const si = new SyntheticInterview(42);
    si.addEgoVariable({
      type: 'text',
      name: 'ssn',
      validation: { unique: true },
    });
    si.addStage('EgoForm');

    expect(() => si.getNetwork()).toThrow(SyntheticDataConstraintError);
    try {
      si.getNetwork();
    } catch (error) {
      expect(error).toBeInstanceOf(SyntheticDataConstraintError);
      const [conflict] = (error as SyntheticDataConstraintError).conflicts;
      expect(conflict).toMatchObject({
        entity: 'ego',
        variableNames: ['ssn'],
        rules: ['unique'],
        reason: 'unique is not supported on ego variables',
      });
      expect(conflict).not.toHaveProperty('entityType');
      expect(conflict).not.toHaveProperty('entityTypeName');
    }
  });

  it('still generates an ego variable that does not declare unique', () => {
    // Guards the refusal above against being too broad: a plain ego
    // variable, with no `unique`, must keep drawing normally.
    const si = new SyntheticInterview(42);
    const nickname = si.addEgoVariable({ type: 'text', name: 'nickname' });
    si.addStage('EgoForm');

    const attrs = egoAttributesOf(si.getNetwork());
    expect(attrs).toHaveProperty(nickname.id);
    expect(typeof attrs[nickname.id]).toBe('string');
  });
});

// The builder's output carries no protocol name, which the schema requires;
// everything else that is parsed came from the builder.
const expectValid = (synth: SyntheticInterview) => {
  const { localization, schemaVersion, codebook, stages, interfaceText } =
    synth.getProtocol();
  const result = CurrentProtocolSchema.safeParse({
    name: 'Localized protocol',
    localization,
    schemaVersion,
    codebook,
    stages,
    interfaceText,
  });
  expect(result.error?.issues ?? []).toEqual([]);
  if (!result.success) throw new Error('The built protocol is invalid');
  return result.data;
};

describe('email addresses, text patterns and decimal bounds on generated values', () => {
  // As for the other rules: enough seeds that a value satisfying a rule by
  // luck on one of them cannot pass.
  const SEEDS = [1, 2, 7, 42, 99, 1234, 20260727];

  const text = (value: unknown): string => {
    if (typeof value !== 'string') {
      throw new Error(`Expected text, not ${JSON.stringify(value)}`);
    }
    return value;
  };

  const pattern = (regex: string) => ({
    regex,
    hint: { 'en-US': 'Use the format shown.' },
    errorMessage: { 'en-US': 'Your answer does not match the format.' },
  });

  it('answers each ego rule with a value that the rule accepts', () => {
    for (const seed of SEEDS) {
      const si = new SyntheticInterview(seed);
      const email = si.addEgoVariable({
        type: 'text',
        name: 'email',
        validation: { required: true, email: true },
      });
      const shortEmail = si.addEgoVariable({
        type: 'text',
        name: 'shortEmail',
        validation: { required: true, email: true, maxLength: 7 },
      });
      const code = si.addEgoVariable({
        type: 'text',
        name: 'code',
        validation: { required: true, pattern: pattern('^[A-Z]{2}\\d{4}$') },
      });
      const vowel = si.addEgoVariable({
        type: 'text',
        name: 'vowel',
        validation: {
          required: true,
          pattern: pattern('[aeiou]'),
          minLength: 8,
          maxLength: 10,
        },
      });
      const doubled = si.addEgoVariable({
        type: 'text',
        name: 'doubled',
        validation: { required: true, pattern: pattern('^(\\w{2})-\\1$') },
      });
      const dose = si.addEgoVariable({
        type: 'number',
        name: 'dose',
        validation: { required: true, minValue: 0.25, maxValue: 0.75 },
      });
      // Lookaheads that each ask for a kind of character anywhere in the
      // answer, and a range of characters outside the printable ASCII ones.
      const password = si.addEgoVariable({
        type: 'text',
        name: 'password',
        validation: {
          required: true,
          pattern: pattern('^(?=.*[A-Z])(?=.*\\d)(?=.*[a-z]).{8,20}$'),
        },
      });
      const chinese = si.addEgoVariable({
        type: 'text',
        name: 'chinese',
        validation: {
          required: true,
          pattern: pattern('^[\\u4e00-\\u9fff]+$'),
        },
      });
      si.addStage('EgoForm');

      const attrs = si.getNetwork().ego[entityAttributesProperty];
      expect(isEmailAddress(text(attrs[email.id]))).toBe(true);
      expect(isEmailAddress(text(attrs[shortEmail.id]))).toBe(true);
      expect(text(attrs[shortEmail.id]).length).toBeLessThanOrEqual(7);
      expect(text(attrs[code.id])).toMatch(/^[A-Z]{2}\d{4}$/);
      expect(text(attrs[vowel.id])).toMatch(/^.{8,10}$/);
      expect(text(attrs[vowel.id])).toMatch(/[aeiou]/);
      expect(text(attrs[doubled.id])).toMatch(/^(\w{2})-\1$/);
      expect(Number(attrs[dose.id])).toBeGreaterThanOrEqual(0.25);
      expect(Number(attrs[dose.id])).toBeLessThanOrEqual(0.75);
      expect(text(attrs[password.id])).toMatch(
        /^(?=.*[A-Z])(?=.*\d)(?=.*[a-z]).{8,20}$/,
      );
      expect(text(attrs[chinese.id])).toMatch(/^[\u4e00-\u9fff]+$/);
    }
  });

  it('gives every node a distinct value that a unique pattern or email rule accepts', () => {
    for (const seed of SEEDS) {
      const si = new SyntheticInterview(seed);
      const nt = si.addNodeType();
      const code = nt.addVariable({
        type: 'text',
        name: 'code',
        validation: { unique: true, pattern: pattern('^(red|blue)-\\d$') },
      });
      const email = nt.addVariable({
        type: 'text',
        name: 'email',
        validation: { unique: true, email: true, maxLength: 6 },
      });
      si.addStage('Sociogram', {
        subject: { entity: 'node', types: [nt.id] },
        initialNodes: { count: 12 },
      });

      const nodes = si.getNetwork().nodes;
      const codes = nodes.map(
        (node) => node[entityAttributesProperty][code.id],
      );
      const emails = nodes.map(
        (node) => node[entityAttributesProperty][email.id],
      );
      expect(codes.every((value) => /^(red|blue)-\d$/.test(text(value)))).toBe(
        true,
      );
      expect(new Set(codes).size).toBe(nodes.length);
      expect(emails.every((value) => isEmailAddress(text(value)))).toBe(true);
      expect(new Set(emails).size).toBe(nodes.length);
    }
  });

  it('holds a sameAs pair to the pattern that only one of them declares', () => {
    for (const seed of SEEDS) {
      const si = new SyntheticInterview(seed);
      const code = si.addEgoVariable({
        type: 'text',
        name: 'code',
        validation: { pattern: pattern('^\\d{3}-\\d{3}$') },
      });
      const confirm = si.addEgoVariable({
        type: 'text',
        name: 'confirm',
        validation: { sameAs: code.id },
      });
      si.addStage('EgoForm');

      const attrs = si.getNetwork().ego[entityAttributesProperty];
      expect(text(attrs[confirm.id])).toMatch(/^\d{3}-\d{3}$/);
      expect(attrs[confirm.id]).toBe(attrs[code.id]);
    }
  });

  it('leaves blank an answer that no value of a permitted length matches', () => {
    for (const seed of SEEDS) {
      const si = new SyntheticInterview(seed);
      const nt = si.addNodeType();
      const code = nt.addVariable({
        type: 'text',
        name: 'code',
        validation: {
          required: true,
          unique: true,
          pattern: pattern('^\\d{3}$'),
          minLength: 5,
        },
      });
      const confirm = nt.addVariable({
        type: 'text',
        name: 'confirm',
        validation: { required: true, sameAs: code.id },
      });
      // Valid, and matched by "aaa", but the generator finds no value.
      const repeated = nt.addVariable({
        type: 'text',
        name: 'repeated',
        validation: { required: true, pattern: pattern('^(?=(\\w))\\1{3}$') },
      });
      const label = nt.addVariable({
        type: 'text',
        name: 'label',
        validation: { required: true, pattern: pattern('^[A-Z]{3}$') },
      });
      si.addStage('Sociogram', {
        subject: { entity: 'node', types: [nt.id] },
        initialNodes: { count: 3 },
      });

      const nodes = si.getNetwork().nodes;
      expect(nodes).toHaveLength(3);
      for (const node of nodes) {
        const attributes = node[entityAttributesProperty];
        expect(isUnanswered(attributes[code.id])).toBe(true);
        expect(isUnanswered(attributes[confirm.id])).toBe(true);
        expect(isUnanswered(attributes[repeated.id])).toBe(true);
        expect(text(attributes[label.id])).toMatch(/^[A-Z]{3}$/);
      }
    }
  });

  // Length rules that permit no length are a contradiction in the protocol,
  // not a pattern that the generator cannot match: they are refused with or
  // without an email address or a pattern rule, as `generateNetwork` refuses
  // them.
  it.each([
    ['an email address', { email: true, maxLength: 5 }],
    ['a pattern', { pattern: pattern('^\\d+$'), minLength: 10, maxLength: 5 }],
    ['no format rule', { minLength: 10, maxLength: 5 }],
  ])('refuses length rules that permit no length, with %s', (_, validation) => {
    for (const seed of SEEDS) {
      const si = new SyntheticInterview(seed);
      const nt = si.addNodeType();
      nt.addVariable({ type: 'text', name: 'code', validation });
      si.addStage('Sociogram', {
        subject: { entity: 'node', types: [nt.id] },
        initialNodes: { count: 2 },
      });

      expect(() => si.getNetwork()).toThrow(SyntheticDataConstraintError);
    }
  });
});

describe('localization', () => {
  it('declares en-US as the only language by default', () => {
    const synth = new SyntheticInterview();
    const stage = synth.addStage('NameGenerator', { label: 'Friends' });
    stage.addPrompt({ text: 'Name your friends' });
    stage.addFormField({ component: 'Text', prompt: 'Name' });

    const protocol = expectValid(synth);
    expect(protocol.localization).toEqual({
      defaultLocale: 'en-US',
      locales: ['en-US'],
    });
    expect(protocol.stages[0]?.label).toBe('Friends');
  });

  it('escapes plain text into an ICU literal message, and keeps a stage name as written', () => {
    const synth = new SyntheticInterview();
    const stage = synth.addStage('NameGenerator', {
      label: "Don't skip {this}",
    });
    stage.addPrompt({ text: 'Who uses {curly} braces?' });
    stage.addFormField({ component: 'Text', prompt: 'Name' });

    const built = expectValid(synth).stages[0];
    if (built?.type !== 'NameGenerator') {
      throw new Error('Expected a NameGenerator stage');
    }
    expect(built.label).toBe("Don't skip {this}");
    const text = built.prompts[0]?.text;
    expect(text).toEqual({ 'en-US': "Who uses '{'curly'}' braces?" });
    expect(messageText(text?.['en-US'] ?? '')).toBe('Who uses {curly} braces?');
  });

  it('writes plain text in a default language set after it was added', () => {
    const synth = new SyntheticInterview();
    const stage = synth.addStage('NameGenerator', { label: 'Amigos' });
    stage.addPrompt({ text: 'Nombra a tus amigos' });
    stage.addFormField({ component: 'Text', prompt: 'Nombre' });
    synth.setLocalization({ defaultLocale: 'es', locales: ['es'] });

    const protocol = expectValid(synth);
    expect(protocol.localization).toEqual({
      defaultLocale: 'es',
      locales: ['es'],
    });
    const [built] = protocol.stages;
    if (built?.type !== 'NameGenerator') {
      throw new Error('Expected a NameGenerator stage');
    }
    expect(built.label).toBe('Amigos');
    expect(built.prompts[0]?.text).toEqual({ es: 'Nombra a tus amigos' });
  });

  it('emits locale maps as written in a multi-language protocol', () => {
    const synth = new SyntheticInterview();
    synth.setLocalization({
      defaultLocale: 'en-US',
      locales: ['en-US', 'es', 'ar'],
    });
    const person = synth.addNodeType({
      name: 'Person',
    });
    const closeness = person.addVariable({
      name: 'closeness',
      type: 'ordinal',
      options: [
        {
          label: { 'en-US': 'Close', 'es': 'Cercano', 'ar': 'قريب' },
          value: 1,
        },
        {
          label: { 'en-US': 'Distant', 'es': 'Lejano', 'ar': 'بعيد' },
          value: 2,
        },
      ],
    });
    const stage = synth.addStage('NameGenerator', {
      subject: { entity: 'node', types: [person.id] },
      label: 'Friends',
    });
    stage.addPrompt({
      text: {
        'en-US': 'Name your friends',
        'es': 'Nombra a tus amigos',
        'ar': 'اذكر أصدقاءك',
      },
    });
    stage.addFormField({
      component: 'Text',
      prompt: { 'en-US': 'Name', 'es': 'Nombre', 'ar': 'الاسم' },
    });
    // Plain text is written in the default language only.
    stage.addPanel({ title: 'Previous contacts' });

    const protocol = expectValid(synth);
    expect(protocol.localization).toEqual({
      defaultLocale: 'en-US',
      locales: ['en-US', 'es', 'ar'],
    });
    const personType = protocol.codebook.node?.[person.id];
    expect(personType?.variables?.[closeness.id]).toMatchObject({
      options: [
        {
          label: { 'en-US': 'Close', 'es': 'Cercano', 'ar': 'قريب' },
          value: 1,
        },
        {
          label: { 'en-US': 'Distant', 'es': 'Lejano', 'ar': 'بعيد' },
          value: 2,
        },
      ],
    });

    const built = protocol.stages[0];
    if (built?.type !== 'NameGenerator') {
      throw new Error('Expected a NameGenerator stage');
    }
    expect(built.prompts[0]?.text).toEqual({
      'en-US': 'Name your friends',
      'es': 'Nombra a tus amigos',
      'ar': 'اذكر أصدقاءك',
    });
    expect(built.panels?.[0]?.title).toEqual({
      'en-US': 'Previous contacts',
    });

    const missing = analyzeProtocolLocalization(protocol).filter((warning) =>
      warning.path.includes('panels'),
    );
    expect(missing.map(({ locale }) => locale)).toEqual(['es', 'ar']);
  });

  it('names an auto-created variable from the default-language caption', () => {
    const synth = new SyntheticInterview();
    synth.setLocalization({ defaultLocale: 'es', locales: ['en-US', 'es'] });
    const stage = synth.addStage('EgoForm');
    stage.addFormField({
      component: 'Text',
      prompt: { 'en-US': 'Your nickname', 'es': "Tu apodo '{'casa'}'" },
    });

    const variables = expectValid(synth).codebook.ego?.variables ?? {};
    expect(Object.values(variables).map(({ name }) => name)).toContain(
      'Tu apodo {casa}',
    );
  });
});

describe('LanguageChooser stage', () => {
  it('builds a subjectless stage', () => {
    const synth = new SyntheticInterview();
    synth.addStage('LanguageChooser');

    const stage = expectValid(synth).stages[0];
    expect(stage?.type).toBe('LanguageChooser');
    expect(stage).not.toHaveProperty('subject');
  });

  it('adds nothing to the generated network', () => {
    const synth = new SyntheticInterview();
    synth.addStage('LanguageChooser');

    const network = synth.getNetwork();
    expect(network.nodes).toEqual([]);
    expect(network.edges).toEqual([]);
  });
});

describe('FinishSession stage', () => {
  it('ends a protocol built without one at a finish stage with the supplied closing text', () => {
    const synth = new SyntheticInterview();
    synth.setLocalization({ defaultLocale: 'en', locales: ['en', 'es'] });
    synth.addInformationStage({ title: 'Welcome' });

    const { stages } = expectValid(synth);
    expect(stages).toHaveLength(2);
    expect(stages[1]).toEqual({
      id: anObjectId,
      type: 'FinishSession',
      mode: 'confirmation',
      label: 'Finish Interview',
      content: {
        en: '# Finish Interview\n\nYou have reached the end of the interview. If you are satisfied with the information you have entered, you may finish the interview now.',
        es: '# Finalizar entrevista\n\nHas llegado al final de la entrevista. Si estás conforme con la información que has introducido, puedes finalizar la entrevista ahora.',
      },
      finishedContent: {
        en: '# Interview Finished\n\nThank you for participating!',
        es: '# Entrevista finalizada\n\n¡Gracias por participar!',
      },
      // It holds none of the wording Network Canvas supplies for the stage
      // (`finishLabel` and the like), which the interview shows.
      outcome: 'completed',
    });
  });

  it('writes its text under a default language with no supplied text', () => {
    const synth = new SyntheticInterview();
    synth.setLocalization({ defaultLocale: 'ja', locales: ['ja'] });

    const stage = expectValid(synth).stages.at(-1);
    expect(stage).toMatchObject({
      type: 'FinishSession',
      label: 'Finish Interview',
      content: {
        ja: '# Finish Interview\n\nYou have reached the end of the interview. If you are satisfied with the information you have entered, you may finish the interview now.',
      },
      finishedContent: {
        ja: '# Interview Finished\n\nThank you for participating!',
      },
      // Network Canvas has no wording in Japanese, so the fixture writes it:
      // a stand-in naming the text, since the words are the interview's.
      finishLabel: { ja: 'finishLabel' },
    });
  });

  it('keeps a finish stage the fixture adds, and adds no second one', () => {
    const synth = new SyntheticInterview();
    synth.addInformationStage({ title: 'Welcome' });
    synth.addFinishSessionStage({
      label: 'Not eligible',
      content: '# Not eligible\n\nThank you for your time.',
      outcome: 'ineligible',
    });

    const { stages } = expectValid(synth);
    expect(stages).toHaveLength(2);
    expect(stages[1]).toMatchObject({
      type: 'FinishSession',
      mode: 'confirmation',
      label: 'Not eligible',
      content: { 'en-US': '# Not eligible\n\nThank you for your time.' },
      outcome: 'ineligible',
    });
  });

  it('adds nothing to the generated network', () => {
    const synth = new SyntheticInterview();
    synth.addFinishSessionStage();

    const network = synth.getNetwork();
    expect(network.nodes).toEqual([]);
    expect(network.edges).toEqual([]);
  });
});

describe('SyntheticInterview stage wording', () => {
  it('writes the wording a fixture gives a stage as plain text', () => {
    const synth = new SyntheticInterview();
    const person = synth.addNodeType({ name: 'Person' });
    const nameVariable = person.addVariable({ type: 'text', name: 'fullName' });
    synth
      .addStage('NameGeneratorQuickAdd', {
        subject: { entity: 'node', types: [person.id] },
        quickAdd: nameVariable.id,
        wording: { addNamePlaceholder: 'Type a name, then press {Enter}' },
      })
      .addPrompt({ text: 'Who do you know?' });

    const { stages } = expectValid(synth);
    expect(stages[0]).toMatchObject({
      addNamePlaceholder: {
        'en-US': escapeMessageText('Type a name, then press {Enter}'),
      },
    });
  });

  it('writes a Family Pedigree setting into its wording group, named with or without it', () => {
    const synth = new SyntheticInterview();
    synth.addStage('FamilyPedigree', {
      wording: {
        // The supplied title names the person, so a replacement must too; a
        // string is literal text, so a message is given by language.
        'panelTitle': { 'en-US': 'Relatives of {name}' },
        'wording.biologicalParentLabel': 'Birth parent',
      },
    });

    const { stages } = expectValid(synth);
    expect(stages[0]).not.toHaveProperty('panelTitle');
    expect(stages[0]).toMatchObject({
      wording: {
        panelTitle: { 'en-US': 'Relatives of {name}' },
        biologicalParentLabel: { 'en-US': 'Birth parent' },
      },
    });
  });

  it('writes a dotted wording name inside its group and keeps the rest', () => {
    const synth = new SyntheticInterview();
    synth.addStage('FamilyPedigree', {
      wording: {
        'nodeConfiguration.nameField.hint': 'Their first name {protocolName}',
      },
    });

    const { stages } = expectValid(synth);
    expect(stages[0]).toMatchObject({
      nodeConfiguration: {
        nameField: {
          hint: {
            'en-US': escapeMessageText('Their first name {protocolName}'),
          },
        },
      },
    });
    // The prompt is Network Canvas's, which the interview shows.
    expect(stages[0]).not.toHaveProperty('nodeConfiguration.nameField.prompt');
  });
});

describe('SyntheticInterview dynamic attributes', () => {
  const build = () => {
    const synth = new SyntheticInterview();
    const person = synth.addNodeType({ name: 'Person' });
    const knows = synth.addEdgeType({ name: 'Knows' });
    const age = person.addVariable({ type: 'number', name: 'age' });
    const since = knows.addVariable({ type: 'number', name: 'since' });
    const born = synth.addEgoVariable({ type: 'datetime', name: 'born' });

    const node = { entity: 'node', type: person.id } as const;
    const edge = { entity: 'edge', type: knows.id } as const;
    const ego = { entity: 'ego' } as const;
    const interview = { entity: 'interview' } as const;
    const nameOf = (spec: Parameters<typeof dynamicValueNameFor>[0]) => ({
      value: dynamicValueNameFor(spec),
    });

    const people = synth.addFunction(interview, {
      function: 'numberOfNodes',
      nodeType: person.id,
    });
    const many = synth.addCondition(interview, {
      rules: [
        {
          id: 'many',
          type: 'function',
          options: {
            function: people.id,
            operator: 'GREATER_THAN',
            value: 2,
          },
        },
      ],
    });
    const SMALL = '2d3e4f5a-6b7c-4d8e-9f0a-1b2c3d4e5f6a';
    const LARGE = '3e4f5a6b-7c8d-4e9f-8a1b-2c3d4e5f6a7b';
    const size = synth.addDynamicAttribute(interview, {
      name: 'network_size',
      type: 'categorical',
      options: [
        { id: SMALL, label: 'Small', value: 'small' },
        { id: LARGE, label: 'Large', value: 'large' },
      ],
      value: {
        cases: [
          { conditionId: many.id, when: 'met', value: { option: LARGE } },
        ],
        otherwise: { option: SMALL },
      },
    });
    const isLarge = synth.addCondition(node, {
      about: 'node',
      rules: [
        {
          id: 'large',
          type: 'interview',
          options: {
            attribute: size.id,
            operator: 'EXACTLY',
            value: ['large'],
          },
        },
      ],
    });
    const ofNode = synth.addDynamicAttribute(node, {
      name: 'in_a_large_network',
      type: 'boolean',
      conditionId: isLarge.id,
    });
    const ofEdge = synth.addDynamicAttribute(edge, {
      name: 'years',
      type: 'number',
      value: nameOf({ kind: 'attribute', role: 'edge', variableId: since.id }),
    });
    const years = synth.addFunction(ego, {
      function: 'yearsSince',
      date: nameOf({ kind: 'attribute', role: 'ego', variableId: born.id }),
    });
    const ofEgo = synth.addDynamicAttribute(ego, {
      name: 'age_today',
      type: 'number',
      value: nameOf({ kind: 'function', id: years.id }),
    });
    return { synth, person, knows, age, size, ofNode, ofEdge, ofEgo };
  };

  it('writes those of each owner, with the conditions and functions that they read', () => {
    const { synth, person, knows, age, size, ofNode, ofEdge, ofEgo } = build();
    const NODE_AGE = '4f5a6b7c-8d9e-4f0a-9b2c-3d4e5f6a7b8c';
    synth
      .addStage('Sociogram', {
        subject: { entity: 'node', types: [person.id] },
        functions: {
          [NODE_AGE]: {
            function: 'add',
            values: [
              {
                value: dynamicValueNameFor({
                  kind: 'attribute',
                  role: 'node',
                  variableId: age.id,
                }),
              },
              { number: 1 },
            ],
          },
        },
        skipLogic: {
          action: 'SKIP',
          filter: {
            join: 'OR',
            rules: [
              {
                id: 'size',
                type: 'interview',
                options: {
                  attribute: size.id,
                  operator: 'INCLUDES',
                  value: ['small'],
                },
              },
              {
                id: 'age',
                type: 'ego',
                options: {
                  attribute: ofEgo.id,
                  operator: 'LESS_THAN',
                  value: 18,
                },
              },
            ],
          },
        },
        filter: {
          join: 'AND',
          rules: [
            {
              id: 'in-a-large-network',
              type: 'node',
              options: {
                type: person.id,
                attribute: ofNode.id,
                operator: 'EXACTLY',
                value: true,
              },
            },
            {
              id: 'years',
              type: 'edge',
              options: {
                type: knows.id,
                attribute: ofEdge.id,
                operator: 'GREATER_THAN',
                value: 1,
              },
            },
            {
              id: 'next-age',
              type: 'function',
              options: {
                function: NODE_AGE,
                operator: 'GREATER_THAN',
                value: 18,
              },
            },
          ],
        },
      })
      .addPrompt();

    const { codebook } = expectValid(synth);
    expect(codebook.interview?.dynamicAttributes?.[size.id]).toMatchObject({
      name: 'network_size',
      options: [
        { value: 'small', label: { 'en-US': 'Small' } },
        { value: 'large', label: { 'en-US': 'Large' } },
      ],
    });
    // The starting Label's own conditions and functions stay beside them.
    const type = codebook.node?.[person.id];
    expect(Object.keys(type?.dynamicAttributes ?? {})).toEqual([ofNode.id]);
    expect(Object.keys(type?.conditions ?? {})).toHaveLength(3);
    expect(Object.keys(type?.functions ?? {})).toHaveLength(2);
    expect(
      Object.keys(codebook.edge?.[knows.id]?.dynamicAttributes ?? {}),
    ).toEqual([ofEdge.id]);
    expect(Object.keys(codebook.ego?.dynamicAttributes ?? {})).toEqual([
      ofEgo.id,
    ]);
  });

  it('keeps them on a node type that has its own Label', () => {
    const { synth, person, ofNode } = build();
    const read = synth.addFunction(
      { entity: 'node', type: person.id },
      { function: 'yearsSince', date: { date: '2000-01-01' } },
    );
    person.setLabel({
      text: 'Someone',
      conditions: {
        '5a6b7c8d-9e0f-4a1b-8c3d-4e5f6a7b8c9d': {
          about: 'node',
          rules: [
            {
              id: 'exists',
              type: 'node',
              options: { type: person.id, operator: 'EXISTS' },
            },
          ],
        },
      },
      functions: {
        '6b7c8d9e-0f1a-4b2c-9d4e-5f6a7b8c9d0e': {
          function: 'numberOfEdges',
          about: 'node',
        },
      },
    });
    const type = synth.getProtocol().codebook.node[person.id];
    expect(type).toMatchObject({
      dynamicAttributes: { [ofNode.id]: { name: 'in_a_large_network' } },
    });
    expect(type).toHaveProperty('conditions');
    const { conditions } = type as { conditions: Record<string, unknown> };
    expect(Object.keys(conditions)).toHaveLength(2);
    expect(type).toHaveProperty('functions', {
      [read.id]: { function: 'yearsSince', date: { date: '2000-01-01' } },
      '6b7c8d9e-0f1a-4b2c-9d4e-5f6a7b8c9d0e': {
        function: 'numberOfEdges',
        about: 'node',
      },
    });
  });

  it('writes those of a participant who has no attributes', () => {
    const synth = new SyntheticInterview();
    const { id } = synth.addFunction(
      { entity: 'ego' },
      { function: 'yearsSince', date: { date: '2000-01-01' } },
    );
    expect(synth.getProtocol().codebook.ego).toEqual({
      variables: {},
      functions: {
        [id]: { function: 'yearsSince', date: { date: '2000-01-01' } },
      },
    });
  });

  it('gives the same ids for the same calls, and leaves out an interview without any', () => {
    expect(build().synth.getProtocol()).toEqual(build().synth.getProtocol());
    expect(new SyntheticInterview().getProtocol().codebook).not.toHaveProperty(
      'interview',
    );
  });

  it('refuses an owner that is not in the codebook', () => {
    expect(() =>
      new SyntheticInterview().addFunction(
        { entity: 'node', type: 'missing' },
        { function: 'yearsSince', date: { date: '2000-01-01' } },
      ),
    ).toThrow('Node type "missing" not found');
    expect(() =>
      new SyntheticInterview().addFunction(
        { entity: 'edge', type: 'missing' },
        { function: 'yearsSince', date: { date: '2000-01-01' } },
      ),
    ).toThrow('Edge type "missing" not found');
  });
});

describe('SyntheticInterview interface text', () => {
  it('holds a shared text worded the researcher’s way, and not the rest', () => {
    const synth = new SyntheticInterview();
    synth
      .addStage('Sociogram', {
        initialNodes: { count: 2 },
        behaviours: { automaticLayout: true },
      })
      .addPrompt();
    synth.setInterfaceText(
      'buttons',
      'pauseLayout',
      'Hold still {protocolName}',
    );

    const protocol = synth.getProtocol();
    expect(protocol.interfaceText?.buttons).toEqual({
      pauseLayout: { 'en-US': escapeMessageText('Hold still {protocolName}') },
    });
  });

  it('leaves out a shared text nothing in the protocol shows', () => {
    const synth = new SyntheticInterview();
    // Automatic layout off, so no pause button shows.
    synth.addStage('Sociogram', { initialNodes: { count: 2 } }).addPrompt();
    synth.setInterfaceText('buttons', 'pauseLayout', 'Hold still');

    expect(synth.getProtocol().interfaceText).toBeUndefined();
  });
});

describe('protocol object ids', () => {
  const sharedFilter: FilterInput = {
    rules: [
      {
        id: 'shared-rule',
        type: 'ego',
        options: { attribute: 'consent', operator: 'EXISTS' },
      },
    ],
  };

  // One of each object kind the builder gives an id, with a filter and row
  // lists reused in several places.
  const build = (seed?: number) => {
    const si = new SyntheticInterview(seed);
    const person = si.addNodeType({ name: 'Person' });
    const close = person.addVariable({ type: 'boolean', name: 'close' });
    const friendship = si.addEdgeType({ name: 'Friendship' });
    const sort = [{ property: 'name', direction: 'asc' as const }];

    for (let index = 0; index < 2; index += 1) {
      const ng = si.addStage('NameGenerator', {
        subject: { entity: 'node', types: [person.id] },
        skipLogic: { action: 'SKIP', filter: sharedFilter },
        filter: sharedFilter,
      });
      ng.addPrompt({
        additionalAttributes: [{ variable: close.id, value: true }],
      });
      ng.addPanel({ filter: sharedFilter });
      ng.addFormField({ component: 'Text' });
    }
    const sociogram = si.addStage('Sociogram', {
      subject: { entity: 'node', types: [person.id] },
    });
    sociogram.addPrompt({ sortOrder: sort });
    sociogram.addPrompt({ highlight: [{ variable: close.id }] });
    si.addStage('Narrative', {
      subject: { entity: 'node', types: [person.id] },
    }).addPreset({
      highlight: [{ attributes: [{ variable: close.id }] }],
      edges: { display: [friendship.id] },
      filter: sharedFilter,
    });
    si.addStage('NameGeneratorRoster', {
      dataSource: 'externalData',
      cardOptions: {
        additionalProperties: [{ label: 'Name', variable: 'name' }],
      },
      sortOptions: {
        sortOrder: sort,
        sortableProperties: [{ variable: 'name', label: 'Name' }],
      },
    });
    si.addStage('FamilyPedigree', {
      nominationPrompts: [{ text: 'Who has the condition?' }],
    });
    si.addStage('NarrativePedigree', {
      diseases: [
        {
          id: 'disease-1',
          label: 'Condition',
          color: 'node-color-seq-1',
          attribute: close.id,
          inheritancePattern: 'autosomal-dominant',
        },
      ],
    });
    si.addStage('NetworkComposer').addEdgeType({
      form: { fields: [{ component: 'Text', label: 'Note' }] },
    });
    si.addInformationStage({ text: 'Thanks' });
    return si.getProtocol();
  };

  it('gives every marked object a UUID that no other object in the protocol holds', () => {
    const located = collectProtocolObjectIds(build());
    expect(located.every(({ id }) => isProtocolObjectId(id))).toBe(true);
    expect(new Set(located.map(({ id }) => id)).size).toBe(located.length);
    expect(new Set(located.map(({ kind }) => kind))).toEqual(
      new Set([
        'stage',
        'prompt',
        'panel',
        'formField',
        'rule',
        'sortRule',
        'additionalAttribute',
        'rosterCardProperty',
        'rosterSortableProperty',
        'narrativePreset',
        'narrativePresetEdge',
        'narrativePresetHighlight',
        'highlightAttribute',
        'disease',
        'composerEdge',
        'composerNode',
        'option',
      ]),
    );
  });

  it('gives ids to the options of categorical and ordinal variables only, keeping any given', () => {
    const si = new SyntheticInterview();
    const nt = si.addNodeType();
    const kind = nt.addVariable({
      type: 'categorical',
      name: 'kind',
      options: [
        { label: 'A', value: 'a' },
        { id: '6f1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d', label: 'B', value: 'b' },
      ],
    });
    const rating = nt.addVariable({ type: 'ordinal', name: 'rating' });
    const flag = nt.addVariable({
      type: 'boolean',
      name: 'flag',
      component: 'Boolean',
      options: [
        { label: 'Yes', value: true },
        { label: 'No', value: false },
      ],
    });
    si.addStage('Narrative', { subject: { entity: 'node', types: [nt.id] } });
    const nodeType: unknown = si.getProtocol().codebook.node[nt.id];
    const optionsOf = (id: string): Record<string, unknown>[] | undefined => {
      if (!isRecord(nodeType) || !isRecord(nodeType.variables))
        return undefined;
      const variable = nodeType.variables[id];
      if (!isRecord(variable) || !Array.isArray(variable.options)) {
        return undefined;
      }
      return variable.options.filter(isRecord);
    };

    const kindOptions = optionsOf(kind.id);
    expect(kindOptions?.[0]).toMatchObject({ id: anObjectId, value: 'a' });
    expect(kindOptions?.[1]).toMatchObject({
      id: '6f1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d',
      value: 'b',
    });
    expect(
      optionsOf(rating.id)?.every((o) => 'id' in o && isProtocolObjectId(o.id)),
    ).toBe(true);
    expect(optionsOf(flag.id)?.some((o) => 'id' in o)).toBe(false);
  });

  it('gives the same ids for the same seed and calls, and others for another seed', () => {
    const ids = (seed?: number) =>
      collectProtocolObjectIds(build(seed)).map(({ id }) => id);
    expect(ids()).toEqual(ids());
    const other = new Set(ids(7));
    expect(ids().some((id) => other.has(id))).toBe(false);
  });
});
