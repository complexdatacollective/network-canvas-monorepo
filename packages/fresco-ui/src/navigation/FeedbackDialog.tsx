'use client';

import type { JSONContent } from '@tiptap/react';
import { MessageSquareText, Send } from 'lucide-react';
import {
  createContext,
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
import {
  type AnonymousFeedback,
  APP_FEEDBACK_MAX_LENGTH,
  COMMUNITY_FORUM_URL,
  FeedbackRejectedError,
} from '@codaco/shared-consts';

import {
  Button,
  type ButtonProps,
  buttonVariants,
  IconButton,
  iconButtonVariants,
} from '../Button';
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
import { useToast } from '../Toast';
import { Tooltip, TooltipContent, TooltipTrigger } from '../Tooltip';
import Heading from '../typography/Heading';
import Paragraph from '../typography/Paragraph';
import { cx } from '../utils/cva';
import {
  FORUM_TOPIC_URL_MAX_LENGTH,
  forumTopicUrl,
  useForumSignIn,
} from './communityForum';
import { feedbackMarkdown } from './feedbackMarkdown';

const messages = defineMessages({
  trigger: {
    id: 'frescoUi.feedbackDialog.trigger',
    defaultMessage: 'Feedback',
    description:
      'Label of the button that opens a form for sharing feedback about the application. A noun.',
  },
  triggerToForum: {
    id: 'frescoUi.feedbackDialog.triggerToForum',
    defaultMessage: 'Feedback (opens the community forum in a new tab)',
    description:
      'Tooltip of the Feedback button when the user is signed in to the Network Canvas community forum. Selecting the button opens a new browser tab on the forum, where the user writes a new post under their own forum account.',
  },
  title: {
    id: 'frescoUi.feedbackDialog.title',
    defaultMessage: 'Share feedback',
    description:
      'Title of the popup in which the user writes feedback about the application, which is posted anonymously on the community forum.',
  },
  description: {
    id: 'frescoUi.feedbackDialog.description',
    defaultMessage:
      'This project depends on ideas and feedback from our users. If you have a suggestion for how the software could be improved, please share it with us. Thank you for your time!',
    description:
      'Text under the title of the feedback form, inviting the user to suggest how the Network Canvas software could be improved. "This project" is Network Canvas; "our users" are the researchers who use it.',
  },
  anonymousPost: {
    id: 'frescoUi.feedbackDialog.anonymousPost',
    defaultMessage:
      'Your feedback is posted on the <link>community forum</link> without your name, where other researchers can read it and reply. To post under your own name, sign in to the forum, and then select Feedback again.',
    description:
      'Text in the feedback form under the introduction. It explains that the feedback is published on the Network Canvas community forum, a discussion website for researchers who use the software, under an anonymous account. A user who signs in to the forum and selects the Feedback button again is taken to the forum instead, where they post under their own account. The words inside <link> link to the forum, opening it in a new tab.',
  },
  postTitleLabel: {
    id: 'frescoUi.feedbackDialog.postTitleLabel',
    defaultMessage: 'Post title',
    description:
      'Label of the field in the feedback form for the title of the new forum post.',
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
      'Placeholder text in the empty text box where the user writes their feedback.',
  },
  feedbackLabel: {
    id: 'frescoUi.feedbackDialog.feedbackLabel',
    defaultMessage: 'Your feedback',
    description:
      'Label of the large text box in the feedback form where the user writes the feedback that is posted on the community forum. It can contain lists and bold or italic text.',
  },
  postAnonymously: {
    id: 'frescoUi.feedbackDialog.postAnonymously',
    defaultMessage: 'Post anonymously',
    description:
      'Button in the feedback form that posts the feedback on the community forum without the user’s name.',
  },
  thanks: {
    id: 'frescoUi.feedbackDialog.thanks',
    defaultMessage:
      'Thanks for your feedback. It has been posted on the community forum.',
    description:
      'Notification shown once the feedback has been posted anonymously on the community forum. The feedback form closes when it appears.',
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

type Draft = {
  title: string;
  document: JSONContent;
};

const EMPTY_DRAFT: Draft = { title: '', document: EMPTY_DOCUMENT };

type Status = 'idle' | 'sending' | 'failed';

type FeedbackForm = {
  draft: Draft;
  /** Counts the times the form has started again; it keys the editor. */
  generation: number;
  status: Status;
  /** Why the forum refused the last post, when it gave reasons. */
  reasons: readonly string[];
  /**
   * Set once a post succeeds. The form is emptied after the popover has
   * finished closing, so it does not turn empty while it is still on screen.
   */
  sent: boolean;
};

const EMPTY_FORM: FeedbackForm = {
  draft: EMPTY_DRAFT,
  generation: 0,
  status: 'idle',
  reasons: [],
  sent: false,
};

const createFeedbackForm = () => createStore<FeedbackForm>(() => EMPTY_FORM);

/**
 * The page's one feedback form. It outlives every Feedback control, so all of
 * them on a page share one draft, and a control that unmounts takes nothing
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

export type FeedbackDialogProps = {
  /**
   * Called with the post when the user sends it. A returned promise is
   * awaited: if it rejects, the form stays, with what the user wrote, under
   * the forum's reasons when the rejection is a `FeedbackRejectedError`, or
   * a line saying that it could not be sent.
   */
  onSubmit: (feedback: AnonymousFeedback) => void | Promise<void>;
  /**
   * Whether the trigger shows its label beside the icon. An icon-only
   * trigger is named "Feedback" in a tooltip.
   */
  display?: 'label' | 'icon';
  /** The trigger's `Button` look, so it can match the controls beside it. */
  variant?: ButtonProps['variant'];
  color?: ButtonProps['color'];
  size?: ButtonProps['size'];
  /** Extra classes for the trigger. */
  className?: string;
  /** Open on first render; for documentation, hosts never need it. */
  defaultOpen?: boolean;
};

type FeedbackTriggerProps = Pick<
  FeedbackDialogProps,
  'display' | 'variant' | 'color' | 'size' | 'className'
>;

const triggerIcon = <MessageSquareText aria-hidden />;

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
}: FeedbackTriggerProps) {
  const intl = useAppIntl();
  const label = intl.formatMessage(messages.trigger);

  if (display !== 'icon') {
    return (
      <PopoverTrigger
        render={
          <Button
            variant={variant}
            color={color}
            size={size}
            icon={triggerIcon}
            className={className}
          >
            {label}
          </Button>
        }
      />
    );
  }

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <PopoverTrigger
            render={
              <IconButton
                aria-label={TRIGGER_NAME}
                lang="en"
                variant={variant}
                color={color}
                size={size}
                icon={triggerIcon}
                className={className}
              />
            }
          />
        }
      />
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}

