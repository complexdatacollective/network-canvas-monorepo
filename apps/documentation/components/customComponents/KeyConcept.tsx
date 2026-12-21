import type { ReactNode } from 'react';

import { Alert, AlertTitle } from '@codaco/fresco-ui/Alert';

type KeyConceptProps = {
  title: string;
  children: ReactNode;
};

const KeyConcept = ({ children, title }: KeyConceptProps) => {
  return (
    <Alert variant="accent">
      <AlertTitle>{title}</AlertTitle>
      {children}
    </Alert>
  );
};

export default KeyConcept;
