import { groupBy, isEmpty, map, toPairs } from 'es-toolkit/compat';
import React, { useContext } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { cx } from '@codaco/fresco-ui/utils/cva';

import { formatAssetType } from '../../display/assetMetadataMessages.ts';
import { untypedOwnerName } from '../../display/codebookUsage.ts';
import { useStageNumbers } from '../../host/EditorHostProvider.tsx';
import { hasInterviewDynamicAttributes } from '../helpers.ts';
import DualLink from './DualLink.tsx';
import EntityBadge from './EntityBadge.tsx';
import { heldInterfaceText, INTERFACE_TEXT_ANCHOR } from './InterfaceText.tsx';
import SummaryContext from './SummaryContext.tsx';
const messages = defineMessages({
  numberedStage: {
    id: 'protocolBuilder.presentation.numberedStage',
    defaultMessage: '{position, number}. {label}',
    description:
      'Complete presentation message. Preserve authored values; the translator controls spacing and punctuation.',
  },
  contents: {
    id: 'protocolBuilder.protocolSummary.contents.contents',
    defaultMessage: 'Contents',
    description:
      'Heading of the table of contents at the start of the printable protocol summary.',
  },
  stages: {
    id: 'protocolBuilder.protocolSummary.contents.stages',
    defaultMessage: 'Stages',
    description:
      "Group heading in the table of contents of the printable protocol summary, above the list of the protocol's timeline stages.",
  },
  codebook: {
    id: 'protocolBuilder.protocolSummary.contents.codebook',
    defaultMessage: 'Codebook',
    description:
      'Group heading in the table of contents of the printable protocol summary, above the links to the ego, node types and edge types of the codebook.',
  },
  nodeTypes: {
    id: 'protocolBuilder.protocolSummary.contents.nodeTypes',
    defaultMessage: 'Node types',
    description:
      "Sub-heading in the table of contents of the printable protocol summary, above the list of the codebook's node types.",
  },
  edgeTypes: {
    id: 'protocolBuilder.protocolSummary.contents.edgeTypes',
    defaultMessage: 'Edge types',
    description:
      "Sub-heading in the table of contents of the printable protocol summary, above the list of the codebook's edge types. Shown only when the protocol has edge types.",
  },
  layouts: {
    id: 'protocolBuilder.protocolSummary.contents.layouts',
    defaultMessage: 'Layouts',
    description:
      'Sub-heading in the table of contents of the printable protocol summary, above the list of the layouts of the codebook. A layout is a named set of node positions. Shown only when the protocol has layouts. Read by the researcher and by anyone they share the printed summary with.',
  },
  interfaceText: {
    id: 'protocolBuilder.protocolSummary.contents.interfaceText',
    defaultMessage: 'Interview wording',
    description:
      'Entry in the printable protocol summary’s contents that links to the section listing the words the interview itself shows, such as its buttons and messages, rather than text written for a stage or codebook entry.',
  },
  assets: {
    id: 'protocolBuilder.protocolSummary.contents.assets',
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
const headingClass = 'uppercase font-semibold text-xs tracking-widest';

/** One list inside another, under its name. */
const Group = ({
  label,
  children,
}: Readonly<{ label: React.ReactNode; children: React.ReactNode }>) => (
  <li className="contents!">
    <div className={cx('my-2.5', headingClass)}>{label}</div>
    {children}
  </li>
);

const Contents = () => {
  const intl = useAppIntl();
  const stageNumbers = useStageNumbers();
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
          <Group label={intl.formatMessage(messages.stages)}>
            <ol>
              {protocol.stages &&
                map(protocol.stages, ({ label, id }, index) => {
                  // A stage name may be one long word; it breaks rather
                  // than widening the page.
                  const name = <bdi className="wrap-anywhere">{label}</bdi>;
                  return (
                    <li key={id}>
                      <DualLink to={`#stage-${id}`}>
                        {stageNumbers
                          ? intl.formatMessage(messages.numberedStage, {
                              position: index + 1,
                              label: name,
                            })
                          : name}
                      </DualLink>
                    </li>
                  );
                })}
            </ol>
          </Group>
          <Group label={intl.formatMessage(messages.codebook)}>
            <ul>
              {protocol.codebook?.ego && (
                <li>
                  <DualLink to="#ego">{untypedOwnerName('ego', intl)}</DualLink>
                </li>
              )}
              <Group label={intl.formatMessage(messages.nodeTypes)}>
                <ul>
                  {nodes.map(([id]) => (
                    <li key={id}>
                      <EntityBadge type={id} entity="node" link tiny />
                    </li>
                  ))}
                </ul>
              </Group>
              {!isEmpty(edges) && (
                <Group label={intl.formatMessage(messages.edgeTypes)}>
                  <ul>
                    {edges.map(([id]) => (
                      <li key={id}>
                        <EntityBadge type={id} entity="edge" link tiny />
                      </li>
                    ))}
                  </ul>
                </Group>
              )}
              {hasInterviewDynamicAttributes(protocol.codebook) && (
                <li>
                  <DualLink to="#interview">
                    {untypedOwnerName('interview', intl)}
                  </DualLink>
                </li>
              )}
              {!isEmpty(layouts) && (
                <Group label={intl.formatMessage(messages.layouts)}>
                  <ul>
                    {layouts.map(([id, layout]) => (
                      <li key={id}>
                        <DualLink to={`#layout-${id}`}>
                          <bdi>{layout.name}</bdi>
                        </DualLink>
                      </li>
                    ))}
                  </ul>
                </Group>
              )}
            </ul>
          </Group>
          {!isEmpty(assets) && (
            <Group label={intl.formatMessage(messages.assets)}>
              <ul>
                {assets &&
                  map(assets, (typeAssets, type) => (
                    <Group key={type} label={formatAssetType(type, intl)}>
                      <ul>
                        {typeAssets.map(([id, asset]) => (
                          <li key={id}>
                            <DualLink to={`#asset-${id}`}>
                              <bdi>{(asset as Asset).name}</bdi>
                            </DualLink>
                          </li>
                        ))}
                      </ul>
                    </Group>
                  ))}
              </ul>
            </Group>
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
