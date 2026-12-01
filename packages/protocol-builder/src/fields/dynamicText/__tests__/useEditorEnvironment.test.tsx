import { act, renderHook } from '@testing-library/react';
import { type ReactNode, useState } from 'react';
import { describe, expect, it } from 'vitest';

import { ecosystemLocales } from '@codaco/app-i18n/locales';
import { AppI18nProvider } from '@codaco/app-i18n/react';
import {
  codebookDefinitionValueContext,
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

  it('adds a use of a function under the id that a rule gives it', () => {
    const { result, definitions } = renderOwned({
      conditions: {},
      functions: { [NUMBER]: { function: 'nodeNumber', about: 'node' } },
    });
    const add = result.current.environment.conditions.scope.functionRules?.add;
    expect(add).toBeDefined();

    // Its own, so that changing a pill with the same settings changes
    // nothing in the rule.
    const added = testId('function/added');
    act(() => {
      add?.(added, { function: 'nodeNumber', about: 'node' });
    });
    expect(definitions().functions).toEqual({
      [NUMBER]: { function: 'nodeNumber', about: 'node' },
      [added]: { function: 'nodeNumber', about: 'node' },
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
