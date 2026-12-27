import { map } from 'es-toolkit/compat';
import { useContext } from 'react';

import Stage from './Stage/Stage.tsx';
import SummaryContext from './SummaryContext.tsx';

const Stages = () => {
  const { protocol } = useContext(SummaryContext);

  return (
    <div>
      {protocol.stages &&
        map(protocol.stages, ({ type, label, id, ...configuration }) => (
          <Stage
            key={id}
            type={type}
            label={label}
            id={id}
            configuration={configuration}
          />
        ))}
    </div>
  );
};

export default Stages;
