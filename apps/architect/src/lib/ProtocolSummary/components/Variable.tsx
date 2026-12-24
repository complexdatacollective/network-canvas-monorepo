import { useContext } from 'react';

import {
  VariablePill,
  variablePillKindOf,
} from '@codaco/protocol-builder/fields/VariablePill';

import DualLink from './DualLink';
import { getVariableMeta, getVariableName } from './helpers';
import SummaryContext from './SummaryContext';

type VariableProps = {
  id: string;
};

const Variable = ({ id }: VariableProps) => {
  const { index } = useContext(SummaryContext);

  if (!id) return null;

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
