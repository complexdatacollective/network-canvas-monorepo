import { isEmpty, toPairs } from 'es-toolkit/compat';
import type { ReactNode } from 'react';
import React, { useContext, useMemo } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { getAllVariablesByUUID } from '@codaco/protocol-builder-core/derived/usage';
import type { Variable } from '@codaco/protocol-validation';

import { variableTypeLabel } from '../../codebook/variableTypeLabels.ts';
import {
  getUsageAsStageMeta,
  stageMetaOf,
} from '../../display/codebookUsage.ts';
import {
  VariablePill,
  variablePillKindOf,
} from '../../fields/VariablePill.tsx';
import { summaryMessages } from '../summaryMessages.ts';
import DualLink from './DualLink.tsx';
import { SummaryValue } from './helpers.tsx';
import MiniTable from './MiniTable.tsx';
import SummaryContext, { type IndexEntry } from './SummaryContext.tsx';
import { SummaryMarkdown } from './SummaryText.tsx';
const messages = defineMessages({
  name: {
    id: 'protocolBuilder.protocolSummary.variables.name',
    defaultMessage: 'Name',
    description:
      "Column header in the table of variables of the printable protocol summary; each row shows a variable's name.",
  },
  type: {
    id: 'protocolBuilder.protocolSummary.variables.type',
    defaultMessage: 'Type',
    description:
      "Column header in the table of variables of the printable protocol summary; each row shows the variable's data type, such as text or number.",
  },
  usedIn: {
    id: 'protocolBuilder.protocolSummary.variables.usedIn',
    defaultMessage: 'Used In',
    description:
      'Column header in the table of variables of the printable protocol summary; each row lists the stages that use the variable.',
  },
  noAttributesToDisplay: {
    id: 'protocolBuilder.protocolSummary.variables.noAttributesToDisplay',
    defaultMessage: 'No attributes to display.',
    description:
      'Shown in the printable protocol summary in place of the variables table when a node type, edge type or the ego has no variables.',
  },
});

type VariablesProps = {
  variables?: Record<string, Variable>;
};

const Variables = ({ variables }: VariablesProps) => {
  const intl = useAppIntl();
  const { protocol, index } = useContext(SummaryContext);

  const stageMeta = useMemo(() => stageMetaOf(protocol), [protocol]);
  const variableMeta = useMemo(
    () => getAllVariablesByUUID(protocol.codebook),
    [protocol.codebook],
  );

  // Described as the Codebook page describes them, so the two name the same
  // places: the stages, which link to their pages here, and the codebook's own
  // validation rules, shape settings, Labels and dynamic attributes.
  const getUsedIn = (indexEntry: IndexEntry | undefined) =>
    getUsageAsStageMeta(
      stageMeta,
      variableMeta,
      indexEntry?.hits ?? [],
      protocol.codebook,
      intl,
    );

  const sortedVariables = toPairs(variables).toSorted((a, b) =>
    a[1].name.localeCompare(b[1].name, intl.locale),
  );

  return (
    <div className="[&_a]:text-neon-coral">
      <table className="[&_thead>tr>th]:bg-platinum [&_tbody>tr>td]:border-t-platinum-dark w-full [&_tbody>tr>td]:border-t [&_tbody>tr>td]:p-2.5 [&_tbody>tr>td]:align-top [&_td]:max-w-[7cm] [&_th]:max-w-[7cm] [&_thead>tr>th]:p-2.5 [&_thead>tr>th]:pe-5 [&_thead>tr>th]:align-top [&>tbody>tr>td:first-of-type]:wrap-break-word [&>tbody>tr>td:first-of-type]:hyphens-auto">
        <thead>
          <tr>
            <th>{intl.formatMessage(messages.name)}</th>
            <th>{intl.formatMessage(messages.type)}</th>
            <th>{intl.formatMessage(messages.usedIn)}</th>
          </tr>
        </thead>
        <tbody>
          {isEmpty(variables) && (
            <tr>
              <td colSpan={3}>
                {intl.formatMessage(messages.noAttributesToDisplay)}
              </td>
            </tr>
          )}
          {sortedVariables.map(([variableId, config]) => {
            const { name, type } = config;
            const typeLabel = variableTypeLabel(type);

            const indexEntry = index.find(
              ({ id }: { id: string }) => id === variableId,
            );

            let optionsRows: ReactNode[][] = [];

            if ('options' in config) {
              optionsRows =
                config.options?.map(({ value, label }) => [
                  <span key={`val-${String(value)}`}>
                    {<SummaryValue value={value} />}
                  </span>,
                  <SummaryMarkdown
                    key={`label-${String(value)}`}
                    value={label}
                  />,
                ]) ?? [];
            }

            return (
              <tr key={variableId} id={`variable-${variableId}`}>
                <td>
                  <VariablePill
                    className="max-w-[7cm]"
                    name={name}
                    kind={variablePillKindOf(type)}
                    describeKind
                  />
                </td>
                <td>
                  {typeLabel ? intl.formatMessage(typeLabel) : type}
                  <br />
                  <br />
                  {optionsRows.length > 0 && (
                    <MiniTable
                      className="m-0 max-w-[7cm]"
                      rows={[
                        [
                          intl.formatMessage(summaryMessages.value),
                          intl.formatMessage(summaryMessages.label),
                        ],
                        ...optionsRows,
                      ]}
                    />
                  )}
                </td>
                <td>
                  {getUsedIn(indexEntry).map(({ id, label }, usageIndex) => {
                    const stage =
                      id === undefined
                        ? undefined
                        : protocol.stages.find((each) => each.id === id);
                    return (
                      <React.Fragment key={id ?? `codebook-${usageIndex}`}>
                        {stage ? (
                          <DualLink
                            to={`#stage-${stage.id}`}
                            className="inline-block min-h-6"
                          >
                            {/* A stage name may be one long word; it breaks
                                rather than widening the table. */}
                            <bdi className="wrap-anywhere">{stage.label}</bdi>
                          </DualLink>
                        ) : (
                          <bdi className="wrap-anywhere">{label}</bdi>
                        )}
                        <br />
                      </React.Fragment>
                    );
                  })}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

export default Variables;
