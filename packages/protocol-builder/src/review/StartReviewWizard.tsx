import { Plus, X } from 'lucide-react';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { AppErrorMessage, useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription } from '@codaco/fresco-ui/Alert';
import { Button, IconButton } from '@codaco/fresco-ui/Button';
import type { WizardStep } from '@codaco/fresco-ui/dialogs/DialogProvider';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { useWizard } from '@codaco/fresco-ui/dialogs/useWizard';
import Field from '@codaco/fresco-ui/form/Field/Field';
import CheckboxField from '@codaco/fresco-ui/form/fields/Checkbox';
import RichSelectGroupField from '@codaco/fresco-ui/form/fields/RichSelectGroup';
import TextAreaField from '@codaco/fresco-ui/form/fields/TextArea';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@codaco/fresco-ui/Table';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import type { FinalFocusTarget } from '@codaco/fresco-ui/utils/finalFocus';
import { REVIEW_PROVIDERS } from '@codaco/protocol-builder-core/review/contract';
import {
  OWN_MODEL,
  type OwnModelSettings,
  type ReviewWriter,
} from '@codaco/protocol-builder-core/review/ownModel';
import {
  completeStudyContext,
  parseProtocolReviewSettings,
  type StudyDetailsDraft,
} from '@codaco/protocol-builder-core/review/settings';
import {
  STUDY_ADMINISTRATION_MODES,
  STUDY_CONTEXT_LIMITS,
  type StudyAdministrationMode,
} from '@codaco/shared-consts';

import type { EditOutcome, ProtocolEditorHost } from '../host/editorHost.ts';
import { useEditorHost } from '../host/EditorHostProvider.tsx';
import { useWithdrawableEdit } from '../host/useWithdrawableEdit.ts';
import { describeEditFailure } from '../languages/describeEditFailure.ts';
import OwnModelFields, { readOwnModelFields } from './OwnModelFields.tsx';
import { serviceProviderFor } from './reviewRun.ts';
import type { ReviewSession } from './reviewSession.ts';
import { formatWhen } from './reviewText.tsx';
import { useReviewAvailability } from './useReviewAvailability.ts';
import { useReviewSessionState } from './useReviewSessionState.ts';
import { textOf, useFocusFirstErrorOnRefusal } from './wizardFields.ts';

