import type { Meta, StoryObj } from '@storybook/react-vite';
import { Check, Loader2, X } from 'lucide-react';
import { action } from 'storybook/actions';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { z } from 'zod/mini';

import { cx } from '../utils/cva';
import Field from './Field/Field';
import FieldGroup from './FieldGroup';
import InputField from './fields/InputField';
import RadioGroupField from './fields/RadioGroup';
import SelectField from './fields/Select/Native';
import TextAreaField from './fields/TextArea';
import { FieldsDisabled } from './FieldsDisabled';
import Form from './Form';
import FormErrors from './FormErrors';
import useFormStore from './hooks/useFormStore';
import SubmitButton from './SubmitButton';

const meta: Meta<typeof Form> = {
  title: 'Systems/Form',
  component: Form,
  parameters: {
    layout: 'padded',
  },
  tags: ['autodocs'],
  argTypes: {
    onSubmit: {
      description: 'Handler called when form is submitted with valid data',
      table: {
        type: {
          summary:
            '(values: Record<string, FieldValue>) => Promise<FormSubmissionResult>',
        },
      },
    },
    children: {
      description: 'Form fields and submit button',
      table: {
        type: { summary: 'React.ReactNode' },
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Form
      onSubmit={(data) => {
        action('form-submitted')(data);
        return { success: true };
      }}
    >
      <Field name="name" label="Name" component={InputField} />
      <Field name="email" label="Email" component={InputField} />
      <SubmitButton>Submit</SubmitButton>
    </Form>
  ),
};

// ═══════════════════════════════════════════════════════════════
// Custom ValidatedInputField with validation state indicators
// ═══════════════════════════════════════════════════════════════

/**
 * An InputField wrapper that shows visual validation state indicators:
 * - Loading spinner while validating
 * - Green check when valid (with value)
 * - Red X when invalid (with value)
 */
function ValidatedInputField(props: React.ComponentProps<typeof InputField>) {
  const { name, value } = props;

  // Access field state directly from the form store
  const fieldState = useFormStore((state) =>
    name ? state.getFieldState(name) : undefined,
  );

  // Get field errors - null means validation hasn't run yet
  const fieldErrors = useFormStore((state) =>
    name ? state.getFieldErrors(name) : null,
  );

  const hasValue = Boolean(value && value.length > 0);
  const isValidating = fieldState?.meta.isValidating ?? false;
  const isValid = fieldState?.meta.isValid ?? false;

  // Only show valid/invalid after validation has actually run
  // fieldErrors is null before first validation, [] or ['error'] after
  const hasBeenValidated = fieldErrors !== null;

  // Determine which suffix to show
  const getSuffix = () => {
    // Show loading spinner while validating
    if (isValidating) {
      return (
        <Loader2
          className="animate-spin text-current/30"
          aria-label="Validating..."
        />
      );
    }

    // Show valid/invalid indicators only after validation has run
    if (hasValue && hasBeenValidated) {
      if (isValid) {
        return <Check className={cx('text-success-ink')} aria-label="Valid" />;
      }
      return <X className={cx('text-destructive')} aria-label="Invalid" />;
    }

    return null;
  };

  return <InputField {...props} suffixComponent={getSuffix()} />;
}

// ═══════════════════════════════════════════════════════════════
// Async validation for username availability
// ═══════════════════════════════════════════════════════════════

/**
 * Simulates an async HTTP request to check username availability.
 * Has a 50% chance of failing to demonstrate error handling.
 */
const checkUsernameAvailability = async (
  username: string,
): Promise<boolean> => {
  // Simulate network delay (500-1500ms)
  await new Promise((resolve) =>
    setTimeout(resolve, 500 + Math.random() * 1000),
  );

  // 50% chance of "username taken"
  const isAvailable = Math.random() > 0.5;

  // Log for debugging in storybook
  action('console.log')(
    `[Async Validation] Username "${username}" is ${isAvailable ? 'available ✓' : 'taken ✗'}`,
  );

  return isAvailable;
};

/**
 * Async validation schema that combines sync validation (min length)
 * with async validation (username availability check).
 */
const usernameSchema = z.string().check(
  z.minLength(3, 'Username must be at least 3 characters'),
  z.refine(
    async (username) => {
      // Skip async validation for short usernames (sync validation will catch it)
      if (username.length < 3) return true;
      return await checkUsernameAvailability(username);
    },
    { message: 'This username is already taken. Try another one.' },
  ),
);

export const WithValidation: Story = {
  render: () => (
    <Form
      onSubmit={(data) => {
        action('form-submitted')(data);
        return Promise.resolve({ success: true });
      }}
    >
      <div className="bg-surface-1 text-text/70 mb-4 rounded-sm p-3 text-sm">
        <strong>Async Validation Demo:</strong> The username field uses{' '}
        <code className="bg-surface-2 rounded px-1">validateOnChange</code> to
        validate on every keystroke. It simulates checking availability via an
        HTTP request with a 50% chance of &quot;taken&quot;. Watch the spinner,
        check, and X icons as you type!
      </div>
      <Field
        name="username"
        label="Username"
        component={ValidatedInputField}
        validateOnChange
        required
        custom={{
          schema: usernameSchema,
          hint: 'Must be at least 3 characters and available',
        }}
      />
      <Field
        name="email"
        label="Email"
        component={InputField}
        required
        custom={{
          schema: z.email('Enter a valid email address'),
          hint: 'Enter a valid email address',
        }}
      />
      <Field
        name="password"
        label="Password"
        component={InputField}
        required
        minLength={8}
        maxLength={20}
      />
      <Field
        name="zipCode"
        label="ZIP Code"
        component={InputField}
        pattern={{
          regex: '^[0-9]{5}$',
          hint: 'Enter a valid US ZIP code (e.g., 12345).',
          errorMessage: 'Not a valid ZIP code.',
        }}
      />
      <SubmitButton>Create Account</SubmitButton>
    </Form>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Form with various validation rules including **async validation** on the username field. ' +
          'The username check simulates an HTTP request with a 50% chance of failing. ' +
          'Sync validations (min length) run first, then async validation runs. ' +
          'Errors appear after blurring a field, then validate on subsequent changes.',
      },
    },
  },
};

