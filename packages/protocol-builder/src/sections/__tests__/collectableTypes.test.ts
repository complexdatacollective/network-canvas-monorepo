import { describe, expect, it } from 'vitest';

import { ComponentTypes } from '@codaco/protocol-validation';

import { enIntl as intl } from '../../testing/i18n.ts';
import {
  allControlGroups,
  controlGroupsFor,
  inputControlLabel,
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

describe('control descriptions', () => {
  const everyControl = controlGroupsFor(undefined).flatMap(
    ({ controls }) => controls,
  );

  it('describes every input control that the schema knows, in a line of its own', () => {
    expect(everyControl.map(({ value }) => value).toSorted()).toEqual(
      Object.keys(ComponentTypes).toSorted(),
    );
    for (const control of everyControl) {
      expect(control.description.id).toMatch(/Description$/);
      const name = intl.formatMessage(control.label);
      const description = intl.formatMessage(control.description);
      expect(description).not.toBe(name);
      expect(description).toMatch(/^[A-Z].*\.$/);
    }
    // One description per control, not one shared.
    expect(
      new Set(everyControl.map(({ description }) => description.id)).size,
    ).toBe(everyControl.length);
  });

  it('carries the descriptions in the groups for one type', () => {
    const [ordinal] = controlGroupsFor('ordinal');
    expect(ordinal?.controls.length).toBeGreaterThan(0);
    expect(
      ordinal?.controls.map(({ value, description }) => [
        value,
        intl.formatMessage(description),
      ]),
    ).toEqual([
      [
        'RadioGroup',
        'A list of options from which the participant chooses one.',
      ],
      [
        'LikertScale',
        'A slider with one point for each option, in order, each with its label.',
      ],
    ]);
  });

  it('names the select of input controls', () => {
    expect(intl.formatMessage(inputControlLabel)).toBe('Input control');
  });
});