const messages = defineMessages({
  wizardTitle: {
    id: 'protocolBuilder.review.wizard.title',
    defaultMessage: 'Review protocol',
    description:
      'Name of the five-step dialog a researcher goes through each time they ask for an automated protocol review.',
  },
  beforeTitle: {
    id: 'protocolBuilder.review.wizard.before.title',
    defaultMessage: 'Before you use this feature',
    description:
      'Heading of the first step of the dialog that starts an automated protocol review. It says what the feature does, what it sends, and asks whether the review may be shared.',
  },
  beforeDescription: {
    id: 'protocolBuilder.review.wizard.before.description',
    defaultMessage:
      'This experimental feature uses LLMs (also known as ‘AI’) to generate review feedback to help you improve your protocol. To use this feature, your protocol must be sent to a model: one from the providers we support (Anthropic and OpenAI), or one of your own that you set up in the last step of this dialog. Ensure that you are permitted to do this by your IRB or ethics review body.',
    description:
      'Text of the first step of the dialog that starts an automated protocol review. An LLM is a large language model. "Anthropic" and "OpenAI" are company names and are not translated. "One of your own" is a model the researcher runs themselves or that their institution provides. An IRB is an institutional review board, the body that approves research involving people.',
  },
  beforeDescriptionOwnModel: {
    id: 'protocolBuilder.review.wizard.before.descriptionOwnModel',
    defaultMessage:
      'This experimental feature uses LLMs (also known as ‘AI’) to generate review feedback to help you improve your protocol. To use this feature, your protocol must be sent to a model of your own, which you set up in the last step of this dialog. Ensure that you are permitted to do this by your IRB or ethics review body.',
    description:
      'Text of the first step of the dialog that starts an automated protocol review, in an application that offers no models itself. An LLM is a large language model. "A model of your own" is a model that the researcher runs themselves or that their institution provides. An IRB is an institutional review board, the body that approves research involving people.',
  },
  whatIsSent: {
    id: 'protocolBuilder.review.wizard.sending.whatIsSent',
    defaultMessage: 'What is sent',
    description:
      'Column heading of the list of what the automated protocol review sends to the review service.',
  },
  sentStages: {
    id: 'protocolBuilder.review.wizard.sending.sentStages',
    defaultMessage: 'Stage names, prompts, forms and skip logic',
    description: 'Item in the list of what is sent for review.',
  },
  sentCodebook: {
    id: 'protocolBuilder.review.wizard.sending.sentCodebook',
    defaultMessage:
      'The codebook: node types, edge types, attributes and their options',
    description:
      'Item in the list of what is sent for review. "Codebook" is the name of a page in Architect.',
  },
  sentStudyDetails: {
    id: 'protocolBuilder.review.wizard.sending.sentStudyDetails',
    defaultMessage: 'The study details you give in the next three steps',
    description:
      'Item in the list of what is sent for review, shown on the first step of the dialog. The next three steps are where the researcher describes their study.',
  },
  whatIsNeverSent: {
    id: 'protocolBuilder.review.wizard.sending.whatIsNeverSent',
    defaultMessage: 'What is never sent',
    description:
      'Column heading of the list of what the automated protocol review never sends.',
  },
  neverResources: {
    id: 'protocolBuilder.review.wizard.sending.neverResources',
    defaultMessage: 'Images, video, audio and other resources',
    description: 'Item in the list of what is never sent for review.',
  },
  neverApiKeys: {
    id: 'protocolBuilder.review.wizard.sending.neverApiKeys',
    defaultMessage: 'API keys saved in your protocol',
    description:
      'Item in the list of what is never sent for review. An API key is a credential the researcher saved as a resource, for example a Mapbox key for a map stage.',
  },
  neverRosters: {
    id: 'protocolBuilder.review.wizard.sending.neverRosters',
    defaultMessage: 'Roster data files',
    description: 'Item in the list of what is never sent for review.',
  },
  neverInterviewData: {
    id: 'protocolBuilder.review.wizard.sending.neverInterviewData',
    defaultMessage: 'Interview data. {appName} never holds any.',
    description:
      'Item in the list of what is never sent for review. {appName} is the name of the application, such as Architect.',
  },
  neverStoredInterviewData: {
    id: 'protocolBuilder.review.wizard.sending.neverStoredInterviewData',
    defaultMessage: 'Interview data',
    description:
      'Item in the list of what is never sent for review, in an application that also stores the data of interviews.',
  },
  shareLabel: {
    id: 'protocolBuilder.review.wizard.sending.shareLabel',
    defaultMessage: 'Share this review with the Network Canvas team',
    description:
      'Label of the checkbox, ticked unless the researcher unticks it, that lets the Network Canvas team keep a copy of this review. "Network Canvas" is a product name and is not translated.',
  },
  shareHint: {
    id: 'protocolBuilder.review.wizard.sending.shareHint',
    defaultMessage:
      'When this is checked, the Network Canvas team keeps a copy of your study details, your protocol, and the review’s findings and suggested fixes. The copy also records which model wrote the review, when, and the language you use {appName} in. Files in your protocol and the values of saved API keys are not included, only their names, and we add nothing that identifies you or your browser. The copy is deleted automatically {days, plural, one {# day} other {# days}} after the review and cannot be removed sooner. We use it only to improve this feature.',
    description:
      'Explanation under the share checkbox, read by a researcher deciding whether to let the Network Canvas team keep a copy of an automated review of their protocol. "Findings" are the problems the review found and "suggested fixes" the changes it proposes. "Files" are the images, video and data files a protocol uses; "saved API keys" are access keys for services such as maps. {days} is how long a shared review is kept, counted from the review. {appName} is the name of the application, such as Architect. "Network Canvas" is a product name and is not translated.',
  },
  synopsisTitle: {
    id: 'protocolBuilder.review.wizard.synopsis.title',
    defaultMessage: 'Describe your study',
    description:
      'Heading of the second step of the dialog that starts an automated protocol review: the first of three steps about the study.',
  },
  synopsisDescription: {
    id: 'protocolBuilder.review.wizard.synopsis.description',
    defaultMessage:
      'We ask for a synopsis so that the automated reviewer understands what your study is for and how it works. Anything you state here, such as a reference period or a named instrument, is treated as decided and will not be questioned.',
    description:
      'Explanation under the heading of the synopsis step of the dialog that starts an automated protocol review.',
  },
  synopsisLabel: {
    id: 'protocolBuilder.review.wizard.synopsis.label',
    defaultMessage: 'Study synopsis',
    description: 'Label of the text box describing the study.',
  },
  synopsisHint: {
    id: 'protocolBuilder.review.wizard.synopsis.hint',
    defaultMessage:
      'The aims of the study, its setting, design, sampling, reference period and any instruments you plan to use.',
    description: 'Hint under the Study synopsis label.',
  },
  synopsisLimit: {
    id: 'protocolBuilder.review.wizard.synopsis.limit',
    defaultMessage: 'Up to {max, number} characters',
    description:
      'Note under the Study synopsis box saying how long it may be. {max} is a number of characters.',
  },
  synopsisRequired: {
    id: 'protocolBuilder.review.wizard.synopsis.required',
    defaultMessage: 'Describe your study.',
    description:
      'Error under an empty Study synopsis box when the researcher tries to continue.',
  },
  savedInFile: {
    id: 'protocolBuilder.review.wizard.synopsis.savedInFile',
    defaultMessage:
      'Your study details are saved in this protocol file, so anyone you share the protocol with can read them.',
    description:
      'Note on the first of the three steps that ask about the study, saying where what the researcher types is kept.',
  },
  participantsTitle: {
    id: 'protocolBuilder.review.wizard.participants.title',
    defaultMessage: 'Who takes part, and how?',
    description:
      'Heading of the third step of the dialog that starts an automated protocol review.',
  },
  participantsDescription: {
    id: 'protocolBuilder.review.wizard.participants.description',
    defaultMessage:
      'We ask for information about your participants and how your interview will be administered so that the agent can identify issues with how tasks are explained, and the wording of prompts.',
    description:
      'Explanation under the heading of the participants step of the dialog that starts an automated protocol review. "The agent" is the automated reviewer.',
  },
  populationLabel: {
    id: 'protocolBuilder.review.wizard.participants.populationLabel',
    defaultMessage: 'Research population',
    description:
      'Label of the text box in which the researcher describes who takes part in their study.',
  },
  populationHint: {
    id: 'protocolBuilder.review.wizard.participants.populationHint',
    defaultMessage:
      'Who will be interviewed: eligibility criteria, age range, setting and how participants are recruited.',
    description: 'Hint under the Research population label.',
  },
  populationRequired: {
    id: 'protocolBuilder.review.wizard.participants.populationRequired',
    defaultMessage: 'Describe who will be interviewed.',
    description:
      'Error under an empty Research population box when the researcher tries to continue.',
  },
  administrationLabel: {
    id: 'protocolBuilder.review.wizard.participants.administrationLabel',
    defaultMessage: 'How is the interview administered?',
    description:
      'Label of the choice between an interview run by an interviewer and one participants complete alone.',
  },
  administrationRequired: {
    id: 'protocolBuilder.review.wizard.participants.administrationRequired',
    defaultMessage: 'Choose how the interview is administered.',
    description:
      'Error under the administration choice when neither option is chosen and the researcher tries to continue.',
  },
  faceToFace: {
    id: 'protocolBuilder.review.wizard.participants.faceToFace',
    defaultMessage: 'Face to face',
    description:
      'Option: an interviewer is with the participant during the interview.',
  },
  faceToFaceDescription: {
    id: 'protocolBuilder.review.wizard.participants.faceToFaceDescription',
    defaultMessage:
      'An interviewer sits with the participant and can explain each task.',
    description: 'Explanation under the Face to face option.',
  },
  selfAdministered: {
    id: 'protocolBuilder.review.wizard.participants.selfAdministered',
    defaultMessage: 'Self-administered',
    description: 'Option: participants complete the interview on their own.',
  },
  selfAdministeredDescription: {
    id: 'protocolBuilder.review.wizard.participants.selfAdministeredDescription',
    defaultMessage:
      'Participants complete the interview on their own, remotely or on a device handed to them.',
    description: 'Explanation under the Self-administered option.',
  },
  questionsTitle: {
    id: 'protocolBuilder.review.wizard.questions.title',
    defaultMessage: 'What are your research questions?',
    description:
      'Heading of the fourth step of the dialog that starts an automated protocol review. The step is optional.',
  },
  questionsDescription: {
    id: 'protocolBuilder.review.wizard.questions.description',
    defaultMessage:
      'Research questions are optional, but recommended. With them, the automated reviewer can check whether your interview collects what each question needs. Without them, the problems it finds will be less specific. Only include research questions that are related to your Network Canvas interview.',
    description:
      'Explanation under the heading of the research questions step of the dialog that starts an automated protocol review. "Network Canvas" is a product name and is not translated.',
  },
  questionLabel: {
    id: 'protocolBuilder.review.wizard.questions.questionLabel',
    defaultMessage: 'Research question {number, number}',
    description:
      'Label of one research question’s text box. {number} counts the questions from 1.',
  },
  addQuestion: {
    id: 'protocolBuilder.review.wizard.questions.add',
    defaultMessage: 'Add a research question',
    description:
      'Button under the research questions that adds another, empty, question.',
  },
  questionLimit: {
    id: 'protocolBuilder.review.wizard.questions.limit',
    defaultMessage:
      'Up to {max, number} characters each. A box left empty is not sent.',
    description:
      'Note under the research questions, saying how long each question may be and that an empty one is ignored. {max} is a number of characters.',
  },
  modelTitle: {
    id: 'protocolBuilder.review.wizard.model.title',
    defaultMessage: 'Choose a model',
    description:
      'Heading of the last step of the dialog that starts an automated protocol review: the choice of which AI model writes the review.',
  },
  modelDescription: {
    id: 'protocolBuilder.review.wizard.model.description',
    defaultMessage:
      'Your protocol and study details are sent to the provider of the model you choose, and that model writes the review. A review can take several minutes.',
    description:
      'Explanation under the heading of the last step of the dialog that starts an automated protocol review. A provider is the company that makes an AI model (Anthropic or OpenAI).',
  },
  modelDescriptionOwnModel: {
    id: 'protocolBuilder.review.wizard.model.descriptionOwnModel',
    defaultMessage:
      'Your protocol and study details are sent to your own model, and that model writes the review. A review can take several minutes.',
    description:
      'Explanation under the heading of the last step of the dialog that starts an automated protocol review, in an application that offers no models itself. The researcher’s own model is one that they run themselves or that their institution provides.',
  },
  modelLabel: {
    id: 'protocolBuilder.review.wizard.model.label',
    defaultMessage: 'Model',
    description:
      'Label of the choice between the AI models that can write the review.',
  },
  modelBy: {
    id: 'protocolBuilder.review.wizard.model.by',
    defaultMessage: 'Made by {company}',
    description:
      'Line under a model’s name in the choice of AI model. {company} is the company that makes it, "Anthropic" or "OpenAI", and is not translated.',
  },
  modelSpentUntil: {
    id: 'protocolBuilder.review.wizard.model.spentUntil',
    defaultMessage:
      'The budget for {company} has been spent. It starts again {when}.',
    description:
      'Why a model cannot be chosen to write the review. {company} is the company that makes it, "Anthropic" or "OpenAI", and is not translated; {when} is a moment such as "tomorrow at 01:00" or "1 Dec 2026 at 01:00".',
  },
  modelSpent: {
    id: 'protocolBuilder.review.wizard.model.spent',
    defaultMessage: 'The budget for {company} has been spent.',
    description:
      'Why a model cannot be chosen to write the review, when the service did not say when its budget starts again. {company} is the company that makes it, "Anthropic" or "OpenAI", and is not translated.',
  },
  allSpent: {
    id: 'protocolBuilder.review.wizard.model.allSpent',
    defaultMessage:
      'This is a free experimental service with a fixed budget for each provider, shared by everyone who uses it. Every provider’s budget has been spent, so a review cannot start for now. Save your study details now, and start the review once a budget starts again.',
    description:
      'Notice on the last step of the dialog that starts an automated protocol review, when no model can be chosen because every provider’s budget is spent. The button below it then reads "Save details" in place of "Start review".',
  },
  offline: {
    id: 'protocolBuilder.review.wizard.model.offline',
    defaultMessage:
      'You’re offline. Protocol review needs an internet connection; you can start the review when you are back online.',
    description:
      'Notice on the last step of the dialog that starts an automated protocol review, when there is no internet connection.',
  },
  quota: {
    id: 'protocolBuilder.review.wizard.model.quota',
    defaultMessage:
      '{remaining, number} of {limit, number} reviews left this hour',
    description:
      'Note on the last step of the dialog that starts an automated protocol review: how many reviews the researcher may still start this hour.',
  },
  ownModel: {
    id: 'protocolBuilder.review.ownModel.option',
    defaultMessage: 'Your own model',
    description:
      'Option in the choice of which AI model writes the automated protocol review, beside the models the Network Canvas service offers: a model the researcher runs themselves or that their institution provides.',
  },
  ownModelDescription: {
    id: 'protocolBuilder.review.ownModel.optionDescription',
    defaultMessage:
      'A model you run yourself, for example with Ollama or LM Studio, or one your institution provides. No limit on reviews per hour.',
    description:
      'Line under the "Your own model" option in the choice of AI model. "Ollama" and "LM Studio" are names of programs that run AI models on a researcher’s own computer, and are not translated. The models the Network Canvas service offers are limited to a few reviews an hour; this one is not.',
  },
  startReview: {
    id: 'protocolBuilder.review.wizard.startReview',
    defaultMessage: 'Start review',
    description:
      'Last button of the dialog that starts an automated protocol review: saves the study details and starts the review.',
  },
  saveDetails: {
    id: 'protocolBuilder.review.wizard.saveDetails',
    defaultMessage: 'Save details',
    description:
      'Last button of the dialog that starts an automated protocol review, in place of "Start review" when no review can start because every provider’s budget is spent: saves the study details the researcher entered, so they are filled in next time, and starts nothing.',
  },
});