export const ConditionalFieldsWithFieldGroup: Story = {
  render: () => (
    <Form
      onSubmit={(data) => {
        action('form-submitted')(data);
        return Promise.resolve({ success: true });
      }}
    >
      <Field
        name="hasAccount"
        label="Do you have an existing account?"
        component={RadioGroupField}
        options={[
          { value: 'yes', label: 'Yes, I have an account' },
          { value: 'no', label: 'No, I am new' },
        ]}
      />

      <FieldGroup
        watch={['hasAccount'] as const}
        condition={(values) => values.hasAccount === 'yes'}
      >
        <Field
          name="accountEmail"
          label="Account Email"
          component={InputField}
          custom={{
            schema: z.email('Enter a valid email address'),
            hint: 'Enter your existing account email',
          }}
        />
      </FieldGroup>

      <FieldGroup
        watch={['hasAccount'] as const}
        condition={(values) => values.hasAccount === 'no'}
      >
        <Field
          name="newEmail"
          label="Email"
          component={InputField}
          required
          custom={{
            schema: z.email('Enter a valid email address'),
            hint: "We'll create a new account for you",
          }}
        />
        <Field
          name="newPassword"
          label="Choose a Password"
          component={InputField}
          required
          minLength={8}
        />
      </FieldGroup>

      <SubmitButton>Continue</SubmitButton>
    </Form>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'FieldGroup conditionally renders fields based on other field values. Select an option to see different fields appear with smooth animations.',
      },
    },
  },
};

