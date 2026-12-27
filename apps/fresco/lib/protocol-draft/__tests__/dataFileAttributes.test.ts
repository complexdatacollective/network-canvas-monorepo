import { expect, it } from 'vitest';

import {
  collectMigrationResources,
  migrateProtocol,
  VersionedProtocolSchema,
} from '@codaco/protocol-validation';

import { dataFileAttributes } from '../dataFileAttributes';

const nodeType = (name: string, variables: object) => ({
  name,
  color: 'node-color-seq-1',
  shape: { default: 'circle' },
  variables,
});
const text = (name: string) => ({ name, type: 'text', component: 'Text' });
const entry = (id: string, name: string) => ({
  id,
  type: 'network',
  name,
  source: `${id}.csv`,
});
const prompts = [{ id: 'prompt', text: 'Who do you know?' }];
const roster = (id: string, type: string, dataSource: string) => ({
  id,
  type: 'NameGeneratorRoster',
  label: id,
  subject: { entity: 'node', type },
  dataSource,
  prompts,
});

const changesOf = async (stages: object[]) => {
  const protocol = VersionedProtocolSchema.parse({
    schemaVersion: 8,
    name: 'Study',
    codebook: {
      node: {
        person: nodeType('Person', {
          name: text('name'),
          support: {
            name: 'support',
            type: 'categorical',
            component: 'CheckboxGroup',
            options: [
              { label: 'Money', value: 'money' },
              { label: 'Advice', value: 'advice' },
            ],
          },
        }),
        place: nodeType('Place', { site: text('site') }),
      },
    },
    assetManifest: {
      clinic: entry('clinic', 'People in the clinic'),
      school: entry('school', 'People in the school'),
    },
    stages,
  });
  const resources = await collectMigrationResources(protocol, [
    {
      id: 'clinic',
      name: 'clinic.csv',
      data: new Blob(['name,site,age,support_money\nAnna,North,30,true\n']),
    },
    { id: 'school', name: 'school.csv', data: new Blob(['name\nBert\n']) },
  ]);
  return dataFileAttributes(
    protocol,
    migrateProtocol(protocol, 9, resources),
    resources,
  );
};

it('names the columns that no attribute of the node type has, once for each file and type', async () => {
  expect(
    await changesOf([
      roster('first', 'person', 'clinic'),
      roster('second', 'person', 'clinic'),
      roster('places', 'place', 'clinic'),
      roster('school', 'person', 'school'),
    ]),
  ).toEqual([
    {
      file: 'People in the clinic',
      type: 'Person',
      columns: ['site', 'age'],
    },
    {
      file: 'People in the clinic',
      type: 'Place',
      columns: ['name', 'age', 'support_money'],
    },
  ]);
});

it('includes the file of a panel, but not a column that the file does not have', async () => {
  expect(
    await changesOf([
      {
        id: 'people',
        type: 'NameGeneratorQuickAdd',
        label: 'People',
        subject: { entity: 'node', type: 'person' },
        quickAdd: 'name',
        prompts,
        panels: [{ id: 'panel', title: 'Clinic', dataSource: 'clinic' }],
      },
      {
        ...roster('school', 'person', 'school'),
        cardOptions: {
          additionalProperties: [{ label: 'Class', variable: 'class' }],
        },
      },
    ]),
  ).toEqual([
    {
      file: 'People in the clinic',
      type: 'Person',
      columns: ['site', 'age'],
    },
  ]);
});
