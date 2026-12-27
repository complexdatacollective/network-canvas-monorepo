import { describe, expect, it } from 'vitest';

import { createAppIntl } from '@codaco/app-i18n/messages';
import {
  fixtureProtocol,
  fixtureStageId,
  fixtureTypeId,
  fixtureVariableId,
} from '@codaco/protocol-builder/testing/protocolFixture';
import {
  createProtocolObjectId,
  type CurrentProtocol,
} from '@codaco/protocol-validation';

import { compareProtocols } from '../compareProtocols';

const intl = createAppIntl({ locale: 'en' });

const changesAfter = (change: (protocol: CurrentProtocol) => void) => {
  const to = fixtureProtocol();
  change(to);
  return compareProtocols({ from: fixtureProtocol(), to, intl });
};

const person = fixtureTypeId('node', 'person');
const personOwner = { entity: 'node', typeName: 'person' } as const;
const sociogram = fixtureStageId('sociogram-1');
const information = fixtureStageId('information-1');

const stageOf = ({ stages }: CurrentProtocol, id: string) => {
  const stage = stages.find((each) => each.id === id);
  if (stage === undefined) throw new Error(`There is no stage ${id}`);
  return stage;
};

const personOf = ({ codebook }: CurrentProtocol) => {
  const type = codebook.node?.[person];
  if (type?.variables === undefined) throw new Error('There is no person');
  return { ...type, variables: type.variables };
};

const nameRule = (value: string) => ({
  id: createProtocolObjectId(),
  type: 'ego' as const,
  options: {
    attribute: fixtureVariableId('ego', 'ego_name'),
    operator: 'EXACTLY' as const,
    value,
  },
});

