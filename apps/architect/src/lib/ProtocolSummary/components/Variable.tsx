import { useContext } from 'react';

import {
  VariablePill,
  variablePillKindOf,
} from '@codaco/protocol-builder/fields/VariablePill';

import DualLink from './DualLink';
import {
  getVariableMeta,
  getVariableName,
  nodeDynamicAttribute,
} from './helpers';
import SummaryContext from './SummaryContext';

type VariableProps = {
  id: string;
};

/**
 * An attribute or a dynamic attribute, by its id, as a link to where the
 * summary describes it.
 */
const Variable = ({ id }: VariableProps) => {
  const { index, protocol } = useContext(SummaryContext);

  if (!id) return null;

  const dynamic = nodeDynamicAttribute(protocol.codebook, id);
  if (dynamic !== undefined) {
    return (
      <DualLink to={`#dynamic-attribute-${id}`}>
        <VariablePill
          className="max-w-[7cm]"
          name={dynamic.name}
          kind={dynamic.type}
          dynamic
          describeKind
        />
      </DualLink>
    );
  }

  const meta = getVariableMeta(index, id);
  const name = getVariableName(index, id);

  return (
    <DualLink to={`#variable-${id}`}>
      <VariablePill
        className="max-w-[7cm]"
        name={name}
        kind={variablePillKindOf(meta.type)}
        describeKind
      />
    </DualLink>
  );
};

export default Variable;
