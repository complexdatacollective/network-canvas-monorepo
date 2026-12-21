'use client';

import type { JSONContent } from '@tiptap/react';
import {
  ExternalLink,
  Lock,
  MessageSquareText,
  Send,
  Users,
} from 'lucide-react';
import {
  cloneElement,
  createContext,
  type ReactElement,
  type ReactNode,
  type SyntheticEvent,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ZodMiniType } from 'zod/mini';
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';

import { defineMessages } from '@codaco/app-i18n/messages';
import { AppMessage, useAppIntl } from '@codaco/app-i18n/react';
import { COMMUNITY_FORUM_URL } from '@codaco/shared-consts';

import { Button, type ButtonProps, IconButton } from '../Button';
import UnconnectedField from '../form/Field/UnconnectedField';
import InputField from '../form/fields/InputField';
import RichTextEditorField from '../form/fields/RichTextEditor';
import FormErrors from '../form/FormErrors';
import { formMessages } from '../form/hooks/useForm';
import { validations } from '../form/validation/functions';
import { NativeLink } from '../NativeLink';
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '../Popover';
import { ScrollArea } from '../ScrollArea';
import SegmentedSwitcherField from '../SegmentedSwitcher/SegmentedSwitcherField';
import { useToast } from '../Toast';
import { Tooltip, TooltipContent, TooltipTrigger } from '../Tooltip';
import Heading from '../typography/Heading';
import Paragraph from '../typography/Paragraph';
import { FORUM_TOPIC_URL_MAX_LENGTH, forumTopicUrl } from './communityForum';
import { feedbackMarkdown } from './feedbackMarkdown';

