import { groupBy, isEmpty, map, toPairs } from 'es-toolkit/compat';
import React, { useContext } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { formatAssetType } from '~/components/Assets/assetMetadataMessages';

import { hasInterviewDynamicAttributes } from '../helpers';
import DualLink from './DualLink';
import EntityBadge from './EntityBadge';
import { heldInterfaceText, INTERFACE_TEXT_ANCHOR } from './InterfaceText';
import SummaryContext from './SummaryContext';
const messages = defineMessages({
  numberedStage: {
    id: 'architect.presentation.numberedStage',
    defaultMessage: '{position, number}. {label}',
    description:
      'Complete presentation message. Preserve authored values; the translator controls spacing and punctuation.',
  },
  contents: {
    id: 'architect.protocolSummary.contents.contents',
    defaultMessage: 'Contents',
    description:
      'Heading of the table of contents at the start of the printable protocol summary.',
  },
  stages: {
    id: 'architect.protocolSummary.contents.stages',
    defaultMessage: 'Stages',
    description:
      "Group heading in the table of contents of the printable protocol summary, above the list of the protocol's timeline stages.",
  },
  codebook: {
    id: 'architect.protocolSummary.contents.codebook',
    defaultMessage: 'Codebook',
    description:
      'Group heading in the table of contents of the printable protocol summary, above the links to the ego, node types and edge types of the codebook.',
  },
  ego: {
    id: 'architect.protocolSummary.contents.ego',
    defaultMessage: 'Ego',
    description:
      'Entry in the table of contents of the printable protocol summary that links to the ego, the codebook entry for the interviewee, with its variables.',
  },
  nodeTypes: {
    id: 'architect.protocolSummary.contents.nodeTypes',
    defaultMessage: 'Node types',
    description:
      "Sub-heading in the table of contents of the printable protocol summary, above the list of the codebook's node types.",
  },
  edgeTypes: {
    id: 'architect.protocolSummary.contents.edgeTypes',
    defaultMessage: 'Edge types',
    description:
      "Sub-heading in the table of contents of the printable protocol summary, above the list of the codebook's edge types. Shown only when the protocol has edge types.",
  },
  interview: {
    id: 'architect.protocolSummary.contents.interview',
    defaultMessage: 'Interview',
    description:
      'Entry in the table of contents of the printable protocol summary that links to the section of the interview in the codebook, which lists its dynamic attributes. Shown only when the interview has dynamic attributes.',
  },
  layouts: {
    id: 'architect.protocolSummary.contents.layouts',
    defaultMessage: 'Layouts',
    description:
      'Sub-heading in the table of contents of the printable protocol summary in Architect, above the list of the layouts of the codebook. A layout is a named set of node positions. Shown only when the protocol has layouts. Read by the researcher and by anyone they share the printed summary with.',
  },
  interfaceText: {
    id: 'architect.protocolSummary.contents.interfaceText',
    defaultMessage: 'Interview wording',
    description:
      'Entry in the printable protocol summary’s contents that links to the section listing the words the interview itself shows, such as its buttons and messages, rather than text written for a stage or codebook entry.',
  },
  assets: {
    id: 'architect.protocolSummary.contents.assets',
    defaultMessage: 'Assets',
    description:
      'Group heading in the table of contents of the printable protocol summary, above the list of uploaded resources grouped by kind. Shown only when the protocol has resources.',
  },
});

type Asset = {
  name?: string;
  type?: string;
  [key: string]: unknown;
};
const headingClass = 'uppercase font-semibold text-xs tracking-widest my-5';
const Contents = () => {
  const intl = useAppIntl();
  const { protocol } = useContext(SummaryContext);
  const nodes = toPairs(protocol.codebook?.node ?? {});
  const edges = toPairs(protocol.codebook?.edge ?? {});
  const layouts = toPairs(protocol.codebook?.layouts ?? {});
  const assets = groupBy(
    toPairs(protocol.assetManifest ?? {}),
    ([, asset]) => (asset as Asset).type,
  );
  const showsInterfaceText =
    heldInterfaceText(protocol.interfaceText).length > 0;
  return (
    <div>
      <Heading level="h1">{intl.formatMessage(messages.contents)}</Heading>
      <div className="[&_a]:text-neon-coral [&_li]:my-2.5 [&_ol_ol]:ps-10 [&_ol_ul]:ps-10 [&_ul_li]:flex [&_ul_li]:items-center [&_ul_li]:ps-0">
        <ol className="ps-0">
          <li className={`list-none ${headingClass}`}>
            {intl.formatMessage(messages.stages)}
          </li>
          <ol>
            {protocol.stages &&
              map(protocol.stages, ({ label, id }, index) => (
                <li key={id}>
                  <DualLink to={`#stage-${id}`}>
                    {intl.formatMessage(messages.numberedStage, {
                      position: index + 1,
                      // A stage name may be one long word; it breaks rather
                      // than widening the page.
                      label: <bdi className="wrap-anywhere">{label}</bdi>,
                    })}
                  </DualLink>
                </li>
              ))}
          </ol>
          <li className={`list-none ${headingClass}`}>
            {intl.formatMessage(messages.codebook)}
          </li>
          <ul>
            {protocol.codebook?.ego && (
              <li>
                <DualLink to="#ego">
                  {intl.formatMessage(messages.ego)}
                </DualLink>
              </li>
            )}
            <li className={headingClass}>
              {intl.formatMessage(messages.nodeTypes)}
            </li>
            <ul>
              {nodes.map(([id]) => (
                <li key={id}>
                  <EntityBadge type={id} entity="node" link tiny />
                </li>
              ))}
            </ul>
            {!isEmpty(edges) && (
              <>
                <li className={headingClass}>
                  {intl.formatMessage(messages.edgeTypes)}
                </li>
                <ul>
                  {edges.map(([id]) => (
                    <li key={id}>
                      <EntityBadge type={id} entity="edge" link tiny />
                    </li>
                  ))}
                </ul>
              </>
            )}
            {hasInterviewDynamicAttributes(protocol.codebook) && (
              <li>
                <DualLink to="#interview">
                  {intl.formatMessage(messages.interview)}
                </DualLink>
              </li>
            )}
            {!isEmpty(layouts) && (
              <>
                <li className={headingClass}>
                  {intl.formatMessage(messages.layouts)}
                </li>
                <ul>
                  {layouts.map(([id, layout]) => (
                    <li key={id}>
                      <DualLink to={`#layout-${id}`}>
                        <bdi>{layout.name}</bdi>
                      </DualLink>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </ul>
          {!isEmpty(assets) && (
            <>
              <li className={`list-none ${headingClass}`}>
                {intl.formatMessage(messages.assets)}
              </li>
              <ul>
                {assets &&
                  map(assets, (typeAssets, type) => (
                    <React.Fragment key={type}>
                      <li className={headingClass}>
                        {formatAssetType(type, intl)}
                      </li>
                      <ul>
                        {typeAssets.map(([id, asset]) => (
                          <li key={id}>
                            <DualLink to={`#asset-${id}`}>
                              <bdi>{(asset as Asset).name}</bdi>
                            </DualLink>
                          </li>
                        ))}
                      </ul>
                    </React.Fragment>
                  ))}
              </ul>
            </>
          )}
          {showsInterfaceText && (
            <li className={`list-none ${headingClass}`}>
              <DualLink to={`#${INTERFACE_TEXT_ANCHOR}`}>
                {intl.formatMessage(messages.interfaceText)}
              </DualLink>
            </li>
          )}
        </ol>
      </div>
    </div>
  );
};
export default Contents;