export const NestedConditionalFields: Story = {
  render: () => (
    <Form
      onSubmit={(data) => {
        action('form-submitted')(data);
        return Promise.resolve({ success: true });
      }}
    >
      <div className="flex w-96 flex-col">
        <Field
          name="contactMethod"
          label="Preferred contact method"
          component={SelectField}
          placeholder="Select a method..."
          options={[
            { value: 'email', label: 'Email' },
            { value: 'phone', label: 'Phone' },
            { value: 'mail', label: 'Postal Mail' },
          ]}
        />

        <FieldGroup
          watch={['contactMethod'] as const}
          condition={(values) => values.contactMethod === 'email'}
        >
          <Field
            name="emailAddress"
            label="Email Address"
            component={InputField}
            required
            custom={{
              schema: z.email('Invalid email'),
              hint: 'Enter a valid email',
            }}
          />
        </FieldGroup>

        <FieldGroup
          watch={['contactMethod'] as const}
          condition={(values) => values.contactMethod === 'phone'}
        >
          <Field
            name="phoneNumber"
            label="Phone Number"
            component={InputField}
            required
            pattern={{
              regex: '^[0-9]{10}$',
              hint: '10-digit phone number',
              errorMessage: 'Please enter a valid 10-digit phone number',
            }}
          />
          <Field
            name="phoneType"
            label="Phone Type"
            component={RadioGroupField}
            options={[
              { value: 'mobile', label: 'Mobile' },
              { value: 'home', label: 'Home' },
              { value: 'work', label: 'Work' },
            ]}
          />

          <FieldGroup
            watch={['phoneType'] as const}
            condition={(values) => values.phoneType === 'work'}
          >
            <Field
              name="companyName"
              label="Company Name"
              component={InputField}
              required
            />
          </FieldGroup>
        </FieldGroup>

        <FieldGroup
          watch={['contactMethod'] as const}
          condition={(values) => values.contactMethod === 'mail'}
        >
          <Field
            name="street"
            label="Street Address"
            component={InputField}
            required
          />
          <Field name="city" label="City" component={InputField} required />
          <Field name="state" label="State" component={InputField} required />
          <Field
            name="zip"
            label="ZIP Code"
            component={InputField}
            required
            pattern={{
              regex: '^[0-9]{5}$',
              hint: 'Enter a valid US ZIP code (e.g., 12345).',
              errorMessage: 'Not a valid ZIP code.',
            }}
          />
        </FieldGroup>

        <SubmitButton>Save Preferences</SubmitButton>
      </div>
    </Form>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Demonstrates nested conditional fields. Select "Phone" then "Work" to see a nested FieldGroup reveal additional fields.',
      },
    },
  },
};

export const MultiFieldCondition: Story = {
  render: () => (
    <Form
      onSubmit={(data) => {
        action('form-submitted')(data);
        return Promise.resolve({ success: true });
      }}
    >
      <Field
        name="role"
        label="Your Role"
        component={SelectField}
        options={[
          { value: '', label: 'Select a role...' },
          { value: 'student', label: 'Student' },
          { value: 'professional', label: 'Professional' },
          { value: 'researcher', label: 'Researcher' },
        ]}
      />

      <Field
        name="experienceLevel"
        label="Experience Level"
        component={RadioGroupField}
        options={[
          { value: 'beginner', label: 'Beginner' },
          { value: 'intermediate', label: 'Intermediate' },
          { value: 'advanced', label: 'Advanced' },
        ]}
      />

      <FieldGroup
        watch={['role', 'experienceLevel'] as const}
        condition={(values) =>
          values.role === 'researcher' && values.experienceLevel === 'advanced'
        }
      >
        <div className="bg-success/10 text-success-ink rounded-sm p-3 text-sm">
          Advanced researcher fields unlocked!
        </div>
        <Field
          name="publications"
          label="Number of Publications"
          component={InputField}
          custom={{
            schema: z.coerce
              .number()
              .check(z.minimum(0, 'Must be a positive number')),
            hint: 'Enter a positive number',
          }}
        />
        <Field
          name="researchArea"
          label="Primary Research Area"
          component={TextAreaField}
        />
      </FieldGroup>

      <FieldGroup
        watch={['role', 'experienceLevel'] as const}
        condition={(values) =>
          values.role === 'student' && values.experienceLevel === 'beginner'
        }
      >
        <div className="bg-warning/10 text-warning rounded-sm p-3 text-sm">
          Welcome! Here are some helpful fields for beginners.
        </div>
        <Field name="school" label="School Name" component={InputField} />
        <Field
          name="graduationYear"
          label="Expected Graduation Year"
          component={InputField}
          pattern={{
            regex: '^[0-9]{4}$',
            hint: '4-digit year (e.g., 2025)',
            errorMessage: 'Please enter a valid 4-digit year',
          }}
        />
      </FieldGroup>

      <SubmitButton>Submit Application</SubmitButton>
    </Form>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'FieldGroup can watch multiple fields and show content based on combined conditions. Select "Researcher" + "Advanced" or "Student" + "Beginner" to see conditional content.',
      },
    },
  },
};