const messages = defineMessages({
  trigger: {
    id: 'frescoUi.feedbackDialog.trigger',
    defaultMessage: 'Feedback',
    description:
      'Label of the button that opens a form for sharing feedback about the application. A noun.',
  },
  title: {
    id: 'frescoUi.feedbackDialog.title',
    defaultMessage: 'Share feedback',
    description:
      'Title of the popup in which the user writes feedback about the application, sent privately to the Network Canvas team or posted publicly on the community forum.',
  },
  description: {
    id: 'frescoUi.feedbackDialog.description',
    defaultMessage:
      'This project depends on ideas and feedback from our users. If you have a suggestion for how the software could be improved, please share it with us. Thank you for your time!',
    description:
      'Text under the title of the feedback form, inviting the user to suggest how the Network Canvas software could be improved. "This project" is Network Canvas; "our users" are the researchers who use it.',
  },
  audienceLabel: {
    id: 'frescoUi.feedbackDialog.audienceLabel',
    defaultMessage: 'Who should see it?',
    description:
      'Label of the switch in the feedback form between sending the feedback privately to the Network Canvas team and posting it publicly on the community forum.',
  },
  audienceHint: {
    id: 'frescoUi.feedbackDialog.audienceHint',
    defaultMessage:
      'Post on the <link>community forum</link> to report a problem, suggest an idea, or get help from other researchers. If you’d rather not post publicly, you can send your feedback privately to our team instead. The forum opens in a new tab with a draft of your post. Posting it needs a forum account.',
    description:
      'Hint under the "Who should see it?" switch in the feedback form, shown whichever option is chosen. It explains the two choices: posting the feedback publicly on the Network Canvas community forum, a discussion website for researchers who use the software, or sending it privately to the Network Canvas team. The last two sentences say what happens when the user posts on the forum: a new browser tab opens on the forum with their post already filled in, and they need an account on the forum to publish it. The words inside <link> link to the forum, opening it in a new tab.',
  },
  audienceTeam: {
    id: 'frescoUi.feedbackDialog.audienceTeam',
    defaultMessage: 'Our team',
    description:
      'Option in the feedback form: the feedback goes privately to the Network Canvas team. "Our" is the team that makes the application.',
  },
  audienceForum: {
    id: 'frescoUi.feedbackDialog.audienceForum',
    defaultMessage: 'Community forum',
    description:
      'Option in the feedback form: the feedback is posted publicly on the Network Canvas community forum.',
  },
  postTitleLabel: {
    id: 'frescoUi.feedbackDialog.postTitleLabel',
    defaultMessage: 'Post title',
    description:
      'Label of the field for the title of the new topic, shown when the user is posting on the community forum.',
  },
  postTitlePlaceholder: {
    id: 'frescoUi.feedbackDialog.postTitlePlaceholder',
    defaultMessage: 'A short summary',
    description: 'Placeholder text in the empty "Post title" field.',
  },
  feedbackPlaceholder: {
    id: 'frescoUi.feedbackDialog.feedbackPlaceholder',
    defaultMessage: 'Describe the problem, idea or question…',
    description:
      'Placeholder text in the empty text box where the user writes their feedback or forum post.',
  },
  feedbackLabel: {
    id: 'frescoUi.feedbackDialog.feedbackLabel',
    defaultMessage: 'Your feedback',
    description:
      'Label of the large text box in the feedback form where the user writes feedback for the Network Canvas team. It can hold lists and bold or italic text.',
  },
  postLabel: {
    id: 'frescoUi.feedbackDialog.postLabel',
    defaultMessage: 'Your post',
    description:
      'Label of the large text box in the feedback form, when the user is posting on the community forum, where they write the body of their forum post. It can hold lists and bold or italic text.',
  },
  emailLabel: {
    id: 'frescoUi.feedbackDialog.emailLabel',
    defaultMessage: 'Email',
    description:
      'Label of the field in the feedback form, shown when the feedback goes privately to the Network Canvas team, where the user may leave their email address so that the team can contact them. The field may be left empty.',
  },
  emailHint: {
    id: 'frescoUi.feedbackDialog.emailHint',
    defaultMessage:
      'If you would like us to contact you about your feedback, please provide your email address. Anonymous feedback is also welcome.',
    description:
      'Hint under the email field in the feedback form. "Us" is the Network Canvas team. The field may be left empty: without an email address the team cannot tell who sent the feedback.',
  },
  postTooLongForForum: {
    id: 'frescoUi.feedbackDialog.postTooLongForForum',
    defaultMessage:
      'Your post is too long to send to the forum. Shorten it, or send it privately to our team instead.',
    description:
      'Error under the text box in the feedback form, shown when the user is posting on the community forum and the title and post together are too long for the forum to open as a draft in a new tab. Text in some languages, such as Arabic or Chinese, reaches this limit sooner. "Our team" is the Network Canvas team; the user can switch the form to send the feedback to the team privately, which has no such limit.',
  },
  send: {
    id: 'frescoUi.feedbackDialog.send',
    defaultMessage: 'Send to our team',
    description:
      'Button in the feedback form that sends the feedback privately to the Network Canvas team.',
  },
  continueOnForum: {
    id: 'frescoUi.feedbackDialog.continueOnForum',
    defaultMessage: 'Continue on the forum',
    description:
      'Button in the feedback form that opens the community forum in a new tab, with the feedback filled in as a new topic for the user to post.',
  },
  thanks: {
    id: 'frescoUi.feedbackDialog.thanks',
    defaultMessage: 'Thanks for your feedback. It has been sent to our team.',
    description:
      'Notification shown once the feedback has been sent to the Network Canvas team. The feedback form closes when it appears.',
  },
});

const TRIGGER_NAME = 'Feedback';
const EMPTY_DOCUMENT: JSONContent = { type: 'doc', content: [] };

const communityForumLink = (chunks: ReactNode) => (
  <NativeLink
    href={COMMUNITY_FORUM_URL}
    target="_blank"
    rel="noopener noreferrer"
  >
    {chunks}
  </NativeLink>
);

type Audience = 'team' | 'forum';

type Draft = {
  audience: Audience;
  title: string;
  document: JSONContent;
  email: string;
};

const EMPTY_DRAFT: Draft = {
  audience: 'forum',
  title: '',
  document: EMPTY_DOCUMENT,
  email: '',
};

type Status = 'idle' | 'sending' | 'failed';

type FeedbackForm = {
  draft: Draft;
  /** Counts the times the form has started again; it keys the editor. */
  generation: number;
  emailChecked: boolean;
  status: Status;
  /**
   * Set once a send succeeds. The form is emptied after the popover has
   * finished closing, so it does not turn empty while it is still on screen.
   */
  sent: boolean;
};

