import { describe, expect, it } from 'vitest';

import { enIntl as intl } from '../../testing/i18n.ts';
import {
  allControlGroups,
  controlGroupsFor,
  TYPE_OPTIONS,
} from '../collectableTypes.ts';

const namesOf = (type: string | undefined) =>
  controlGroupsFor(type).map((group) => ({
    type: group.type,
    controls: group.controls.map(({ label }) => intl.formatMessage(label)),
  }));

describe('controlGroupsFor', () => {
  it('offers only the controls of an attribute’s type', () => {
    expect(namesOf('text')).toEqual([
      { type: 'text', controls: ['Text Input', 'Text Area'] },
    ]);
    expect(namesOf('number')).toEqual([
      { type: 'number', controls: ['Number Input'] },
    ]);
    expect(namesOf('boolean')).toEqual([
      { type: 'boolean', controls: ['Boolean Choice', 'Toggle'] },
    ]);
  });

  it('offers nothing for a type that no control can collect', () => {
    expect(controlGroupsFor('layout')).toEqual([]);
    expect(controlGroupsFor('location')).toEqual([]);
  });

  it('offers every control, by type in the codebook editor’s order, for a field without an attribute', () => {
    const groups = controlGroupsFor(undefined);

    expect(groups.map(({ type }) => type)).toEqual(
      TYPE_OPTIONS.map(({ value }) => value),
    );
    expect(groups.flatMap(({ controls }) => controls)).toHaveLength(12);
  });

  it('is what the grouped select of every control lists', () => {
    expect(allControlGroups(intl)).toEqual(
      controlGroupsFor(undefined).map(({ label, controls }) => ({
        label: intl.formatMessage(label),
        options: controls.map((control) => ({
          value: control.value,
          label: intl.formatMessage(control.label),
        })),
      })),
    );
  });
});
