import { map } from 'es-toolkit/compat';
import { useContext } from 'react';

import Stage from './Stage/Stage.tsx';
import SummaryContext from './SummaryContext.tsx';

const Stages = () => {
  const { protocol } = useContext(SummaryContext);

  return (
    <div>
      {protocol.stages &&
        map(protocol.stages, ({ type, label, id, ...configuration }, i) => (
          <Stage
            key={id}
            type={type}
            label={label}
            id={id}
            stageNumber={i + 1}
            configuration={configuration}
          />
        ))}
    </div>
  );
};

export default Stages;