const EMPTY_FORM: FeedbackForm = {
  draft: EMPTY_DRAFT,
  generation: 0,
  emailChecked: false,
  status: 'idle',
  sent: false,
};

const createFeedbackForm = () => createStore<FeedbackForm>(() => EMPTY_FORM);

/**
 * The page's one feedback form. It outlives every Feedback control, so all of
 * them on a page share one draft, and a control that unmounts, in a drawer
 * that closes or a bar that changes with the screen's width, takes nothing
 * with it.
 */
const FeedbackFormContext = createContext(createFeedbackForm());

/**
 * Gives the Feedback controls inside it a form of their own, apart from the
 * page's, so that tests and stories do not share a draft.
 */
export function FeedbackFormScope({ children }: { children: ReactNode }) {
  const [form] = useState(createFeedbackForm);
  return (
    <FeedbackFormContext.Provider value={form}>
      {children}
    </FeedbackFormContext.Provider>
  );
}

/** The first message a shared validation rule gives for `value`, if any. */
function firstIssue(schema: ZodMiniType, value: unknown) {
  const result = schema.safeParse(value);
  return result.success ? undefined : result.error.issues[0]?.message;
}

export type FeedbackResponse = {
  /** What the user wrote, as markdown. */
  feedback: string;
  /** The address the user left for a reply, if any. */
  email?: string;
};

type TriggerElementProps = {
  'aria-label'?: string;
  'lang'?: string;
  'children'?: ReactNode;
};

export type FeedbackDialogProps = {
  /**
   * Called with the response when the user sends it privately. A returned
   * promise is awaited: Send waits for it, and if it rejects the form stays,
   * with what the user wrote, under a line saying it could not be sent.
   */
  onSubmit: (response: FeedbackResponse) => void | Promise<void>;
  /** Called each time the form opens. */
  onShown?: () => void;
  /** The most characters the feedback may run to, counted as markdown. */
  maxLength?: number;
  /**
   * Whether the trigger shows its label beside the icon. An icon-only
   * trigger is named "Feedback" in a tooltip.
   */
  display?: 'label' | 'icon';
  /** The trigger's `Button` look, so it can match the controls beside it. */
  variant?: ButtonProps['variant'];
  color?: ButtonProps['color'];
  size?: ButtonProps['size'];
  /** Extra classes for the trigger button. */
  className?: string;
  /**
   * The trigger element, in place of the `Button` that `variant`, `color`,
   * `size` and `className` style: for a host whose bar dresses its own
   * controls. The icon, and the label unless `display` is `icon`, are its
   * children.
   */
  renderTrigger?: ReactElement<TriggerElementProps>;
  /** Open on first render; for documentation, hosts never need it. */
  defaultOpen?: boolean;
};

type FeedbackTriggerProps = Pick<
  FeedbackDialogProps,
  'display' | 'variant' | 'color' | 'size' | 'className' | 'renderTrigger'
>;

/**
 * The button that opens the form, which the popover is attached to. It is
 * named in a tooltip when icon-only.
 */
function FeedbackTrigger({
  display,
  variant,
  color,
  size,
  className,
  renderTrigger,
}: FeedbackTriggerProps) {
  const intl = useAppIntl();
  const label = intl.formatMessage(messages.trigger);
  const icon = <MessageSquareText aria-hidden />;

  if (display !== 'icon') {
    const trigger = renderTrigger ? (
      cloneElement(renderTrigger, {
        children: (
          <>
            {icon}
            <span>{label}</span>
          </>
        ),
      })
    ) : (
      <Button
        variant={variant}
        color={color}
        size={size}
        icon={icon}
        className={className}
      >
        {label}
      </Button>
    );
    return <PopoverTrigger render={trigger} />;
  }

  const named = { 'aria-label': TRIGGER_NAME, 'lang': 'en' };
  const trigger = renderTrigger ? (
    cloneElement(renderTrigger, { ...named, children: icon })
  ) : (
    <IconButton
      {...named}
      variant={variant}
      color={color}
      size={size}
      icon={icon}
      className={className}
    />
  );

  return (
    <Tooltip>
      <TooltipTrigger render={<PopoverTrigger render={trigger} />} />
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}

/** A link to the forum's new-topic composer, dressed as a button. */
function ForumLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Button
      asChild
      color="primary"
      icon={<ExternalLink aria-hidden />}
      iconPosition="right"
    >
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    </Button>
  );
}

