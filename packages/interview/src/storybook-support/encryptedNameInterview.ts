import { SyntheticInterview } from '@codaco/protocol-utilities';

// A Welcome screen, then a name generator whose name field is encrypted, so
// the participant must enter their passphrase before they can add anyone.
export function buildEncryptedNameInterview(): SyntheticInterview {
  const si = new SyntheticInterview();

  si.addInformationStage({
    title: 'Welcome',
    text: 'Welcome to the interview.',
  });

  const person = si.addNodeType({ name: 'Person' });
  const nameVar = person.addVariable({
    type: 'text',
    name: 'fullName',
    component: 'Text',
    encrypted: true,
  });
  const stage = si.addStage('NameGenerator', {
    label: 'People you know',
    subject: { entity: 'node', types: [person.id] },
  });
  stage.addFormField({
    variable: nameVar.id,
    component: 'Text',
    prompt: 'What is their name?',
  });
  stage.addPrompt({ text: 'Who do you know?' });

  si.addInformationStage({
    title: 'Complete',
    text: 'Thank you for taking part.',
  });

  return si;
}
