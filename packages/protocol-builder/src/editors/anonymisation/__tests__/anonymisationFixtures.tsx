import { screen, within } from '@testing-library/react';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';

import type { ProtocolBuilderAdapter } from '../../../state/context.ts';
import type { InMemoryHost } from '../../../testing/host/createInMemoryHost.ts';
import {
  fixtureStageId,
  fixtureTypeId,
  fixtureVariableId,
} from '../../../testing/protocolFixture.ts';
import type { StageEditorHarness } from '../../../testing/renderStageEditor.tsx';

const PERSON = fixtureTypeId('node', 'person');

const nodeSection = (typeId: string) =>
  sectionId({ kind: 'codebookNode', typeId });

/**
 * The fixture's roster stores the "name" column of its data file in the
 * person type's name attribute, and an attribute that a column is mapped to
 * cannot be encrypted: a data file is stored in the protocol without
 * encryption. The tests that encrypt name are about other reasons it may or
 * may not be encrypted, so they open on a roster that stores only "age".
 * `inner` is the adapter that the rest of the test would have used.
 */
export const withNameUnmapped =
  (
    inner: (host: InMemoryHost) => ProtocolBuilderAdapter = (host) =>
      host.adapter,
  ) =>
  (host: InMemoryHost): ProtocolBuilderAdapter => {
    const age = fixtureVariableId(
      { entity: 'node', typeName: 'person' },
      'age',
    );
    const section = sectionId({
      kind: 'stage',
      stageId: fixtureStageId('name-generator-roster-1'),
    });
    const document = host.store.read(section).document;
    const searchOptions = document.searchOptions;
    host.store.applyAsCollaborator(section, {
      ...document,
      columnMapping: [{ column: 'age', variable: age }],
      searchOptions: {
        ...(typeof searchOptions === 'object' && searchOptions !== null
          ? searchOptions
          : {}),
        matchProperties: [age],
      },
    });
    return inner(host);
  };

/** The checkbox for one attribute of one type, named by its own group. */
export const attributeCheckbox = (typeName: string, attribute: string) =>
  within(
    screen.getByRole('group', { name: `Encrypted attributes for ${typeName}` }),
  ).getByRole('checkbox', { name: attribute });

/** One codebook attribute, as the PROTOCOL holds it. */
export const personVariable = (
  harness: StageEditorHarness,
  variableId: string,
): Readonly<Record<string, unknown>> => {
  const variable =
    harness.hostCodebook().node?.[PERSON]?.variables?.[variableId];
  if (variable === undefined) {
    throw new Error(`the person type has no "${variableId}" attribute`);
  }
  return variable;
};

/** One node type as the authoritative protocol currently holds it. */
const typeDocument = (
  harness: StageEditorHarness,
  typeId: string,
): SectionDoc => {
  const document = harness.protocolSections()[nodeSection(typeId)];
  if (document === undefined) {
    throw new Error(`the fixture has no "${typeId}" type`);
  }
  return document;
};

/** The person type as the authoritative protocol currently holds it. */
export const personDocument = (harness: StageEditorHarness) =>
  typeDocument(harness, PERSON);

/**
 * One attribute of one type, left there by a COLLABORATOR.
 *
 * A revision delivered to the editor rather than a write of this section's
 * own, which is the whole difference the switch has to tell: the section
 * re-seeds a type's switch for a move it did not make, and leaves the panel
 * the researcher is working in alone.
 */
export const collaboratorSets = (
  harness: StageEditorHarness,
  typeId: string,
  variableId: string,
  variable: Readonly<Record<string, unknown>>,
  /**
   * Anything else the SAME revision carries — a rename, say.
   *
   * A test that has to know the revision has reached the screen waits on
   * something the section takes as a prop every render: the type's name is one
   * (its switch is not, which is the whole point of the re-seed).
   */
  alsoRevised: Readonly<Record<string, unknown>> = {},
): void => {
  const definition = typeDocument(harness, typeId);
  harness.receiveCodebookUpdate({
    node: {
      [typeId]: {
        ...definition,
        ...alsoRevised,
        variables: {
          ...(definition.variables as Record<string, unknown>),
          [variableId]: variable,
        },
      },
    },
  });
};

/**
 * Opens one type's panel the way a researcher does.
 *
 * A type nothing protects yet starts switched off, so a test about its
 * checkboxes says so first — which is what the switch is for. The group
 * arriving is the wait: the panel is not in the DOM until the switch is on.
 */
export const switchOnType = async (
  harness: StageEditorHarness,
  typeName: string,
): Promise<void> => {
  await harness.user.click(
    await screen.findByRole('switch', { name: typeName }),
  );
  await screen.findByRole('group', {
    name: `Encrypted attributes for ${typeName}`,
  });
};

/**
 * A protocol whose `person` type ALREADY protects one attribute, seeded before
 * the editor opens.
 *
 * Written through the host rather than through the harness's own codebook
 * update because the two are different situations: this is a protocol that
 * already protects something when the editor opens, and a revision delivered
 * afterwards is a collaborator changing one that did not. The switch follows
 * both — which is what the tests that deliver one afterwards are about.
 */
export const alreadyProtecting =
  (variableId: string, typeId = PERSON) =>
  (host: InMemoryHost): ProtocolBuilderAdapter => {
    const section = nodeSection(typeId);
    const definition = host.store.read(section).document;
    const variables = definition.variables;
    if (typeof variables !== 'object' || variables === null) {
      throw new Error(`the fixture has no "${typeId}" attributes`);
    }
    const held = (variables as Record<string, SectionDoc>)[variableId];
    if (held === undefined) {
      throw new Error(`the ${typeId} type has no "${variableId}" attribute`);
    }
    host.store.applyAsCollaborator(section, {
      ...definition,
      variables: { ...variables, [variableId]: { ...held, encrypted: true } },
    });
    return host.adapter;
  };

/** A finished node rule comparing one `person` attribute's answers. */
export const personRule = (id: string, attribute: string): SectionDoc => ({
  id,
  type: 'node',
  options: { type: PERSON, attribute, operator: 'EXACTLY', value: 'Ada' },
});

/** A node rule asking only whether one `person` attribute was answered. */
export const answeredRule = (id: string, attribute: string): SectionDoc => ({
  id,
  type: 'node',
  options: { type: PERSON, attribute, operator: 'EXISTS' },
});

/**
 * Other stages of the protocol, revised by a COLLABORATOR before the editor
 * opens: each entry's fields replace the ones that stage already has. `inner`
 * is the adapter the rest of the fixture would have used, so a protocol seeded
 * as already protecting something can carry rules too.
 */
export const withStageFields =
  (
    stages: Readonly<Record<string, SectionDoc>>,
    inner: (host: InMemoryHost) => ProtocolBuilderAdapter = (host) =>
      host.adapter,
  ) =>
  (host: InMemoryHost): ProtocolBuilderAdapter => {
    for (const [stageId, fields] of Object.entries(stages)) {
      const section = sectionId({ kind: 'stage', stageId });
      host.store.applyAsCollaborator(section, {
        ...host.store.read(section).document,
        ...fields,
      });
    }
    return inner(host);
  };

/**
 * The `person` type, revised by a COLLABORATOR before the editor opens: each
 * of `fields` replaces the one that the type already has (its conditions and
 * functions, say, which its Label and dynamic attributes read).
 */
export const withPersonTypeFields =
  (fields: SectionDoc) =>
  (host: InMemoryHost): ProtocolBuilderAdapter => {
    const section = nodeSection(PERSON);
    host.store.applyAsCollaborator(section, {
      ...host.store.read(section).document,
      ...fields,
    });
    return host.adapter;
  };