/**
 * The trigger for a person signed in to the forum: a link to the forum's
 * new-topic composer, which they post from under their own account. A link
 * rather than a button that opens a window, so that no popup blocker stops it.
 */
function ForumTrigger({
  href,
  onFollow,
  display,
  variant,
  color,
  size,
  className,
}: FeedbackTriggerProps & { href: string; onFollow: () => void }) {
  const intl = useAppIntl();

  if (display !== 'icon') {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onFollow}
        className={buttonVariants({
          variant,
          color,
          size: size ?? 'sm',
          iconPosition: 'left',
          className,
        })}
      >
        {triggerIcon}
        {intl.formatMessage(messages.trigger)}
      </a>
    );
  }

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          // Named by its aria-label, like the icon-only button.
          // oxlint-disable-next-line jsx-a11y/anchor-has-content
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={TRIGGER_NAME}
            lang="en"
            onClick={onFollow}
            className={cx(
              iconButtonVariants({ variant, color, size: size ?? 'md' }),
              className,
            )}
          />
        }
      >
        {triggerIcon}
      </TooltipTrigger>
      <TooltipContent side="bottom">
        {intl.formatMessage(messages.triggerToForum)}
      </TooltipContent>
    </Tooltip>
  );
}

/**
 * A button for feedback about the app. For a person signed in to the
 * community forum, it is a link to the forum's new-topic composer in the
 * Feedback & Feature Requests section, where they post under their own
 * account. For anyone else, it opens a form in a popover attached to the
 * button, with a title and the feedback, which the host posts anonymously on
 * the forum. Hosts own how the post is sent and the button's look; the copy
 * is shared. Every Feedback control on a page opens the same draft.
 */
