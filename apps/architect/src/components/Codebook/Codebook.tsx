import { Plus, Search } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { useSelector } from 'react-redux';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import Field from '@codaco/fresco-ui/form/Field/Field';
import CheckboxField from '@codaco/fresco-ui/form/fields/Checkbox';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import Form from '@codaco/fresco-ui/form/Form';
import { useFormValue } from '@codaco/fresco-ui/form/hooks/useFormValue';
import { Label } from '@codaco/fresco-ui/Label';
import Surface from '@codaco/fresco-ui/layout/Surface';
import Section from '@codaco/fresco-ui/Section';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { useProtocolReadOnly } from '~/hooks/useProtocolReadOnly';
import { getCodebook } from '~/selectors/protocol';

import type { CodebookLink } from './codebookLinks';
import EgoType from './EgoType';
import EntityType from './EntityType';
import ExternalEntity from './ExternalEntity';
import Layouts from './Layouts';
import { useCodebookData } from './useCodebookData';
import { useCodebookEditors } from './useCodebookEditors';
const messages = defineMessages({
  searchTheCodebookByName: {
    id: 'architect.codebook.codebook.searchTheCodebookByName',
    defaultMessage: 'Search the codebook by name',
    description:
      'Label of the search field at the top of the Codebook page of Architect, read by the researcher. The field filters the node types, edge types, variables and layouts listed below it by name.',
  },
  searchTypesAndAttributesByName: {
    id: 'architect.codebook.codebook.searchTypesAndAttributesByName',
    defaultMessage: 'Search types, attributes and layouts by name...',
    description:
      'Placeholder inside the search field at the top of the Codebook page of Architect, read by the researcher. Types means node types and edge types; attributes means the codebook variables recorded about them; layouts means the named sets of node positions in the codebook.',
  },
  showUnusedOnly: {
    id: 'architect.codebook.codebook.showUnusedOnly',
    defaultMessage: 'Show unused only',
    description:
      'Label of the checkbox at the top of the Codebook page of Architect, read by the researcher. When it is ticked, the page lists only the node types, edge types, variables and layouts that are not in use.',
  },
  thereAreCurrentlyNoTypesOr: {
    id: 'architect.codebook.codebook.thereAreCurrentlyNoTypesOr',
    defaultMessage:
      'There are currently no types or attributes defined in this protocol. Use the buttons below to create your first node or edge type, or add ego attributes.',
    description:
      'Message on the Codebook page when the protocol has no node types, edge types, ego attributes or network resources yet. The buttons below it create a node type, an edge type or an ego attribute.',
  },
  ego: {
    id: 'architect.codebook.codebook.ego',
    defaultMessage: 'Ego',
    description:
      'Heading of the Codebook page section for the ego, the study participant being interviewed, whose own attributes (variables) are listed under it.',
  },
  egoAttributes: {
    id: 'architect.codebook.codebook.egoAttributes',
    defaultMessage: 'Ego attributes',
    description:
      'Title of the section on the Codebook page listing the ego attributes, the codebook variables recorded about the participant themselves rather than about people they name.',
  },
  reviewTheAttributesCollectedAboutThe: {
    id: 'architect.codebook.codebook.reviewTheAttributesCollectedAboutThe',
    defaultMessage: 'Review the attributes collected about the participant.',
    description:
      'Hint under the Ego attributes section title, saying that the section lists the attributes (variables) collected about the participant.',
  },
  nodeTypes: {
    id: 'architect.codebook.codebook.nodeTypes',
    defaultMessage: 'Node Types ({value1, number})',
    description:
      'Codebook section heading. value1 is the total number of node types in the protocol. A node type is a kind of person or thing that participants name, such as Person.',
  },
  createNodeType: {
    id: 'architect.codebook.codebook.createNodeType',
    defaultMessage: 'Create node type',
    description:
      'Button beside the Node Types heading on the Codebook page that opens a dialog for creating a new node type. Create is a verb.',
  },
  noNodeTypesYet: {
    id: 'architect.codebook.codebook.noNodeTypesYet',
    defaultMessage: 'No node types yet.',
    description:
      'Message under the Node Types heading on the Codebook page when the protocol has no node types.',
  },
  edgeTypes: {
    id: 'architect.codebook.codebook.edgeTypes',
    defaultMessage: 'Edge Types ({value1, number})',
    description:
      'Codebook section heading. value1 is the total number of edge types in the protocol. An edge type is a kind of relationship between two nodes, such as Friend.',
  },
  createEdgeType: {
    id: 'architect.codebook.codebook.createEdgeType',
    defaultMessage: 'Create edge type',
    description:
      'Button beside the Edge Types heading on the Codebook page that opens a dialog for creating a new edge type. Create is a verb.',
  },
  noEdgeTypesYet: {
    id: 'architect.codebook.codebook.noEdgeTypesYet',
    defaultMessage: 'No edge types yet.',
    description:
      'Message under the Edge Types heading on the Codebook page when the protocol has no edge types.',
  },
  networkAssets: {
    id: 'architect.codebook.codebook.networkAssets',
    defaultMessage: 'Network Assets ({value1, number})',
    description:
      'Codebook section heading. value1 is the total number of network resources in the protocol. A network resource is an uploaded file of nodes or edges that stages can use as a roster.',
  },
});

type CodebookProps = {
  /** A type whose editor the page's URL asked to open. */
  link?: CodebookLink;
  /** Told when the editor opened by `link` closes. */
  onLinkClosed?: () => void;
};

