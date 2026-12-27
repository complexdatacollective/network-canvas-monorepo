import { describe, expect, it, vi } from 'vitest';

import * as translationRows from '@codaco/protocol-builder-core/derived/translationRows';
import { CurrentProtocolSchema } from '@codaco/protocol-validation';
import template from '@codaco/protocols/templates/eco-genetic-relationship-maps';

import { cellValue, translationFieldName } from '../cellNames.ts';
import { fieldProblemsInTable } from '../tableProtocol.ts';

vi.mock(
  '@codaco/protocol-builder-core/derived/translationRows',
  async (importOriginal) => {
    const actual = await importOriginal<typeof translationRows>();
    return {
      ...actual,
      translationGroupsOf: vi.fn(actual.translationGroupsOf),
    };
  },
);

describe('the field rules a translation table is checked against', () => {
  // A change rechecks every cell already left, each against the same values:
  // only the first check may read the table's texts.
  it('are worked out once for the values every rechecked cell shares', () => {
    const protocol = CurrentProtocolSchema.parse(template);
    const groups = vi.mocked(translationRows.translationGroupsOf);
    const rows = groups(protocol).flatMap((group) => group.rows);
    expect(rows.length).toBeGreaterThan(2);
    const values = Object.fromEntries(
      rows
        .slice(0, 3)
        .map(({ path }) => [
          translationFieldName(path, 'en'),
          cellValue('Changed'),
        ]),
    );
    groups.mockClear();

    const first = fieldProblemsInTable(protocol, values);
    const reads = groups.mock.calls.length;
    expect(reads).toBeGreaterThan(0);
    const again = Array.from({ length: 5 }, () =>
      fieldProblemsInTable(protocol, values),
    );

    expect(groups.mock.calls.length).toBe(reads);
    for (const problems of again) expect(problems).toBe(first);
  });
});
