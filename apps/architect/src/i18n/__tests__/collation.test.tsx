import { expect, it } from 'vitest';

import { createAppIntl } from '@codaco/app-i18n/messages';
import { testVariableId } from '@codaco/protocol-builder-core/testing/testId';
import { makeCodebookSectionsOf } from '@codaco/protocol-builder/codebookPage/codebookSections';
import { sortByLabel } from '@codaco/protocol-builder/display/codebookUsage';
import { testProtocol } from '~/__tests__/helpers';

it('lists the attributes of a type in the order of the interface language', () => {
  const names = ['nz1', 'ño10', 'ñandú2'];
  const protocol = testProtocol({
    codebook: {
      ego: {
        variables: Object.fromEntries(
          names.map((name) => [
            testVariableId(name),
            { name, type: 'text' as const },
          ]),
        ),
      },
    },
  });

  for (const [locale, expectedOrder] of [
    ['en', ['ñandú2', 'ño10', 'nz1']],
    ['es', ['nz1', 'ñandú2', 'ño10']],
  ] as const) {
    const [ego] = makeCodebookSectionsOf(createAppIntl({ locale }))(protocol);
    expect(
      ego?.kind === 'type' ? ego.attributes.map(({ name }) => name) : [],
    ).toEqual(expectedOrder);
  }
});

it('sorts translated usage labels by the supplied locale', () => {
  const options = [
    {
      label: 'ño',
      value: 'first',
      description: 'Authored description',
      image: 'Authored_First.svg',
    },
    {
      label: 'nz',
      value: 'second',
      description: 'Authored description',
      image: 'Authored_Second.svg',
    },
  ];
  const original = structuredClone(options);
  for (const [locale, expectedOrder] of [
    ['en', ['first', 'second']],
    ['es', ['second', 'first']],
  ] as const) {
    const intl = createAppIntl({ locale });
    expect(
      options
        .toSorted((a, b) => sortByLabel(a, b, intl))
        .map((option) => option.value),
    ).toEqual(expectedOrder);
  }
  expect(options).toEqual(original);
});