const CodebookSearchObserver = ({
  onChange,
}: {
  onChange: (search: string) => void;
}) => {
  const values = useFormValue(['search'] as const);

  useEffect(() => {
    onChange(typeof values.search === 'string' ? values.search : '');
  }, [onChange, values.search]);

  return null;
};

const Codebook = ({ link, onLinkClosed }: CodebookProps) => {
  const intl = useAppIntl();
  const { editEntity, addVariable, dialogs } = useCodebookEditors(
    link,
    onLinkClosed,
  );
  const readOnly = useProtocolReadOnly();
  const codebook = useSelector(getCodebook);
  const {
    nodes,
    edges,
    processedNetworkAssets,
    hasEgoVariables,
    hasNodes,
    hasEdges,
    hasNetworkAssets,
  } = useCodebookData(codebook);
  const hasAnyContent =
    hasEgoVariables || hasNodes || hasEdges || hasNetworkAssets;
  const [search, setSearch] = useState('');
  const [unusedOnly, setUnusedOnly] = useState(false);
  const unusedOnlyId = useId();

  return (
    <div className="my-10">
      <Surface className="mb-14" spacing="sm" shadow="sm">
        <div className="flex flex-wrap items-end gap-5">
          <Form
            onSubmit={() => ({ success: true })}
            className="min-w-72 flex-1 [&>.group]:mb-0!"
          >
            <CodebookSearchObserver onChange={setSearch} />
            <Field
              name="search"
              label={intl.formatMessage(messages.searchTheCodebookByName)}
              component={InputField}
              initialValue=""
              type="search"
              placeholder={intl.formatMessage(
                messages.searchTypesAndAttributesByName,
              )}
              prefixComponent={<Search aria-hidden className="size-4" />}
            />
          </Form>
          <div className="flex shrink-0 items-center gap-3 pb-2.5">
            <CheckboxField
              id={unusedOnlyId}
              value={unusedOnly}
              onChange={(value) => setUnusedOnly(Boolean(value))}
            />
            <Label htmlFor={unusedOnlyId} className="cursor-pointer">
              {intl.formatMessage(messages.showUnusedOnly)}
            </Label>
          </div>
        </div>
      </Surface>

      {!hasAnyContent && (
        <div className="bg-surface-2 border-outline mb-7 rounded border p-7">
          <Paragraph emphasis="muted" className="text-center">
            {intl.formatMessage(messages.thereAreCurrentlyNoTypesOr)}
          </Paragraph>
        </div>
      )}

      <div className="mb-14">
        <Heading level="h2" margin="none" className="mb-5!">
          {intl.formatMessage(messages.ego)}
        </Heading>
        <Section
          title={intl.formatMessage(messages.egoAttributes)}
          description={intl.formatMessage(
            messages.reviewTheAttributesCollectedAboutThe,
          )}
        >
          <EgoType
            search={search}
            unusedOnly={unusedOnly}
            onAddVariable={addVariable}
            onEditEntity={editEntity}
          />
        </Section>
      </div>

      <div className="mb-14">
        <div className="mb-5 flex items-center gap-5">
          <Heading level="h2" margin="none">
            {intl.formatMessage(messages.nodeTypes, { value1: nodes.length })}
          </Heading>
          <Button
            color="primary"
            size="sm"
            icon={<Plus />}
            disabled={readOnly}
            onClick={() => editEntity('node')}
          >
            {intl.formatMessage(messages.createNodeType)}
          </Button>
        </div>
        {nodes.length === 0 ? (
          <Paragraph emphasis="muted">
            {intl.formatMessage(messages.noNodeTypesYet)}
          </Paragraph>
        ) : (
          <div>
            {nodes.map((node) => (
              <EntityType
                key={node.type}
                entity={node.entity}
                type={node.type}
                inUse={node.inUse}
                usage={[...node.usage]}
                search={search}
                unusedOnly={unusedOnly}
                onEditEntity={editEntity}
                onAddVariable={addVariable}
              />
            ))}
          </div>
        )}
      </div>

      <div className="mb-14">
        <div className="mb-5 flex items-center gap-5">
          <Heading level="h2" margin="none">
            {intl.formatMessage(messages.edgeTypes, { value1: edges.length })}
          </Heading>
          <Button
            color="primary"
            size="sm"
            icon={<Plus />}
            disabled={readOnly}
            onClick={() => editEntity('edge')}
          >
            {intl.formatMessage(messages.createEdgeType)}
          </Button>
        </div>
        {edges.length === 0 ? (
          <Paragraph emphasis="muted">
            {intl.formatMessage(messages.noEdgeTypesYet)}
          </Paragraph>
        ) : (
          <div>
            {edges.map((edge) => (
              <EntityType
                key={edge.type}
                entity={edge.entity}
                type={edge.type}
                inUse={edge.inUse}
                usage={[...edge.usage]}
                search={search}
                unusedOnly={unusedOnly}
                onEditEntity={editEntity}
                onAddVariable={addVariable}
              />
            ))}
          </div>
        )}
      </div>

      <Layouts search={search} unusedOnly={unusedOnly} />

      {processedNetworkAssets.length > 0 && (
        <div className="mb-14">
          <Heading level="h2" margin="none" className="mb-5">
            {intl.formatMessage(messages.networkAssets, {
              value1: processedNetworkAssets.length,
            })}
          </Heading>
          {processedNetworkAssets.map((networkAsset) => (
            <ExternalEntity
              key={networkAsset.id}
              id={networkAsset.id}
              name={networkAsset.name}
            />
          ))}
        </div>
      )}
      {dialogs}
    </div>
  );
};
export default Codebook;
