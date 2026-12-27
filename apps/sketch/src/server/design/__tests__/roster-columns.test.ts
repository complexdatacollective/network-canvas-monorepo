// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { readRosterCsv } from '@codaco/protocol-validation';

import { coverageDesign } from '../__fixtures__/cases.ts';
import { preflight } from '../build.ts';
import { NOW, parseDesign } from './helpers.ts';

describe('a compiled roster stage', () => {
  it('maps each column of its data file to the subject type’s attribute of that name', async () => {
    const { protocol, assets } = await preflight(parseDesign(coverageDesign), {
      now: NOW,
    });
    const rosters = protocol.stages.flatMap((stage) =>
      stage.type === 'NameGeneratorRoster' ? [stage] : [],
    );
    expect(rosters).not.toHaveLength(0);

    for (const stage of rosters) {
      const [type] = stage.subject.types;
      const variables =
        (type === undefined ? undefined : protocol.codebook.node?.[type])
          ?.variables ?? {};
      const csv = assets.find((asset) => asset.id === stage.dataSource);
      expect(csv?.mimeType).toBe('text/csv');
      const { columns } = await readRosterCsv(csv?.content ?? '');

      // The interview keeps only the columns that the mapping names, so every
      // column is mapped, to the attribute that it is named after.
      const mapping = stage.columnMapping ?? [];
      expect(mapping.map(({ column }) => column)).toEqual(columns);
      for (const { column, variable } of mapping) {
        expect(variables[variable]?.name, column).toBe(column);
      }
    }
  });

  it('names mapped attributes by id in its card, sort and search settings', async () => {
    const { protocol } = await preflight(parseDesign(coverageDesign), {
      now: NOW,
    });
    const rosters = protocol.stages.flatMap((stage) =>
      stage.type === 'NameGeneratorRoster' ? [stage] : [],
    );
    expect(rosters).not.toHaveLength(0);

    for (const stage of rosters) {
      const mapped = (stage.columnMapping ?? []).map(
        ({ variable }) => variable,
      );
      const settings = [
        ...(stage.cardOptions?.additionalProperties ?? []).map(
          (p) => p.variable,
        ),
        ...(stage.searchOptions?.matchProperties ?? []),
        ...(stage.sortOptions?.sortableProperties ?? []).map((p) => p.variable),
        ...(stage.sortOptions?.sortOrder ?? []).flatMap((rule) =>
          'property' in rule ? [rule.property] : [],
        ),
      ];
      expect(settings).not.toHaveLength(0);

      for (const setting of settings) {
        expect(mapped, `${setting} is a mapped attribute`).toContain(setting);
      }
    }
  });
});