const QUESTION_KEYS = 'researchQuestionKeys';
const POPULATION = 'population';
const ADMINISTRATION = 'administration';
const SYNOPSIS = 'synopsis';
const SHARE = 'shareReviews';
const PROVIDER = 'provider';

const questionField = (key: string) => `researchQuestion-${key}`;

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

const isAdministrationMode = (
  value: unknown,
): value is StudyAdministrationMode =>
  STUDY_ADMINISTRATION_MODES.some((mode) => mode === value);

const isReviewWriter = (value: unknown): value is ReviewWriter =>
  value === OWN_MODEL ||
  REVIEW_PROVIDERS.some((provider) => provider === value);

type ReviewWizard = Readonly<{
  host: ProtocolEditorHost;
  session: ReviewSession;
  /** Whether the researcher asked to use their own model. */
  preferOwnModel: boolean;
  studyDetailsRefusal?: () => string | null;
}>;

// The dialog is drawn where its provider is, which can be outside the host's
// own provider, so the wizard brings the host with it.
const ReviewWizardContext = createContext<ReviewWizard | undefined>(undefined);

const useReviewWizard = (): ReviewWizard => {
  const wizard = useContext(ReviewWizardContext);
  if (wizard === undefined) {
    throw new Error('A step of the review wizard was drawn outside it');
  }
  return wizard;
};