export default function FeedbackDialog({
  onSubmit,
  display = 'label',
  variant = 'text',
  color,
  size = 'sm',
  className,
  defaultOpen = false,
}: FeedbackDialogProps) {
  const intl = useAppIntl();
  const formRef = useRef<HTMLFormElement>(null);
  const { add: addToast } = useToast();
  const [open, setOpen] = useState(defaultOpen);
  const signedIn = useForumSignIn();
  const form = useContext(FeedbackFormContext);
  // The editor keeps its own content once mounted; a new generation's key
  // empties it.
  const { draft, generation, status, reasons } = useStore(form);

  const update = (patch: Partial<Draft>) =>
    form.setState(({ draft: current }) => ({
      draft: { ...current, ...patch },
    }));

  const lengthRule = useMemo(
    () => validations.maxLength(APP_FEEDBACK_MAX_LENGTH, undefined, intl)({}),
    [intl],
  );

  const feedback = useMemo(
    () => feedbackMarkdown(draft.document),
    [draft.document],
  );
  const title = draft.title.trim();
  const lengthError = firstIssue(lengthRule, feedback);
  const sending = status === 'sending';
  const canSend = title !== '' && feedback !== '' && !lengthError;

  const startAgain = () =>
    form.setState(({ generation: last }) => ({
      ...EMPTY_FORM,
      generation: last + 1,
    }));

  // Only a sent form starts again. A draft, a send still under way and a
  // failed send are all kept.
  const resetIfSent = () => {
    if (form.getState().sent) startAgain();
  };

  const handleOpenChange = (next: boolean) => {
    // Also here, for a form opened again before it finished closing.
    if (next) resetIfSent();
    setOpen(next);
  };

  const handleSubmit = async (event: SyntheticEvent) => {
    event.preventDefault();
    if (!canSend || sending) return;
    form.setState({ status: 'sending', reasons: [] });
    try {
      await onSubmit({ title, body: feedback });
      // The form keeps its sending state until the popover has closed.
      form.setState({ sent: true });
      setOpen(false);
      addToast({
        title: intl.formatMessage(messages.thanks),
        variant: 'success',
      });
    } catch (error) {
      form.setState({
        status: 'failed',
        reasons: error instanceof FeedbackRejectedError ? error.reasons : [],
      });
    }
  };

  // A draft written before the person signed in goes with them to the
  // forum, unless it is too long for the link that carries it.
  const draftUrl = forumTopicUrl({ title, body: feedback });
  const forumUrl =
    draftUrl.length > FORUM_TOPIC_URL_MAX_LENGTH
      ? forumTopicUrl({ title: '', body: '' })
      : draftUrl;

  const trigger = { display, variant, color, size, className };

  // An open form stays attached to its button until it closes, even if the
  // person signs in to the forum in the meantime.
  if (signedIn && !open) {
    return <ForumTrigger {...trigger} href={forumUrl} onFollow={startAgain} />;
  }

  const sendErrors =
    status !== 'failed'
      ? undefined
      : reasons.length > 0
        ? [...reasons]
        : [intl.formatMessage(formMessages.submitFailed)];

  return (
    <Popover
      open={open}
      onOpenChange={handleOpenChange}
      onOpenChangeComplete={(isOpen) => {
        if (!isOpen) resetIfSent();
      }}
    >
      <FeedbackTrigger {...trigger} />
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
            <Paragraph>
              <AppMessage
                message={messages.anonymousPost}
                values={{ link: communityForumLink }}
              />
            </Paragraph>
            <UnconnectedField
              name="postTitle"
              label={intl.formatMessage(messages.postTitleLabel)}
              component={InputField}
              placeholder={intl.formatMessage(messages.postTitlePlaceholder)}
              value={draft.title}
              onChange={(next) => update({ title: next ?? '' })}
              readOnly={sending}
            />
            <UnconnectedField
              key={generation}
              name="feedback"
              label={intl.formatMessage(messages.feedbackLabel)}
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
              errors={lengthError ? [lengthError] : undefined}
              showErrors={Boolean(lengthError)}
            />
            {sendErrors && <FormErrors errors={sendErrors} />}
          </ScrollArea>
          <div className="flex justify-end px-6 pt-2 pb-6">
            <Button
              type="submit"
              color="primary"
              disabled={!canSend || sending}
              icon={<Send aria-hidden />}
              iconPosition="right"
            >
              {intl.formatMessage(messages.postAnonymously)}
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}
