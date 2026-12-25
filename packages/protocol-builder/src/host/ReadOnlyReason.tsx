import { Redacted } from 'effect';
import {
  createContext,
  type ReactNode,
  useContext,
  useId,
  useMemo,
} from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';

import { useEditorAccess } from './EditorHostProvider.tsx';

const messages = defineMessages({
  pending: {
    id: 'protocolBuilder.readOnly.pending',
    defaultMessage: 'You cannot make changes until editing has started.',
    description:
      'Says why the controls that change a protocol are not available on a page such as Codebook or Resources, while the application still finds out whether the researcher may edit the protocol.',
  },
  person: {
    id: 'protocolBuilder.readOnly.person',
    defaultMessage:
      '{holder} is editing this protocol, so you can read it but not change it.',
    description:
      'Says why the controls that change a protocol are not available on a page such as Codebook or Resources. holder is the display name of another person.',
  },
  ownOtherTab: {
    id: 'protocolBuilder.readOnly.ownOtherTab',
    defaultMessage:
      'You are editing this protocol in another tab, so you can read it here but not change it.',
    description:
      'Says why the controls that change a protocol are not available on a page such as Codebook or Resources, when the same researcher is editing in another tab of the browser.',
  },
  leaseLost: {
    id: 'protocolBuilder.readOnly.leaseLost',
    defaultMessage:
      'You are no longer editing this protocol, so you can read it but not change it.',
    description:
      'Says why the controls that change a protocol are not available on a page such as Codebook or Resources, after another person or another tab was allowed to edit the protocol.',
  },
  publishedVersion: {
    id: 'protocolBuilder.readOnly.publishedVersion',
    defaultMessage:
      'This is published version {versionNumber, number} of the protocol, so you can read it but not change it.',
    description:
      'Says why the controls that change a protocol are not available on a page such as Codebook or Resources, when the page shows a version that was already published for interviews. versionNumber is the number of that version.',
  },
  olderSchema: {
    id: 'protocolBuilder.readOnly.olderSchema',
    defaultMessage:
      'This protocol uses version {schemaVersion, number} of the protocol format, which is too old to edit here.',
    description:
      'Says why the controls that change a protocol are not available on a page such as Codebook or Resources. schemaVersion is the number of the version of the Network Canvas protocol format that the protocol was made for.',
  },
  notEditing: {
    id: 'protocolBuilder.readOnly.notEditing',
    defaultMessage: 'You are not editing this protocol at the moment.',
    description:
      'Says why the controls that change a protocol are not available on a page such as Codebook or Resources, when nobody is editing the protocol and the researcher can start to edit it.',
  },
  unavailable: {
    id: 'protocolBuilder.readOnly.unavailable',
    defaultMessage: 'This protocol cannot be edited at the moment.',
    description:
      'Says why the controls that change a protocol are not available on a page such as Codebook or Resources, when the application cannot let the researcher edit for now and no person is the cause.',
  },
});

/** Why the protocol cannot be changed, as a sentence, while it cannot be. */
export function useReadOnlySentence(): string | undefined {
  const intl = useAppIntl();
  const access = useEditorAccess();
  if (access.state === 'editing') return undefined;
  if (access.state === 'pending') return intl.formatMessage(messages.pending);
  const { reason } = access;
  switch (reason.kind) {
    case 'person':
      return intl.formatMessage(messages.person, {
        holder: Redacted.value(reason.displayName),
      });
    case 'ownOtherTab':
      return intl.formatMessage(messages.ownOtherTab);
    case 'leaseLost':
      return reason.displayName === undefined
        ? intl.formatMessage(messages.leaseLost)
        : intl.formatMessage(messages.person, {
            holder: Redacted.value(reason.displayName),
          });
    case 'publishedVersion':
      return intl.formatMessage(messages.publishedVersion, {
        versionNumber: reason.versionNumber,
      });
    case 'olderSchema':
      return intl.formatMessage(messages.olderSchema, {
        schemaVersion: reason.schemaVersion,
      });
    case 'unavailable':
      if (access.startEditing) return intl.formatMessage(messages.notEditing);
      break;
  }
  return intl.formatMessage(messages.unavailable);
}

type Reason = Readonly<{ id: string; text: string }>;

const ReasonContext = createContext<Reason | undefined>(undefined);

/**
 * Says why the protocol cannot be changed to whoever reaches a control of
 * `children` that is not available for that reason. The page itself shows the
 * reason elsewhere, so the sentence is not seen here.
 */
export function ReadOnlyReason({
  children,
}: Readonly<{ children: ReactNode }>): ReactNode {
  const id = useId();
  const text = useReadOnlySentence();
  const reason = useMemo(
    () => (text === undefined ? undefined : { id, text }),
    [id, text],
  );
  return (
    <ReasonContext value={reason}>
      {children}
      {reason !== undefined && (
        <span id={reason.id} hidden>
          {reason.text}
        </span>
      )}
    </ReasonContext>
  );
}

/**
 * Why a control that changes the protocol is not available, and the id of the
 * element that says so. Undefined while the protocol can be changed. Such a
 * control stays focusable (`aria-disabled` rather than `disabled`), so that the
 * reason can be its tooltip and its `aria-describedby`.
 */
export const useReadOnlyReason = (): Reason | undefined =>
  useContext(ReasonContext);

/**
 * The `aria-describedby` of a control that is disabled while the protocol can
 * only be read, and undefined while it can be changed.
 */
export const useReadOnlyReasonId = (): string | undefined =>
  useReadOnlyReason()?.id;