/** The study details as the protocol contains them, complete or not. */
const useStudyDetailsDraft = (): StudyDetailsDraft => {
  const { protocol } = useReviewWizard().host;
  const read = () => protocol.getSnapshot().protocol.experiments;
  const experiments = useSyncExternalStore(protocol.subscribe, read, read);
  return parseProtocolReviewSettings(experiments?.protocolReview).studyDetails;
};

/** Whether the researcher is asked to share the review with the team. */
const canShare = ({ review }: ProtocolEditorHost) =>
  review.hosted !== undefined && review.feedback !== undefined;

/** `margin="none"` is for a step whose parts are spaced by a gap. */
const StepIntro = ({ text, margin }: { text: string; margin?: 'none' }) => (
  <Paragraph margin={margin} className="max-w-[65ch]">
    {text}
  </Paragraph>
);

const sentCell =
  'w-1/2 px-4 py-3 align-top wrap-break-word whitespace-normal last:w-1/2';

function BeforeStep() {
  const intl = useAppIntl();
  const { data } = useWizard();
  const { host, session } = useReviewWizard();
  const { hosted } = host.review;
  const { shareReviews: chosen } = useReviewSessionState(session);
  const stored = data[SHARE];

  const sent = [
    messages.sentStages,
    messages.sentCodebook,
    messages.sentStudyDetails,
  ];
  const neverSent = [
    messages.neverResources,
    messages.neverApiKeys,
    messages.neverRosters,
    hosted === undefined
      ? messages.neverStoredInterviewData
      : messages.neverInterviewData,
  ];
  const rows = Array.from(
    { length: Math.max(sent.length, neverSent.length) },
    (_, index) => [sent[index], neverSent[index]] as const,
  );

  return (
    <div className="flex flex-col gap-4">
      <StepIntro
        margin="none"
        text={intl.formatMessage(
          hosted === undefined
            ? messages.beforeDescriptionOwnModel
            : messages.beforeDescription,
        )}
      />
      {/* Two equal columns of sentences that wrap: the table's own cells
          size to their content on one line, which suits data, not prose. */}
      <Table
        aria-label="What is sent for review, and what is never sent"
        lang="en"
        className="table-fixed"
      >
        <TableHeader>
          <TableRow>
            <TableHead scope="col" className={sentCell}>
              {intl.formatMessage(messages.whatIsSent)}
            </TableHead>
            <TableHead scope="col" className={sentCell}>
              {intl.formatMessage(messages.whatIsNeverSent)}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(([sentItem, neverItem]) => (
            <TableRow key={neverItem?.id ?? sentItem?.id} className="h-auto">
              <TableCell className={sentCell}>
                {sentItem ? intl.formatMessage(sentItem) : null}
              </TableCell>
              <TableCell className={sentCell}>
                {neverItem
                  ? intl.formatMessage(neverItem, { appName: host.appName })
                  : null}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {hosted !== undefined && canShare(host) && (
        <Field
          name={SHARE}
          label={intl.formatMessage(messages.shareLabel)}
          hint={intl.formatMessage(messages.shareHint, {
            appName: host.appName,
            days: hosted.sharedReviewRetentionDays,
          })}
          inline
          component={CheckboxField}
          // Ticked until the researcher unticks it; a choice they made for this
          // protocol before is the one shown.
          initialValue={typeof stored === 'boolean' ? stored : (chosen ?? true)}
        />
      )}
    </div>
  );
}

function SynopsisStep() {
  const intl = useAppIntl();
  const { data } = useWizard();
  const draft = useStudyDetailsDraft();
  const root = useRef<HTMLDivElement>(null);
  useFocusFirstErrorOnRefusal(root);

  return (
    <div ref={root}>
      <StepIntro text={intl.formatMessage(messages.synopsisDescription)} />
      <Field
        name={SYNOPSIS}
        label={intl.formatMessage(messages.synopsisLabel)}
        hint={
          <>
            <span className="block">
              {intl.formatMessage(messages.synopsisHint)}
            </span>
            <span className="block">
              {intl.formatMessage(messages.synopsisLimit, {
                max: STUDY_CONTEXT_LIMITS.synopsis,
              })}
            </span>
          </>
        }
        component={TextAreaField}
        rows={6}
        initialValue={textOf(data[SYNOPSIS], draft.synopsis)}
        required={intl.formatMessage(messages.synopsisRequired)}
        maxLength={STUDY_CONTEXT_LIMITS.synopsis}
      />
      <Paragraph intent="smallText" emphasis="muted" margin="none">
        {intl.formatMessage(messages.savedInFile)}
      </Paragraph>
    </div>
  );
}

function ParticipantsStep() {
  const intl = useAppIntl();
  const { data } = useWizard();
  const draft = useStudyDetailsDraft();
  const root = useRef<HTMLDivElement>(null);
  useFocusFirstErrorOnRefusal(root);
  const storedMode = data[ADMINISTRATION];
  const initialMode = isAdministrationMode(storedMode)
    ? storedMode
    : (draft.administration ?? undefined);

  return (
    <div ref={root}>
      <StepIntro text={intl.formatMessage(messages.participantsDescription)} />
      <Field
        name={POPULATION}
        label={intl.formatMessage(messages.populationLabel)}
        hint={intl.formatMessage(messages.populationHint)}
        component={TextAreaField}
        rows={3}
        initialValue={textOf(data[POPULATION], draft.population)}
        required={intl.formatMessage(messages.populationRequired)}
        maxLength={STUDY_CONTEXT_LIMITS.population}
      />
      <Field
        name={ADMINISTRATION}
        label={intl.formatMessage(messages.administrationLabel)}
        component={RichSelectGroupField}
        initialValue={initialMode}
        required={intl.formatMessage(messages.administrationRequired)}
        options={[
          {
            value: 'face_to_face' satisfies StudyAdministrationMode,
            label: intl.formatMessage(messages.faceToFace),
            description: intl.formatMessage(messages.faceToFaceDescription),
          },
          {
            value: 'self_administered' satisfies StudyAdministrationMode,
            label: intl.formatMessage(messages.selfAdministered),
            description: intl.formatMessage(
              messages.selfAdministeredDescription,
            ),
          },
        ]}
      />
    </div>
  );
}

function QuestionsStep() {
  const intl = useAppIntl();
  const { data, setStepData } = useWizard();
  const draft = useStudyDetailsDraft();

  // Each question keeps one key for as long as it is on the list, so its
  // field (and what was typed in it) follows it when another is removed.
  const [initial] = useState(() => {
    const stored = data[QUESTION_KEYS];
    if (isStringArray(stored) && stored.length > 0) {
      return { keys: stored, values: new Map<string, string>() };
    }
    const questions =
      draft.researchQuestions.length > 0 ? draft.researchQuestions : [''];
    const keys = questions.map((_, index) => `q${index}`);
    return {
      keys,
      values: new Map(keys.map((key, index) => [key, questions[index] ?? ''])),
    };
  });
  const [keys, setKeys] = useState(initial.keys);
  const nextKey = useRef(
    Math.max(
      0,
      ...initial.keys.map((key) => Number.parseInt(key.slice(1), 10) + 1),
    ),
  );
  // Set by Add and Remove, so focus moves to a box that is still there: taken
  // by that box's row as the list commits with the change. The row's ref is a
  // new function on every render, so React hands it the row on every commit.
  const focusKey = useRef<string | null>(null);

  useEffect(() => {
    setStepData({ [QUESTION_KEYS]: keys });
  }, [keys, setStepData]);

  const addQuestion = () => {
    // The wizard keeps what was typed in a removed question's box, and the
    // counter starts again from the keys on the list when this step returns:
    // a key whose box still has an answer would bring that answer back.
    let key = `q${nextKey.current}`;
    while (keys.includes(key) || data[questionField(key)] !== undefined) {
      nextKey.current += 1;
      key = `q${nextKey.current}`;
    }
    nextKey.current += 1;
    focusKey.current = key;
    setKeys((current) => [...current, key]);
  };

  const removeQuestion = (key: string) => {
    const index = keys.indexOf(key);
    const remaining = keys.filter((candidate) => candidate !== key);
    focusKey.current = remaining[Math.min(index, remaining.length - 1)] ?? null;
    setKeys(remaining);
  };

  return (
    <div className="flex flex-col gap-4">
      <StepIntro
        margin="none"
        text={intl.formatMessage(messages.questionsDescription)}
      />
      <ol className="m-0 flex list-none flex-col gap-2 p-0">
        {keys.map((key, index) => {
          const name = questionField(key);
          return (
            <li
              key={key}
              className="flex items-start gap-2"
              ref={(row) => {
                if (row === null || focusKey.current !== key) return;
                focusKey.current = null;
                row.querySelector('textarea')?.focus({ preventScroll: true });
                // The browser's own scroll on focus stops as soon as part of
                // the box shows; the whole row should.
                row.scrollIntoView({ block: 'nearest' });
              }}
            >
              <div className="min-w-0 flex-1">
                {/* Not required: a box left empty is simply not sent. */}
                <Field
                  name={name}
                  label={intl.formatMessage(messages.questionLabel, {
                    number: index + 1,
                  })}
                  component={TextAreaField}
                  rows={2}
                  initialValue={textOf(
                    data[name],
                    initial.values.get(key) ?? '',
                  )}
                  maxLength={STUDY_CONTEXT_LIMITS.researchQuestion}
                />
              </div>
              {keys.length > 1 && (
                <IconButton
                  icon={<X />}
                  variant="text"
                  className="mt-8"
                  aria-label={`Remove research question ${index + 1}`}
                  lang="en"
                  onClick={() => removeQuestion(key)}
                />
              )}
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Button icon={<Plus />} onClick={addQuestion}>
          {intl.formatMessage(messages.addQuestion)}
        </Button>
        <Paragraph intent="smallText" emphasis="muted" margin="none">
          {intl.formatMessage(messages.questionLimit, {
            max: STUDY_CONTEXT_LIMITS.researchQuestion,
          })}
        </Paragraph>
      </div>
    </div>
  );
}

/** The study details that the wizard's fields contain. */
const readStudyDetails = (data: Record<string, unknown>): StudyDetailsDraft => {
  const keys = data[QUESTION_KEYS];
  const administration = data[ADMINISTRATION];
  return {
    researchQuestions: (isStringArray(keys) ? keys : [])
      .map((key) => textOf(data[questionField(key)], '').trim())
      .filter((question) => question !== ''),
    population: textOf(data[POPULATION], '').trim(),
    administration: isAdministrationMode(administration)
      ? administration
      : null,
    synopsis: textOf(data[SYNOPSIS], '').trim(),
  };
};

function ModelStep() {
  const intl = useAppIntl();
  const { host, session, preferOwnModel, studyDetailsRefusal } =
    useReviewWizard();
  const { hosted } = host.review;
  const { data, setStepData, setBeforeNext, setNextLabel } = useWizard();
  const { now, online, limit, remaining, providers } =
    useReviewAvailability(session);
  const { writer: lastChosen, ownModel } = useReviewSessionState(session);
  const labelId = useId();

  // Which providers have budget left is the service's to say, so it is asked
  // each time this step opens, and again when the connection comes back.
  useEffect(() => {
    if (online) void session.refreshProviders();
  }, [session, online]);

  // The researcher's pick starts as the model they chose last time. The one
  // shown, and asked for, is that pick while it has budget left, and the
  // first that has while it has none: which have is only known once the
  // service answers, which can be after the pick was made. Their own model
  // has no budget to run out, and is never moved to or from by itself.
  const stored = data[PROVIDER];
  const [picked, setPicked] = useState<ReviewWriter>(() => {
    if (isReviewWriter(stored)) return stored;
    return preferOwnModel ? OWN_MODEL : lastChosen;
  });
  const selected: ReviewWriter =
    picked === OWN_MODEL || hosted === undefined
      ? OWN_MODEL
      : serviceProviderFor(picked, providers);
  const own = selected === OWN_MODEL;
  useEffect(() => {
    setStepData({ [PROVIDER]: selected });
  }, [selected, setStepData]);

  const anyAvailable = providers.some((choice) => choice.available);
  // With every budget spent no review can start, perhaps not until next
  // month, and what was typed in the earlier steps lives only in this dialog.
  // The button then saves it instead: the dialog completes as usual, the
  // review that follows is refused for want of a budget, and the panel says
  // when one starts again. Being offline is the same: nothing can be sent, so
  // the button saves what was typed, and the review is started once the
  // connection is back. None of this holds a review the researcher's own
  // model writes: it has no budget, and may be on this computer.
  const allSpent = online && !anyAvailable;
  const saveOnly = !own && (!online || allSpent);
  useEffect(() => {
    setNextLabel(saveOnly ? intl.formatMessage(messages.saveDetails) : null);
    return () => setNextLabel(null);
  }, [saveOnly, intl, setNextLabel]);

  // The last button writes the study details into the protocol while the
  // wizard is still open, because somebody else can have taken the protocol
  // meanwhile, or the write can fail: what was typed lives in the wizard, and
  // is kept when nothing was saved.
  const readAccess = () => host.protocol.getSnapshot().access;
  const access = useSyncExternalStore(
    host.protocol.subscribe,
    readAccess,
    readAccess,
  );
  const [failed, setFailed] = useState<EditOutcome | null>(null);
  const { edit, abandon } = useWithdrawableEdit(host.edit);
  // What was typed is saved again only from this step.
  useEffect(() => abandon, [abandon]);
  useEffect(() => {
    setBeforeNext(async () => {
      const studyContext = completeStudyContext(readStudyDetails(data));
      // The earlier steps validated what they contain, so this is complete.
      if (!studyContext) return false;
      const { outcome } = await edit({
        type: 'setReviewStudyContext',
        studyContext,
      });
      const saved = describeEditFailure(outcome) === null;
      setFailed(saved ? null : outcome);
      return saved;
    });
    return () => setBeforeNext(null);
  }, [setBeforeNext, edit, data]);
  const refusal =
    failed === null ||
    (failed.status === 'readOnly' && access.state === 'editing')
      ? null
      : failed.status === 'readOnly' && studyDetailsRefusal !== undefined
        ? studyDetailsRefusal()
        : describeEditFailure(failed);

  return (
    <div className="flex flex-col gap-4">
      <StepIntro
        margin="none"
        text={intl.formatMessage(
          hosted === undefined
            ? messages.modelDescriptionOwnModel
            : messages.modelDescription,
        )}
      />
      {refusal !== null && (
        <Alert variant="warning" className="my-0">
          <AlertDescription>
            <AppErrorMessage error={refusal} />
          </AlertDescription>
        </Alert>
      )}
      {!online && !own && (
        <Alert variant="warning" className="my-0">
          <AlertDescription>
            {intl.formatMessage(messages.offline)}
          </AlertDescription>
        </Alert>
      )}
      {allSpent && !own && (
        <Alert variant="warning" className="my-0">
          <AlertDescription>
            {intl.formatMessage(messages.allSpent)}
          </AlertDescription>
        </Alert>
      )}
      {hosted !== undefined && (
        <div className="flex flex-col gap-2">
          <span id={labelId} className="font-bold">
            {intl.formatMessage(messages.modelLabel)}
          </span>
          <RichSelectGroupField
            aria-labelledby={labelId}
            value={selected}
            onChange={(next) => {
              if (isReviewWriter(next)) setPicked(next);
            }}
            options={[
              ...providers.map((choice) => {
                const { company, model } =
                  hosted.providerNames[choice.provider];
                // An option that cannot be chosen says why in place of who makes it.
                const description = choice.available
                  ? intl.formatMessage(messages.modelBy, { company })
                  : choice.retryAt === null
                    ? intl.formatMessage(messages.modelSpent, { company })
                    : intl.formatMessage(messages.modelSpentUntil, {
                        company,
                        when: formatWhen(intl, choice.retryAt, now),
                      });
                return {
                  value: choice.provider satisfies ReviewWriter as string,
                  label: model,
                  description,
                  disabled: !choice.available,
                };
              }),
              {
                value: OWN_MODEL,
                label: intl.formatMessage(messages.ownModel),
                description: intl.formatMessage(messages.ownModelDescription),
                disabled: false,
              },
            ]}
          />
        </div>
      )}
      {own ? (
        <OwnModelFields saved={ownModel} appName={host.appName} />
      ) : (
        <Paragraph intent="smallText" emphasis="muted" margin="none">
          {intl.formatMessage(messages.quota, { remaining, limit })}
        </Paragraph>
      )}
    </div>
  );
}

/** What the completed wizard contains beside the study details. */
const readWizardResult = (
  data: Record<string, unknown>,
): {
  /** Null when the researcher was not asked. */
  share: boolean | null;
  provider: ReviewWriter | null;
  /** The researcher's own model endpoint, when that is the choice and it is complete. */
  ownModel: OwnModelSettings | null;
} => {
  const provider = data[PROVIDER];
  return {
    share: SHARE in data ? data[SHARE] === true : null,
    provider: isReviewWriter(provider) ? provider : null,
    ownModel: provider === OWN_MODEL ? readOwnModelFields(data) : null,
  };
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Opens the dialog a researcher goes through every time they ask for a
 * review: what the feature does and sends, the study details (as last saved,
 * to change or leave), and which model writes the review.
 *
 * Nothing is written until its last button is pressed. Then the study details
 * go into the protocol as one change (none, when they are as they were), and,
 * once they are saved, the sharing choice into the protocol's review record
 * and the model into this browser's choice. Resolves true when it was completed, false when it was
 * cancelled; the caller starts the review.
 */
export const useStartReviewWizard = (
  session: ReviewSession,
  {
    studyDetailsRefusal,
  }: Readonly<{
    /**
     * What the last step says while the study details cannot be saved, asked
     * again whenever the access changes. Absent: a sentence for the reason.
     */
    studyDetailsRefusal?: () => string | null;
  }> = {},
) => {
  const intl = useAppIntl();
  const { openDialog } = useDialog();
  const host = useEditorHost();

  return useCallback(
    async (
      finalFocus?: FinalFocusTarget,
      { preferOwnModel = false }: { preferOwnModel?: boolean } = {},
    ): Promise<boolean> => {
      const wizard: ReviewWizard = {
        host,
        session,
        preferOwnModel,
        studyDetailsRefusal,
      };
      const inWizard = (Step: () => ReactNode) => () => (
        <ReviewWizardContext.Provider value={wizard}>
          <Step />
        </ReviewWizardContext.Provider>
      );
      const steps: WizardStep[] = [
        {
          title: intl.formatMessage(messages.beforeTitle),
          content: inWizard(BeforeStep),
        },
        {
          title: intl.formatMessage(messages.synopsisTitle),
          content: inWizard(SynopsisStep),
        },
        {
          title: intl.formatMessage(messages.participantsTitle),
          content: inWizard(ParticipantsStep),
        },
        {
          title: intl.formatMessage(messages.questionsTitle),
          content: inWizard(QuestionsStep),
        },
        {
          title: intl.formatMessage(
            host.review.hosted === undefined
              ? messages.ownModel
              : messages.modelTitle,
          ),
          content: inWizard(ModelStep),
          nextLabel: intl.formatMessage(messages.startReview),
        },
      ];
      const result = await openDialog({
        type: 'wizard',
        title: intl.formatMessage(messages.wizardTitle),
        size: 'readable',
        finalFocus,
        steps,
      });
      if (!isRecord(result)) return false;
      const { share, provider, ownModel } = readWizardResult(result);
      if (provider === OWN_MODEL && ownModel === null) return false;
      if (share !== null) await session.setShareReviews(share);
      // Before the choice: their own model is only asked once this browser
      // holds where it is.
      if (ownModel !== null) session.saveOwnModel(ownModel);
      if (provider !== null) session.chooseWriter(provider);
      return true;
    },
    [host, intl, openDialog, session, studyDetailsRefusal],
  );
};
