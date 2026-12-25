import {
  appVersionProperty,
  caseProperty,
  commitHashProperty,
  egoProperty,
  entityPrimaryKeyProperty,
  finishOutcomeProperty,
  ncCaseProperty,
  ncFinishOutcomeProperty,
  ncProtocolNameProperty,
  ncProtocolVersionProperty,
  ncSessionProperty,
  protocolName,
  protocolVersionProperty,
  sessionExportTimeProperty,
  sessionFinishTimeProperty,
  sessionProperty,
  sessionStartTimeProperty,
} from '@codaco/shared-consts';

import type { ExportCodebook, SessionWithResequencedIDs } from '../../input';
import type { ExportOptions } from '../../options';
import type { ExportWarning } from '../../output';
import { columnCodebook } from '../../utils/columnCodebook';
import { planEgoColumns } from './columns';
import {
  csvEOL,
  csvHeaderCell,
  sanitizeCellValue,
  toAsyncBytes,
} from './csvShared';

const printableAttribute = (attribute: string) => {
  switch (attribute) {
    case caseProperty:
      return ncCaseProperty;
    case sessionProperty:
      return ncSessionProperty;
    case protocolName:
      return ncProtocolNameProperty;
    case finishOutcomeProperty:
      return ncFinishOutcomeProperty;
    case entityPrimaryKeyProperty:
      return egoProperty;
    default:
      return attribute;
  }
};

export function* egoListRows(
  network: SessionWithResequencedIDs,
  codebook: ExportCodebook,
  exportOptions: ExportOptions,
  reportWarning: (warning: ExportWarning) => void,
): Generator<string, void, void> {
  const { sessionVariables } = network;
  const topLevel = {
    [entityPrimaryKeyProperty]: network.ego[entityPrimaryKeyProperty],
    [caseProperty]: sessionVariables[caseProperty],
    [sessionProperty]: sessionVariables[sessionProperty],
    [protocolName]: sessionVariables[protocolName],
    [sessionStartTimeProperty]: sessionVariables[sessionStartTimeProperty],
    [sessionFinishTimeProperty]: sessionVariables[sessionFinishTimeProperty],
    [sessionExportTimeProperty]: sessionVariables[sessionExportTimeProperty],
    [appVersionProperty]: sessionVariables[appVersionProperty],
    [commitHashProperty]: sessionVariables[commitHashProperty],
    [finishOutcomeProperty]: sessionVariables[finishOutcomeProperty],
  };
  const protocolVersion = sessionVariables[protocolVersionProperty];
  const columns = planEgoColumns(
    columnCodebook(codebook).ego.variables,
    network.ego,
    {
      exportOptions,
      protocolName: sessionVariables[protocolName],
      hasProtocolVersion: protocolVersion !== undefined,
      reportWarning,
    },
  );

  yield (
    [
      ...Object.keys(topLevel).map(printableAttribute),
      ...columns.map(({ header }) => header),
      ...(protocolVersion === undefined ? [] : [ncProtocolVersionProperty]),
    ]
      .map(csvHeaderCell)
      .join(',') + csvEOL
  );

  yield (
    [
      ...Object.values(topLevel),
      ...columns.map(({ cell }) => cell(network.ego)),
      ...(protocolVersion === undefined ? [] : [protocolVersion]),
    ]
      .map((value) => String(sanitizeCellValue(value) ?? ''))
      .join(',') + csvEOL
  );
}

export function egoListBytes(
  network: SessionWithResequencedIDs,
  codebook: ExportCodebook,
  exportOptions: ExportOptions,
  reportWarning: (warning: ExportWarning) => void,
): AsyncIterable<Uint8Array> {
  return toAsyncBytes(
    egoListRows(network, codebook, exportOptions, reportWarning),
  );
}
