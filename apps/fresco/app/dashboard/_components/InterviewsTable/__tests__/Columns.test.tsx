import { flexRender } from '@tanstack/react-table';
import { render, screen } from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { describe, expect, it, vi } from 'vitest';

import { useAppIntl } from '@codaco/app-i18n/react';
import ShowInFresco from '~/app/dashboard/protocols/_components/testing/ShowInFresco';
import { useClientDataTable } from '~/hooks/useClientDataTable';
import type { GetInterviewsQuery } from '~/queries/interviews';

import { getInterviewColumns } from '../Columns';

vi.mock('~/actions/locale', () => ({ updateLocale: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({}) }));

const interview = (
  versionNumber: number,
  schemaVersion: number,
  isSynthetic = false,
): GetInterviewsQuery[number] => ({
  id: `interview-${versionNumber}`,
  startTime: new Date(0),
  finishTime: null,
  exportTime: null,
  lastUpdated: new Date(0),
  currentStep: 1,
  protocolId: `protocol-${versionNumber}`,
  isSynthetic,
  participant: { identifier: `participant-${versionNumber}` },
  protocol: {
    name: 'Networks',
    lineageId: 'networks',
    versionNumber,
    schemaVersion,
    stageCount: 4,
  },
  network: { nodes: [], edges: [] },
});

function Cells() {
  const intl = useAppIntl();
  const { table } = useClientDataTable({
    data: [interview(1, 8), interview(2, 9, true)],
    columns: getInterviewColumns(
      intl,
      { nodeTypes: [], edgeTypes: [] },
      [],
    ).filter(({ id }) =>
      ['identifier', 'version', 'progress'].includes(id ?? ''),
    ),
  });
  return (
    <table>
      <tbody>
        {table.getRowModel().rows.map((row) => (
          <tr key={row.id}>
            {row.getVisibleCells().map((cell) => (
              <td key={cell.id}>
                {flexRender(cell.column.columnDef.cell, cell.getContext())}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const show = () =>
  render(
    <NuqsTestingAdapter>
      <ShowInFresco>
        <Cells />
      </ShowInFresco>
    </NuqsTestingAdapter>,
  );

describe('the columns of the interviews', () => {
  it('show the version of the protocol, and which one has schema 8', () => {
    show();
    const [old, current] = screen.getAllByRole('row');
    expect(old).toHaveTextContent(/v1.*Schema 8/);
    expect(screen.getByRole('img', { name: 'Version 1' })).toBeVisible();
    expect(current).toHaveTextContent('v2');
    expect(current).not.toHaveTextContent('Schema');
  });

  it('mark a synthetic interview', () => {
    show();
    const [collected, synthetic] = screen.getAllByRole('row');
    expect(synthetic).toHaveTextContent('participant-2Synthetic');
    expect(collected).toHaveTextContent('participant-1');
    expect(collected).not.toHaveTextContent('Synthetic');
  });

  it('show the progress as a percentage', () => {
    show();
    for (const bar of screen.getAllByRole('progressbar')) {
      expect(bar).toHaveAttribute('aria-valuetext', '25%');
    }
  });
});