export const SubmissionHandling: Story = {
  render: () => (
    <Form
      onSubmit={async (data) => {
        action('form-submitting')(data);
        // Simulate API call
        await new Promise((resolve) => setTimeout(resolve, 2000));
        action('form-submitted')(data);
        return { success: true };
      }}
    >
      <div className="bg-surface-1 text-text/70 rounded-sm p-3 text-sm">
        This form simulates a 2-second API call on submit. Watch the submit
        button show a loading state.
      </div>
      <Field
        name="message"
        label="Message"
        component={TextAreaField}
        required
      />
      <SubmitButton>Send Message</SubmitButton>
    </Form>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Demonstrates async form submission with loading state. The submit button will show a loading indicator during the simulated API call.',
      },
    },
  },
};

/**
 * The browser takes focus from a control that is disabled during submission.
 * It returns there when the submission fails, so that a person who uses the
 * keyboard can try again.
 */
export const SubmissionFails: Story = {
  render: () => (
    <Form
      onSubmit={async () => {
        await new Promise((resolve) => setTimeout(resolve, 100));
        throw new Error('No connection');
      }}
    >
      <Field name="name" label="Name" component={InputField} />
      <SubmitButton>Save</SubmitButton>
    </Form>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const name = canvas.getByRole('textbox', { name: 'Name' });
    const save = canvas.getByRole('button', { name: 'Save' });
    const failsAndReturnsTo = async (control: HTMLElement) => {
      await waitFor(() => expect(save).toBeDisabled());
      await waitFor(() => expect(save).toBeEnabled());
      await expect(await canvas.findByRole('alert')).toBeVisible();
      await waitFor(() => expect(control).toHaveFocus());
    };

    await userEvent.type(name, 'Ada{Enter}');
    await failsAndReturnsTo(name);
    await userEvent.click(save);
    await failsAndReturnsTo(save);
  },
};

export const FormErrorsVariants: Story = {
  render: () => (
    <div className="flex flex-col gap-6">
      <section>
        <p className="text-text/70 mb-2 text-sm">
          <strong>No errors:</strong> renders nothing.
        </p>
        <FormErrors errors={null} />
        <FormErrors errors={[]} />
      </section>
      <section>
        <p className="text-text/70 mb-2 text-sm">
          <strong>Single error:</strong> renders a <code>Paragraph</code> inside
          a destructive <code>Alert</code>.
        </p>
        <FormErrors
          errors={['Your session has expired. Please sign in again.']}
        />
      </section>
      <section>
        <p className="text-text/70 mb-2 text-sm">
          <strong>Multiple errors:</strong> renders an{' '}
          <code>UnorderedList</code> inside a destructive <code>Alert</code>.
        </p>
        <FormErrors
          errors={[
            'Username is already taken.',
            'Password must contain at least one number.',
            'Email domain is not allowed.',
          ]}
        />
      </section>
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          '`FormErrors` adapts its layout based on the number of errors: a single error renders as a `Paragraph`, while multiple errors render as an `UnorderedList`. Both variants are wrapped in a destructive `Alert`. Passing `null` or an empty array renders nothing.',
      },
    },
  },
};