/**
 * A button that opens a form for feedback about the app, in a popover attached
 * to the button. It opens on the
 * community forum as a new topic in the Feedback & Feature Requests section for
 * the person to post, unless they switch it to go privately to the team, with
 * an optional email for a reply.
 * Hosts own where a private response goes and the button's look; the copy is
 * shared. Every Feedback control on a page opens the same draft.
 */
export default function FeedbackDialog({
  onSubmit,
  onShown,
  maxLength,
  display = 'label',
  variant = 'text',
  color,
  size = 'sm',
  className,
  renderTrigger,
  defaultOpen = false,
}: FeedbackDialogProps) {
  const intl = useAppIntl();
  const formRef = useRef<HTMLFormElement>(null);
  const { add: addToast } = useToast();
  const [open, setOpen] = useState(defaultOpen);
  const form = useContext(FeedbackFormContext);
  // The editor keeps its own content once mounted; a new generation's key
  // empties it.
  const { draft, generation, emailChecked, status } = useStore(form);

  const update = (patch: Partial<Draft>) =>
    form.setState(({ draft: current }) => ({
      draft: { ...current, ...patch },
    }));
  const setEmailChecked = () => form.setState({ emailChecked: true });
  const setStatus = (next: Status) => form.setState({ status: next });

  const emailRule = useMemo(
    () => validations.email(undefined, undefined, intl)(),
    [intl],
  );
  const lengthRule = useMemo(
    () =>
      maxLength === undefined
        ? undefined
        : validations.maxLength(maxLength, undefined, intl)({}),
    [maxLength, intl],
  );

  const feedback = useMemo(
    () => feedbackMarkdown(draft.document),
    [draft.document],
  );
  const address = draft.email.trim();
  const lengthError = lengthRule && firstIssue(lengthRule, feedback);
  const emailError = firstIssue(emailRule, address || undefined);
  const hasFeedback = feedback !== '';
  const toForum = draft.audience === 'forum';
  const sending = status === 'sending';
  const title = draft.title.trim();
  const forumUrl = forumTopicUrl({ title, body: feedback });
  // The forum cannot open a link longer than this, which a post in a
  // non-Latin script reaches well within `maxLength`.
  const forumError =
    toForum && forumUrl.length > FORUM_TOPIC_URL_MAX_LENGTH
      ? intl.formatMessage(messages.postTooLongForForum)
      : undefined;
  const feedbackError = lengthError ?? forumError;

  // Only a sent form starts again. A draft, a send still under way and a
  // failed send are all kept, and so is a draft handed to the forum, which may
  // need opening again after the forum asks the person to sign in.
  const resetIfSent = () => {
    if (!form.getState().sent) return;
    form.setState(({ generation: last }) => ({
      ...EMPTY_FORM,
      generation: last + 1,
    }));
  };

  const handleOpenChange = (next: boolean) => {
    if (next) {
      // Also here, for a form opened again before it finished closing.
      resetIfSent();
      onShown?.();
    }
    setOpen(next);
  };

  const handleSubmit = async (event: SyntheticEvent) => {
    event.preventDefault();
    setEmailChecked();
    if (toForum || !hasFeedback || sending || lengthError || emailError) return;
    setStatus('sending');
    try {
      await onSubmit(
        address === '' ? { feedback } : { feedback, email: address },
      );
      // The form keeps its sending state until the popover has closed.
      form.setState({ sent: true });
      setOpen(false);
      addToast({
        title: intl.formatMessage(messages.thanks),
        variant: 'success',
      });
    } catch {
      setStatus('failed');
    }
  };

  const action =
    toForum && hasFeedback && !feedbackError ? (
      <ForumLink href={forumUrl}>
        {intl.formatMessage(messages.continueOnForum)}
      </ForumLink>
    ) : (
      <Button
        type="submit"
        color="primary"
        disabled={!hasFeedback || sending || toForum}
        icon={toForum ? <ExternalLink aria-hidden /> : <Send aria-hidden />}
        iconPosition="right"
      >
        {intl.formatMessage(toForum ? messages.continueOnForum : messages.send)}
      </Button>
    );

  return (
    <Popover
      open={open}
      onOpenChange={handleOpenChange}
      onOpenChangeComplete={(isOpen) => {
        if (!isOpen) resetIfSent();
      }}
    >
      <FeedbackTrigger
        display={display}
        variant={variant}
        color={color}
        size={size}
        className={className}
        renderTrigger={renderTrigger}
      />
      <PopoverContent
        initialFocus={() =>
          formRef.current?.querySelector<HTMLElement>('[contenteditable]') ??
          true
        }
        className="w-[min(36rem,var(--available-width))] p-0"
      >
        {/*
          The title and the action stay in view, and the fields between them
          scroll inside the popover's rounded edge. The height stops a little
          short of the room there is: a popup that fills the room exactly is
          one that the positioner moves to another side of the button.
        */}
        <form
          ref={formRef}
          noValidate
          onSubmit={(event) => void handleSubmit(event)}
          className="flex max-h-[calc(var(--available-height,100dvh)-0.5rem)] flex-col overflow-hidden rounded-[inherit]"
        >
          <div className="px-6 pt-6 pb-2">
            <PopoverTitle render={<Heading level="h2" margin="none" />}>
              {intl.formatMessage(messages.title)}
            </PopoverTitle>
          </div>
          <ScrollArea className="min-h-0 flex-1" viewportClassName="px-6">
            <Paragraph>{intl.formatMessage(messages.description)}</Paragraph>
            <UnconnectedField
              name="audience"
              label={intl.formatMessage(messages.audienceLabel)}
              hint={
                <AppMessage
                  message={messages.audienceHint}
                  values={{ link: communityForumLink }}
                />
              }
              component={SegmentedSwitcherField<Audience>}
              size="sm"
              value={draft.audience}
              onChange={(audience) => audience && update({ audience })}
              readOnly={sending}
              options={[
                {
                  value: 'forum',
                  label: intl.formatMessage(messages.audienceForum),
                  icon: Users,
                },
                {
                  value: 'team',
                  label: intl.formatMessage(messages.audienceTeam),
                  icon: Lock,
                },
              ]}
            />
            {toForum && (
              <UnconnectedField
                name="postTitle"
                label={intl.formatMessage(messages.postTitleLabel)}
                component={InputField}
                placeholder={intl.formatMessage(messages.postTitlePlaceholder)}
                value={draft.title}
                onChange={(next) => update({ title: next ?? '' })}
              />
            )}
            <UnconnectedField
              key={generation}
              name="feedback"
              label={intl.formatMessage(
                toForum ? messages.postLabel : messages.feedbackLabel,
              )}
              component={RichTextEditorField}
              value={draft.document}
              onChange={(document) =>
                update({ document: document ?? EMPTY_DOCUMENT })
              }
              changeMode="input"
              placeholder={intl.formatMessage(messages.feedbackPlaceholder)}
              emojiMenu={false}
              toolbarOptions={{
                headings: false,
                links: false,
                thematicBreak: false,
              }}
              readOnly={sending}
              className="[&_.ProseMirror]:min-h-40"
              errors={feedbackError ? [feedbackError] : undefined}
              showErrors={Boolean(feedbackError)}
            />
            {!toForum && (
              <UnconnectedField
                name="email"
                label={intl.formatMessage(messages.emailLabel)}
                hint={intl.formatMessage(messages.emailHint)}
                component={InputField}
                type="email"
                autoComplete="email"
                value={draft.email}
                onChange={(email) => update({ email: email ?? '' })}
                onBlur={setEmailChecked}
                readOnly={sending}
                errors={emailError && emailChecked ? [emailError] : undefined}
                showErrors={Boolean(emailError && emailChecked)}
              />
            )}
            {status === 'failed' && !toForum && (
              <FormErrors
                errors={[intl.formatMessage(formMessages.submitFailed)]}
              />
            )}
          </ScrollArea>
          <div className="flex justify-end px-6 pt-2 pb-6">{action}</div>
        </form>
      </PopoverContent>
    </Popover>
  );
}