describe('the changes between two versions of a protocol', () => {
  it('are none for the same protocol', () => {
    expect(changesAfter(() => undefined)).toEqual([]);
  });

  it('are none when the draft leaves out what a published version has as a default', () => {
    const pedigree = 'showAtRiskStatuses';
    const from = fixtureProtocol();
    const stages = from.stages.map((stage) =>
      stage.type === 'NarrativePedigree'
        ? { ...stage, [pedigree]: false }
        : stage,
    );
    const to = fixtureProtocol();
    for (const stage of to.stages) Reflect.deleteProperty(stage, pedigree);
    expect(stages).not.toEqual(to.stages);
    expect(compareProtocols({ from: { ...from, stages }, to, intl })).toEqual(
      [],
    );
  });

  it('match a stage by its id, and show that it moved apart from its edits', () => {
    const changes = changesAfter((protocol) => {
      const moved = stageOf(protocol, sociogram);
      moved.label = 'Closeness';
      protocol.stages = [
        moved,
        ...protocol.stages.filter(({ id }) => id !== sociogram),
      ];
    });
    expect(changes).toEqual([
      expect.objectContaining({
        area: 'path',
        kind: 'moved',
        label: 'Closeness',
        before: 'After “Name Generator Roster”',
        after: 'At the beginning',
        place: { page: 'stage', stageId: sociogram },
      }),
      expect.objectContaining({
        area: 'stage',
        kind: 'edited',
        label: 'Closeness',
        before: 'Sociogram',
        after: 'Closeness',
      }),
    ]);
  });

  it('name one moved stage when one stage moved over many', () => {
    const changes = changesAfter((protocol) => {
      const [first, ...others] = protocol.stages;
      if (first === undefined) throw new Error('There are no stages');
      protocol.stages = [...others.slice(0, 9), first, ...others.slice(9)];
    });
    expect(changes.map(({ kind, label }) => [kind, label])).toEqual([
      ['moved', 'Anonymisation'],
    ]);
  });

  it('do not call a stage moved because another one was added or removed', () => {
    const newId = createProtocolObjectId();
    const changes = changesAfter((protocol) => {
      const copy = {
        ...structuredClone(stageOf(protocol, information)),
        id: newId,
        label: 'Welcome',
      };
      protocol.stages = [
        copy,
        ...protocol.stages.filter(({ id }) => id !== sociogram),
      ];
    });
    expect(
      changes.map(({ kind, label, place }) => [kind, label, place]),
    ).toEqual([
      ['added', 'Welcome', { page: 'stage', stageId: newId }],
      ['removed', 'Sociogram', null],
    ]);
  });

  it('show a changed condition and a changed destination apart from the stage', () => {
    const from = fixtureProtocol();
    Object.assign(stageOf(from, sociogram), {
      skipLogic: {
        action: 'SKIP',
        filter: { join: 'AND', rules: [nameRule('Ana')] },
      },
    });
    const to = structuredClone(from);
    const next = to.stages.findIndex(({ id }) => id === sociogram) + 2;
    Object.assign(stageOf(to, sociogram), {
      skipLogic: {
        action: 'SKIP',
        filter: { join: 'AND', rules: [nameRule('Ben')] },
        destination: { type: 'stage', stageId: to.stages[next]?.id ?? '' },
      },
    });

    const [change, ...others] = compareProtocols({ from, to, intl });
    expect(others).toEqual([]);
    expect(change).toMatchObject({
      area: 'path',
      kind: 'edited',
      label: 'Sociogram',
      place: { page: 'stage', stageId: sociogram },
    });
    expect(change?.before).toMatch(/^Skipped when .*Ana/u);
    expect(change?.after).toMatch(
      /^Skipped when .*Ben.*“One to Many Dyad Census”/u,
    );
  });

  it('count the prompts that were added, changed and removed', () => {
    const changes = changesAfter((protocol) => {
      const stage = stageOf(protocol, sociogram);
      if (stage.type !== 'Sociogram') throw new Error('Another interface');
      const [prompt, ...others] = stage.prompts;
      if (prompt === undefined) throw new Error('There are no prompts');
      stage.prompts = [
        { ...prompt, text: { 'en-US': 'Another question' } },
        ...others,
        { ...structuredClone(prompt), id: createProtocolObjectId() },
      ];
    });
    expect(changes).toEqual([
      expect.objectContaining({
        area: 'stage',
        kind: 'edited',
        before: null,
        after: null,
        detail: ['1 prompt added', '1 prompt changed'],
      }),
    ]);
  });

  it('show an attribute that was renamed, and that this affects no data', () => {
    const id = fixtureVariableId(personOwner, 'age');
    const changes = changesAfter((protocol) => {
      const attribute = personOf(protocol).variables[id];
      if (attribute === undefined) throw new Error('There is no age');
      attribute.name = 'years';
    });
    expect(changes).toEqual([
      expect.objectContaining({
        area: 'codebook',
        kind: 'edited',
        label: 'years',
        what: 'Attribute of the node type “person”',
        before: 'age',
        after: 'years',
        affectsData: false,
        place: {
          page: 'codebook',
          link: { entity: 'node', type: person, attribute: id },
        },
      }),
    ]);
  });

  it('say which changes affect the data', () => {
    const id = fixtureVariableId(personOwner, 'age');
    const changes = changesAfter((protocol) => {
      delete personOf(protocol).variables[id];
      delete protocol.codebook.edge?.[fixtureTypeId('edge', 'lives_with')];
    });
    expect(
      changes.map(({ kind, label, affectsData }) => [kind, label, affectsData]),
    ).toEqual([
      ['removed', 'age', true],
      ['removed', 'lives_with', true],
    ]);
  });

  it('say that a layout that was removed affects the data, and a new name does not', () => {
    const from = fixtureProtocol();
    from.codebook.layouts = {
      circle: { name: 'Circle' },
      map: { name: 'Map' },
    };
    const to = structuredClone(from);
    to.codebook.layouts = { map: { name: 'Village' } };
    expect(
      compareProtocols({ from, to, intl }).map(
        ({ kind, label, affectsData }) => [kind, label, affectsData],
      ),
    ).toEqual([
      ['edited', 'Village', false],
      ['removed', 'Circle', true],
    ]);
  });

  it('name an option that was removed', () => {
    const from = fixtureProtocol();
    const variables = personOf(from).variables;
    const [id, attribute] =
      Object.entries(variables).find(
        ([, each]) => each.type === 'categorical',
      ) ?? [];
    if (id === undefined || attribute?.type !== 'categorical') {
      throw new Error('There is no categorical attribute');
    }
    const to = structuredClone(from);
    const same = personOf(to).variables[id];
    if (same?.type !== 'categorical') throw new Error('Another type');
    const removed = same.options.pop();
    expect(compareProtocols({ from, to, intl })).toEqual([
      expect.objectContaining({
        kind: 'edited',
        label: attribute.name,
        affectsData: true,
        detail: [`Option “${String(removed?.value)}” removed`],
      }),
    ]);
  });

  it('show the dynamic attributes of the interview', () => {
    const [added, edited, removed] = [
      createProtocolObjectId(),
      createProtocolObjectId(),
      createProtocolObjectId(),
    ];
    const attribute = (name: string, value: number) => ({
      name,
      type: 'number' as const,
      value: { number: value },
    });
    const from = fixtureProtocol();
    from.codebook.interview = {
      dynamicAttributes: {
        [edited]: attribute('size', 1),
        [removed]: attribute('old', 1),
      },
    };
    const to = structuredClone(from);
    to.codebook.interview = {
      dynamicAttributes: {
        [added]: attribute('new', 1),
        [edited]: attribute('household_size', 2),
      },
    };
    const what = 'Dynamic attribute of the interview';
    const linkTo = (id: string) => ({
      page: 'codebook',
      link: { entity: 'interview', attribute: id },
    });
    expect(compareProtocols({ from, to, intl })).toEqual([
      expect.objectContaining({
        kind: 'added',
        label: 'new',
        what,
        place: linkTo(added),
      }),
      expect.objectContaining({
        kind: 'edited',
        label: 'household_size',
        what,
        before: 'size',
        after: 'household_size',
        detail: ['Different settings'],
        affectsData: false,
        place: linkTo(edited),
      }),
      expect.objectContaining({
        kind: 'removed',
        label: 'old',
        what,
        affectsData: true,
        place: null,
      }),
    ]);
  });

  it('name an option that a dynamic attribute has gained', () => {
    const [attributeId, near, far] = [
      createProtocolObjectId(),
      createProtocolObjectId(),
      createProtocolObjectId(),
    ];
    const distance = {
      name: 'distance',
      type: 'categorical' as const,
      options: [{ id: near, label: { en: 'Near' }, value: 'near' }],
      value: { cases: [], otherwise: { option: near } },
    };
    const from = fixtureProtocol();
    from.codebook.interview = {
      dynamicAttributes: { [attributeId]: distance },
    };
    const to = structuredClone(from);
    to.codebook.interview = {
      dynamicAttributes: {
        [attributeId]: {
          ...distance,
          options: [
            ...distance.options,
            { id: far, label: { en: 'Far' }, value: 'far' },
          ],
        },
      },
    };
    expect(compareProtocols({ from, to, intl })).toEqual([
      expect.objectContaining({
        kind: 'edited',
        label: 'distance',
        detail: ['Option “far” added'],
      }),
    ]);
  });

  it('name the function that skip logic compares, in each version', () => {
    const functionId = createProtocolObjectId();
    const skippingWith = (protocol: CurrentProtocol, nodeType: string) =>
      Object.assign(stageOf(protocol, sociogram), {
        functions: { [functionId]: { function: 'numberOfNodes', nodeType } },
        skipLogic: {
          action: 'SKIP',
          filter: {
            join: 'AND',
            rules: [
              {
                id: createProtocolObjectId(),
                type: 'function',
                options: {
                  function: functionId,
                  operator: 'GREATER_THAN',
                  value: 2,
                },
              },
            ],
          },
        },
      });
    const from = fixtureProtocol();
    skippingWith(from, person);
    const to = fixtureProtocol();
    skippingWith(to, fixtureTypeId('node', 'family member'));
    const change = compareProtocols({ from, to, intl }).find(
      ({ area }) => area === 'path',
    );
    expect(change?.before).toMatch(/person.* is greater than 2/u);
    expect(change?.after).toMatch(/family member.* is greater than 2/u);
  });

  it('include the resources, the languages and the details', () => {
    const changes = changesAfter((protocol) => {
      const [resource] = Object.values(protocol.assetManifest ?? {});
      if (resource === undefined) throw new Error('There is no resource');
      resource.name = 'Renamed';
      protocol.localization = {
        defaultLocale: 'en-US',
        locales: ['en-US', 'es'],
      };
      protocol.name = 'Another name';
      protocol.description = 'A description';
    });
    expect(
      changes.map(({ area, kind, label, after }) => [area, kind, label, after]),
    ).toEqual([
      ['resources', 'edited', 'Renamed', 'Renamed'],
      ['languages', 'added', 'Spanish', null],
      ['details', 'edited', 'Protocol name', 'Another name'],
      ['details', 'edited', 'Description', 'A description'],
    ]);
  });
});
