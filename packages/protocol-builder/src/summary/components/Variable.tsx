import { useContext } from 'react';

import {
  VariablePill,
  variablePillKindOf,
} from '../../fields/VariablePill.tsx';
import DualLink from './DualLink.tsx';
import { getVariableMeta, getVariableName } from './helpers.tsx';
import SummaryContext from './SummaryContext.tsx';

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
