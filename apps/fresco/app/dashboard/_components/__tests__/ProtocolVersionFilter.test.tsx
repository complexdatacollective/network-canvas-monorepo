import { fireEvent, render, screen } from '@testing-library/react';
import { type ComponentProps, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import ShowInFresco from '~/app/dashboard/protocols/_components/testing/ShowInFresco';

import ProtocolVersionFilter from '../ProtocolVersionFilter';

vi.mock('~/actions/locale', () => ({ updateLocale: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({}) }));

type Value = ComponentProps<typeof ProtocolVersionFilter>['value'];

const version = (versionNumber: number) => ({
  versionNumber,
  schemaVersion: 9,
  interviews: versionNumber,
});
const protocols: ComponentProps<typeof ProtocolVersionFilter>['protocols'] = [
  {
    lineageId: 'networks',
    name: 'Transnational Networks',
    liveVersion: 2,
    versions: [version(3), version(2), version(1)],
  },
  {
    lineageId: 'care',
    name: 'Care',
    liveVersion: 1,
    versions: [version(1)],
  },
];

const show = (initial: Value = []) => {
  const onChange = vi.fn<(value: Value) => void>();
  const Example = () => {
    const [value, setValue] = useState(initial);
    return (
      <ProtocolVersionFilter
        protocols={protocols}
        value={value}
        onChange={(next) => {
          onChange(next);
          setValue(next);
        }}
      />
    );
  };
  render(
    <ShowInFresco>
      <Example />
    </ShowInFresco>,
  );
  fireEvent.click(
    screen.getByRole('button', { name: /^Protocol and version/ }),
  );
  return onChange;
};

const box = (name: RegExp) => screen.getByRole('checkbox', { name });
const button = (name: string) => screen.getByRole('button', { name });

describe('ProtocolVersionFilter', () => {
  it('lists each protocol once, with its versions below it', () => {
    show();
    expect(screen.getAllByRole('checkbox')).toHaveLength(5);
    expect(
      screen.getAllByRole('checkbox', { name: /^Transnational Networks/ }),
    ).toHaveLength(1);
    expect(box(/^Version 2.*Live/)).toBeInTheDocument();
    expect(screen.getAllByText('Live')).toHaveLength(1);
  });

  it('chooses all versions, also later ones, with the box of the protocol', () => {
    const onChange = show();
    fireEvent.click(box(/^Transnational Networks/));
    expect(onChange).toHaveBeenLastCalledWith([
      { lineageId: 'networks', versions: 'all' },
    ]);
    expect(box(/^Version 1/)).toBeChecked();
    expect(box(/^Version 3/)).toBeChecked();
    expect(
      button('Protocol and version: Transnational Networks'),
    ).toBeInTheDocument();
  });

  it('chooses some versions, and names them on the button', () => {
    const onChange = show();
    fireEvent.click(box(/^Version 3/));
    fireEvent.click(box(/^Version 2/));
    expect(onChange).toHaveBeenLastCalledWith([
      { lineageId: 'networks', versions: [2, 3] },
    ]);
    expect(box(/^Transnational Networks/)).toBePartiallyChecked();
    expect(
      button('Protocol and version: Transnational Networks, versions 2 and 3'),
    ).toBeInTheDocument();
  });

  it('keeps the other versions when one of all versions is cleared', () => {
    const onChange = show([{ lineageId: 'networks', versions: 'all' }]);
    fireEvent.click(box(/^Version 2/));
    expect(onChange).toHaveBeenLastCalledWith([
      { lineageId: 'networks', versions: [1, 3] },
    ]);
  });

  it('chooses the whole protocol when a person ticks its last version', () => {
    const onChange = show([{ lineageId: 'networks', versions: [1, 2] }]);
    fireEvent.click(box(/^Version 3/));
    expect(onChange).toHaveBeenLastCalledWith([
      { lineageId: 'networks', versions: 'all' },
    ]);
  });

  it('leaves out a protocol without a chosen version', () => {
    const onChange = show([{ lineageId: 'networks', versions: [1] }]);
    fireEvent.click(box(/^Version 1/));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it('clears the filter', () => {
    const onChange = show([
      { lineageId: 'networks', versions: [1] },
      { lineageId: 'care', versions: 'all' },
    ]);
    expect(button('Protocol and version: 2 protocols')).toBeInTheDocument();
    fireEvent.click(button('Clear filter'));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });
});
