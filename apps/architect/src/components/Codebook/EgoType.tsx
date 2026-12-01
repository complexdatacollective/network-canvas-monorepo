import { compose } from 'react-recompose';
import { connect } from 'react-redux';

import { type IntlShape, defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import DynamicAttributeList from '@codaco/protocol-builder/codebook/components/DynamicAttributeList';
import type { RootState } from '~/ducks/store';
import { useProtocolReadOnly } from '~/hooks/useProtocolReadOnly';

import { getEntityProperties } from './helpers';
import Variables from './Variables';
const messages = defineMessages({
  editDynamicAttributes: {
    id: 'architect.codebook.egoType.editDynamicAttributes',
    defaultMessage: 'Edit dynamic attributes',
    description:
      'Button in the Ego attributes section of the Codebook page that opens a window for creating, editing and deleting the participant’s dynamic attributes: values, such as a nickname, that the codebook defines for the participant and that text in any stage can show.',
  },
  addAttribute: {
    id: 'architect.codebook.egoType.addAttribute',
    defaultMessage: 'Add attribute',
    description:
      'Button in the Ego attributes section of the Codebook page that opens a window for adding a new variable (attribute) recorded about the participant.',
  },
  noEgoAttributesYet: {
    id: 'architect.codebook.egoType.noEgoAttributesYet',
    defaultMessage: 'No ego attributes yet.',
    description:
      'Message in the Ego attributes section of the Codebook page when no ego attributes (variables about the participant) have been defined.',
  },
  noEgoAttributesMatchTheCurrent: {
    id: 'architect.codebook.egoType.noEgoAttributesMatchTheCurrent',
    defaultMessage: 'No ego attributes match the current filter.',
    description:
      'Message in the Ego attributes section of the Codebook page when ego attributes exist but none match the current search text or the Show unused only checkbox.',
  },
});

type UsageItem = {
  label: string;
  id?: string;
};
type Variable = {
  id: string;
  name: string;
  component: string;
  inUse: boolean;
  usage: UsageItem[];
  usageString?: string;
};
type EgoTypeProps = {
  name?: string;
  variables?: Record<string, Variable>;
  /** The participant's codebook entry, whose dynamic attributes are listed. */
  definition?: unknown;
  search?: string;
  unusedOnly?: boolean;
  onAddVariable?: (entity: 'ego') => void;
  onEditEntity?: (entity: 'ego') => void;
};
const EgoType = ({
  name = 'Ego',
  variables = {},
  definition,
  search = '',
  unusedOnly = false,
  onAddVariable,
  onEditEntity,
}: EgoTypeProps) => {
  const intl = useAppIntl();
  const readOnly = useProtocolReadOnly();
  const variableArray = Object.values(variables);
  const term = search.trim().toLowerCase();
  const filteredVariables = variableArray.filter((variable) => {
    if (unusedOnly && variable.inUse) {
      return false;
    }
    if (term && !variable.name.toLowerCase().includes(term)) {
      return false;
    }
    return true;
  });
  return (
    <div className="py-5">
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          size="sm"
          disabled={readOnly}
          onClick={() => onEditEntity?.('ego')}
        >
          {intl.formatMessage(messages.editDynamicAttributes)}
        </Button>
        <Button
          color="primary"
          size="sm"
          disabled={readOnly}
          onClick={() => onAddVariable?.('ego')}
        >
          {intl.formatMessage(messages.addAttribute)}
        </Button>
      </div>
      {filteredVariables.length > 0 ? (
        <Variables variables={filteredVariables} entity="ego" />
      ) : (
        <Paragraph emphasis="muted" className="mt-5">
          {variableArray.length === 0
            ? intl.formatMessage(messages.noEgoAttributesYet)
            : intl.formatMessage(messages.noEgoAttributesMatchTheCurrent)}
        </Paragraph>
      )}
      <div className="mt-5">
        <DynamicAttributeList
          entity="ego"
          name={name}
          definition={definition}
        />
      </div>
    </div>
  );
};
const mapStateToProps = (state: RootState, { intl }: { intl: IntlShape }) => {
  const entityProperties = getEntityProperties(state, { entity: 'ego' }, intl);
  return entityProperties;
};
// Props passed in by the parent; `variables` is injected by `connect`.
type EgoOwnProps = {
  search?: string;
  unusedOnly?: boolean;
  onAddVariable?: (entity: 'ego') => void;
  onEditEntity?: (entity: 'ego') => void;
};
const ConnectedEgoType = compose<
  EgoTypeProps,
  EgoOwnProps & { intl: IntlShape }
>(connect(mapStateToProps))(EgoType);

export default function LocalizedEgoType(props: EgoOwnProps) {
  const intl = useAppIntl();
  return <ConnectedEgoType {...props} intl={intl} />;
}
