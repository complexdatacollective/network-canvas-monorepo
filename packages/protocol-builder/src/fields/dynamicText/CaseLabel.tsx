import { useInterfaceLanguage } from '@codaco/fresco-ui/interfaceLanguage';
import {
  type PresentationalText,
  presentationalTextValue,
} from '@codaco/fresco-ui/PresentationalText';

/**
 * What a case of logic is called, drawn among words in another language
 * (the protocol's text, or the settings of its logic): the interface's words
 * in the interface's language, and an answer (an option's label) in the
 * language that the protocol words it in.
 */
export function CaseLabel({
  label,
  className,
}: Readonly<{ label: PresentationalText; className?: string }>) {
  const language = useInterfaceLanguage(label);
  return (
    <span {...language} className={className}>
      {presentationalTextValue(label)}
    </span>
  );
}
