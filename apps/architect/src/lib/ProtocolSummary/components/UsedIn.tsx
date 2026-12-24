import React, { useContext } from 'react';

import type { UsageMeta } from '~/components/Codebook/helpers';

import DualLink from './DualLink';
import SummaryContext from './SummaryContext';

/**
 * What uses an attribute or a dynamic attribute, one to a line: each stage
 * links to its page of the summary, and each other place is named.
 */
const UsedIn = ({ usage }: Readonly<{ usage: readonly UsageMeta[] }>) => {
  const { protocol } = useContext(SummaryContext);
  return usage.map(({ id, label }, index) => {
    const stage =
      id === undefined
        ? undefined
        : protocol.stages.find((each) => each.id === id);
    return (
      <React.Fragment key={id ?? `codebook-${index}`}>
        {stage ? (
          <DualLink to={`#stage-${stage.id}`}>
            {/* A stage name may be one long word; it breaks rather than
                widening the table. */}
            <bdi className="wrap-anywhere">{stage.label}</bdi>
          </DualLink>
        ) : (
          <bdi className="wrap-anywhere">{label}</bdi>
        )}
        <br />
      </React.Fragment>
    );
  });
};

export default UsedIn;