export const ServerSideValidation: Story = {
  render: () => (
    <Form
      onSubmit={async (data) => {
        action('form-submitting')(data);
        // Simulate a server round-trip
        await new Promise((resolve) => setTimeout(resolve, 800));

        const username = typeof data.username === 'string' ? data.username : '';
        const email = typeof data.email === 'string' ? data.email : '';

        const fieldErrors: Record<string, string[]> = {};
        const formErrors: string[] = [];

        if (username.toLowerCase() === 'throttle') {
          formErrors.push(
            'Too many sign-up attempts from this IP. Try again in a few minutes.',
          );
        }
        if (username.toLowerCase() === 'taken') {
          fieldErrors.username = ['That username is already in use.'];
        }
        if (email.toLowerCase().includes('blocked')) {
          fieldErrors.email = ['This email domain is not allowed.'];
        }
        if (username.toLowerCase() === 'conflict') {
          formErrors.push(
            'Account creation is temporarily disabled while we investigate an outage.',
          );
          fieldErrors.username = [
            'Reserved for staff while the outage is being investigated.',
          ];
        }

        if (formErrors.length === 0 && Object.keys(fieldErrors).length === 0) {
          action('form-submitted')(data);
          return { success: true };
        }

        action('form-submission-rejected')({ formErrors, fieldErrors });
        return {
          success: false,
          ...(formErrors.length > 0 && { formErrors }),
          ...(Object.keys(fieldErrors).length > 0 && { fieldErrors }),
        };
      }}
    >
      <div className="bg-surface-1 text-text/70 rounded-sm p-3 text-sm">
        Submit to trigger a simulated server response. Try these values:
        <ul className="ms-5 list-disc">
          <li>
            <code className="bg-surface-2 rounded px-1">username=taken</code> →
            field-level error on username
          </li>
          <li>
            <code className="bg-surface-2 rounded px-1">
              email=user@blocked.com
            </code>{' '}
            → field-level error on email
          </li>
          <li>
            <code className="bg-surface-2 rounded px-1">username=throttle</code>{' '}
            → form-level error only
          </li>
          <li>
            <code className="bg-surface-2 rounded px-1">username=conflict</code>{' '}
            → both form-level and field-level errors at once
          </li>
          <li>anything else → success</li>
        </ul>
      </div>
      <Field name="username" label="Username" component={InputField} required />
      <Field name="email" label="Email" component={InputField} required />
      <Field name="password" label="Password" component={InputField} required />
      <SubmitButton>Create Account</SubmitButton>
    </Form>
  ),
  parameters: {
    docs: {
      description: {
        story:
          "Demonstrates server-side validation. `onSubmit` returns `{ success: false }` with optional `fieldErrors` (keyed by field name) and `formErrors` (top-level array). Field errors render under the offending field; form errors render in a `FormErrorsList` at the top of the form. The shape mirrors Zod's `flattenError()` output so server validators that already speak Zod can return their result directly.",
      },
    },
  },
};

/**
 * A form editing a stored document says so once, and every field that names no
 * starting value of its own opens on what the document holds at its own name.
 */
export const EditingADocument: Story = {
  render: () => (
    <Form
      initialValues={{
        name: 'Household survey',
        contact: { email: 'ada@example.org' },
      }}
      onSubmit={(data) => {
        action('form-submitted')(data);
        return { success: true };
      }}
    >
      <Field name="name" label="Name" component={InputField} />
      <Field name="contact.email" label="Email" component={InputField} />
      {/* A field that names its own starting value still decides for itself. */}
      <Field
        name="note"
        label="Note"
        component={InputField}
        initialValue="Nothing recorded yet"
      />
      <SubmitButton>Submit</SubmitButton>
    </Form>
  ),
  parameters: {
    docs: {
      description: {
        story:
          '`initialValues` is the document the form is editing. Any field with no `initialValue` of its own starts out holding whatever the document has at the field’s own name, nested names included — so a form over a stored record says so once instead of every field being handed its own starting value. It is read when each field mounts, not when the form opens, so a control revealed later opens on the document as it stands then.',
      },
    },
  },
};

/**
 * A record somebody else is holding: the whole form is closed to editing, said
 * once rather than remembered by each control.
 */
export const ClosedToEditing: Story = {
  render: () => (
    <Form
      initialValues={{ name: 'Household survey', owner: 'Robin' }}
      onSubmit={(data) => {
        action('form-submitted')(data);
        return { success: true };
      }}
    >
      <FieldsDisabled disabled>
        <Field name="name" label="Name" component={InputField} />
        <Field name="owner" label="Held by" component={InputField} />
      </FieldsDisabled>
      <SubmitButton>Submit</SubmitButton>
    </Form>
  ),
  parameters: {
    docs: {
      description: {
        story:
          '`FieldsDisabled` marks every field beneath it unavailable. Being unable to edit is a property of the whole form — the record is somebody else’s to change, the account is read-only — rather than of one control, so it is said here instead of by every field remembering to ask. A field that disables itself still does; this only ever adds.',
      },
    },
  },
};
