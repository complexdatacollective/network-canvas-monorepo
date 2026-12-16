import { act, renderHook } from '@testing-library/react';
import { type ReactNode, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { ecosystemLocales } from '@codaco/app-i18n/locales';
import { AppI18nProvider } from '@codaco/app-i18n/react';
import {
  codebookDefinitionValueContext,
  dynamicValueContextFor,
  type DynamicValueRole,
  type DynamicValueSiteContext,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import { ProtocolLocalizationProvider } from '../../../localization/ProtocolLocalization.tsx';
import { testId } from '../../../testing/testId.ts';
import {
  type EditorOwner,
  EditorOwnerContext,
  type TextDefinitions,
} from '../editorEnvironment.ts';
import type { DynamicMessageSite } from '../messageSite.ts';
import {
  entitiesInContext,
  useEditorEnvironment,
} from '../useEditorEnvironment.ts';

const NICKNAME = testId('dynamic/nickname');

const wrapper = ({ children }: { children: ReactNode }) => (
  <AppI18nProvider locale="en" locales={ecosystemLocales}>
    <ProtocolLocalizationProvider
      localization={{ defaultLocale: 'en', locales: ['en'] }}
    >
      {children}
    </ProtocolLocalizationProvider>
  </AppI18nProvider>
);

/** Text about a node whose type has one dynamic attribute, named `name`. */
const siteWith = (name: string): DynamicMessageSite => {
  const context: DynamicValueSiteContext = {
    roles: new Set<DynamicValueRole>(['node']),
    variablesFor: () => ({}),
    dynamicAttributesFor: (role) =>
      role === 'node' ? { [NICKNAME]: { name } } : undefined,
  };
  return { context };
};

/**
 * Text that shows one node of the type `person`, with rules about it; the
 * node may be the participant where `participantRoles` says so.
 */
const siteAboutNode = (
  participantRoles?: ReadonlySet<DynamicValueRole>,
): DynamicMessageSite => ({
  context: {
    roles: new Set<DynamicValueRole>(['node']),
    variablesFor: () => ({}),
    ...(participantRoles !== undefined && { participantRoles }),
  },
  conditions: {
    values: {},
    codebook: {
      node: {
        person: nodeTypeFixture({
          name: 'Person',
          color: 'node-color-seq-1',
          shape: { default: 'circle' },
          variables: {},
        }),
      },
    },
    subject: { entity: 'node', type: 'person' },
    allowEgoRules: false,
  },
});

/** `siteAboutNode`, whose conditions the site itself can write with `set`. */
const siteWithSetConditions = (
  set: (next: Readonly<Record<string, unknown>>) => void,
): DynamicMessageSite => {
  const site = siteAboutNode();
  if (site.conditions === undefined) throw new Error('no conditions');
  return { ...site, conditions: { ...site.conditions, set } };
};

describe('useEditorEnvironment', () => {
  it('redraws the pills when a dynamic attribute of the codebook is renamed', () => {
    const { result, rerender } = renderHook(
      ({ site }: { site: DynamicMessageSite }) =>
        useEditorEnvironment({
          site,
          locale: 'en',
          readOnly: false,
        }),
      { wrapper, initialProps: { site: siteWith('Nickname') } },
    );
    const before = result.current.pillLabelsKey;

    rerender({ site: siteWith('Nickname') });
    expect(result.current.pillLabelsKey).toBe(before);

    rerender({ site: siteWith('Pet name') });
    expect(result.current.pillLabelsKey).not.toBe(before);
  });

  it('lets the rules ask whether the node is the participant only where it may be', () => {
    const scopeFor = (site: DynamicMessageSite) =>
      renderHook(
        () => useEditorEnvironment({ site, locale: 'en', readOnly: false }),
        { wrapper },
      ).result.current.environment.conditions.scope;

    expect([
      ...(scopeFor(siteAboutNode(new Set(['node']))).participantRoles ?? []),
    ]).toEqual(['node']);
    expect([...(scopeFor(siteAboutNode()).participantRoles ?? [])]).toEqual([]);
  });

  // Only a Family Pedigree person form knows whether a node is the
  // participant. A node type's Label and dynamic attributes are shown
  // wherever the node appears, so their rules may never ask it.
  it('does not let the rules of a node type’s Label or dynamic attributes ask whether the node is the participant', () => {
    const site = siteAboutNode();
    const codebookSite: DynamicMessageSite = {
      ...site,
      context: codebookDefinitionValueContext({
        codebook: site.conditions?.codebook,
        entity: 'node',
        type: 'person',
      }),
    };
    const { participantRoles } = renderHook(
      () =>
        useEditorEnvironment({
          site: codebookSite,
          locale: 'en',
          readOnly: false,
        }),
      { wrapper },
    ).result.current.environment.conditions.scope;

    expect([...(participantRoles ?? [])]).toEqual([]);
  });
});

const IS_CLOSE = testId('condition/is-close');
const NUMBER = testId('function/number');

/**
 * Renders the environment inside a stage that owns its definitions, which
 * start as `initial`; `definitions()` reads them as the stage holds them.
 */
const renderOwned = (
  initial: TextDefinitions,
  { readOnly = false }: Readonly<{ readOnly?: boolean }> = {},
) => {
  let held = initial;
  const Owner = ({ children }: { children: ReactNode }) => {
    const [definitions, setDefinitions] = useState(initial);
    held = definitions;
    const owner: EditorOwner = {
      owner: { kind: 'stage' },
      definitions,
      writeDefinitions: (update) => setDefinitions(update),
    };
    return (
      <EditorOwnerContext value={owner}>
        {wrapper({ children })}
      </EditorOwnerContext>
    );
  };
  const rendered = renderHook(
    () =>
      useEditorEnvironment({
        site: siteAboutNode(),
        locale: 'en',
        readOnly,
      }),
    { wrapper: Owner },
  );
  return { ...rendered, definitions: () => held };
};

describe('the owner of the text', () => {
  it('is the one above the editor, whose conditions and functions it reads and writes', () => {
    const { result, definitions } = renderOwned({
      conditions: { [IS_CLOSE]: { about: 'node', rules: [] } },
      functions: { [NUMBER]: { function: 'nodeNumber', about: 'node' } },
    });
    const { environment } = result.current;
    expect(environment.owner).toEqual({ kind: 'stage' });
    expect(Object.keys(environment.conditions.values)).toEqual([IS_CLOSE]);
    expect(environment.conditions.scope.functionRules?.functions).toEqual({
      [NUMBER]: { function: 'nodeNumber', about: 'node' },
    });

    act(() => environment.conditions.set?.({}));
    expect(definitions()).toEqual({
      conditions: {},
      functions: { [NUMBER]: { function: 'nodeNumber', about: 'node' } },
    });
  });

  it('adds the uses of a function under the ids that a rule gives them', () => {
    const { result, definitions } = renderOwned({
      conditions: {},
      functions: { [NUMBER]: { function: 'nodeNumber', about: 'node' } },
    });
    const add = result.current.environment.conditions.scope.functionRules?.add;
    expect(add).toBeDefined();

    // Its own, so that changing a pill with the same parameters changes
    // nothing in the rule; a use nested in its parameters comes with it.
    const added = testId('function/added');
    const nested = testId('function/nested');
    act(() => {
      add?.({
        [added]: {
          function: 'firstLetters',
          from: { value: `function_${nested}` },
          count: { number: 1 },
        },
        [nested]: {
          function: 'findAttribute',
          about: 'node',
          search: { text: 'name' },
        },
      });
    });
    expect(definitions().functions).toEqual({
      [NUMBER]: { function: 'nodeNumber', about: 'node' },
      [added]: {
        function: 'firstLetters',
        from: { value: `function_${nested}` },
        count: { number: 1 },
      },
      [nested]: {
        function: 'findAttribute',
        about: 'node',
        search: { text: 'name' },
      },
    });
  });

  it('cannot be written by a text that cannot be changed', () => {
    const { result } = renderOwned(
      { conditions: {}, functions: {} },
      { readOnly: true },
    );
    expect(result.current.environment.writeDefinitions).toBeUndefined();
    expect(
      result.current.environment.conditions.scope.functionRules?.add,
    ).toBeUndefined();
  });

  it('whose definitions are only read lets the text change, but not its logic', () => {
    const conditions = { [IS_CLOSE]: { about: 'node', rules: [] } };
    const owner: EditorOwner = {
      owner: { kind: 'stage' },
      definitions: { conditions, functions: {} },
    };
    const set = vi.fn();
    const { result } = renderHook(
      () =>
        useEditorEnvironment({
          // The site could write conditions; the owner above it decides.
          site: siteWithSetConditions(set),
          locale: 'en',
          readOnly: false,
        }),
      {
        wrapper: ({ children }: { children: ReactNode }) => (
          <EditorOwnerContext value={owner}>
            {wrapper({ children })}
          </EditorOwnerContext>
        ),
      },
    );
    const { environment } = result.current;
    expect(environment.editable).toBe(true);
    expect(environment.changesLogic).toBe(false);
    expect(environment.conditions.values).toBe(conditions);
    expect(environment.conditions.set).toBeUndefined();
    expect(environment.conditions.writes).toBe(false);
    expect(environment.writeDefinitions).toBeUndefined();
  });

  it('changes logic where it writes its definitions, or where none is given', () => {
    const { result } = renderOwned({ conditions: {}, functions: {} });
    expect(result.current.environment.changesLogic).toBe(true);
    const unowned = renderHook(
      () =>
        useEditorEnvironment({
          site: siteAboutNode(),
          locale: 'en',
          readOnly: false,
        }),
      { wrapper },
    );
    expect(unowned.result.current.environment.changesLogic).toBe(true);
  });

  it('is the stage or the codebook entity type of the site where nothing above the editor gives one, and is then not written', () => {
    const at = (site: DynamicMessageSite) =>
      renderHook(
        () => useEditorEnvironment({ site, locale: 'en', readOnly: false }),
        { wrapper },
      ).result.current.environment;

    const stage = at(siteAboutNode());
    expect(stage.owner).toEqual({ kind: 'stage' });
    expect(stage.writeDefinitions).toBeUndefined();

    const label = at({
      context: {
        roles: new Set<DynamicValueRole>(['node']),
        variablesFor: () => ({}),
        codebookEntity: 'node',
        entityTypeOf: () => 'person',
      },
    });
    expect(label.owner).toEqual({
      kind: 'codebook',
      entity: 'node',
      type: 'person',
    });
  });
});

describe('the entities in context', () => {
  it('are the ones the text is about first, then the participant, with their types', () => {
    expect(
      entitiesInContext({
        roles: new Set<DynamicValueRole>(['ego', 'dyadTarget', 'dyadSource']),
        variablesFor: () => ({}),
        entityTypeOf: (role) => (role === 'ego' ? undefined : 'person'),
      }),
    ).toEqual([
      { role: 'dyadSource', entity: 'node', type: 'person' },
      { role: 'dyadTarget', entity: 'node', type: 'person' },
      { role: 'ego', entity: 'ego' },
    ]);
  });
});

/**
 * The prompt of a stage of `type` about nodes of the type `person`, as the
 * protocol's site context reads it, with `behaviours`.
 */
const promptOf = (
  type: string,
  behaviours?: Readonly<Record<string, unknown>>,
): DynamicMessageSite => ({
  context: dynamicValueContextFor({
    codebook: {
      node: {
        person: nodeTypeFixture({
          name: 'Person',
          color: 'node-color-seq-1',
          shape: { default: 'circle' },
          variables: {},
        }),
      },
    },
    stage: {
      id: 'stage',
      type,
      label: 'Stage',
      subject: { entity: 'node', type: 'person' },
      ...(behaviours !== undefined && { behaviours }),
      prompts: [{ id: 'prompt', text: { en: 'Where?' } }],
    },
    sitePath: ['prompts', 0, 'text'],
    site: 'prompt',
  }),
});

/**
 * What the Insert attribute menu reads at a prompt (design §21.1, §21.3):
 * the node being placed, described as such, or the node that another
 * setting offers, which the menu lists disabled with the reason.
 */
describe('the nodes at a prompt', () => {
  const environmentAt = (site: DynamicMessageSite) =>
    renderHook(
      () => useEditorEnvironment({ site, locale: 'en', readOnly: false }),
      { wrapper },
    ).result.current.environment;

  for (const type of ['OrdinalBin', 'CategoricalBin']) {
    it(`withholds the node from a ${type} prompt set to drag and drop`, () => {
      for (const behaviours of [{ interactionMode: 'drag' }, undefined]) {
        const environment = environmentAt(promptOf(type, behaviours));
        expect(environment.withheldEntities).toEqual([
          {
            role: 'node',
            entity: 'node',
            type: 'person',
            withheld: 'placesByDragging',
          },
        ]);
        expect(environment.entities.map(({ role }) => role)).toEqual(['ego']);
      }
    });

    it(`offers the node being placed at a ${type} prompt set to tap to place`, () => {
      const environment = environmentAt(
        promptOf(type, { interactionMode: 'select' }),
      );
      expect(environment.withheldEntities).toEqual([]);
      expect(environment.entities).toEqual([
        { role: 'node', entity: 'node', type: 'person', placed: true },
        { role: 'ego', entity: 'ego' },
      ]);
    });
  }

  it('offers the node being placed at a Geospatial prompt', () => {
    const environment = environmentAt(promptOf('Geospatial'));
    expect(environment.withheldEntities).toEqual([]);
    expect(environment.entities).toEqual([
      { role: 'node', entity: 'node', type: 'person', placed: true },
      { role: 'ego', entity: 'ego' },
    ]);
  });

  it('marks no node placed, and withholds none, where no node is placed', () => {
    const environment = environmentAt(siteAboutNode());
    expect(environment.withheldEntities).toEqual([]);
    expect(environment.entities).toEqual([{ role: 'node', entity: 'node' }]);
  });
});
